import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Compass, Sparkles } from 'lucide-react';
import { AppShell } from '../components/layout/AppShell';
import { MatchScoreCard } from '../components/matches/MatchScoreCard';
import { CardSkeleton } from '../components/common/SkeletonLoader';
import { EmptyState } from '../components/common/EmptyState';
import { useToast } from '../components/common/ToastProvider';
import { dismissMatch, listMatches } from '../services/matches.api';
import { ApiError } from '../services/api';
import type { MatchClassification, MatchRecord, MatchStatus } from '../types/match.types';

export function MatchResultsPage() {
  const { showToast } = useToast();
  const [matches, setMatches] = useState<MatchRecord[]>([]);
  const [classification, setClassification] = useState<'all' | MatchClassification>('all');
  const [status, setStatus] = useState<'all' | MatchStatus>('all');
  const [loading, setLoading] = useState(true);
  const [dismissingId, setDismissingId] = useState<string | null>(null);

  const loadMatches = useCallback(async () => {
    setLoading(true);
    try {
      const data = await listMatches({ classification, status });
      setMatches(data);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Unable to load AI matches.', 'error');
    } finally {
      setLoading(false);
    }
  }, [classification, status, showToast]);

  useEffect(() => {
    loadMatches();
  }, [loadMatches]);

  const handleDismiss = async (matchId: string) => {
    setDismissingId(matchId);
    try {
      await dismissMatch(matchId);
      showToast('Match dismissed.', 'info');
      await loadMatches();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Failed to dismiss match.', 'error');
    } finally {
      setDismissingId(null);
    }
  };

  return (
    <AppShell
      title="AI Match Results"
      subtitle="Hybrid lost-and-found candidate comparisons with transparent 5-signal scoring"
    >
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-navy-900/70">
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              aria-label="Filter by confidence tier"
              value={classification}
              onChange={(e) => setClassification(e.target.value as 'all' | MatchClassification)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 outline-none focus:border-violet-500 dark:border-slate-700 dark:bg-navy-950 dark:text-slate-200"
            >
              <option value="all">All Match Tiers</option>
              <option value="very_high">Very High (90–100)</option>
              <option value="high">High (75–89)</option>
              <option value="possible">Possible (50–74)</option>
            </select>

            <select
              aria-label="Filter by match status"
              value={status}
              onChange={(e) => setStatus(e.target.value as 'all' | MatchStatus)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 outline-none focus:border-violet-500 dark:border-slate-700 dark:bg-navy-950 dark:text-slate-200"
            >
              <option value="all">All Statuses</option>
              <option value="pending">Pending</option>
              <option value="verification_sent">Verification Sent</option>
              <option value="verified">Verified</option>
              <option value="rejected">Dismissed / Rejected</option>
            </select>
          </div>

          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {matches.length} candidate match{matches.length === 1 ? '' : 'es'}
          </span>
        </div>

        {loading ? (
          <div className="space-y-4">
            <CardSkeleton />
            <CardSkeleton />
          </div>
        ) : matches.length === 0 ? (
          <EmptyState
            icon={<Sparkles className="h-6 w-6" />}
            title="No AI matches found yet"
            description="Open one of your lost or found item reports and click 'Find AI Matches' to evaluate compatible candidates."
            action={
              <Link
                to="/dashboard"
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-navy-900 to-violet-700 px-4 py-2 text-xs font-semibold text-white"
              >
                <Compass className="h-4 w-4" />
                View Your Reports
              </Link>
            }
          />
        ) : (
          <div className="space-y-5">
            {matches.map((match) => (
              <MatchScoreCard
                key={match.id}
                match={match}
                onDismiss={handleDismiss}
                dismissing={dismissingId === match.id}
              />
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
