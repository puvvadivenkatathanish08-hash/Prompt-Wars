import sharp from 'sharp';
import { env } from '../config/env.js';
import { getSupabaseClients } from '../config/supabase.js';
import {
  GEMINI_SCHEMAS,
  callGeminiStructured,
  createGeminiClient,
} from '../config/gemini.js';
import { buildItemAnalysisPrompt } from '../config/geminiPrompts.js';
import { itemAnalysisResponseSchema } from '../validators/ai.validators.js';
import { ITEM_CATEGORIES } from '../validators/item.validators.js';
import { decryptSecret } from '../utils/crypto.js';
import { AppError, logger } from '../utils/logger.js';

const COLOR_DICTIONARY = [
  'black', 'white', 'navy', 'blue', 'red', 'green', 'yellow', 'orange',
  'purple', 'violet', 'pink', 'brown', 'tan', 'beige', 'gray', 'grey',
  'silver', 'gold', 'rose gold', 'metallic',
];

const BRAND_DICTIONARY = [
  'apple', 'iphone', 'airpods', 'macbook', 'samsung', 'galaxy', 'sony',
  'bose', 'jbl', 'dell', 'hp', 'lenovo', 'asus', 'hydro flask', 'yeti',
  'stanley', 'nike', 'adidas', 'jansport', 'herschel', 'coach', 'fossil',
  'casio', 'seiko', 'ray-ban', 'logitech', 'anker', 'kindle',
];

const MATERIAL_DICTIONARY = [
  'leather', 'faux leather', 'plastic', 'metal', 'aluminum', 'stainless steel',
  'fabric', 'canvas', 'nylon', 'cotton', 'glass', 'silicone', 'wood', 'paper',
];

const CONDITION_DICTIONARY = [
  'new', 'like new', 'mint', 'scratched', 'worn', 'scuffed', 'cracked',
  'faded', 'torn', 'used', 'clean', 'damaged',
];

function classifyRgbColor(r, g, b) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const diff = max - min;

  if (max < 48) return 'black';
  if (min > 215 && diff < 25) return 'white';
  if (diff < 22) {
    return max > 140 ? 'silver' : 'gray';
  }
  if (r > 150 && g > 90 && g < 165 && b < 90) return 'brown';
  if (r > 170 && g > 140 && b < 110) return 'tan';
  if (b > r + 25 && b > g + 15) return max < 110 ? 'navy' : 'blue';
  if (r > g + 35 && r > b + 35) return 'red';
  if (g > r + 20 && g > b + 20) return 'green';
  if (r > 180 && g > 160 && b < 90) return 'yellow';
  if (r > 180 && g > 90 && b < 80) return 'orange';
  if (r > 120 && b > 120 && g < 110) return 'purple';
  return 'neutral';
}

export async function analyzeImageLocally(buffer) {
  if (!buffer) return null;
  try {
    const [meta, stats] = await Promise.all([sharp(buffer).metadata(), sharp(buffer).stats()]);
    const dominant = stats.dominant || { r: 120, g: 120, b: 120 };
    const colorName = classifyRgbColor(dominant.r, dominant.g, dominant.b);
    const width = meta.width || 0;
    const height = meta.height || 0;

    let shape = 'rectangular';
    if (width && height) {
      const ratio = width / height;
      if (ratio >= 0.85 && ratio <= 1.18) shape = 'square';
      else if (ratio > 1.7 || ratio < 0.58) shape = 'elongated';
    }

    const avgStd =
      stats.channels && stats.channels.length > 0
        ? stats.channels.reduce((sum, ch) => sum + (ch.stdev || 0), 0) / stats.channels.length
        : 25;

    const resScore = Math.min(60, Math.round((Math.min(width, 1200) / 1200) * 60));
    const contrastScore = Math.min(40, Math.round((Math.min(avgStd, 65) / 65) * 40));
    const qualityScore = Math.max(35, Math.min(98, resScore + contrastScore));

    return {
      colorName,
      shape,
      width,
      height,
      qualityScore,
    };
  } catch {
    return null;
  }
}

