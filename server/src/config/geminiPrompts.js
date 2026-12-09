import { ITEM_CATEGORIES } from '../validators/item.validators.js';

export function buildItemAnalysisPrompt({
  itemType,
  title,
  category,
  publicDescription,
  characteristics,
  privateOwnershipDetails,
  locationLabel,
}) {
  return `You are FindMate AI's structured Item Analysis Agent for a Lost & Found platform.
Analyze the attached image (if provided) and the report text below, then return ONLY valid JSON matching the requested schema.

CRITICAL PRIVACY & SAFETY RULES:
1. "public_summary" and "distinguishing_features" and "extracted_keywords" MUST BE 100% NON-SENSITIVE and safe for public display.
2. NEVER include serial numbers, ID numbers, credit/debit card details, phone numbers, emails, lock-screen PINs, personal names, or any secret ownership identifiers from "Private Ownership Notes" inside "public_summary", "distinguishing_features", or "extracted_keywords".
3. Summarize any private/hidden verification markers ONLY inside "private_analysis_notes".
4. Never claim that visual appearance or image similarity alone proves legal ownership.

Report Context:
- Report Type: ${itemType.toUpperCase()}
- Reported Title: ${title}
- User Selected Category: ${category} (allowed likely_category enum: ${ITEM_CATEGORIES.join(', ')})
- Area Label: ${locationLabel}
- Public Description: ${publicDescription}
- Visible Characteristics: ${characteristics || 'None provided'}
- Private Ownership Notes (CONFIDENTIAL - DO NOT EXPOSE IN PUBLIC FIELDS): ${privateOwnershipDetails || 'None provided'}
`;
}

export function buildMatchComparisonPrompt({ lostItem, foundItem, distanceMeters, hoursApart }) {
  return `You are FindMate AI's Intelligent Matching Agent.
Compare this LOST item report and FOUND item report objectively. Return ONLY valid JSON matching the schema.

RULES:
- Never expose private ownership secrets in "explanation", "matching_characteristics", or "differences_and_uncertainty".
- Explicitly be conservative and objective about uncertainty (e.g., lighting differences, missing brand info, elapsed time).
- "explanation" must never claim the match proves legal ownership; treat it purely as an investigative comparison.

LOST ITEM:
- Title: ${lostItem.title}
- Category: ${lostItem.category}
- Public Description: ${lostItem.public_description}
- AI Public Summary: ${lostItem.ai_public_summary || 'N/A'}
- AI Public Attributes: ${JSON.stringify(lostItem.ai_public_attributes || {})}
- Location: ${lostItem.location_label}

FOUND ITEM:
- Title: ${foundItem.title}
- Category: ${foundItem.category}
- Public Description: ${foundItem.public_description}
- AI Public Summary: ${foundItem.ai_public_summary || 'N/A'}
- AI Public Attributes: ${JSON.stringify(foundItem.ai_public_attributes || {})}
- Location: ${foundItem.location_label}

SPATIOTEMPORAL CONTEXT:
- Approximate distance between pins: ${distanceMeters ?? 'unknown'} meters
- Time between lost event and found event: ${hoursApart ?? 'unknown'} hours
`;
}

export function buildVerificationQuestionsPrompt({ lostItem, foundItem, privateLostNotes, privateFoundNotes }) {
  return `You are FindMate AI's Ownership Verification Question Generator.
Generate 3 to 5 challenging verification questions to confirm whether the claimant is the true owner of the found item.

RULES:
1. Base questions on private hidden details supplied by the owner and/or finder (contents, scratches, stickers, serial digits, lock screen, engravings, subtle marks).
2. NEVER reveal or hint at the expected answer inside "question_text".
3. Put the concise private reference answer inside "expected_answer_summary" (stored server-side only).
4. Return ONLY valid JSON matching the schema.

ITEM CONTEXT:
- Title: ${foundItem.title || lostItem.title}
- Category: ${foundItem.category || lostItem.category}
- Public Summary: ${foundItem.ai_public_summary || foundItem.public_description}
- Lost Item Private Ownership Details: ${privateLostNotes || 'None provided'}
- Found Item Private Finder Notes: ${privateFoundNotes || 'None provided'}
`;
}

export function buildVerificationEvaluationPrompt({ questionsWithExpected, claimantAnswers, attemptNumber }) {
  return `You are FindMate AI's Ownership Verification Evaluator.
Evaluate the claimant's submitted answers semantically against the private reference expectations.

RULES:
1. Compare meaning, not just exact wording (e.g., "1cm scratch left side" vs "small scratch on the left edge").
2. AI evaluation is a recommendation ONLY; never declare legal ownership.
3. Set "flag_for_admin_review" to true if confidence is borderline (45-74), answers are ambiguous, or attemptNumber >= 2 with discrepancies.
4. Note any suspicious patterns (evasive, overly generic guessing, contradictory facts) in "fraud_indicators".
5. Return ONLY valid JSON matching the schema.

Attempt Number: ${attemptNumber} of 2

Questions, Private Expected Answers & Claimant Responses:
${JSON.stringify(
  questionsWithExpected.map((q) => ({
    question_id: q.id,
    question_text: q.question_text,
    expected_answer_summary: q.expected_answer_summary,
    claimant_answer: claimantAnswers[q.id] || '',
  })),
  null,
  2
)}
`;
}
