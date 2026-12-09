import sharp from 'sharp';
import { env } from '../config/env.js';
import { getSupabaseClients } from '../config/supabase.js';
import {
  GEMINI_SCHEMAS,
  callGeminiStructured,
  createGeminiClient,
} from '../config/gemini.js';
import { buildMatchComparisonPrompt } from '../config/geminiPrompts.js';
import { matchComparisonResponseSchema } from '../validators/ai.validators.js';
import { haversineDistanceMeters } from '../utils/geo.js';
import { AppError, logger } from '../utils/logger.js';

const INVESTIGATIVE_DISCLAIMER =
  'AI matching is an investigative aid, not proof of ownership.';

const COMPATIBLE_GROUPS = {
  wallet: ['wallet', 'bag', 'other'],
  bag: ['bag', 'wallet', 'other'],
  phone: ['phone', 'earphones', 'other'],
  earphones: ['earphones', 'phone', 'other'],
  laptop: ['laptop', 'bag', 'other'],
  keys: ['keys', 'other'],
  id_card: ['id_card', 'wallet', 'other'],
  water_bottle: ['water_bottle', 'other'],
  book: ['book', 'other'],
  umbrella: ['umbrella', 'other'],
  watch: ['watch', 'other'],
  glasses: ['glasses', 'other'],
  other: [
    'wallet', 'phone', 'keys', 'bag', 'id_card', 'earphones',
    'water_bottle', 'book', 'laptop', 'umbrella', 'watch', 'glasses', 'other',
  ],
};

export function areCategoriesCompatible(catA, catB) {
  if (catA === catB) return true;
  const group = COMPATIBLE_GROUPS[catA] || ['other'];
  return group.includes(catB);
}

export function classifyMatchScore(score) {
  if (score >= 90) return 'very_high';
  if (score >= 75) return 'high';
  if (score >= 50) return 'possible';
  return 'low';
}

function tokenize(text) {
  const stop = new Set([
    'the', 'and', 'with', 'near', 'from', 'that', 'this', 'have', 'been',
    'lost', 'found', 'item', 'inside', 'outside', 'around', 'for', 'was',
  ]);
  return new Set(
    String(text || '')
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 2 && !stop.has(w))
  );
}

function jaccardPercent(setA, setB) {
  if (setA.size === 0 && setB.size === 0) return 50;
  if (setA.size === 0 || setB.size === 0) return 0;
  let intersection = 0;
  for (const val of setA) {
    if (setB.has(val)) intersection += 1;
  }
  const union = setA.size + setB.size - intersection;
  return Math.round((intersection / union) * 100);
}

export async function computePerceptualImageSimilarity(bufA, bufB) {
  if (!bufA || !bufB) return null;
  try {
    const [vecA, vecB] = await Promise.all([
      sharp(bufA).resize(8, 8, { fit: 'fill' }).grayscale().raw().toBuffer(),
      sharp(bufB).resize(8, 8, { fit: 'fill' }).grayscale().raw().toBuffer(),
    ]);
    let dot = 0;
    let magA = 0;
    let magB = 0;
    for (let i = 0; i < vecA.length; i += 1) {
      dot += vecA[i] * vecB[i];
      magA += vecA[i] * vecA[i];
      magB += vecB[i] * vecB[i];
    }
    if (magA === 0 || magB === 0) return 50;
    const cosine = dot / (Math.sqrt(magA) * Math.sqrt(magB));
    return Math.round(Math.max(0, Math.min(100, cosine * 100)));
  } catch {
    return null;
  }
}

export function computeWeightedScore({
  imageSimilarity,
  descriptionSimilarity,
  attributeSimilarity,
  locationScore,
  timeScore,
}) {
  const total =
    0.35 * imageSimilarity +
    0.25 * descriptionSimilarity +
    0.15 * attributeSimilarity +
    0.15 * locationScore +
    0.10 * timeScore;
  return Number(Math.max(0, Math.min(100, total)).toFixed(2));
}

