import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Loader2,
  Lock,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { AppShell } from '../components/layout/AppShell';
import { StatusBadge } from '../components/common/StatusBadge';
import { CardSkeleton } from '../components/common/SkeletonLoader';
import { EmptyState } from '../components/common/EmptyState';
import { useToast } from '../components/common/ToastProvider';
import { listMatches } from '../services/matches.api';
import {
  generateVerificationQuestions,
  getVerificationStatus,
  submitVerificationAnswers,
} from '../services/verification.api';
import { ApiError } from '../services/api';
import type { MatchRecord } from '../types/match.types';
import type { VerificationStatusResponse } from '../types/verification.types';

export function VerificationPage() {
  const { matchId } = useParams<{ matchId?: string }>();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [matches, setMatches] = useState<MatchRecord[]>([]);
  const [statusData, setStatusData] = useState<VerificationStatusResponse | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const startedAtRef = useRef<number>(Date.now());

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      if (!matchId) {
        const list = await listMatches();
        setMatches(list.filter((m) => m.status !== 'rejected'));
        setStatusData(null);
      } else {
        const res = await getVerificationStatus(matchId);
        setStatusData(res);
        startedAtRef.current = Date.now();
      }
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Unable to load verification details.');
    } finally {
      setLoading(false);
    }
  }, [matchId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleGenerate = async () => {
    if (!matchId) return;
    setGenerating(true);
    setErrorMsg(null);
    try {
      await generateVerificationQuestions(matchId);
      showToast('Verification challenge questions generated!', 'success');
      await loadData();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Failed to generate questions.');
    } finally {
      setGenerating(false);
    }
  };

  const handleSubmitAnswers = async (e: FormEvent) => {
    e.preventDefault();
    if (!matchId || !statusData) return;

    const payloadAnswers = statusData.questions.map((q) => ({
      questionId: q.id,
      answer: (answers[q.id] || '').trim(),
    }));

    if (payloadAnswers.some((a) => !a.answer)) {
      setErrorMsg('Please answer all verification questions before submitting.');
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    const elapsedSeconds = Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000));

    try {
      const res = await submitVerificationAnswers(matchId, {
        answers: payloadAnswers,
        responseDurationSeconds: elapsedSeconds,
      });
      if (res.isLocked) {
        showToast('Claim locked after 2 attempts and escalated to an administrator.', 'error');
      } else if (res.matchStatus === 'verified') {
        showToast('Ownership verification passed! Awaiting finder approval.', 'success');
      } else {
        showToast('Verification evaluated. Review the feedback below.', 'info');
      }
      setAnswers({});
      await loadData();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Unable to submit answers.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell
      title="Ownership Verification"
      subtitle="Answer hidden-detail questions to verify ownership before handover approval"
    >
      {loading ? (
        <div className="space-y-4">
          <CardSkeleton />
          <CardSkeleton />
        </div>
      ) : !matchId ? (
        <div className="space-y-4">
          {matches.length === 0 ? (
            <EmptyState
              icon={<ShieldCheck className="h-6 w-6" />}
              title="No active matches ready for verification"
              description="Once FindMate AI detects a candidate match, you can start ownership verification here."
              action={
                <Link
                  to="/matches"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-navy-900 to-violet-700 px-4 py-2 text-xs font-semibold text-white"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  View AI Matches
                </Link>
              }
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {matches.map((m) => (
                <div
                  key={m.id}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-navy-900/70"
                >
                  <div>
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <StatusBadge
                        label={`${Math.round(m.confidenceScore)}% Match`}
                        variant="violet"
                      />
                      <StatusBadge label={m.status.replace('_', ' ')} variant="navy" />
                    </div>
                    <h2 className="font-display text-base font-bold text-navy-900 dark:text-white">
                      {m.lostItem?.title || 'Lost Item'} &harr; {m.foundItem?.title || 'Found Item'}
                    </h2>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      {m.lostItem?.locationLabel}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate(`/verification/${m.id}`)}
                    className="mt-4 inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-navy-900 to-violet-700 px-4 py-2 text-xs font-semibold text-white"
                  >
                    Open Verification
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : !statusData ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-200">
          {errorMsg || 'Verification record unavailable.'}
        </div>
      ) : (
        <div className="mx-auto max-w-3xl space-y-6">
          {/* Disclaimer & Attempt Status */}
          <div className="rounded-2xl border border-amber-200 bg-amber-50/80 p-4 text-xs text-amber-950 dark:border-amber-800/60 dark:bg-amber-950/35 dark:text-amber-200">
            <div className="flex items-start gap-2.5">
              <Scale className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <p className="font-semibold">Human-in-the-Loop Ownership Rule</p>
                <p className="mt-0.5">{statusData.ownershipDisclaimer}</p>
              </div>
            </div>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800 dark:border-rose-800/70 dark:bg-rose-950/40 dark:text-rose-200"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Status Summary Card */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-navy-900/70">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge
                  label={`Match Status: ${statusData.matchStatus.replace('_', ' ')}`}
                  variant={statusData.passed ? 'emerald' : statusData.isLocked ? 'rose' : 'violet'}
                  dot
                />
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Attempts used: {statusData.attemptsUsed} / {statusData.maxAttempts}
                </span>
              </div>
            </div>

            {!statusData.hasQuestions && (
              <button
                type="button"
                disabled={generating}
                onClick={handleGenerate}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-navy-900 to-violet-700 px-4 py-2 text-xs font-semibold text-white disabled:opacity-60"
              >
                {generating ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ShieldCheck className="h-3.5 w-3.5" />
                )}
                Send Verification Questions
              </button>
            )}
          </div>

          {/* Matched Item Context Card */}
          {statusData.matchedSummary && (
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-navy-900/70">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-sm font-bold text-navy-900 dark:text-white">
                  Matched Item Details
                </h2>
                <StatusBadge
                  label={`${Math.round(statusData.matchedSummary.confidenceScore)}% Match`}
                  variant="violet"
                />
              </div>
              <div className="grid gap-3 text-xs sm:grid-cols-2">
                <div className="rounded-xl bg-slate-50 p-3 dark:bg-navy-950/60">
                  <span className="font-bold text-rose-600 dark:text-rose-400">Your Lost Report</span>
                  <p className="mt-1 font-semibold text-navy-900 dark:text-white">
                    {statusData.matchedSummary.lostItem.title}
                  </p>
                  <p className="mt-0.5 text-slate-600 dark:text-slate-300">
                    {statusData.matchedSummary.lostItem.publicSummary}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500">
                    Area: {statusData.matchedSummary.lostItem.locationLabel}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 p-3 dark:bg-navy-950/60">
                  <span className="font-bold text-violet-600 dark:text-violet-400">Matched Found Report</span>
                  <p className="mt-1 font-semibold text-navy-900 dark:text-white">
                    {statusData.matchedSummary.foundItem.title}
                  </p>
                  <p className="mt-0.5 text-slate-600 dark:text-slate-300">
                    {statusData.matchedSummary.foundItem.publicSummary}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500">
                    Area: {statusData.matchedSummary.foundItem.locationLabel}
                  </p>
                </div>
              </div>
              {statusData.matchedSummary.matchingCharacteristics.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {statusData.matchedSummary.matchingCharacteristics.map((ch) => (
                    <span
                      key={ch}
                      className="rounded-lg bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
                    >
                      {ch}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          {statusData.isLocked && (
            <div className="flex items-start gap-3 rounded-2xl border border-rose-300 bg-rose-50 p-5 text-sm text-rose-900 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-100">
              <Lock className="mt-0.5 h-5 w-5 shrink-0" />
              <div>
                <p className="font-bold">Claim Locked &amp; Escalated to Administrator</p>
                <p className="mt-1 text-xs">
                  The maximum of 2 verification attempts has been reached without passing. An administrator will review this dispute.
                </p>
              </div>
            </div>
          )}

          {statusData.passed && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-300 bg-emerald-50 p-5 text-sm text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-100">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" />
                <div>
                  <p className="font-bold">Ownership Verification Passed</p>
                  <p className="mt-1 text-xs">
                    Waiting for explicit finder approval before contact details or handover pickup codes are unlocked.
                  </p>
                </div>
              </div>
              <Link
                to={`/recovery/${matchId}`}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-500"
              >
                Open Recovery Tracking
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          )}

          {/* Finder View: Confirmation that questions were sent to Lost Owner */}
          {statusData.hasQuestions &&
            statusData.isFinder &&
            !statusData.isOwner &&
            !statusData.passed &&
            !statusData.isLocked && (
              <div className="space-y-3 rounded-2xl border border-violet-200 bg-violet-50/60 p-5 text-xs dark:border-violet-800 dark:bg-violet-950/30">
                <p className="font-bold text-violet-900 dark:text-violet-200">
                  Verification Request Sent to Lost-Item Owner
                </p>
                <p className="text-violet-800 dark:text-violet-300">
                  The following {statusData.questions.length} questions are now displayed to the user who lost the item. You will be notified once they submit their answers.
                </p>
                <ul className="list-inside list-decimal space-y-1 text-slate-700 dark:text-slate-300">
                  {statusData.questions.map((q) => (
                    <li key={q.id}>{q.questionText}</li>
                  ))}
                </ul>
              </div>
            )}

          {/* Question Submission Form (Owner only, when not passed or locked) */}
          {statusData.hasQuestions &&
            statusData.isOwner &&
            !statusData.passed &&
            !statusData.isLocked && (
              <form
                onSubmit={handleSubmitAnswers}
                className="space-y-5 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-navy-900/70"
              >
                <h2 className="font-display text-lg font-bold text-navy-900 dark:text-white">
                  Challenge Questions ({statusData.attemptsRemaining} attempt remaining)
                </h2>

                {statusData.questions.map((q) => (
                  <div key={q.id} className="space-y-1.5">
                    <label
                      htmlFor={`q-${q.id}`}
                      className="block text-sm font-medium text-slate-800 dark:text-slate-100"
                    >
                      <span className="mr-1.5 font-bold text-violet-600 dark:text-violet-400">
                        Q{q.questionOrder}.
                      </span>
                      {q.questionText}
                    </label>
                    <textarea
                      id={`q-${q.id}`}
                      rows={2}
                      required
                      value={answers[q.id] || ''}
                      onChange={(e) => setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
                      placeholder="Enter your specific answer..."
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 dark:border-slate-700 dark:bg-navy-950 dark:text-white"
                    />
                  </div>
                ))}

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-navy-900 to-violet-700 px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:opacity-95 disabled:opacity-60"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Evaluating Answers...
                    </>
                  ) : (
                    <>
                      Submit Verification Answers
                      <ShieldCheck className="h-4 w-4" />
                    </>
                  )}
                </button>
              </form>
            )}

          {/* Attempt History */}
          {statusData.attempts.length > 0 && (
            <div className="space-y-3">
              <h3 className="font-display text-base font-bold text-navy-900 dark:text-white">
                Evaluation History
              </h3>
              {statusData.attempts.map((att) => (
                <div
                  key={att.id}
                  className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-navy-900/70"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-navy-900 dark:text-white">
                        Attempt #{att.attempt_number}
                      </span>
                      <StatusBadge
                        label={`${att.evaluation_result.toUpperCase()} (${Math.round(att.confidence_score)}%)`}
                        variant={
                          att.evaluation_result === 'passed'
                            ? 'emerald'
                            : att.evaluation_result === 'uncertain'
                              ? 'amber'
                              : 'rose'
                        }
                      />
                    </div>
                    {att.flag_for_admin_review && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 dark:text-amber-300">
                        <ShieldAlert className="h-3.5 w-3.5" />
                        Flagged for Admin Review
                      </span>
                    )}
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    {att.ai_reasoning}
                  </p>
                  {att.fraud_indicators && att.fraud_indicators.length > 0 && (
                    <p className="mt-2 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                      Signals: {att.fraud_indicators.join(' • ')}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </AppShell>
  );
}
