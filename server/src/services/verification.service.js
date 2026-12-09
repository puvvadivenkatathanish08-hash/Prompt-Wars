import { env } from '../config/env.js';
import { getSupabaseClients } from '../config/supabase.js';
import {
  GEMINI_SCHEMAS,
  callGeminiStructured,
  createGeminiClient,
} from '../config/gemini.js';
import {
  buildVerificationEvaluationPrompt,
  buildVerificationQuestionsPrompt,
} from '../config/geminiPrompts.js';
import {
  verificationEvaluationResponseSchema,
  verificationQuestionsResponseSchema,
} from '../validators/ai.validators.js';
import { decryptSecret, encryptSecret } from '../utils/crypto.js';
import { AppError, logger } from '../utils/logger.js';

const MAX_ATTEMPTS = 2;
const OWNERSHIP_DISCLAIMER =
  'AI evaluation is a recommendation only and never independently declares legal ownership. Finder approval and human review are required before handover.';

function tokenize(text) {
  const stop = new Set([
    'the', 'and', 'with', 'a', 'an', 'is', 'on', 'in', 'of', 'to', 'for', 'it', 'my',
  ]);
  return new Set(
    String(text || '')
      .toLowerCase()
      .replace(/[^a-z0-9\s#]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 2 && !stop.has(w))
  );
}

function generateLocalTemplateQuestions({ lostItem, foundItem, privateLostNotes, privateFoundNotes }) {
  const combinedSecret = [privateLostNotes, privateFoundNotes].filter(Boolean).join('; ');
  const clauses = combinedSecret
    .split(/[,;\n]+/)
    .map((c) => c.trim())
    .filter((c) => c.length >= 4);

  const questions = [];

  if (clauses.length > 0) {
    questions.push({
      question_text:
        'Describe any specific physical mark, scratch, sticker, or damage on the item and where it is located.',
      target_attribute: 'physical_mark_or_scratch',
      question_type: 'detail_recall',
      expected_answer_summary: clauses[0],
      difficulty: 'hard',
    });
  }

  if (clauses.length > 1) {
    questions.push({
      question_text:
        'What specific personal contents, cards, accessories, or identifiers were inside or attached to this item?',
      target_attribute: 'hidden_contents_or_id',
      question_type: 'open_text',
      expected_answer_summary: clauses[1],
      difficulty: 'hard',
    });
  }

  if (clauses.length > 2) {
    questions.push({
      question_text:
        'Can you provide any additional identifying number, code, engraving, or lock-screen/label detail?',
      target_attribute: 'secondary_identifier',
      question_type: 'numeric_or_code',
      expected_answer_summary: clauses[2],
      difficulty: 'medium',
    });
  }

  // Ensure 3–4 questions always exist
  if (questions.length < 3) {
    questions.push({
      question_text: `Approximately when and at what exact spot near "${lostItem.location_label}" did you last have this ${lostItem.category.replace('_', ' ')}?`,
      target_attribute: 'last_seen_context',
      question_type: 'detail_recall',
      expected_answer_summary: `${lostItem.location_label} ${privateLostNotes || ''}`.trim(),
      difficulty: 'medium',
    });
  }

  if (questions.length < 3) {
    questions.push({
      question_text: `Describe any interior compartment, color accent, or accessory details of this ${foundItem.category.replace('_', ' ')} not visible from a distance.`,
      target_attribute: 'interior_detail',
      question_type: 'open_text',
      expected_answer_summary: combinedSecret || foundItem.public_description,
      difficulty: 'medium',
    });
  }

  return questions.slice(0, 5);
}

function evaluateAnswersLocally({ questionsWithExpected, claimantAnswers, attemptNumber, responseDurationSeconds }) {
  const perQuestionScores = [];
  let totalScore = 0;

  for (const q of questionsWithExpected) {
    const expected = String(q.expected_answer_summary || '');
    const submitted = String(claimantAnswers[q.id] || '');

    const expTokens = tokenize(expected);
    const subTokens = tokenize(submitted);

    let overlap = 0;
    for (const tok of expTokens) {
      if (subTokens.has(tok)) overlap += 1;
    }

    // Check numeric/code tokens specifically
    const expNums = expected.match(/\d{2,}/g) || [];
    const subNums = submitted.match(/\d{2,}/g) || [];
    const numMatchBonus =
      expNums.length > 0 && expNums.some((n) => subNums.includes(n)) ? 35 : 0;

    const baseRatio = expTokens.size > 0 ? overlap / Math.min(expTokens.size, 5) : 0.4;
    const score = Math.min(100, Math.round(baseRatio * 75 + numMatchBonus + (submitted.length >= 8 ? 15 : 0)));

    totalScore += score;
    perQuestionScores.push({
      question_id: q.id,
      score_0_to_100: score,
      matched_concept: score >= 60 ? 'Key identifying terms matched' : 'Partial or weak match',
      discrepancy: score >= 60 ? 'None significant' : 'Expected hidden details not clearly recalled',
    });
  }

  const avgScore =
    questionsWithExpected.length > 0
      ? Math.round(totalScore / questionsWithExpected.length)
      : 0;

  const fraudIndicators = [];
  if (responseDurationSeconds !== undefined && responseDurationSeconds < 8) {
    fraudIndicators.push('Suspiciously fast submission (<8s)');
  }
  if (Object.values(claimantAnswers).some((ans) => String(ans).trim().length < 3)) {
    fraudIndicators.push('Very short/low-effort answer detected');
  }
  if (attemptNumber >= MAX_ATTEMPTS && avgScore < 70) {
    fraudIndicators.push('Repeated failed verification attempt (2/2)');
  }

  let result = 'failed';
  if (avgScore >= 68 && fraudIndicators.length === 0) {
    result = 'passed';
  } else if (avgScore >= 48 && avgScore < 68) {
    result = 'uncertain';
  }

  const flagForAdmin = result === 'uncertain' || fraudIndicators.length > 0 || (attemptNumber >= MAX_ATTEMPTS && result !== 'passed');

  return {
    verification_result: result,
    confidence_score: avgScore,
    per_question_scores: perQuestionScores,
    reasoning:
      result === 'passed'
        ? `Local semantic evaluation matched ${avgScore}% of expected private ownership markers.`
        : result === 'uncertain'
          ? `Borderline semantic match (${avgScore}%). Escalated for human/admin review.`
          : `Submitted answers did not sufficiently match private ownership details (${avgScore}%).`,
    flag_for_admin_review: flagForAdmin,
    fraud_indicators: fraudIndicators,
    recommended_next_action:
      result === 'passed'
        ? 'Await finder approval before revealing contact details or scheduling handover.'
        : flagForAdmin
          ? 'Escalate to administrator dispute review.'
          : 'Allow remaining verification attempt.',
  };
}

export function createVerificationService(deps = {}) {
  const supabaseAdmin = deps.supabaseAdmin ?? getSupabaseClients().supabaseAdmin;
  const geminiClient = deps.geminiClient !== undefined ? deps.geminiClient : createGeminiClient();
  const notificationService = deps.notificationService;
  const agentService = deps.agentService;

  function ensureConfigured() {
    if (!supabaseAdmin) {
      throw new AppError('Supabase is not configured', 503, 'SUPABASE_NOT_CONFIGURED');
    }
  }

  async function loadMatchAndParticipants(matchId) {
    ensureConfigured();

    const { data: match, error: mErr } = await supabaseAdmin
      .from('matches')
      .select('*')
      .eq('id', matchId)
      .maybeSingle();

    if (mErr) throw new AppError(mErr.message, 500, 'DB_ERROR');
    if (!match) throw new AppError('Match not found', 404, 'MATCH_NOT_FOUND');

    const [{ data: lostItem }, { data: foundItem }] = await Promise.all([
      supabaseAdmin.from('lost_items').select('*').eq('id', match.lost_item_id).maybeSingle(),
      supabaseAdmin.from('found_items').select('*').eq('id', match.found_item_id).maybeSingle(),
    ]);

    if (!lostItem || !foundItem) {
      throw new AppError('Matched items not found', 404, 'ITEM_NOT_FOUND');
    }

    return { match, lostItem, foundItem };
  }

  function sanitizeQuestionForClaimant(row) {
    return {
      id: row.id,
      matchId: row.match_id,
      questionOrder: row.question_order,
      questionText: row.question_text,
      targetAttribute: row.target_attribute,
      questionType: row.question_type,
      difficulty: row.difficulty,
    };
  }

  async function generateQuestions(user, matchId) {
    const { match, lostItem, foundItem } = await loadMatchAndParticipants(matchId);

    const isParticipant = lostItem.user_id === user.id || foundItem.user_id === user.id;
    if (!isParticipant && user.role !== 'admin') {
      throw new AppError('Unauthorized to generate verification questions', 403, 'FORBIDDEN');
    }

    const { data: existingQuestions } = await supabaseAdmin
      .from('verification_questions')
      .select('*')
      .eq('match_id', matchId)
      .order('question_order', { ascending: true });

    if (existingQuestions && existingQuestions.length > 0) {
      return {
        matchId,
        questions: existingQuestions.map(sanitizeQuestionForClaimant),
        alreadyGenerated: true,
      };
    }

    const privateLostNotes =
      (lostItem.private_ownership_encrypted && decryptSecret(lostItem.private_ownership_encrypted)) ||
      lostItem.private_ownership_details ||
      '';
    const privateFoundNotes =
      (foundItem.private_ownership_encrypted && decryptSecret(foundItem.private_ownership_encrypted)) ||
      foundItem.private_ownership_details ||
      '';

    let generated = null;
    if (geminiClient) {
      try {
        const prompt = buildVerificationQuestionsPrompt({
          lostItem,
          foundItem,
          privateLostNotes,
          privateFoundNotes,
        });
        const aiRes = await callGeminiStructured({
          client: geminiClient,
          model: env.GEMINI_MODEL,
          prompt,
          responseSchema: GEMINI_SCHEMAS.verificationQuestions,
          zodValidator: verificationQuestionsResponseSchema,
        });
        generated = aiRes.questions;
      } catch (err) {
        logger.warn('Gemini verification question generation fell back to template generator', {
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }

    if (!generated) {
      generated = generateLocalTemplateQuestions({
        lostItem,
        foundItem,
        privateLostNotes,
        privateFoundNotes,
      });
    }

    const insertedRows = [];
    for (let idx = 0; idx < generated.length; idx += 1) {
      const q = generated[idx];
      const { data: row, error } = await supabaseAdmin
        .from('verification_questions')
        .insert({
          match_id: matchId,
          question_order: idx + 1,
          question_text: q.question_text,
          target_attribute: q.target_attribute,
          question_type: q.question_type,
          difficulty: q.difficulty,
          expected_answer_summary: q.expected_answer_summary,
          expected_answer_encrypted: encryptSecret(q.expected_answer_summary),
        })
        .select('*')
        .single();

      if (error) throw new AppError(`Failed to save question: ${error.message}`, 500, 'DB_ERROR');
      insertedRows.push(row);
    }

    if (match.status === 'pending') {
      await supabaseAdmin
        .from('matches')
        .update({ status: 'verification_sent' })
        .eq('id', matchId);
    }

    await Promise.all([
      supabaseAdmin.from('lost_items').update({ status: 'verification_pending' }).eq('id', lostItem.id),
      supabaseAdmin.from('found_items').update({ status: 'verification_pending' }).eq('id', foundItem.id),
    ]);

    if (notificationService) {
      await notificationService.notifyOnce({
        userId: lostItem.user_id,
        eventKey: `verification_requested:${matchId}:${lostItem.user_id}`,
        type: 'verification_requested',
        title: 'Ownership Verification Required',
        message: `Please answer ${insertedRows.length} verification questions for "${lostItem.title}" to confirm ownership.`,
        relatedItemType: 'lost',
        relatedItemId: lostItem.id,
        relatedMatchId: matchId,
      });
    }

    if (agentService) {
      await agentService.writeAgentLog({
        stage: 'verification',
        agentName: 'Verification Agent',
        lostItemId: lostItem.id,
        foundItemId: foundItem.id,
        matchId,
        message: `Verification Agent sent ${insertedRows.length} ownership questions.`,
        status: 'success',
      });
    }

    return {
      matchId,
      questions: insertedRows.map(sanitizeQuestionForClaimant),
      alreadyGenerated: false,
    };
  }

  async function getQuestionsForClaimant(user, matchId) {
    const { lostItem, foundItem } = await loadMatchAndParticipants(matchId);
    if (lostItem.user_id !== user.id && foundItem.user_id !== user.id && user.role !== 'admin') {
      throw new AppError('Unauthorized to view verification questions', 403, 'FORBIDDEN');
    }

    const { data: rows, error } = await supabaseAdmin
      .from('verification_questions')
      .select('*')
      .eq('match_id', matchId)
      .order('question_order', { ascending: true });

    if (error) throw new AppError(error.message, 500, 'DB_ERROR');

    return (rows || []).map(sanitizeQuestionForClaimant);
  }

  async function submitAnswers(user, matchId, { answers, responseDurationSeconds }) {
    const { match, lostItem, foundItem } = await loadMatchAndParticipants(matchId);

    if (lostItem.user_id !== user.id && user.role !== 'admin') {
      throw new AppError('Only the lost item owner can submit ownership verification answers', 403, 'FORBIDDEN');
    }

    const { data: priorAttempts } = await supabaseAdmin
      .from('verification_answers')
      .select('*')
      .eq('match_id', matchId)
      .eq('claimant_id', user.id)
      .order('attempt_number', { ascending: true });

    const attempts = priorAttempts || [];
    if (attempts.some((a) => a.evaluation_result === 'passed')) {
      throw new AppError('Ownership verification has already passed for this match.', 400, 'ALREADY_VERIFIED');
    }
    if (attempts.length >= MAX_ATTEMPTS || attempts.some((a) => a.is_locked)) {
      throw new AppError(
        'Maximum 2 verification attempts reached. This claim is locked and escalated to an administrator.',
        423,
        'CLAIM_LOCKED'
      );
    }

    const { data: questions } = await supabaseAdmin
      .from('verification_questions')
      .select('*')
      .eq('match_id', matchId)
      .order('question_order', { ascending: true });

    if (!questions || questions.length === 0) {
      throw new AppError('Generate verification questions before submitting answers.', 400, 'NO_QUESTIONS');
    }

    const attemptNumber = attempts.length + 1;
    const answerMap = {};
    for (const item of answers) {
      answerMap[item.questionId] = item.answer;
    }

    const questionsWithExpected = questions.map((q) => ({
      ...q,
      expected_answer_summary:
        (q.expected_answer_encrypted && decryptSecret(q.expected_answer_encrypted)) ||
        q.expected_answer_summary,
    }));

    let evaluation = null;
    if (geminiClient) {
      try {
        const prompt = buildVerificationEvaluationPrompt({
          questionsWithExpected,
          claimantAnswers: answerMap,
          attemptNumber,
        });
        evaluation = await callGeminiStructured({
          client: geminiClient,
          model: env.GEMINI_MODEL,
          prompt,
          responseSchema: GEMINI_SCHEMAS.verificationEvaluation,
          zodValidator: verificationEvaluationResponseSchema,
        });
      } catch (err) {
        logger.warn('Gemini answer evaluation fell back to local evaluator', {
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }

    if (!evaluation) {
      evaluation = evaluateAnswersLocally({
        questionsWithExpected,
        claimantAnswers: answerMap,
        attemptNumber,
        responseDurationSeconds,
      });
    }

    if (responseDurationSeconds !== undefined && responseDurationSeconds < 8) {
      if (!evaluation.fraud_indicators.includes('Suspiciously fast submission (<8s)')) {
        evaluation.fraud_indicators.push('Suspiciously fast submission (<8s)');
        evaluation.flag_for_admin_review = true;
      }
    }

    const passed = evaluation.verification_result === 'passed' && !evaluation.flag_for_admin_review;
    const shouldLock = !passed && attemptNumber >= MAX_ATTEMPTS;
    const storedResult = shouldLock ? 'locked' : evaluation.verification_result;

    const { data: savedAttempt, error: saveErr } = await supabaseAdmin
      .from('verification_answers')
      .insert({
        match_id: matchId,
        claimant_id: user.id,
        attempt_number: attemptNumber,
        submitted_answers: answerMap,
        evaluation_result: storedResult,
        confidence_score: evaluation.confidence_score,
        per_question_scores: evaluation.per_question_scores,
        ai_reasoning: evaluation.reasoning,
        flag_for_admin_review: evaluation.flag_for_admin_review || shouldLock,
        fraud_indicators: evaluation.fraud_indicators,
        response_duration_seconds: responseDurationSeconds ?? null,
        is_locked: shouldLock,
      })
      .select('*')
      .single();

    if (saveErr) throw new AppError(`Failed to save verification attempt: ${saveErr.message}`, 500, 'DB_ERROR');

    if (passed) {
      await Promise.all([
        supabaseAdmin.from('matches').update({ status: 'verified' }).eq('id', matchId),
        supabaseAdmin.from('lost_items').update({ status: 'verification_passed' }).eq('id', lostItem.id),
        supabaseAdmin.from('found_items').update({ status: 'verification_passed' }).eq('id', foundItem.id),
      ]);

      // Create recovery_case awaiting explicit finder approval
      await supabaseAdmin
        .from('recovery_cases')
        .upsert(
          {
            match_id: matchId,
            lost_item_id: lostItem.id,
            found_item_id: foundItem.id,
            owner_id: lostItem.user_id,
            finder_id: foundItem.user_id,
            status: 'verification_passed',
            finder_approved: false,
            contact_revealed: false,
          },
          { onConflict: 'match_id' }
        );

      if (notificationService) {
        await Promise.all([
          notificationService.notifyOnce({
            userId: foundItem.user_id,
            eventKey: `verification_passed_finder:${matchId}`,
            type: 'verification_result',
            title: 'Claimant Passed Ownership Verification',
            message: `The claimant passed verification for "${foundItem.title}". Review and approve handover to schedule pickup.`,
            relatedItemType: 'found',
            relatedItemId: foundItem.id,
            relatedMatchId: matchId,
          }),
          notificationService.notifyOnce({
            userId: lostItem.user_id,
            eventKey: `verification_passed_owner:${matchId}`,
            type: 'verification_result',
            title: 'Ownership Verification Passed',
            message: `Your answers passed evaluation (${Math.round(evaluation.confidence_score)}%). Awaiting finder approval before contact sharing or handover.`,
            relatedItemType: 'lost',
            relatedItemId: lostItem.id,
            relatedMatchId: matchId,
          }),
        ]);
      }
    } else if (shouldLock || evaluation.flag_for_admin_review) {
      await supabaseAdmin.from('matches').update({ status: 'disputed' }).eq('id', matchId);

      // Alert administrators for dispute/fraud review
      const { data: admins } = await supabaseAdmin
        .from('users')
        .select('id')
        .eq('role', 'admin')
        .eq('is_active', true);

      if (notificationService && admins) {
        for (const admin of admins) {
          await notificationService.notifyOnce({
            userId: admin.id,
            eventKey: `admin_dispute:${matchId}:attempt:${attemptNumber}`,
            type: 'admin_dispute',
            title: shouldLock ? 'Claim Locked — Admin Review Required' : 'Uncertain Verification Escalated',
            message: `Match ${matchId.slice(0, 8)} requires admin review (Attempt ${attemptNumber}/${MAX_ATTEMPTS}, result: ${storedResult}).`,
            relatedMatchId: matchId,
          });
        }
      }
    }

    if (agentService) {
      await agentService.writeAgentLog({
        stage: 'verification',
        agentName: 'Verification Agent',
        lostItemId: lostItem.id,
        foundItemId: foundItem.id,
        matchId,
        message: `Verification Agent evaluated attempt ${attemptNumber}/${MAX_ATTEMPTS}: ${storedResult} (${Math.round(
          evaluation.confidence_score
        )}%).`,
        status: passed ? 'success' : 'warning',
        metadata: {
          attemptNumber,
          result: storedResult,
          flaggedForAdmin: Boolean(evaluation.flag_for_admin_review || shouldLock),
          fraudIndicators: evaluation.fraud_indicators,
        },
      });
    }

    return {
      attempt: savedAttempt,
      attemptsRemaining: shouldLock || passed ? 0 : MAX_ATTEMPTS - attemptNumber,
      isLocked: shouldLock,
      matchStatus: passed ? 'verified' : shouldLock || evaluation.flag_for_admin_review ? 'disputed' : match.status,
      ownershipDisclaimer: OWNERSHIP_DISCLAIMER,
    };
  }

  async function getVerificationStatus(user, matchId) {
    const { match, lostItem, foundItem } = await loadMatchAndParticipants(matchId);
    const isParticipant = lostItem.user_id === user.id || foundItem.user_id === user.id;
    if (!isParticipant && user.role !== 'admin') {
      throw new AppError('Unauthorized to view verification status', 403, 'FORBIDDEN');
    }

    const [{ data: questions }, { data: attempts }] = await Promise.all([
      supabaseAdmin
        .from('verification_questions')
        .select('*')
        .eq('match_id', matchId)
        .order('question_order', { ascending: true }),
      supabaseAdmin
        .from('verification_answers')
        .select('*')
        .eq('match_id', matchId)
        .order('attempt_number', { ascending: true }),
    ]);

    const attemptRows = attempts || [];
    const passed = attemptRows.some((a) => a.evaluation_result === 'passed');
    const isLocked = attemptRows.some((a) => a.is_locked) || attemptRows.length >= MAX_ATTEMPTS && !passed;

    return {
      matchId,
      matchStatus: match.status,
      hasQuestions: Boolean(questions && questions.length > 0),
      questions: (questions || []).map(sanitizeQuestionForClaimant),
      attempts: attemptRows,
      attemptsUsed: attemptRows.length,
      maxAttempts: MAX_ATTEMPTS,
      attemptsRemaining: passed || isLocked ? 0 : Math.max(0, MAX_ATTEMPTS - attemptRows.length),
      passed,
      isLocked,
      isOwner: lostItem.user_id === user.id,
      isFinder: foundItem.user_id === user.id,
      ownershipDisclaimer: OWNERSHIP_DISCLAIMER,
      matchedSummary: {
        confidenceScore: Number(match.confidence_score || 0),
        classification: match.classification || 'possible',
        matchingCharacteristics: match.matching_characteristics || [],
        lostItem: {
          id: lostItem.id,
          title: lostItem.title,
          category: lostItem.category,
          locationLabel: lostItem.location_label,
          eventAt: lostItem.lost_at,
          publicSummary: lostItem.ai_public_summary || lostItem.public_description,
        },
        foundItem: {
          id: foundItem.id,
          title: foundItem.title,
          category: foundItem.category,
          locationLabel: foundItem.location_label,
          eventAt: foundItem.found_at,
          publicSummary: foundItem.ai_public_summary || foundItem.public_description,
        },
      },
    };
  }

  return {
    generateQuestions,
    getQuestionsForClaimant,
    submitAnswers,
    getVerificationStatus,
  };
}
