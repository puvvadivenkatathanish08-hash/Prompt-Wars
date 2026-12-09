import { z } from 'zod';
import { ITEM_CATEGORIES } from './item.validators.js';

export const itemAnalysisResponseSchema = z.object({
  object_type: z.string().min(1).max(120),
  likely_category: z.enum(ITEM_CATEGORIES),
  colors: z.array(z.string().min(1).max(40)).min(1).max(8),
  shape: z.string().min(1).max(80),
  brand: z.string().max(80).nullable(),
  material: z.string().min(1).max(80),
  visible_condition: z.string().min(1).max(120),
  distinguishing_features: z.array(z.string().min(1).max(160)).max(10),
  extracted_keywords: z.array(z.string().min(1).max(60)).min(1).max(20),
  image_quality_score: z.number().min(0).max(100),
  confidence: z.number().min(0).max(1),
  public_summary: z.string().min(10).max(600),
  private_analysis_notes: z.string().max(1200),
});

export const matchComparisonResponseSchema = z.object({
  visual_similarity_estimate: z.number().min(0).max(100),
  description_semantic_similarity: z.number().min(0).max(100),
  attribute_similarity: z.number().min(0).max(100),
  matching_characteristics: z.array(z.string().min(1).max(200)).max(10),
  differences_and_uncertainty: z.array(z.string().min(1).max(200)).max(10),
  explanation: z.string().min(10).max(1000),
  recommended_action: z.enum(['create_match_and_verify', 'flag_possible', 'skip']),
});

export const verificationQuestionsResponseSchema = z.object({
  questions: z
    .array(
      z.object({
        question_text: z.string().min(8).max(400),
        target_attribute: z.string().min(2).max(80),
        question_type: z.enum(['open_text', 'detail_recall', 'numeric_or_code']),
        expected_answer_summary: z.string().min(1).max(400),
        difficulty: z.enum(['medium', 'hard']),
      })
    )
    .min(3)
    .max(5),
});

export const verificationEvaluationResponseSchema = z.object({
  verification_result: z.enum(['passed', 'failed', 'uncertain']),
  confidence_score: z.number().min(0).max(100),
  per_question_scores: z.array(
    z.object({
      question_id: z.string(),
      score_0_to_100: z.number().min(0).max(100),
      matched_concept: z.string(),
      discrepancy: z.string(),
    })
  ),
  reasoning: z.string().min(5).max(1200),
  flag_for_admin_review: z.boolean(),
  fraud_indicators: z.array(z.string()),
  recommended_next_action: z.string(),
});
