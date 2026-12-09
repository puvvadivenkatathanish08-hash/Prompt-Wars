import {
  GoogleGenAI,
  Type,
  createPartFromBase64,
  createPartFromText,
} from '@google/genai';
import { env } from './env.js';
import { ITEM_CATEGORIES } from '../validators/item.validators.js';
import { logger } from '../utils/logger.js';

export const GEMINI_SCHEMAS = {
  itemAnalysis: {
    type: Type.OBJECT,
    required: [
      'object_type',
      'likely_category',
      'colors',
      'shape',
      'brand',
      'material',
      'visible_condition',
      'distinguishing_features',
      'extracted_keywords',
      'image_quality_score',
      'confidence',
      'public_summary',
      'private_analysis_notes',
    ],
    properties: {
      object_type: { type: Type.STRING },
      likely_category: { type: Type.STRING, enum: ITEM_CATEGORIES },
      colors: { type: Type.ARRAY, items: { type: Type.STRING } },
      shape: { type: Type.STRING },
      brand: { type: Type.STRING, nullable: true },
      material: { type: Type.STRING },
      visible_condition: { type: Type.STRING },
      distinguishing_features: { type: Type.ARRAY, items: { type: Type.STRING } },
      extracted_keywords: { type: Type.ARRAY, items: { type: Type.STRING } },
      image_quality_score: { type: Type.NUMBER },
      confidence: { type: Type.NUMBER },
      public_summary: { type: Type.STRING },
      private_analysis_notes: { type: Type.STRING },
    },
  },

  matchComparison: {
    type: Type.OBJECT,
    required: [
      'visual_similarity_estimate',
      'description_semantic_similarity',
      'attribute_similarity',
      'matching_characteristics',
      'differences_and_uncertainty',
      'explanation',
      'recommended_action',
    ],
    properties: {
      visual_similarity_estimate: { type: Type.NUMBER },
      description_semantic_similarity: { type: Type.NUMBER },
      attribute_similarity: { type: Type.NUMBER },
      matching_characteristics: { type: Type.ARRAY, items: { type: Type.STRING } },
      differences_and_uncertainty: { type: Type.ARRAY, items: { type: Type.STRING } },
      explanation: { type: Type.STRING },
      recommended_action: {
        type: Type.STRING,
        enum: ['create_match_and_verify', 'flag_possible', 'skip'],
      },
    },
  },

  verificationQuestions: {
    type: Type.OBJECT,
    required: ['questions'],
    properties: {
      questions: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          required: [
            'question_text',
            'target_attribute',
            'question_type',
            'expected_answer_summary',
            'difficulty',
          ],
          properties: {
            question_text: { type: Type.STRING },
            target_attribute: { type: Type.STRING },
            question_type: {
              type: Type.STRING,
              enum: ['open_text', 'detail_recall', 'numeric_or_code'],
            },
            expected_answer_summary: { type: Type.STRING },
            difficulty: { type: Type.STRING, enum: ['medium', 'hard'] },
          },
        },
      },
    },
  },

  verificationEvaluation: {
    type: Type.OBJECT,
    required: [
      'verification_result',
      'confidence_score',
      'per_question_scores',
      'reasoning',
      'flag_for_admin_review',
      'fraud_indicators',
      'recommended_next_action',
    ],
    properties: {
      verification_result: { type: Type.STRING, enum: ['passed', 'failed', 'uncertain'] },
      confidence_score: { type: Type.NUMBER },
      per_question_scores: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          required: ['question_id', 'score_0_to_100', 'matched_concept', 'discrepancy'],
          properties: {
            question_id: { type: Type.STRING },
            score_0_to_100: { type: Type.NUMBER },
            matched_concept: { type: Type.STRING },
            discrepancy: { type: Type.STRING },
          },
        },
      },
      reasoning: { type: Type.STRING },
      flag_for_admin_review: { type: Type.BOOLEAN },
      fraud_indicators: { type: Type.ARRAY, items: { type: Type.STRING } },
      recommended_next_action: { type: Type.STRING },
    },
  },
};

export function createGeminiClient(apiKey = env.GEMINI_API_KEY) {
  if (!apiKey || apiKey.includes('replace-with-')) {
    return null;
  }
  return new GoogleGenAI({ apiKey });
}

function withTimeout(promise, ms, label) {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timer = setTimeout(() => {
        reject(new Error(`${label} timed out after ${ms}ms`));
      }, ms);
    }),
  ]).finally(() => clearTimeout(timer));
}

export async function callGeminiStructured({
  client,
  model = env.GEMINI_MODEL,
  prompt,
  images = [],
  responseSchema,
  zodValidator,
  timeoutMs = 15000,
  maxRetries = 2,
}) {
  if (!client) {
    throw new Error('GEMINI_NOT_CONFIGURED');
  }

  const parts = [];
  for (const img of images) {
    if (img?.buffer && img?.mimeType) {
      parts.push(createPartFromBase64(img.buffer.toString('base64'), img.mimeType));
    }
  }
  parts.push(createPartFromText(prompt));

  let lastError = null;
  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    try {
      const response = await withTimeout(
        client.models.generateContent({
          model,
          contents: [{ role: 'user', parts }],
          config: {
            responseMimeType: 'application/json',
            responseSchema,
            temperature: 0.2,
          },
        }),
        timeoutMs,
        'Gemini generateContent'
      );

      const rawText = response?.text;
      if (!rawText) {
        throw new Error('Empty response text from Gemini API');
      }

      const parsed = JSON.parse(rawText);
      return zodValidator ? zodValidator.parse(parsed) : parsed;
    } catch (err) {
      lastError = err;
      logger.warn('Gemini structured call attempt failed', {
        attempt: attempt + 1,
        maxRetries: maxRetries + 1,
        error: err instanceof Error ? err.message : String(err),
      });
      if (attempt < maxRetries) {
        await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
      }
    }
  }

  throw lastError || new Error('Gemini structured generation failed');
}
