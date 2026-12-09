import { getSupabaseClients } from '../config/supabase.js';
import { AppError } from '../utils/logger.js';

function countBy(items, keyFn) {
  const counts = {};
  for (const item of items) {
    const key = keyFn(item) || 'other';
    counts[key] = (counts[key] || 0) + 1;
  }
  return Object.entries(counts).map(([name, value]) => ({ name, value }));
}

export function createAdminService(deps = {}) {
  const supabaseAdmin = deps.supabaseAdmin ?? getSupabaseClients().supabaseAdmin;
  const auditService = deps.auditService;
  const notificationService = deps.notificationService;

  function ensureConfigured() {
    if (!supabaseAdmin) {
      throw new AppError('Supabase is not configured', 503, 'SUPABASE_NOT_CONFIGURED');
    }
  }

  async function recordAdminAction({
    adminUser,
    actionType,
    targetTable,
    targetId,
    reason,
    previousState = null,
    newState = null,
    reqMeta = {},
  }) {
    await supabaseAdmin.from('admin_actions').insert({
      admin_id: adminUser.id,
      action_type: actionType,
      target_table: targetTable,
      target_id: targetId,
      reason,
      previous_state: previousState,
      new_state: newState,
    });

    if (auditService) {
      await auditService.logEvent({
        actorId: adminUser.id,
        actorRole: adminUser.role,
        action: `admin.${actionType}`,
        resourceType: targetTable,
        resourceId: targetId,
        ipAddress: reqMeta.ipAddress,
        userAgent: reqMeta.userAgent,
        metadata: { reason, newState },
      });
    }
  }

  async function getUserDashboardSummary(user) {
    ensureConfigured();

    const [{ data: myLost }, { data: myFound }, { data: allMatches }, { data: notifs }] =
      await Promise.all([
        supabaseAdmin.from('lost_items').select('*').eq('user_id', user.id),
        supabaseAdmin.from('found_items').select('*').eq('user_id', user.id),
        supabaseAdmin.from('matches').select('*').order('confidence_score', { ascending: false }),
        supabaseAdmin
          .from('notifications')
          .select('*')
          .eq('user_id', user.id)
          .order('created_at', { ascending: false })
          .limit(5),
      ]);

    const lostRows = myLost || [];
    const foundRows = myFound || [];
    const myLostIds = new Set(lostRows.map((r) => r.id));
    const myFoundIds = new Set(foundRows.map((r) => r.id));

    const myMatches = (allMatches || []).filter(
      (m) => myLostIds.has(m.lost_item_id) || myFoundIds.has(m.found_item_id)
    );

    const recoveredCount =
      lostRows.filter((r) => r.status === 'successfully_recovered').length +
      foundRows.filter((r) => r.status === 'successfully_recovered').length;

    const totalReports = lostRows.length + foundRows.length;
    const recoveryRate = totalReports > 0 ? Math.round((recoveredCount / totalReports) * 100) : 0;

    return {
      kpis: {
        totalLost: lostRows.length,
        totalFound: foundRows.length,
        potentialMatches: myMatches.filter((m) => ['pending', 'verification_sent'].includes(m.status)).length,
        verifiedMatches: myMatches.filter((m) => m.status === 'verified').length,
        recoveredItems: recoveredCount,
        recoveryRate,
      },
      charts: {
        byCategory: countBy([...lostRows, ...foundRows], (r) => r.category),
        byMatchStatus: countBy(myMatches, (m) => m.status),
        recoveryOutcomes: countBy([...lostRows, ...foundRows], (r) => r.status),
      },
      recentMatches: myMatches.slice(0, 5),
      recentNotifications: notifs || [],
    };
  }

  async function getPlatformOverview() {
    ensureConfigured();

    const [{ data: users }, { data: lost }, { data: found }, { data: matches }, { data: cases }] =
      await Promise.all([
        supabaseAdmin.from('users').select('id, role, is_active'),
        supabaseAdmin.from('lost_items').select('id, category, status, moderation_status, is_demo'),
        supabaseAdmin.from('found_items').select('id, category, status, moderation_status, is_demo'),
        supabaseAdmin.from('matches').select('id, status, classification, confidence_score'),
        supabaseAdmin.from('recovery_cases').select('id, status'),
      ]);

    const allLost = lost || [];
    const allFound = found || [];
    const allMatches = matches || [];
    const allCases = cases || [];
    const allUsers = users || [];

    const recovered = allCases.filter((c) =>
      ['successfully_recovered', 'closed'].includes(c.status)
    ).length;
    const recoverySuccessRate =
      allCases.length > 0 ? Math.round((recovered / allCases.length) * 100) : 0;

    return {
      kpis: {
        totalUsers: allUsers.length,
        activeUsers: allUsers.filter((u) => u.is_active).length,
        totalLost: allLost.length,
        totalFound: allFound.length,
        totalMatches: allMatches.length,
        disputedMatches: allMatches.filter((m) => m.status === 'disputed').length,
        flaggedReports:
          allLost.filter((r) => r.moderation_status === 'flagged').length +
          allFound.filter((r) => r.moderation_status === 'flagged').length,
        recoveredCases: recovered,
        recoverySuccessRate,
      },
      charts: {
        byCategory: countBy([...allLost, ...allFound], (r) => r.category),
        byMatchStatus: countBy(allMatches, (m) => m.status),
        recoveryOutcomes: countBy([...allLost, ...allFound], (r) => r.status),
      },
    };
  }

  async function listUsers(search = '') {
    ensureConfigured();
    const { data, error } = await supabaseAdmin
      .from('users')
      .select('id, email, full_name, role, preferred_contact, is_active, last_login_at, created_at')
      .order('created_at', { ascending: false });

    if (error) throw new AppError(error.message, 500, 'DB_ERROR');
    const needle = search.trim().toLowerCase();
    return (data || []).filter(
      (u) =>
        !needle ||
        u.email.toLowerCase().includes(needle) ||
        u.full_name.toLowerCase().includes(needle)
    );
  }

  async function updateUserStatus(adminUser, targetUserId, { isActive, role, reason }, reqMeta) {
    ensureConfigured();
    if (adminUser.id === targetUserId && isActive === false) {
      throw new AppError('Administrators cannot suspend their own account', 400, 'SELF_SUSPEND_FORBIDDEN');
    }

    const { data: existing, error: fetchErr } = await supabaseAdmin
      .from('users')
      .select('id, email, role, is_active')
      .eq('id', targetUserId)
      .maybeSingle();

    if (fetchErr) throw new AppError(fetchErr.message, 500, 'DB_ERROR');
    if (!existing) throw new AppError('User not found', 404, 'USER_NOT_FOUND');

    const patch = {};
    if (isActive !== undefined) patch.is_active = isActive;
    if (role !== undefined) patch.role = role;

    const { data: updated, error } = await supabaseAdmin
      .from('users')
      .update(patch)
      .eq('id', targetUserId)
      .select('id, email, full_name, role, is_active, updated_at')
      .single();

    if (error) throw new AppError(error.message, 500, 'DB_ERROR');

    await recordAdminAction({
      adminUser,
      actionType: 'user_status_updated',
      targetTable: 'users',
      targetId: targetUserId,
      reason,
      previousState: { role: existing.role, is_active: existing.is_active },
      newState: patch,
      reqMeta,
    });

    return updated;
  }

  async function listReportsForModeration(moderationFilter = 'all') {
    ensureConfigured();
    const [{ data: lost }, { data: found }] = await Promise.all([
      supabaseAdmin
        .from('lost_items')
        .select('id, user_id, title, category, public_description, location_label, status, moderation_status, is_demo, created_at')
        .order('created_at', { ascending: false }),
      supabaseAdmin
        .from('found_items')
        .select('id, user_id, title, category, public_description, location_label, status, moderation_status, is_demo, created_at')
        .order('created_at', { ascending: false }),
    ]);

    const combined = [
      ...(lost || []).map((r) => ({ ...r, itemType: 'lost' })),
      ...(found || []).map((r) => ({ ...r, itemType: 'found' })),
    ].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

    if (moderationFilter && moderationFilter !== 'all') {
      return combined.filter((r) => r.moderation_status === moderationFilter);
    }
    return combined;
  }

  async function moderateReport(adminUser, itemType, itemId, { moderationStatus, reason }, reqMeta) {
    ensureConfigured();
    const table = itemType === 'lost' ? 'lost_items' : 'found_items';
    const { data: existing, error: fetchErr } = await supabaseAdmin
      .from(table)
      .select('id, title, moderation_status')
      .eq('id', itemId)
      .maybeSingle();

    if (fetchErr) throw new AppError(fetchErr.message, 500, 'DB_ERROR');
    if (!existing) throw new AppError('Report not found', 404, 'ITEM_NOT_FOUND');

    const { data: updated, error } = await supabaseAdmin
      .from(table)
      .update({ moderation_status: moderationStatus })
      .eq('id', itemId)
      .select('id, title, moderation_status, updated_at')
      .single();

    if (error) throw new AppError(error.message, 500, 'DB_ERROR');

    await recordAdminAction({
      adminUser,
      actionType: `report_${moderationStatus}`,
      targetTable: table,
      targetId: itemId,
      reason,
      previousState: { moderation_status: existing.moderation_status },
      newState: { moderation_status: moderationStatus },
      reqMeta,
    });

    return updated;
  }

  async function listDisputes() {
    ensureConfigured();
    const [{ data: matches }, { data: attempts }] = await Promise.all([
      supabaseAdmin
        .from('matches')
        .select('*')
        .in('status', ['disputed', 'verification_sent', 'pending'])
        .order('updated_at', { ascending: false }),
      supabaseAdmin
        .from('verification_answers')
        .select('*')
        .order('created_at', { ascending: false }),
    ]);

    const attemptRows = attempts || [];
    const flaggedMatchIds = new Set(
      attemptRows.filter((a) => a.flag_for_admin_review || a.is_locked).map((a) => a.match_id)
    );

    const relevant = (matches || []).filter(
      (m) => m.status === 'disputed' || flaggedMatchIds.has(m.id)
    );

    return relevant.map((m) => ({
      ...m,
      attempts: attemptRows.filter((a) => a.match_id === m.id),
    }));
  }

  async function resolveDispute(adminUser, matchId, { decision, reason }, reqMeta) {
    ensureConfigured();
    const { data: match, error: mErr } = await supabaseAdmin
      .from('matches')
      .select('*')
      .eq('id', matchId)
      .maybeSingle();

    if (mErr) throw new AppError(mErr.message, 500, 'DB_ERROR');
    if (!match) throw new AppError('Match not found', 404, 'MATCH_NOT_FOUND');

    const [{ data: lost }, { data: found }] = await Promise.all([
      supabaseAdmin.from('lost_items').select('id, user_id, title').eq('id', match.lost_item_id).maybeSingle(),
      supabaseAdmin.from('found_items').select('id, user_id, title').eq('id', match.found_item_id).maybeSingle(),
    ]);

    let nextMatchStatus = match.status;

    if (decision === 'approve_claim') {
      nextMatchStatus = 'verified';
      await Promise.all([
        supabaseAdmin.from('matches').update({ status: 'verified' }).eq('id', matchId),
        supabaseAdmin.from('lost_items').update({ status: 'verification_passed' }).eq('id', match.lost_item_id),
        supabaseAdmin.from('found_items').update({ status: 'verification_passed' }).eq('id', match.found_item_id),
      ]);

      if (lost && found) {
        await supabaseAdmin.from('recovery_cases').upsert(
          {
            match_id: matchId,
            lost_item_id: lost.id,
            found_item_id: found.id,
            owner_id: lost.user_id,
            finder_id: found.user_id,
            status: 'verification_passed',
            finder_approved: false,
            contact_revealed: false,
          },
          { onConflict: 'match_id' }
        );
      }
    } else if (decision === 'reject_match') {
      nextMatchStatus = 'overridden';
      await supabaseAdmin.from('matches').update({ status: 'overridden' }).eq('id', matchId);
    } else if (decision === 'unlock_verification') {
      nextMatchStatus = 'verification_sent';
      await supabaseAdmin.from('matches').update({ status: 'verification_sent' }).eq('id', matchId);
      await supabaseAdmin
        .from('verification_answers')
        .update({ is_locked: false, flag_for_admin_review: false })
        .eq('match_id', matchId);
    }

    if (notificationService && lost) {
      await notificationService.notifyOnce({
        userId: lost.user_id,
        eventKey: `admin_dispute_resolved:${matchId}:${decision}:${Date.now()}`,
        type: 'admin_dispute',
        title: 'Administrator Dispute Decision',
        message: `An administrator reviewed your claim (${decision.replace('_', ' ')}): ${reason}`,
        relatedMatchId: matchId,
      });
    }

    await recordAdminAction({
      adminUser,
      actionType: `dispute_${decision}`,
      targetTable: 'matches',
      targetId: matchId,
      reason,
      previousState: { status: match.status },
      newState: { status: nextMatchStatus },
      reqMeta,
    });

    return { matchId, decision, newStatus: nextMatchStatus };
  }

  async function getSystemLogs() {
    ensureConfigured();
    const [{ data: auditLogs }, { data: adminActions }, { data: agentLogs }] = await Promise.all([
      supabaseAdmin.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(60),
      supabaseAdmin.from('admin_actions').select('*').order('created_at', { ascending: false }).limit(60),
      supabaseAdmin.from('agent_logs').select('*').order('created_at', { ascending: false }).limit(60),
    ]);

    return {
      auditLogs: auditLogs || [],
      adminActions: adminActions || [],
      agentLogs: agentLogs || [],
    };
  }

  return {
    getUserDashboardSummary,
    getPlatformOverview,
    listUsers,
    updateUserStatus,
    listReportsForModeration,
    moderateReport,
    listDisputes,
    resolveDispute,
    getSystemLogs,
  };
}
