export interface VerificationQuestion {
  id: string;
  matchId: string;
  questionOrder: number;
  questionText: string;
  targetAttribute: string;
  questionType: 'open_text' | 'detail_recall' | 'numeric_or_code';
  difficulty: 'medium' | 'hard';
}

export interface VerificationAttempt {
  id: string;
  match_id: string;
  claimant_id: string;
  attempt_number: number;
  submitted_answers: Record<string, string>;
  evaluation_result: 'passed' | 'failed' | 'uncertain' | 'locked';
  confidence_score: number;
  per_question_scores: Array<{
    question_id: string;
    score_0_to_100: number;
    matched_concept: string;
    discrepancy: string;
  }>;
  ai_reasoning: string;
  flag_for_admin_review: boolean;
  fraud_indicators: string[];
  response_duration_seconds: number | null;
  is_locked: boolean;
  created_at: string;
}

export interface VerificationStatusResponse {
  matchId: string;
  matchStatus: string;
  hasQuestions: boolean;
  questions: VerificationQuestion[];
  attempts: VerificationAttempt[];
  attemptsUsed: number;
  maxAttempts: number;
  attemptsRemaining: number;
  passed: boolean;
  isLocked: boolean;
  isOwner: boolean;
  isFinder: boolean;
  ownershipDisclaimer: string;
  matchedSummary?: {
    confidenceScore: number;
    classification: string;
    matchingCharacteristics: string[];
    lostItem: {
      id: string;
      title: string;
      category: string;
      locationLabel: string;
      eventAt: string;
      publicSummary: string;
    };
    foundItem: {
      id: string;
      title: string;
      category: string;
      locationLabel: string;
      eventAt: string;
      publicSummary: string;
    };
  };
}