export function sanitizePublicAnalysis(analysis, privateOwnershipDetails = '') {
  const safe = { ...analysis };

  // Redact explicit emails, phone patterns, or 5+ digit serial-like numbers from public fields
  const scrubString = (input) => {
    if (!input) return '';
    let out = String(input)
      .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[redacted]')
      .replace(/(?:\+?\d[\d\s\-().]{6,}\d)/g, '[redacted]')
      .replace(/\b\d{5,}\b/g, '[redacted]');

    if (privateOwnershipDetails) {
      const privateTokens = privateOwnershipDetails
        .split(/[,.;\n]+/)
        .map((chunk) => chunk.trim())
        .filter((chunk) => chunk.length >= 6);

      for (const secretPhrase of privateTokens) {
        const escaped = secretPhrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        out = out.replace(new RegExp(escaped, 'gi'), '[private detail withheld]');
      }
    }
    return out.trim();
  };

  safe.public_summary = scrubString(safe.public_summary);
  if (!safe.public_summary || safe.public_summary.length < 10) {
    safe.public_summary = `${safe.object_type || 'Reported item'} (${safe.colors?.join(', ') || 'unspecified color'}) reported for matching.`;
  }

  safe.distinguishing_features = (safe.distinguishing_features || [])
    .map(scrubString)
    .filter((item) => item && !item.includes('[private detail withheld]'))
    .slice(0, 8);

  safe.extracted_keywords = (safe.extracted_keywords || [])
    .map((kw) => scrubString(kw).toLowerCase())
    .filter((kw) => kw && kw.length >= 2 && !kw.includes('redacted') && !kw.includes('withheld'))
    .slice(0, 15);

  return safe;
}

