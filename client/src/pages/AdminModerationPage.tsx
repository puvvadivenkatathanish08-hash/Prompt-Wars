import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Flag, ShieldAlert, Unlock, XCircle } from 'lucide-react';
import { AppShell } from '../components/layout/AppShell';
import { StatusBadge } from '../components/common/StatusBadge';
import { CardSkeleton } from '../components/common/SkeletonLoader';
import { EmptyState } from '../components/common/EmptyState';
import { useToast } from '../components/common/ToastProvider';
import {
  listAdminDisputes,
  listAdminReports,
  moderateAdminReport,
  resolveAdminDispute,
} from '../services/admin.api';
import { ApiError } from '../services/api';

export function AdminModerationPage() {
  const { showToast } = useToast();
  const [tab, setTab] = useState<'disputes' | 'reports'>('disputes');
  const [disputes, setDisputes] = useState<Awaited<ReturnType<typeof listAdminDisputes>>>([]);
  const [reports, setReports] = useState<Awaited<ReturnType<typeof listAdminReports>>>([]);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [d, r] = await Promise.all([listAdminDisputes(), listAdminReports()]);
      setDisputes(d);
      setReports(r);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Unable to load moderation queue.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleResolveDispute = async (
    matchId: string,
    decision: 'approve_claim' | 'reject_match' | 'unlock_verification'
  ) => {
    const reason = window.prompt(`Enter audit reason for "${decision.replace('_', ' ')}":`);
    if (!reason || reason.trim().length < 3) return;
    try {
      await resolveAdminDispute(matchId, { decision, reason: reason.trim() });
      showToast('Dispute resolved and logged.', 'success');
      await loadData();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Failed to resolve dispute.', 'error');
    }
  };

  const handleModerateReport = async (
    itemType: 'lost' | 'found',
    id: string,
    moderationStatus: 'active' | 'flagged' | 'rejected'
  ) => {
    const reason = window.prompt(`Enter moderation reason to mark report ${moderationStatus}:`);
    if (!reason || reason.trim().length < 3) return;
    try {
      await moderateAdminReport(itemType, id, { moderationStatus, reason: reason.trim() });
      showToast(`Report marked ${moderationStatus}.`, 'success');
      await loadData();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Failed to moderate report.', 'error');
    }
  };

  return (
    <AppShell
      title="Moderation & Dispute Resolution"
      subtitle="Review locked ownership claims, fraud signals, and flagged reports"
    >
      <div className="space-y-6">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setTab('disputes')}
            className={`rounded-xl px-4 py-2 text-xs font-semibold transition ${
              tab === 'disputes'
                ? 'bg-navy-900 text-white dark:bg-violet-700'
                : 'bg-white text-slate-600 dark:bg-navy-900 dark:text-slate-300'
            }`}
          >
            Disputed Claims ({disputes.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('reports')}
            className={`rounded-xl px-4 py-2 text-xs font-semibold transition ${
              tab === 'reports'
                ? 'bg-navy-900 text-white dark:bg-violet-700'
                : 'bg-white text-slate-600 dark:bg-navy-900 dark:text-slate-300'
            }`}
          >
            Report Moderation ({reports.length})
          </button>
        </div>

        {loading ? (
          <div className="space-y-4">
            <CardSkeleton />
            <CardSkeleton />
          </div>
        ) : tab === 'disputes' ? (
          disputes.length === 0 ? (
            <EmptyState
              icon={<ShieldAlert className="h-6 w-6" />}
              title="No disputed or locked claims"
              description="Escalated ownership claims and fraud-flagged attempts appear here for administrator review."
            />
          ) : (
            <div className="space-y-4">
              {disputes.map((d) => (
                <div
                  key={d.id}
                  className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-navy-900/70"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-display text-sm font-bold text-navy-900 dark:text-white">
                        Match #{d.id.slice(0, 8)}
                      </span>
                      <StatusBadge label={d.status} variant="rose" dot />
                      <StatusBadge label={`${Math.round(d.confidence_score)}% match`} variant="violet" />
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => handleResolveDispute(d.id, 'approve_claim')}
                        className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Approve Claim
                      </button>
                      <button
                        type="button"
                        onClick={() => handleResolveDispute(d.id, 'unlock_verification')}
                        className="inline-flex items-center gap-1 rounded-xl bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-500"
                      >
                        <Unlock className="h-3.5 w-3.5" />
                        Unlock Verification
                      </button>
                      <button
                        type="button"
                        onClick={() => handleResolveDispute(d.id, 'reject_match')}
                        className="inline-flex items-center gap-1 rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-500"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Override / Reject
                      </button>
                    </div>
                  </div>

                  {d.attempts.length > 0 && (
                    <div className="mt-4 space-y-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                      {d.attempts.map((a) => (
                        <div key={a.id} className="rounded-xl bg-slate-50 p-3 text-xs dark:bg-navy-950/60">
                          <div className="flex justify-between font-semibold">
                            <span>
                              Attempt #{a.attempt_number}: {a.evaluation_result.toUpperCase()} (
                              {Math.round(a.confidence_score)}%)
                            </span>
                            {a.is_locked && <span className="text-rose-600">LOCKED</span>}
                          </div>
                          <p className="mt-1 text-slate-600 dark:text-slate-300">{a.ai_reasoning}</p>
                          {a.fraud_indicators?.length > 0 && (
                            <p className="mt-1 text-[11px] text-rose-600">
                              Fraud signals: {a.fraud_indicators.join(' • ')}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )
        ) : (
          <div className="space-y-3">
            {reports.map((r) => (
              <div
                key={`${r.itemType}-${r.id}`}
                className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 sm:flex-row sm:items-center dark:border-slate-800 dark:bg-navy-900/70"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge
                      label={r.itemType.toUpperCase()}
                      variant={r.itemType === 'lost' ? 'rose' : 'violet'}
                    />
                    <StatusBadge
                      label={r.moderation_status}
                      variant={
                        r.moderation_status === 'active'
                          ? 'emerald'
                          : r.moderation_status === 'flagged'
                            ? 'amber'
                            : 'rose'
                      }
                    />
                  </div>
                  <h3 className="mt-1 font-display text-sm font-bold text-navy-900 dark:text-white">
                    {r.title}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {r.category} &bull; {r.location_label}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => handleModerateReport(r.itemType, r.id, 'active')}
                    className="inline-flex items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Approve
                  </button>
                  <button
                    type="button"
                    onClick={() => handleModerateReport(r.itemType, r.id, 'flagged')}
                    className="inline-flex items-center gap-1 rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-700"
                  >
                    <Flag className="h-3.5 w-3.5" />
                    Flag
                  </button>
                  <button
                    type="button"
                    onClick={() => handleModerateReport(r.itemType, r.id, 'rejected')}
                    className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
