import { getSupabaseClients } from '../config/supabase.js';
import { encryptSecret, decryptSecret } from '../utils/crypto.js';
import { haversineDistanceMeters } from '../utils/geo.js';
import { AppError, logger } from '../utils/logger.js';

export function createItemsService(deps = {}) {
  const supabaseAdmin = deps.supabaseAdmin ?? getSupabaseClients().supabaseAdmin;
  const imageService = deps.imageService;
  const auditService = deps.auditService;
  const geminiService = deps.geminiService;
  const agentService = deps.agentService;

  function ensureConfigured() {
    if (!supabaseAdmin) {
      throw new AppError(
        'Supabase is not configured. Add Supabase keys in server/.env.',
        503,
        'SUPABASE_NOT_CONFIGURED'
      );
    }
  }

  function toPublicSummaryDto(row, itemType, primaryThumbnailUrl = null) {
    return {
      id: row.id,
      itemType,
      title: row.title,
      category: row.category,
      publicDescription: row.public_description,
      aiPublicSummary: row.ai_public_summary || null,
      aiPublicAttributes: row.ai_public_attributes || {},
      identifiableCharacteristics:
        itemType === 'lost'
          ? row.identifiable_characteristics || null
          : row.distinctive_characteristics || null,
      approximateLat: row.approximate_lat,
      approximateLng: row.approximate_lng,
      uncertaintyRadiusM: itemType === 'lost' ? row.uncertainty_radius_m : 150,
      locationLabel: row.location_label,
      eventAt: itemType === 'lost' ? row.lost_at : row.found_at,
      possessionStatus: itemType === 'found' ? row.possession_status : null,
      status: row.status,
      moderationStatus: row.moderation_status,
      isDemo: Boolean(row.is_demo),
      primaryThumbnailUrl,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  function toAuthorizedItemDto(row, itemType, imagesWithUrls = [], includePrivateSecrets = false) {
    const base = {
      ...toPublicSummaryDto(
        row,
        itemType,
        imagesWithUrls.find((i) => i.isPrimary)?.thumbnailUrl || imagesWithUrls[0]?.thumbnailUrl || null
      ),
      userId: row.user_id,
      contactPreference: row.contact_preference,
      possessionNotes: itemType === 'found' ? row.possession_notes || null : null,
      aiAnalyzedAt: row.ai_analyzed_at || null,
      aiProvider: row.ai_provider || null,
      images: imagesWithUrls,
    };

    if (includePrivateSecrets) {
      const decrypted = row.private_ownership_encrypted
        ? decryptSecret(row.private_ownership_encrypted)
        : null;
      base.privateOwnershipDetails = decrypted || row.private_ownership_details || null;
      base.privateAiAnalysis = row.private_ai_analysis || {};
    }

    return base;
  }

  async function mapImagesWithSignedUrls(imageRows, includeOriginal = false) {
    if (!imageRows || imageRows.length === 0) return [];
    const sorted = [...imageRows].sort((a, b) => a.display_order - b.display_order);

    return Promise.all(
      sorted.map(async (img) => {
        const thumbnailUrl = imageService
          ? await imageService.getSignedUrlForRecord(img, 'thumbnail')
          : null;
        const originalUrl =
          includeOriginal && imageService
            ? await imageService.getSignedUrlForRecord(img, 'original')
            : null;
        return {
          id: img.id,
          originalFilename: img.original_filename,
          mimeType: img.mime_type,
          fileSizeBytes: img.file_size_bytes,
          displayOrder: img.display_order,
          isPrimary: Boolean(img.is_primary),
          exifStripped: Boolean(img.exif_stripped),
          isDemo: Boolean(img.is_demo),
          thumbnailUrl,
          url: originalUrl || thumbnailUrl,
        };
      })
    );
  }

  async function hasVerifiedMatchAccess(userId, itemType, itemId) {
    const column = itemType === 'lost' ? 'lost_item_id' : 'found_item_id';
    const allowedStatuses =
      itemType === 'lost' ? ['verified', 'closed'] : ['verification_sent', 'verified', 'closed'];

    const { data: matches } = await supabaseAdmin
      .from('matches')
      .select('id, lost_item_id, found_item_id, status')
      .eq(column, itemId)
      .in('status', allowedStatuses);

    if (!matches || matches.length === 0) return false;

    const oppositeTable = itemType === 'lost' ? 'found_items' : 'lost_items';
    const oppositeIds = matches.map((m) => (itemType === 'lost' ? m.found_item_id : m.lost_item_id));

    const { data: oppositeRows } = await supabaseAdmin
      .from(oppositeTable)
      .select('id')
      .in('id', oppositeIds)
      .eq('user_id', userId);

    return Boolean(oppositeRows && oppositeRows.length > 0);
  }

  async function createLostItem(user, payload, files = [], reqMeta = {}) {
    ensureConfigured();

    const encryptedSecret = encryptSecret(payload.privateOwnershipDetails);

    const { data: itemRow, error } = await supabaseAdmin
      .from('lost_items')
      .insert({
        user_id: user.id,
        title: payload.title,
        category: payload.category,
        public_description: payload.publicDescription,
        identifiable_characteristics: payload.identifiableCharacteristics || null,
        private_ownership_details: payload.privateOwnershipDetails,
        private_ownership_encrypted: encryptedSecret,
        lost_at: new Date(payload.lostAt).toISOString(),
        approximate_lat: payload.approximateLat,
        approximate_lng: payload.approximateLng,
        uncertainty_radius_m: payload.uncertaintyRadiusM,
        location_label: payload.locationLabel,
        contact_preference: payload.contactPreference,
        consent_accepted: true,
        status: 'report_submitted',
        moderation_status: 'active',
        is_demo: false,
      })
      .select('*')
      .single();

    if (error) {
      throw new AppError(`Failed to create lost item report: ${error.message}`, 500, 'DB_ERROR');
    }

    let imageRows = [];
    if (files.length > 0 && imageService) {
      try {
        imageRows = await imageService.processAndUploadImages({
          files,
          itemType: 'lost',
          itemId: itemRow.id,
          userId: user.id,
          isDemo: false,
        });
      } catch (uploadErr) {
        await supabaseAdmin.from('lost_items').delete().eq('id', itemRow.id);
        throw uploadErr;
      }
    }

    if (auditService) {
      await auditService.logEvent({
        actorId: user.id,
        actorRole: user.role,
        action: 'lost_item.created',
        resourceType: 'lost_items',
        resourceId: itemRow.id,
        ipAddress: reqMeta.ipAddress,
        userAgent: reqMeta.userAgent,
        metadata: { category: itemRow.category, imageCount: imageRows.length },
      });
    }

    let finalRow = itemRow;
    if (geminiService) {
      try {
        const aiRes = await geminiService.analyzeAndPersistItem({
          itemType: 'lost',
          itemId: itemRow.id,
          imageBuffersOverride: files.slice(0, 2).map((f) => ({
            buffer: f.buffer,
            mimeType: f.mimetype,
          })),
        });
        if (aiRes?.updatedRow) finalRow = aiRes.updatedRow;
      } catch (aiErr) {
        logger.warn('Automatic AI analysis failed on lost item creation', {
          itemId: itemRow.id,
          error: aiErr instanceof Error ? aiErr.message : String(aiErr),
        });
      }
    }

    const images = await mapImagesWithSignedUrls(imageRows, true);
    if (agentService) {
      agentService.enqueueReportProcessing({ itemType: 'lost', itemId: itemRow.id }).catch((err) => {
        logger.warn('Background Recovery Agent failed for lost item', {
          itemId: itemRow.id,
          error: err instanceof Error ? err.message : String(err),
        });
      });
    }
    return toAuthorizedItemDto(finalRow, 'lost', images, true);
  }

  async function createFoundItem(user, payload, files = [], reqMeta = {}) {
    ensureConfigured();

    const encryptedSecret = payload.privateOwnershipDetails
      ? encryptSecret(payload.privateOwnershipDetails)
      : null;

    const { data: itemRow, error } = await supabaseAdmin
      .from('found_items')
      .insert({
        user_id: user.id,
        title: payload.title,
        category: payload.category,
        public_description: payload.publicDescription,
        distinctive_characteristics: payload.distinctiveCharacteristics || null,
        private_ownership_details: payload.privateOwnershipDetails || null,
        private_ownership_encrypted: encryptedSecret,
        found_at: new Date(payload.foundAt).toISOString(),
        approximate_lat: payload.approximateLat,
        approximate_lng: payload.approximateLng,
        location_label: payload.locationLabel,
        possession_status: payload.possessionStatus,
        possession_notes: payload.possessionNotes || null,
        contact_preference: payload.contactPreference,
        privacy_pledge_accepted: true,
        status: 'report_submitted',
        moderation_status: 'active',
        is_demo: false,
      })
      .select('*')
      .single();

    if (error) {
      throw new AppError(`Failed to create found item report: ${error.message}`, 500, 'DB_ERROR');
    }

    let imageRows = [];
    if (files.length > 0 && imageService) {
      try {
        imageRows = await imageService.processAndUploadImages({
          files,
          itemType: 'found',
          itemId: itemRow.id,
          userId: user.id,
          isDemo: false,
        });
      } catch (uploadErr) {
        await supabaseAdmin.from('found_items').delete().eq('id', itemRow.id);
        throw uploadErr;
      }
    }

    if (auditService) {
      await auditService.logEvent({
        actorId: user.id,
        actorRole: user.role,
        action: 'found_item.created',
        resourceType: 'found_items',
        resourceId: itemRow.id,
        ipAddress: reqMeta.ipAddress,
        userAgent: reqMeta.userAgent,
        metadata: { category: itemRow.category, imageCount: imageRows.length },
      });
    }

    let finalRow = itemRow;
    if (geminiService) {
      try {
        const aiRes = await geminiService.analyzeAndPersistItem({
          itemType: 'found',
          itemId: itemRow.id,
          imageBuffersOverride: files.slice(0, 2).map((f) => ({
            buffer: f.buffer,
            mimeType: f.mimetype,
          })),
        });
        if (aiRes?.updatedRow) finalRow = aiRes.updatedRow;
      } catch (aiErr) {
        logger.warn('Automatic AI analysis failed on found item creation', {
          itemId: itemRow.id,
          error: aiErr instanceof Error ? aiErr.message : String(aiErr),
        });
      }
    }

    const images = await mapImagesWithSignedUrls(imageRows, true);
    if (agentService) {
      agentService.enqueueReportProcessing({ itemType: 'found', itemId: itemRow.id }).catch((err) => {
        logger.warn('Background Recovery Agent failed for found item', {
          itemId: itemRow.id,
          error: err instanceof Error ? err.message : String(err),
        });
      });
    }
    return toAuthorizedItemDto(finalRow, 'found', images, true);
  }

  async function listMyItems(userId, itemType) {
    ensureConfigured();

    const table = itemType === 'lost' ? 'lost_items' : 'found_items';
    const fkCol = itemType === 'lost' ? 'lost_item_id' : 'found_item_id';

    const { data: rows, error } = await supabaseAdmin
      .from(table)
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (error) {
      throw new AppError(`Failed to load your ${itemType} items: ${error.message}`, 500, 'DB_ERROR');
    }

    if (!rows || rows.length === 0) return [];

    const itemIds = rows.map((r) => r.id);
    const { data: allImages } = await supabaseAdmin
      .from('item_images')
      .select('*')
      .in(fkCol, itemIds);

    return Promise.all(
      rows.map(async (row) => {
        const rowImgs = (allImages || []).filter((img) => img[fkCol] === row.id);
        const mappedImgs = await mapImagesWithSignedUrls(rowImgs, true);
        return toAuthorizedItemDto(row, itemType, mappedImgs, true);
      })
    );
  }

  async function getAuthorizedItemDetail(user, itemType, itemId) {
    ensureConfigured();

    const table = itemType === 'lost' ? 'lost_items' : 'found_items';
    const fkCol = itemType === 'lost' ? 'lost_item_id' : 'found_item_id';

    const { data: row, error } = await supabaseAdmin
      .from(table)
      .select('*')
      .eq('id', itemId)
      .maybeSingle();

    if (error) {
      throw new AppError(`Failed to fetch ${itemType} item: ${error.message}`, 500, 'DB_ERROR');
    }
    if (!row) {
      throw new AppError('Item report not found', 404, 'ITEM_NOT_FOUND');
    }

    const isOwner = row.user_id === user.id;
    const isAdmin = user.role === 'admin';
    const isVerifiedMatch = !isOwner && !isAdmin
      ? await hasVerifiedMatchAccess(user.id, itemType, itemId)
      : false;

    if (!isOwner && !isAdmin && !isVerifiedMatch) {
      throw new AppError(
        'You can only view full report details for your own reports or approved matches.',
        403,
        'FORBIDDEN'
      );
    }

    const { data: imageRows } = await supabaseAdmin
      .from('item_images')
      .select('*')
      .eq(fkCol, itemId);

    const images = await mapImagesWithSignedUrls(imageRows || [], isOwner || isAdmin || isVerifiedMatch);
    return {
      item: toAuthorizedItemDto(row, itemType, images, isOwner || isAdmin),
      accessLevel: isOwner ? 'owner' : isAdmin ? 'admin' : 'verified_match',
    };
  }

  async function getPublicSafeItemSummary(itemType, itemId) {
    ensureConfigured();

    const table = itemType === 'lost' ? 'lost_items' : 'found_items';
    const fkCol = itemType === 'lost' ? 'lost_item_id' : 'found_item_id';

    const { data: row, error } = await supabaseAdmin
      .from(table)
      .select(
        'id, title, category, public_description, ai_public_summary, ai_public_attributes, approximate_lat, approximate_lng, location_label, status, moderation_status, is_demo, created_at, updated_at' +
          (itemType === 'lost'
            ? ', identifiable_characteristics, uncertainty_radius_m, lost_at'
            : ', distinctive_characteristics, possession_status, found_at')
      )
      .eq('id', itemId)
      .eq('moderation_status', 'active')
      .maybeSingle();

    if (error) {
      throw new AppError(`Failed to load public item view: ${error.message}`, 500, 'DB_ERROR');
    }
    if (!row) {
      throw new AppError('Item not found or unavailable', 404, 'ITEM_NOT_FOUND');
    }

    const { data: imageRows } = await supabaseAdmin
      .from('item_images')
      .select('*')
      .eq(fkCol, itemId);

    const images = await mapImagesWithSignedUrls(imageRows || [], false);

    return {
      item: {
        ...toPublicSummaryDto(
          row,
          itemType,
          images.find((i) => i.isPrimary)?.thumbnailUrl || images[0]?.thumbnailUrl || null
        ),
        images: images.map((img) => ({
          id: img.id,
          displayOrder: img.displayOrder,
          isPrimary: img.isPrimary,
          exifStripped: img.exifStripped,
          isDemo: img.isDemo,
          thumbnailUrl: img.thumbnailUrl,
        })),
      },
      accessLevel: 'public_summary',
    };
  }

  async function getPublicBrowseItems(query) {
    ensureConfigured();

    const fetchTable = async (table, type) => {
      let req = supabaseAdmin
        .from(table)
        .select(
          'id, title, category, public_description, ai_public_summary, ai_public_attributes, approximate_lat, approximate_lng, location_label, status, moderation_status, is_demo, created_at, updated_at' +
            (type === 'lost'
              ? ', identifiable_characteristics, uncertainty_radius_m, lost_at'
              : ', distinctive_characteristics, possession_status, found_at')
        )
        .eq('moderation_status', 'active');

      if (query.category !== 'all') req = req.eq('category', query.category);
      if (query.status !== 'all') req = req.eq('status', query.status);
      if (query.dataset === 'demo') req = req.eq('is_demo', true);
      if (query.dataset === 'real') req = req.eq('is_demo', false);

      const { data, error } = await req.order('created_at', { ascending: false }).limit(200);
      if (error) {
        throw new AppError(`Browse query failed: ${error.message}`, 500, 'DB_ERROR');
      }
      return (data || []).map((row) => ({ row, type }));
    };

    const collections = [];
    if (query.type === 'all' || query.type === 'lost') {
      collections.push(...(await fetchTable('lost_items', 'lost')));
    }
    if (query.type === 'all' || query.type === 'found') {
      collections.push(...(await fetchTable('found_items', 'found')));
    }

    let filtered = collections;

    if (query.q) {
      const needle = query.q.toLowerCase();
      filtered = filtered.filter(({ row }) => {
        const haystack = [
          row.title,
          row.category,
          row.public_description,
          row.ai_public_summary,
          row.location_label,
          row.identifiable_characteristics,
          row.distinctive_characteristics,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        return haystack.includes(needle);
      });
    }

    if (query.lat !== undefined && query.lng !== undefined && query.radiusKm !== undefined) {
      const maxMeters = query.radiusKm * 1000;
      filtered = filtered.filter(({ row }) => {
        const dist = haversineDistanceMeters(
          query.lat,
          query.lng,
          row.approximate_lat,
          row.approximate_lng
        );
        return dist <= maxMeters;
      });
    }

    filtered.sort(
      (a, b) => new Date(b.row.created_at).getTime() - new Date(a.row.created_at).getTime()
    );

    const total = filtered.length;
    const start = (query.page - 1) * query.limit;
    const paged = filtered.slice(start, start + query.limit);

    const lostIds = paged.filter((x) => x.type === 'lost').map((x) => x.row.id);
    const foundIds = paged.filter((x) => x.type === 'found').map((x) => x.row.id);

    let lostImgs = [];
    let foundImgs = [];

    if (lostIds.length > 0) {
      const { data } = await supabaseAdmin
        .from('item_images')
        .select('*')
        .in('lost_item_id', lostIds);
      lostImgs = data || [];
    }
    if (foundIds.length > 0) {
      const { data } = await supabaseAdmin
        .from('item_images')
        .select('*')
        .in('found_item_id', foundIds);
      foundImgs = data || [];
    }

    const items = await Promise.all(
      paged.map(async ({ row, type }) => {
        const imgs =
          type === 'lost'
            ? lostImgs.filter((i) => i.lost_item_id === row.id)
            : foundImgs.filter((i) => i.found_item_id === row.id);
        const primary = imgs.find((i) => i.is_primary) || imgs[0] || null;
        const thumbUrl =
          primary && imageService
            ? await imageService.getSignedUrlForRecord(primary, 'thumbnail')
            : null;
        return toPublicSummaryDto(row, type, thumbUrl);
      })
    );

    return {
      items,
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
    };
  }

  async function updateItem(user, itemType, itemId, updates, reqMeta = {}) {
    ensureConfigured();

    const table = itemType === 'lost' ? 'lost_items' : 'found_items';
    const fkCol = itemType === 'lost' ? 'lost_item_id' : 'found_item_id';

    const { data: existing, error: fetchErr } = await supabaseAdmin
      .from(table)
      .select('*')
      .eq('id', itemId)
      .maybeSingle();

    if (fetchErr) {
      throw new AppError(`Failed to load item: ${fetchErr.message}`, 500, 'DB_ERROR');
    }
    if (!existing) {
      throw new AppError('Item report not found', 404, 'ITEM_NOT_FOUND');
    }

    if (existing.user_id !== user.id && user.role !== 'admin') {
      throw new AppError('Only the report owner or an admin can edit this report', 403, 'FORBIDDEN');
    }

    const dbPatch = {};
    if (updates.title !== undefined) dbPatch.title = updates.title;
    if (updates.category !== undefined) dbPatch.category = updates.category;
    if (updates.publicDescription !== undefined) dbPatch.public_description = updates.publicDescription;
    if (updates.approximateLat !== undefined) dbPatch.approximate_lat = updates.approximateLat;
    if (updates.approximateLng !== undefined) dbPatch.approximate_lng = updates.approximateLng;
    if (updates.locationLabel !== undefined) dbPatch.location_label = updates.locationLabel;
    if (updates.contactPreference !== undefined) dbPatch.contact_preference = updates.contactPreference;

    if (updates.privateOwnershipDetails !== undefined) {
      dbPatch.private_ownership_details = updates.privateOwnershipDetails;
      dbPatch.private_ownership_encrypted = updates.privateOwnershipDetails
        ? encryptSecret(updates.privateOwnershipDetails)
        : null;
    }

    if (itemType === 'lost') {
      if (updates.identifiableCharacteristics !== undefined) {
        dbPatch.identifiable_characteristics = updates.identifiableCharacteristics || null;
      }
      if (updates.lostAt !== undefined) dbPatch.lost_at = new Date(updates.lostAt).toISOString();
      if (updates.uncertaintyRadiusM !== undefined) {
        dbPatch.uncertainty_radius_m = updates.uncertaintyRadiusM;
      }
    } else {
      if (updates.distinctiveCharacteristics !== undefined) {
        dbPatch.distinctive_characteristics = updates.distinctiveCharacteristics || null;
      }
      if (updates.foundAt !== undefined) dbPatch.found_at = new Date(updates.foundAt).toISOString();
      if (updates.possessionStatus !== undefined) dbPatch.possession_status = updates.possessionStatus;
      if (updates.possessionNotes !== undefined) dbPatch.possession_notes = updates.possessionNotes || null;
    }

    const { data: updatedRow, error: updateErr } = await supabaseAdmin
      .from(table)
      .update(dbPatch)
      .eq('id', itemId)
      .select('*')
      .single();

    if (updateErr) {
      throw new AppError(`Failed to update item: ${updateErr.message}`, 500, 'DB_ERROR');
    }

    if (auditService) {
      await auditService.logEvent({
        actorId: user.id,
        actorRole: user.role,
        action: `${itemType}_item.updated`,
        resourceType: table,
        resourceId: itemId,
        ipAddress: reqMeta.ipAddress,
        userAgent: reqMeta.userAgent,
        metadata: { updatedFields: Object.keys(dbPatch) },
      });
    }

    const { data: imageRows } = await supabaseAdmin
      .from('item_images')
      .select('*')
      .eq(fkCol, itemId);
    const images = await mapImagesWithSignedUrls(imageRows || [], true);

    return toAuthorizedItemDto(updatedRow, itemType, images, true);
  }

  async function closeItem(user, itemType, itemId, reqMeta = {}) {
    ensureConfigured();
    const table = itemType === 'lost' ? 'lost_items' : 'found_items';

    const { data: existing, error: fetchErr } = await supabaseAdmin
      .from(table)
      .select('id, user_id, status')
      .eq('id', itemId)
      .maybeSingle();

    if (fetchErr) {
      throw new AppError(`Failed to load item: ${fetchErr.message}`, 500, 'DB_ERROR');
    }
    if (!existing) {
      throw new AppError('Item report not found', 404, 'ITEM_NOT_FOUND');
    }

    if (existing.user_id !== user.id && user.role !== 'admin') {
      throw new AppError('Only the report owner or an admin can close this report', 403, 'FORBIDDEN');
    }

    const { data: updated, error: updateErr } = await supabaseAdmin
      .from(table)
      .update({ status: 'closed' })
      .eq('id', itemId)
      .select('id, status, updated_at')
      .single();

    if (updateErr) {
      throw new AppError(`Failed to close item report: ${updateErr.message}`, 500, 'DB_ERROR');
    }

    if (auditService) {
      await auditService.logEvent({
        actorId: user.id,
        actorRole: user.role,
        action: `${itemType}_item.closed`,
        resourceType: table,
        resourceId: itemId,
        ipAddress: reqMeta.ipAddress,
        userAgent: reqMeta.userAgent,
      });
    }

    return updated;
  }

  async function getSignedImageUrl(user, itemType, itemId, imageId, variant = 'thumbnail') {
    ensureConfigured();
    const fkCol = itemType === 'lost' ? 'lost_item_id' : 'found_item_id';
    const table = itemType === 'lost' ? 'lost_items' : 'found_items';

    const { data: parent } = await supabaseAdmin
      .from(table)
      .select('id, user_id, moderation_status')
      .eq('id', itemId)
      .maybeSingle();

    if (!parent) {
      throw new AppError('Item not found', 404, 'ITEM_NOT_FOUND');
    }

    const isOwner = user && parent.user_id === user.id;
    const isAdmin = user && user.role === 'admin';
    const isVerifiedMatch =
      user && !isOwner && !isAdmin ? await hasVerifiedMatchAccess(user.id, itemType, itemId) : false;

    if (variant === 'original' && !isOwner && !isAdmin && !isVerifiedMatch) {
      throw new AppError('Unauthorized to access full-resolution image', 403, 'FORBIDDEN');
    }

    if (parent.moderation_status !== 'active' && !isOwner && !isAdmin) {
      throw new AppError('Image unavailable', 403, 'FORBIDDEN');
    }

    const { data: img } = await supabaseAdmin
      .from('item_images')
      .select('*')
      .eq('id', imageId)
      .eq(fkCol, itemId)
      .maybeSingle();

    if (!img) {
      throw new AppError('Image not found', 404, 'IMAGE_NOT_FOUND');
    }

    const signedUrl = imageService
      ? await imageService.getSignedUrlForRecord(img, variant)
      : null;

    if (!signedUrl) {
      throw new AppError('Unable to generate signed image URL', 500, 'SIGNED_URL_ERROR');
    }

    return { signedUrl, variant, expiresInSeconds: 3600 };
  }

  return {
    createLostItem,
    createFoundItem,
    listMyItems,
    getAuthorizedItemDetail,
    getPublicSafeItemSummary,
    getPublicBrowseItems,
    updateItem,
    closeItem,
    getSignedImageUrl,
  };
}