export function createGeminiService(deps = {}) {
  const supabaseAdmin = deps.supabaseAdmin ?? getSupabaseClients().supabaseAdmin;
  const geminiClient = deps.geminiClient !== undefined ? deps.geminiClient : createGeminiClient();

  async function runLocalFallbackAnalysis({
    itemType,
    title,
    category,
    publicDescription,
    characteristics,
    privateOwnershipDetails,
    locationLabel,
    imageBuffers = [],
    fallbackReason,
  }) {
    const combinedPublicText = `${title} ${publicDescription} ${characteristics || ''}`.toLowerCase();

    const imageMeta = imageBuffers.length > 0 ? await analyzeImageLocally(imageBuffers[0].buffer) : null;

    const detectedColors = COLOR_DICTIONARY.filter((c) => combinedPublicText.includes(c));
    if (imageMeta?.colorName && imageMeta.colorName !== 'neutral' && !detectedColors.includes(imageMeta.colorName)) {
      detectedColors.push(imageMeta.colorName);
    }
    const colors = detectedColors.length > 0 ? Array.from(new Set(detectedColors)).slice(0, 4) : ['unspecified'];

    const brand =
      BRAND_DICTIONARY.find((b) => combinedPublicText.includes(b))?.replace(/\b\w/g, (c) => c.toUpperCase()) ||
      null;
    const material =
      MATERIAL_DICTIONARY.find((m) => combinedPublicText.includes(m)) || 'standard';
    const condition =
      CONDITION_DICTIONARY.find((cond) => combinedPublicText.includes(cond)) || 'normal wear';

    const stopWords = new Set([
      'the', 'and', 'with', 'near', 'from', 'that', 'this', 'have', 'been',
      'lost', 'found', 'item', 'inside', 'outside', 'around', 'small', 'large',
    ]);
    const extractedKeywords = Array.from(
      new Set(
        combinedPublicText
          .replace(/[^a-z0-9\s-]/g, ' ')
          .split(/\s+/)
          .filter((w) => w.length >= 3 && !stopWords.has(w))
      )
    ).slice(0, 12);

    const distinguishingFeatures = characteristics
      ? characteristics
          .split(/[,.;]+/)
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 5)
      : [];

    const likelyCategory = ITEM_CATEGORIES.includes(category) ? category : 'other';
    const objectType = title.trim() || likelyCategory.replace('_', ' ');

    const publicSummary = `${
      itemType === 'lost' ? 'Lost' : 'Found'
    } ${colors.join('/')} ${material !== 'standard' ? `${material} ` : ''}${objectType} near ${locationLabel}.`.slice(
      0,
      300
    );

    const rawResult = {
      object_type: objectType,
      likely_category: likelyCategory,
      colors,
      shape: imageMeta?.shape || 'standard',
      brand,
      material,
      visible_condition: condition,
      distinguishing_features: distinguishingFeatures,
      extracted_keywords: extractedKeywords.length > 0 ? extractedKeywords : [likelyCategory],
      image_quality_score: imageMeta ? imageMeta.qualityScore : 50,
      confidence: imageMeta ? 0.72 : 0.62,
      public_summary: publicSummary,
      private_analysis_notes: privateOwnershipDetails
        ? `Private ownership markers logged for verification (${privateOwnershipDetails.slice(0, 220)}).`
        : 'No hidden ownership details provided.',
    };

    const sanitized = sanitizePublicAnalysis(rawResult, privateOwnershipDetails);

    return {
      analysis: sanitized,
      providerMode: 'local_fallback',
      isFallback: true,
      fallbackReason: fallbackReason || 'GEMINI_API_KEY not configured; using Sharp metadata + rule-based extraction',
    };
  }

  async function analyzeItemReport(input) {
    const {
      itemType,
      title,
      category,
      publicDescription,
      characteristics,
      privateOwnershipDetails,
      locationLabel,
      imageBuffers = [],
    } = input;

    if (!geminiClient) {
      return runLocalFallbackAnalysis({
        ...input,
        fallbackReason: 'GEMINI_API_KEY not configured; using labeled local fallback',
      });
    }

    try {
      const prompt = buildItemAnalysisPrompt({
        itemType,
        title,
        category,
        publicDescription,
        characteristics,
        privateOwnershipDetails,
        locationLabel,
      });

      const rawAi = await callGeminiStructured({
        client: geminiClient,
        model: env.GEMINI_MODEL,
        prompt,
        images: imageBuffers.slice(0, 2),
        responseSchema: GEMINI_SCHEMAS.itemAnalysis,
        zodValidator: itemAnalysisResponseSchema,
      });

      const sanitized = sanitizePublicAnalysis(rawAi, privateOwnershipDetails);

      return {
        analysis: sanitized,
        providerMode: 'gemini_live',
        isFallback: false,
        fallbackReason: null,
      };
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      logger.warn('Falling back to local item analysis after Gemini error', { reason });
      return runLocalFallbackAnalysis({
        ...input,
        fallbackReason: `Gemini fallback triggered: ${reason}`,
      });
    }
  }

  async function downloadPrimaryImages(itemType, itemId) {
    if (!supabaseAdmin) return [];
    const fkCol = itemType === 'lost' ? 'lost_item_id' : 'found_item_id';
    const { data: imageRows } = await supabaseAdmin
      .from('item_images')
      .select('*')
      .eq(fkCol, itemId)
      .order('display_order', { ascending: true })
      .limit(2);

    if (!imageRows || imageRows.length === 0) return [];

    const buffers = [];
    for (const img of imageRows) {
      if (!img.storage_path || img.storage_path.startsWith('demo://')) continue;
      const { data: blob, error } = await supabaseAdmin.storage
        .from(img.storage_bucket || 'item-images')
        .download(img.storage_path);
      if (!error && blob) {
        const arrayBuf = await blob.arrayBuffer();
        buffers.push({
          buffer: Buffer.from(arrayBuf),
          mimeType: img.mime_type || 'image/jpeg',
        });
      }
    }
    return buffers;
  }

  async function analyzeAndPersistItem({
    itemType,
    itemId,
    actorUser = null,
    imageBuffersOverride = null,
  }) {
    if (!supabaseAdmin) {
      throw new AppError('Supabase is not configured', 503, 'SUPABASE_NOT_CONFIGURED');
    }

    const table = itemType === 'lost' ? 'lost_items' : 'found_items';
    const { data: itemRow, error } = await supabaseAdmin
      .from(table)
      .select('*')
      .eq('id', itemId)
      .maybeSingle();

    if (error) {
      throw new AppError(`Failed to load item for AI analysis: ${error.message}`, 500, 'DB_ERROR');
    }
    if (!itemRow) {
      throw new AppError('Item report not found', 404, 'ITEM_NOT_FOUND');
    }

    if (actorUser && itemRow.user_id !== actorUser.id && actorUser.role !== 'admin') {
      throw new AppError('Only the report owner or an admin can run AI analysis', 403, 'FORBIDDEN');
    }

    const privateNotes =
      (itemRow.private_ownership_encrypted && decryptSecret(itemRow.private_ownership_encrypted)) ||
      itemRow.private_ownership_details ||
      '';

    const imageBuffers =
      Array.isArray(imageBuffersOverride) && imageBuffersOverride.length > 0
        ? imageBuffersOverride
        : await downloadPrimaryImages(itemType, itemId);

    const { analysis, providerMode, isFallback, fallbackReason } = await analyzeItemReport({
      itemType,
      title: itemRow.title,
      category: itemRow.category,
      publicDescription: itemRow.public_description,
      characteristics:
        itemType === 'lost' ? itemRow.identifiable_characteristics : itemRow.distinctive_characteristics,
      privateOwnershipDetails: privateNotes,
      locationLabel: itemRow.location_label,
      imageBuffers,
    });

    const publicAttributes = {
      object_type: analysis.object_type,
      likely_category: analysis.likely_category,
      colors: analysis.colors,
      shape: analysis.shape,
      brand: analysis.brand,
      material: analysis.material,
      visible_condition: analysis.visible_condition,
      distinguishing_features: analysis.distinguishing_features,
      extracted_keywords: analysis.extracted_keywords,
      image_quality_score: analysis.image_quality_score,
      confidence: analysis.confidence,
      provider_mode: providerMode,
      is_fallback: isFallback,
    };

    const privateRecord = {
      private_analysis_notes: analysis.private_analysis_notes,
      provider_mode: providerMode,
      is_fallback: isFallback,
      fallback_reason: fallbackReason,
      analyzed_image_count: imageBuffers.length,
    };

    const nextStatus =
      itemRow.status === 'report_submitted' ? 'searching_for_matches' : itemRow.status;

    const { data: updatedRow, error: updateErr } = await supabaseAdmin
      .from(table)
      .update({
        ai_public_summary: analysis.public_summary,
        ai_public_attributes: publicAttributes,
        private_ai_analysis: privateRecord,
        ai_analyzed_at: new Date().toISOString(),
        ai_provider: providerMode,
        status: nextStatus,
      })
      .eq('id', itemId)
      .select('*')
      .single();

    if (updateErr) {
      throw new AppError(`Failed to save AI analysis: ${updateErr.message}`, 500, 'DB_ERROR');
    }

    const logMessage =
      imageBuffers.length > 0
        ? `Analysis Agent extracted structured attributes from ${imageBuffers.length} image(s) and description (${providerMode}).`
        : `Analysis Agent extracted structured attributes from report text (${providerMode}).`;

    let agentLog = null;
    try {
      const { data: insertedLog } = await supabaseAdmin
        .from('agent_logs')
        .insert({
          stage: 'analysis',
          agent_name: 'Analysis Agent',
          item_type: itemType,
          lost_item_id: itemType === 'lost' ? itemId : null,
          found_item_id: itemType === 'found' ? itemId : null,
          message: logMessage,
          status: 'success',
          metadata: {
            providerMode,
            isFallback,
            likelyCategory: analysis.likely_category,
            confidence: analysis.confidence,
          },
        })
        .select('*')
        .single();
      agentLog = insertedLog || null;
    } catch (logErr) {
      logger.warn('Failed to write analysis agent log', {
        error: logErr instanceof Error ? logErr.message : String(logErr),
      });
    }

    return {
      updatedRow,
      publicAttributes,
      publicSummary: analysis.public_summary,
      privateRecord,
      providerMode,
      isFallback,
      fallbackReason,
      agentLog: agentLog || null,
    };
  }

  return {
    analyzeItemReport,
    analyzeAndPersistItem,
    runLocalFallbackAnalysis,
  };
}