export function createMatchingService(deps = {}) {
  const supabaseAdmin = deps.supabaseAdmin ?? getSupabaseClients().supabaseAdmin;
  const imageService = deps.imageService;
  const geminiClient = deps.geminiClient !== undefined ? deps.geminiClient : createGeminiClient();

  function ensureConfigured() {
    if (!supabaseAdmin) {
      throw new AppError('Supabase is not configured', 503, 'SUPABASE_NOT_CONFIGURED');
    }
  }

  async function downloadPrimaryImageBuffer(itemType, itemId) {
    if (!supabaseAdmin) return null;
    const fkCol = itemType === 'lost' ? 'lost_item_id' : 'found_item_id';
    const { data: imgs } = await supabaseAdmin
      .from('item_images')
      .select('*')
      .eq(fkCol, itemId)
      .order('display_order', { ascending: true })
      .limit(1);

    const img = imgs?.[0];
    if (!img || !img.storage_path || img.storage_path.startsWith('demo://')) return null;

    const { data: blob, error } = await supabaseAdmin.storage
      .from(img.storage_bucket || 'item-images')
      .download(img.storage_path);
    if (error || !blob) return null;
    const arr = await blob.arrayBuffer();
    return { buffer: Buffer.from(arr), mimeType: img.mime_type || 'image/jpeg' };
  }

  function computeDeterministicSignals(lostItem, foundItem, distanceMeters, hoursApart, maxRadiusMeters) {
    // Location score: exponential decay scaled by uncertainty radius & max radius
    const refRadius = Math.max(lostItem.uncertainty_radius_m || 250, 500);
    const locationScore =
      distanceMeters <= maxRadiusMeters
        ? Math.round(Math.max(0, Math.min(100, 100 * Math.exp(-distanceMeters / (refRadius * 3)))))
        : 0;

    // Time score: closer in time => higher score
    const timeScore = Math.round(
      Math.max(0, Math.min(100, 100 * Math.exp(-Math.max(0, hoursApart) / 72)))
    );

    // Description semantic proxy (token Jaccard + title bonus)
    const lostTokens = tokenize(
      `${lostItem.title} ${lostItem.public_description} ${lostItem.ai_public_summary || ''}`
    );
    const foundTokens = tokenize(
      `${foundItem.title} ${foundItem.public_description} ${foundItem.ai_public_summary || ''}`
    );
    const descOverlap = jaccardPercent(lostTokens, foundTokens);
    const descriptionSimilarity = Math.min(100, Math.round(descOverlap * 1.35 + (lostItem.category === foundItem.category ? 15 : 0)));

    // Attribute overlap
    const lostAttrs = lostItem.ai_public_attributes || {};
    const foundAttrs = foundItem.ai_public_attributes || {};
    const lostColors = new Set((lostAttrs.colors || []).map((c) => String(c).toLowerCase()));
    const foundColors = new Set((foundAttrs.colors || []).map((c) => String(c).toLowerCase()));
    const colorOverlap = jaccardPercent(lostColors, foundColors);

    const lostKw = new Set((lostAttrs.extracted_keywords || []).map((k) => String(k).toLowerCase()));
    const foundKw = new Set((foundAttrs.extracted_keywords || []).map((k) => String(k).toLowerCase()));
    const kwOverlap = jaccardPercent(lostKw, foundKw);

    const categoryPts = lostItem.category === foundItem.category ? 100 : 45;
    const brandPts =
      lostAttrs.brand && foundAttrs.brand
        ? String(lostAttrs.brand).toLowerCase() === String(foundAttrs.brand).toLowerCase()
          ? 100
          : 20
        : 60;

    const attributeSimilarity = Math.round(
      0.35 * categoryPts + 0.30 * colorOverlap + 0.20 * kwOverlap + 0.15 * brandPts
    );

    return {
      locationScore,
      timeScore,
      descriptionSimilarity,
      attributeSimilarity,
      lostColors,
      foundColors,
      lostAttrs,
      foundAttrs,
    };
  }

  async function evaluatePair(lostItem, foundItem, maxRadiusMeters) {
    const lostTime = new Date(lostItem.lost_at).getTime();
    const foundTime = new Date(foundItem.found_at).getTime();

    // Hard filter 1: Found item cannot have been found before lost item was lost
    if (foundTime < lostTime) {
      return { passedHardFilters: false, reason: 'found_before_lost' };
    }

    // Hard filter 2: Broad category compatibility
    if (!areCategoriesCompatible(lostItem.category, foundItem.category)) {
      return { passedHardFilters: false, reason: 'incompatible_category' };
    }

    // Hard filter 3: Geographic radius
    const distanceMeters = haversineDistanceMeters(
      lostItem.approximate_lat,
      lostItem.approximate_lng,
      foundItem.approximate_lat,
      foundItem.approximate_lng
    );
    if (distanceMeters > maxRadiusMeters) {
      return { passedHardFilters: false, reason: 'outside_max_radius' };
    }

    const hoursApart = (foundTime - lostTime) / (1000 * 60 * 60);
    const det = computeDeterministicSignals(
      lostItem,
      foundItem,
      distanceMeters,
      hoursApart,
      maxRadiusMeters
    );

    const [lostImg, foundImg] = await Promise.all([
      downloadPrimaryImageBuffer('lost', lostItem.id),
      downloadPrimaryImageBuffer('found', foundItem.id),
    ]);

    const perceptualSim = await computePerceptualImageSimilarity(
      lostImg?.buffer,
      foundImg?.buffer
    );

    let imageSimilarity =
      perceptualSim !== null
        ? Math.round(0.6 * perceptualSim + 0.4 * det.attributeSimilarity)
        : Math.round(0.75 * det.attributeSimilarity + 0.25 * det.descriptionSimilarity);

    let descriptionSimilarity = det.descriptionSimilarity;
    let attributeSimilarity = det.attributeSimilarity;
    let matchingCharacteristics = [];
    let differencesAndUncertainty = [];
    let aiExplanation = '';

    if (lostItem.category === foundItem.category) {
      matchingCharacteristics.push(`Same item category (${lostItem.category.replace('_', ' ')})`);
    }
    const sharedColors = [...det.lostColors].filter((c) => det.foundColors.has(c) && c !== 'unspecified');
    if (sharedColors.length > 0) {
      matchingCharacteristics.push(`Shared color(s): ${sharedColors.join(', ')}`);
    }
    if (distanceMeters <= 1000) {
      matchingCharacteristics.push(`Found within ${distanceMeters}m of lost pin`);
    }
    if (!lostImg || !foundImg) {
      differencesAndUncertainty.push(
        'One or both reports do not have a reference photo; visual confidence is inferred from attributes.'
      );
    }

    if (geminiClient) {
      try {
        const prompt = buildMatchComparisonPrompt({
          lostItem,
          foundItem,
          distanceMeters,
          hoursApart: Number(hoursApart.toFixed(1)),
        });
        const images = [lostImg, foundImg].filter(Boolean);
        const aiComparison = await callGeminiStructured({
          client: geminiClient,
          model: env.GEMINI_MODEL,
          prompt,
          images,
          responseSchema: GEMINI_SCHEMAS.matchComparison,
          zodValidator: matchComparisonResponseSchema,
        });

        imageSimilarity = Math.round(
          perceptualSim !== null
            ? 0.65 * aiComparison.visual_similarity_estimate + 0.35 * perceptualSim
            : aiComparison.visual_similarity_estimate
        );
        descriptionSimilarity = Math.round(
          0.65 * aiComparison.description_semantic_similarity + 0.35 * det.descriptionSimilarity
        );
        attributeSimilarity = Math.round(
          0.6 * aiComparison.attribute_similarity + 0.4 * det.attributeSimilarity
        );
        matchingCharacteristics = aiComparison.matching_characteristics;
        differencesAndUncertainty = aiComparison.differences_and_uncertainty;
        aiExplanation = aiComparison.explanation;
      } catch (err) {
        logger.warn('Gemini match comparison fallback to deterministic explanation', {
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }

    if (!aiExplanation) {
      aiExplanation = `Hybrid rule-based comparison evaluated category (${lostItem.category}), ${distanceMeters}m geographic proximity, and ${hoursApart.toFixed(
        1
      )}h timeline alignment. Private ownership details remain hidden pending verification.`;
    }

    const confidenceScore = computeWeightedScore({
      imageSimilarity,
      descriptionSimilarity,
      attributeSimilarity,
      locationScore: det.locationScore,
      timeScore: det.timeScore,
    });

    return {
      passedHardFilters: true,
      confidenceScore,
      imageSimilarity: Number(imageSimilarity.toFixed(2)),
      descriptionSimilarity: Number(descriptionSimilarity.toFixed(2)),
      attributeSimilarity: Number(attributeSimilarity.toFixed(2)),
      locationScore: Number(det.locationScore.toFixed(2)),
      timeScore: Number(det.timeScore.toFixed(2)),
      distanceMeters,
      classification: classifyMatchScore(confidenceScore),
      matchingCharacteristics,
      differencesAndUncertainty,
      aiExplanation,
    };
  }

  async function runMatchingForItem({
    itemType,
    itemId,
    actorUser = null,
    maxRadiusKm = env.DEFAULT_MATCH_RADIUS_KM,
    minScore = 50,
  }) {
    ensureConfigured();

    const sourceTable = itemType === 'lost' ? 'lost_items' : 'found_items';
    const targetTable = itemType === 'lost' ? 'found_items' : 'lost_items';

    const { data: sourceItem, error: srcErr } = await supabaseAdmin
      .from(sourceTable)
      .select('*')
      .eq('id', itemId)
      .maybeSingle();

    if (srcErr) throw new AppError(`Database error: ${srcErr.message}`, 500, 'DB_ERROR');
    if (!sourceItem) throw new AppError('Item report not found', 404, 'ITEM_NOT_FOUND');

    if (actorUser && sourceItem.user_id !== actorUser.id && actorUser.role !== 'admin') {
      throw new AppError('Only the report owner or an admin can run matching', 403, 'FORBIDDEN');
    }

    const { data: candidates, error: candErr } = await supabaseAdmin
      .from(targetTable)
      .select('*')
      .eq('moderation_status', 'active');

    if (candErr) throw new AppError(`Candidate retrieval failed: ${candErr.message}`, 500, 'DB_ERROR');

    const activeCandidates = (candidates || []).filter(
      (c) =>
        c.user_id !== sourceItem.user_id &&
        !['closed', 'successfully_recovered'].includes(c.status)
    );

    const maxRadiusMeters = Math.max(
      maxRadiusKm * 1000,
      itemType === 'lost' ? sourceItem.uncertainty_radius_m || 250 : 500
    );

    const createdMatches = [];
    let evaluatedCount = 0;

    for (const candidate of activeCandidates) {
      const lostItem = itemType === 'lost' ? sourceItem : candidate;
      const foundItem = itemType === 'lost' ? candidate : sourceItem;

      const evalResult = await evaluatePair(lostItem, foundItem, maxRadiusMeters);
      if (!evalResult.passedHardFilters) continue;

      evaluatedCount += 1;
      if (evalResult.confidenceScore < minScore) continue;

      const matchPayload = {
        lost_item_id: lostItem.id,
        found_item_id: foundItem.id,
        confidence_score: evalResult.confidenceScore,
        image_similarity: evalResult.imageSimilarity,
        description_similarity: evalResult.descriptionSimilarity,
        attribute_similarity: evalResult.attributeSimilarity,
        location_score: evalResult.locationScore,
        time_score: evalResult.timeScore,
        distance_meters: evalResult.distanceMeters,
        classification: evalResult.classification,
        matching_characteristics: evalResult.matchingCharacteristics,
        differences_and_uncertainty: evalResult.differencesAndUncertainty,
        ai_explanation: evalResult.aiExplanation,
        investigative_disclaimer: INVESTIGATIVE_DISCLAIMER,
        is_demo: Boolean(lostItem.is_demo || foundItem.is_demo),
      };

      const { data: upserted, error: upsertErr } = await supabaseAdmin
        .from('matches')
        .upsert(matchPayload, { onConflict: 'lost_item_id,found_item_id' })
        .select('*')
        .single();

      if (upsertErr) {
        logger.warn('Failed to upsert match record', { error: upsertErr.message });
        continue;
      }

      createdMatches.push(upserted);

      // Advance item statuses to potential_match_found when still searching
      for (const [tbl, row] of [
        ['lost_items', lostItem],
        ['found_items', foundItem],
      ]) {
        if (['report_submitted', 'searching_for_matches'].includes(row.status)) {
          await supabaseAdmin
            .from(tbl)
            .update({ status: 'potential_match_found' })
            .eq('id', row.id);
        }
      }
    }

    try {
      await supabaseAdmin.from('agent_logs').insert({
        stage: 'matching',
        agent_name: 'Matching Agent',
        item_type: itemType,
        lost_item_id: itemType === 'lost' ? itemId : null,
        found_item_id: itemType === 'found' ? itemId : null,
        message: `Matching Agent evaluated ${evaluatedCount} compatible candidate(s) and recorded ${createdMatches.length} potential match(es).`,
        status: 'success',
        metadata: {
          evaluatedCount,
          matchesRecorded: createdMatches.length,
          topScore: createdMatches[0]?.confidence_score || null,
        },
      });
    } catch {
      // Non-fatal log failure
    }

    return {
      evaluatedCount,
      matches: createdMatches,
    };
  }

  async function enrichMatches(matchRows) {
    if (!matchRows || matchRows.length === 0) return [];

    const lostIds = [...new Set(matchRows.map((m) => m.lost_item_id))];
    const foundIds = [...new Set(matchRows.map((m) => m.found_item_id))];

    const [{ data: lostRows }, { data: foundRows }, { data: lostImgs }, { data: foundImgs }] =
      await Promise.all([
        supabaseAdmin.from('lost_items').select('*').in('id', lostIds),
        supabaseAdmin.from('found_items').select('*').in('id', foundIds),
        supabaseAdmin.from('item_images').select('*').in('lost_item_id', lostIds),
        supabaseAdmin.from('item_images').select('*').in('found_item_id', foundIds),
      ]);

    const lostMap = new Map((lostRows || []).map((r) => [r.id, r]));
    const foundMap = new Map((foundRows || []).map((r) => [r.id, r]));

    return Promise.all(
      matchRows.map(async (m) => {
        const lost = lostMap.get(m.lost_item_id);
        const found = foundMap.get(m.found_item_id);

        const lImg = (lostImgs || []).find((i) => i.lost_item_id === m.lost_item_id && i.is_primary) ||
          (lostImgs || []).find((i) => i.lost_item_id === m.lost_item_id);
        const fImg = (foundImgs || []).find((i) => i.found_item_id === m.found_item_id && i.is_primary) ||
          (foundImgs || []).find((i) => i.found_item_id === m.found_item_id);

        const [lostThumb, foundThumb] = await Promise.all([
          lImg && imageService ? imageService.getSignedUrlForRecord(lImg, 'thumbnail') : null,
          fImg && imageService ? imageService.getSignedUrlForRecord(fImg, 'thumbnail') : null,
        ]);

        const toSafeSummary = (row, type, thumb) =>
          row
            ? {
                id: row.id,
                userId: row.user_id,
                itemType: type,
                title: row.title,
                category: row.category,
                publicDescription: row.public_description,
                aiPublicSummary: row.ai_public_summary || null,
                locationLabel: row.location_label,
                eventAt: type === 'lost' ? row.lost_at : row.found_at,
                status: row.status,
                isDemo: Boolean(row.is_demo),
                primaryThumbnailUrl: thumb,
              }
            : null;

        return {
          id: m.id,
          lostItemId: m.lost_item_id,
          foundItemId: m.found_item_id,
          confidenceScore: Number(m.confidence_score),
          imageSimilarity: Number(m.image_similarity),
          descriptionSimilarity: Number(m.description_similarity),
          attributeSimilarity: Number(m.attribute_similarity),
          locationScore: Number(m.location_score),
          timeScore: Number(m.time_score),
          distanceMeters: m.distance_meters,
          classification: m.classification,
          matchingCharacteristics: m.matching_characteristics || [],
          differencesAndUncertainty: m.differences_and_uncertainty || [],
          aiExplanation: m.ai_explanation,
          investigativeDisclaimer: m.investigative_disclaimer || INVESTIGATIVE_DISCLAIMER,
          status: m.status,
          isDemo: Boolean(m.is_demo),
          createdAt: m.created_at,
          updatedAt: m.updated_at,
          lostItem: toSafeSummary(lost, 'lost', lostThumb),
          foundItem: toSafeSummary(found, 'found', foundThumb),
        };
      })
    );
  }

  async function listMatchesForUser(user, query) {
    ensureConfigured();

    let matchQuery = supabaseAdmin
      .from('matches')
      .select('*')
      .order('confidence_score', { ascending: false });

    if (query.classification && query.classification !== 'all') {
      matchQuery = matchQuery.eq('classification', query.classification);
    }
    if (query.status && query.status !== 'all') {
      matchQuery = matchQuery.eq('status', query.status);
    }

    const { data: allMatches, error } = await matchQuery;
    if (error) throw new AppError(`Failed to load matches: ${error.message}`, 500, 'DB_ERROR');

    const enriched = await enrichMatches(allMatches || []);
    if (user.role === 'admin') {
      return enriched;
    }

    return enriched.filter(
      (m) => m.lostItem?.userId === user.id || m.foundItem?.userId === user.id
    );
  }

  async function getMatchById(user, matchId) {
    ensureConfigured();

    const { data: matchRow, error } = await supabaseAdmin
      .from('matches')
      .select('*')
      .eq('id', matchId)
      .maybeSingle();

    if (error) throw new AppError(`Failed to load match: ${error.message}`, 500, 'DB_ERROR');
    if (!matchRow) throw new AppError('Match record not found', 404, 'MATCH_NOT_FOUND');

    const [enriched] = await enrichMatches([matchRow]);
    const isParticipant =
      enriched.lostItem?.userId === user.id || enriched.foundItem?.userId === user.id;

    if (!isParticipant && user.role !== 'admin') {
      throw new AppError('Unauthorized to view this match', 403, 'FORBIDDEN');
    }

    return enriched;
  }

  async function dismissMatch(user, matchId) {
    const match = await getMatchById(user, matchId);
    const { data: updated, error } = await supabaseAdmin
      .from('matches')
      .update({ status: 'rejected' })
      .eq('id', match.id)
      .select('*')
      .single();

    if (error) throw new AppError(`Failed to dismiss match: ${error.message}`, 500, 'DB_ERROR');
    return updated;
  }

  return {
    runMatchingForItem,
    listMatchesForUser,
    getMatchById,
    dismissMatch,
    evaluatePair,
  };
}
