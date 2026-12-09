import crypto from 'node:crypto';
import { getSupabaseClients } from '../config/supabase.js';
import { decryptSecret, encryptSecret, maskContactDetails } from '../utils/crypto.js';
import { AppError } from '../utils/logger.js';

function hashPickupCode(code) {
  return crypto.createHash('sha256').update(String(code)).digest('hex');
}

export function createRecoveryService(deps = {}) {
  const supabaseAdmin = deps.supabaseAdmin ?? getSupabaseClients().supabaseAdmin;
  const notificationService = deps.notificationService;
  const agentService = deps.agentService;

  function ensureConfigured() {
    if (!supabaseAdmin) {
      throw new AppError('Supabase is not configured', 503, 'SUPABASE_NOT_CONFIGURED');
    }
  }

  async function loadCaseAndAuthorize(user, matchId) {
    ensureConfigured();

    const { data: rc, error } = await supabaseAdmin
      .from('recovery_cases')
      .select('*')
      .eq('match_id', matchId)
      .maybeSingle();

    if (error) throw new AppError(error.message, 500, 'DB_ERROR');
    if (!rc) throw new AppError('Recovery case not found', 404, 'RECOVERY_CASE_NOT_FOUND');

    const isOwner = rc.owner_id === user.id;
    const isFinder = rc.finder_id === user.id;
    const isAdmin = user.role === 'admin';

    if (!isOwner && !isFinder && !isAdmin) {
      throw new AppError('Unauthorized to access this recovery case', 403, 'FORBIDDEN');
    }

    return { rc, isOwner, isFinder, isAdmin };
  }

  async function enrichCase(rc, viewerUser) {
    const [{ data: lost }, { data: found }, { data: ownerUser }, { data: finderUser }] =
      await Promise.all([
        supabaseAdmin.from('lost_items').select('id, title, location_label, status').eq('id', rc.lost_item_id).maybeSingle(),
        supabaseAdmin.from('found_items').select('id, title, location_label, status').eq('id', rc.found_item_id).maybeSingle(),
        supabaseAdmin.from('users').select('id, full_name, email, phone, preferred_contact').eq('id', rc.owner_id).maybeSingle(),
        supabaseAdmin.from('users').select('id, full_name, email, phone, preferred_contact').eq('id', rc.finder_id).maybeSingle(),
      ]);

    const canSeeContact = Boolean(rc.finder_approved && rc.contact_revealed);
    const isOwner = viewerUser.id === rc.owner_id;
    const isAdmin = viewerUser.role === 'admin';

    const formatParty = (u) => {
      if (!u) return null;
      return {
        id: u.id,
        fullName: u.full_name,
        preferredContact: u.preferred_contact,
        email: canSeeContact || isAdmin ? u.email : null,
        phone: canSeeContact || isAdmin ? u.phone || null : null,
      };
    };

    const decryptedCode =
      (isOwner || isAdmin) && rc.pickup_qr_payload
        ? decryptSecret(rc.pickup_qr_payload) || null
        : null;

    return {
      id: rc.id,
      matchId: rc.match_id,
      lostItemId: rc.lost_item_id,
      foundItemId: rc.found_item_id,
      status: rc.status,
      finderApproved: Boolean(rc.finder_approved),
      finderApprovedAt: rc.finder_approved_at,
      contactRevealed: Boolean(rc.contact_revealed),
      handoverLocation: rc.handover_location,
      handoverScheduledAt: rc.handover_scheduled_at,
      handoverNotes: rc.handover_notes,
      ownerConfirmedHandover: Boolean(rc.owner_confirmed_handover),
      finderConfirmedHandover: Boolean(rc.finder_confirmed_handover),
      recoveredAt: rc.recovered_at,
      closedAt: rc.closed_at,
      createdAt: rc.created_at,
      updatedAt: rc.updated_at,
      pickupCode: decryptedCode,
      qrToken: rc.finder_approved ? `FINDMATE:${rc.match_id.slice(0, 8).toUpperCase()}` : null,
      viewerRole: isOwner ? 'owner' : viewerUser.id === rc.finder_id ? 'finder' : 'admin',
      lostItem: lost || null,
      foundItem: found || null,
      owner: formatParty(ownerUser),
      finder: formatParty(finderUser),
    };
  }

  async function listRecoveryCases(user) {
    ensureConfigured();

    const { data: rows, error } = await supabaseAdmin
      .from('recovery_cases')
      .select('*')
      .order('updated_at', { ascending: false });

    if (error) throw new AppError(error.message, 500, 'DB_ERROR');

    const filtered =
      user.role === 'admin'
        ? rows || []
        : (rows || []).filter((r) => r.owner_id === user.id || r.finder_id === user.id);

    return Promise.all(filtered.map((rc) => enrichCase(rc, user)));
  }

  async function getRecoveryCaseDetail(user, matchId) {
    const { rc } = await loadCaseAndAuthorize(user, matchId);
    return enrichCase(rc, user);
  }

  async function finderApproveHandover(
    user,
    matchId,
    { handoverLocation, handoverScheduledAt, handoverNotes }
  ) {
    const { rc, isFinder, isAdmin } = await loadCaseAndAuthorize(user, matchId);

    if (!isFinder && !isAdmin) {
      throw new AppError('Only the finder or an admin can approve handover', 403, 'FORBIDDEN');
    }
    if (rc.status !== 'verification_passed' && !rc.finder_approved) {
      throw new AppError(
        'Ownership verification must pass before scheduling handover.',
        400,
        'VERIFICATION_REQUIRED'
      );
    }

    const pickupCode = String(crypto.randomInt(100000, 999999));
    const pickupHash = hashPickupCode(pickupCode);
    const encryptedCode = encryptSecret(pickupCode);

    const { data: updated, error } = await supabaseAdmin
      .from('recovery_cases')
      .update({
        finder_approved: true,
        finder_approved_at: new Date().toISOString(),
        contact_revealed: true,
        handover_location: handoverLocation,
        handover_scheduled_at: new Date(handoverScheduledAt).toISOString(),
        handover_notes: handoverNotes || null,
        pickup_code_hash: pickupHash,
        pickup_qr_payload: encryptedCode,
        status: 'handover_scheduled',
      })
      .eq('id', rc.id)
      .select('*')
      .single();

    if (error) throw new AppError(error.message, 500, 'DB_ERROR');

    await Promise.all([
      supabaseAdmin.from('lost_items').update({ status: 'handover_scheduled' }).eq('id', rc.lost_item_id),
      supabaseAdmin.from('found_items').update({ status: 'handover_scheduled' }).eq('id', rc.found_item_id),
    ]);

    if (notificationService) {
      await notificationService.notifyOnce({
        userId: rc.owner_id,
        eventKey: `handover_scheduled_owner:${matchId}`,
        type: 'recovery_update',
        title: 'Handover Scheduled & Pickup Code Ready',
        message: `Finder approved handover at "${handoverLocation}". Use one-time pickup code ${pickupCode} at meetup.`,
        relatedItemType: 'lost',
        relatedItemId: rc.lost_item_id,
        relatedMatchId: matchId,
      });
    }

    if (agentService) {
      await agentService.writeAgentLog({
        stage: 'recovery',
        agentName: 'Recovery Agent',
        lostItemId: rc.lost_item_id,
        foundItemId: rc.found_item_id,
        matchId,
        message: `Recovery Agent scheduled handover at "${handoverLocation}" after finder approval.`,
        status: 'success',
      });
    }

    return enrichCase(updated, user);
  }

  async function confirmHandover(user, matchId, { pickupCode } = {}) {
    const { rc, isOwner, isFinder, isAdmin } = await loadCaseAndAuthorize(user, matchId);

    if (!rc.finder_approved) {
      throw new AppError('Finder must approve handover first', 400, 'FINDER_APPROVAL_REQUIRED');
    }

    if (!isAdmin && rc.pickup_code_hash) {
      if (!pickupCode || hashPickupCode(pickupCode) !== rc.pickup_code_hash) {
        throw new AppError('Invalid one-time pickup code', 400, 'INVALID_PICKUP_CODE');
      }
    }

    const now = new Date().toISOString();
    const patch = {};
    if (isOwner) {
      patch.owner_confirmed_handover = true;
      patch.owner_confirmed_at = now;
    }
    if (isFinder) {
      patch.finder_confirmed_handover = true;
      patch.finder_confirmed_at = now;
    }
    if (isAdmin) {
      patch.owner_confirmed_handover = true;
      patch.finder_confirmed_handover = true;
      patch.admin_confirmed_by = user.id;
      patch.owner_confirmed_at = now;
      patch.finder_confirmed_at = now;
    }

    const bothConfirmed =
      Boolean(patch.owner_confirmed_handover ?? rc.owner_confirmed_handover) &&
      Boolean(patch.finder_confirmed_handover ?? rc.finder_confirmed_handover);

    if (bothConfirmed) {
      patch.status = 'successfully_recovered';
      patch.recovered_at = now;
    }

    const { data: updated, error } = await supabaseAdmin
      .from('recovery_cases')
      .update(patch)
      .eq('id', rc.id)
      .select('*')
      .single();

    if (error) throw new AppError(error.message, 500, 'DB_ERROR');

    if (bothConfirmed) {
      await Promise.all([
        supabaseAdmin.from('lost_items').update({ status: 'successfully_recovered' }).eq('id', rc.lost_item_id),
        supabaseAdmin.from('found_items').update({ status: 'successfully_recovered' }).eq('id', rc.found_item_id),
        supabaseAdmin.from('matches').update({ status: 'closed' }).eq('id', matchId),
      ]);

      if (notificationService) {
        await Promise.all([
          notificationService.notifyOnce({
            userId: rc.owner_id,
            eventKey: `recovered_owner:${matchId}`,
            type: 'recovery_update',
            title: 'Item Successfully Recovered!',
            message: 'Both parties confirmed handover. Your recovery case is now marked Successfully Recovered.',
            relatedMatchId: matchId,
          }),
          notificationService.notifyOnce({
            userId: rc.finder_id,
            eventKey: `recovered_finder:${matchId}`,
            type: 'recovery_update',
            title: 'Item Return Completed!',
            message: 'Thank you for returning the found item! Both parties confirmed handover.',
            relatedMatchId: matchId,
          }),
        ]);
      }

      if (agentService) {
        await agentService.writeAgentLog({
          stage: 'recovery',
          agentName: 'Recovery Agent',
          lostItemId: rc.lost_item_id,
          foundItemId: rc.found_item_id,
          matchId,
          message: 'Recovery Agent confirmed dual-party handover and marked case Successfully Recovered.',
          status: 'success',
        });
      }
    }

    return enrichCase(updated, user);
  }

  async function closeRecoveryCase(user, matchId) {
    const { rc } = await loadCaseAndAuthorize(user, matchId);

    const { data: updated, error } = await supabaseAdmin
      .from('recovery_cases')
      .update({ status: 'closed', closed_at: new Date().toISOString() })
      .eq('id', rc.id)
      .select('*')
      .single();

    if (error) throw new AppError(error.message, 500, 'DB_ERROR');

    await Promise.all([
      supabaseAdmin.from('lost_items').update({ status: 'closed' }).eq('id', rc.lost_item_id),
      supabaseAdmin.from('found_items').update({ status: 'closed' }).eq('id', rc.found_item_id),
    ]);

    return enrichCase(updated, user);
  }

  async function listMessages(user, matchId) {
    const { rc } = await loadCaseAndAuthorize(user, matchId);

    const { data: rows, error } = await supabaseAdmin
      .from('recovery_messages')
      .select('*')
      .eq('recovery_case_id', rc.id)
      .order('created_at', { ascending: true });

    if (error) throw new AppError(error.message, 500, 'DB_ERROR');

    return (rows || []).map((msg) => ({
      id: msg.id,
      senderId: msg.sender_id,
      isSelf: msg.sender_id === user.id,
      content: rc.contact_revealed ? msg.original_content : msg.masked_content,
      containsMaskedContact: Boolean(!rc.contact_revealed && msg.contains_masked_contact),
      createdAt: msg.created_at,
    }));
  }

  async function sendMessage(user, matchId, { content }) {
    const { rc } = await loadCaseAndAuthorize(user, matchId);
    const { masked, containsMaskedContact } = maskContactDetails(content);

    const { data: row, error } = await supabaseAdmin
      .from('recovery_messages')
      .insert({
        recovery_case_id: rc.id,
        sender_id: user.id,
        original_content: content,
        masked_content: masked,
        contains_masked_contact: containsMaskedContact,
      })
      .select('*')
      .single();

    if (error) throw new AppError(error.message, 500, 'DB_ERROR');

    return {
      id: row.id,
      senderId: row.sender_id,
      isSelf: true,
      content: rc.contact_revealed ? row.original_content : row.masked_content,
      containsMaskedContact: Boolean(!rc.contact_revealed && row.contains_masked_contact),
      createdAt: row.created_at,
    };
  }

  return {
    listRecoveryCases,
    getRecoveryCaseDetail,
    finderApproveHandover,
    confirmHandover,
    closeRecoveryCase,
    listMessages,
    sendMessage,
  };
}
