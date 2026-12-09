import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  Bell,
  CheckCircle2,
  Compass,
  Layers,
  PackageCheck,
  PackagePlus,
  PackageSearch,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { AppShell } from '../components/layout/AppShell';
import { useAuth } from '../context/AuthContext';
import { fetchHealth } from '../services/auth.api';
import { listMyFoundItems, listMyLostItems } from '../services/items.api';
import { fetchDashboardSummary, type DashboardSummary } from '../services/admin.api';
import { StatusBadge } from '../components/common/StatusBadge';
import { CardSkeleton } from '../components/common/SkeletonLoader';
import { EmptyState } from '../components/common/EmptyState';
import { ItemCard } from '../components/items/ItemCard';
import { AgentTimeline } from '../components/agent/AgentTimeline';
import { AnalyticsCharts } from '../components/common/AnalyticsCharts';
import type { HealthStatus } from '../types/auth.types';
import type { AuthorizedItem } from '../types/item.types';

const ROADMAP_PHASES = [
  { phase: 1, title: 'Project Structure, SQL Schema & Auth/RBAC', status: 'Completed' },
  { phase: 2, title: 'Lost/Found Reporting, Leaflet Map & EXIF-Safe Uploads', status: 'Completed' },
  { phase: 3, title: 'Gemini Multimodal Analysis & Structured Attributes', status: 'Completed' },
  { phase: 4, title: 'Hybrid Matching Engine & Confidence Breakdown', status: 'Completed' },
  { phase: 5, title: 'FindMate Recovery Agent, Activity Logs & SSE Alerts', status: 'Completed' },
  { phase: 6, title: 'Ownership Verification & Fraud Escalation', status: 'Completed' },
  { phase: 7, title: 'Recovery Workflow, Handover OTP/QR & Masked Chat', status: 'Completed' },
  { phase: 8, title: 'Admin Dashboard, Analytics & Security Hardening', status: 'Completed' },
  { phase: 9, title: '25–30 Demo Reports & Library Wallet End-to-End Test', status: 'Completed' },
];

export function DashboardPage() {
  const { user, isAdmin } = useAuth();
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [myLost, setMyLost] = useState<AuthorizedItem[]>([]);
  const [myFound, setMyFound] = useState<AuthorizedItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      fetchHealth().catch(() => null),
      fetchDashboardSummary().catch(() => null),
      listMyLostItems().catch(() => []),
      listMyFoundItems().catch(() => []),
    ])
      .then(([h, sum, lost, found]) => {
        setHealth(h);
        setSummary(sum);
        setMyLost(lost);
        setMyFound(found);
      })
      .finally(() => setLoading(false));
  }, []);

  const combinedReports = [...myLost, ...myFound].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );

  const kpis = summary?.kpis || {
    totalLost: myLost.length,
    totalFound: myFound.length,
    potentialMatches: 0,
    verifiedMatches: 0,
    recoveredItems: 0,
    recoveryRate: 0,
  };

  return (
    <AppShell
      title="User Dashboard"
      subtitle="Interactive recovery analytics, matches, notifications, and AI agent activity"
    >
      <div className="space-y-6">
        {/* Welcome & Quick Actions Banner */}
        <section className="rounded-2xl bg-gradient-to-r from-navy-900 via-navy-800 to-violet-900 p-6 text-white shadow-md sm:p-8">
          <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
            <div>
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <StatusBadge label={`Role: ${user?.role ?? 'user'}`} variant="violet" />
                {isAdmin && (
                  <Link
                    to="/admin"
                    className="rounded-full bg-white/15 px-2.5 py-0.5 text-xs font-semibold text-white hover:bg-white/25"
                  >
                    Open Admin Console &rarr;
                  </Link>
                )}
              </div>
              <h2 className="font-display text-2xl font-bold">Welcome, {user?.fullName}</h2>
              <p className="mt-1 max-w-2xl text-sm text-slate-300">
                Track your lost &amp; found items, review AI-scored candidate matches, verify ownership, and coordinate safe handovers.
              </p>
            </div>

            <div className="flex flex-wrap gap-2.5">
              <Link
                to="/report-lost"
                className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-navy-900 shadow-xs transition hover:bg-violet-50"
              >
                <PackageSearch className="h-4 w-4 text-rose-600" />
                Report Lost Item
              </Link>
              <Link
                to="/report-found"
                className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-violet-500"
              >
                <PackagePlus className="h-4 w-4" />
                Report Found Item
              </Link>
              <Link
                to="/browse"
                className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/15"
              >
                <Compass className="h-4 w-4" />
                Browse Items
              </Link>
            </div>
          </div>
        </section>

        {/* KPI Cards */}
        {loading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <CardSkeleton />
            <CardSkeleton />
            <CardSkeleton />
            <CardSkeleton />
            <CardSkeleton />
          </div>
        ) : (
          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-navy-900/70">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Lost Items
              </span>
              <p className="mt-2 font-display text-2xl font-bold text-navy-900 dark:text-white">
                {kpis.totalLost}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-navy-900/70">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Found Items
              </span>
              <p className="mt-2 font-display text-2xl font-bold text-navy-900 dark:text-white">
                {kpis.totalFound}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-navy-900/70">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Potential Matches
              </span>
              <p className="mt-2 font-display text-2xl font-bold text-violet-600 dark:text-violet-400">
                {kpis.potentialMatches}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-navy-900/70">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Verified Matches
              </span>
              <p className="mt-2 font-display text-2xl font-bold text-emerald-600 dark:text-emerald-400">
                {kpis.verifiedMatches}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-navy-900/70">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Recovered ({kpis.recoveryRate}%)
              </span>
              <p className="mt-2 flex items-center gap-1.5 font-display text-2xl font-bold text-emerald-600 dark:text-emerald-400">
                <PackageCheck className="h-5 w-5" />
                {kpis.recoveredItems}
              </p>
            </div>
          </section>
        )}

        {health && !health.capabilities.database.connected && (
          <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
            <div>
              <p className="font-semibold">Supabase Setup Required for Live Persistence</p>
              <p className="mt-0.5 text-xs">
                Add your Supabase project credentials to <code className="rounded bg-amber-100 px-1 py-0.5 dark:bg-amber-900">server/.env</code> and run the 6 SQL migrations in <code className="rounded bg-amber-100 px-1 py-0.5 dark:bg-amber-900">supabase/migrations/</code>.
              </p>
            </div>
          </div>
        )}

        {/* Recharts Analytics */}
        {summary && (
          <AnalyticsCharts
            byCategory={summary.charts.byCategory}
            byMatchStatus={summary.charts.byMatchStatus}
            recoveryOutcomes={summary.charts.recoveryOutcomes}
          />
        )}

        {/* Recent Matches & Notifications */}
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-navy-900/70">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-violet-600" />
                <h3 className="font-display text-base font-bold text-navy-900 dark:text-white">
                  Recent Matches
                </h3>
              </div>
              <Link to="/matches" className="text-xs font-semibold text-violet-600 hover:underline">
                View all &rarr;
              </Link>
            </div>
            {!summary || summary.recentMatches.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-400">
                No matches detected for your reports yet.
              </p>
            ) : (
              <div className="space-y-2.5">
                {summary.recentMatches.map((m) => (
                  <Link
                    key={m.id}
                    to={`/verification/${m.id}`}
                    className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/60 p-3 text-xs transition hover:border-violet-300 dark:border-slate-800 dark:bg-navy-950/50"
                  >
                    <span className="font-semibold text-navy-900 dark:text-white">
                      Match #{m.id.slice(0, 8)}
                    </span>
                    <div className="flex items-center gap-2">
                      <StatusBadge label={`${Math.round(m.confidence_score)}%`} variant="violet" />
                      <StatusBadge label={m.status.replace('_', ' ')} variant="navy" />
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-navy-900/70">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Bell className="h-4 w-4 text-violet-600" />
                <h3 className="font-display text-base font-bold text-navy-900 dark:text-white">
                  Recent Notifications
                </h3>
              </div>
              <Link
                to="/notifications"
                className="text-xs font-semibold text-violet-600 hover:underline"
              >
                Open center &rarr;
              </Link>
            </div>
            {!summary || summary.recentNotifications.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-400">No recent notifications.</p>
            ) : (
              <div className="space-y-2.5">
                {summary.recentNotifications.map((n) => (
                  <div
                    key={n.id}
                    className="rounded-xl border border-slate-100 bg-slate-50/60 p-3 text-xs dark:border-slate-800 dark:bg-navy-950/50"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-navy-900 dark:text-white">{n.title}</span>
                      {!n.is_read && <StatusBadge label="New" variant="violet" />}
                    </div>
                    <p className="mt-1 line-clamp-1 text-slate-500">{n.message}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* My Reports Section */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-lg font-bold text-navy-900 dark:text-white">
              Your Recent Lost &amp; Found Reports
            </h3>
            <Link
              to="/browse"
              className="text-xs font-semibold text-violet-600 hover:text-violet-500 dark:text-violet-400"
            >
              Browse community reports &rarr;
            </Link>
          </div>

          {loading ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <CardSkeleton />
              <CardSkeleton />
              <CardSkeleton />
            </div>
          ) : combinedReports.length === 0 ? (
            <EmptyState
              icon={<PackageSearch className="h-6 w-6" />}
              title="No reports submitted yet"
              description="Report a lost or found item with approximate map coordinates and photos to get started."
              action={
                <div className="flex flex-wrap justify-center gap-2.5">
                  <Link
                    to="/report-lost"
                    className="rounded-xl bg-gradient-to-r from-navy-900 to-violet-700 px-4 py-2 text-xs font-semibold text-white"
                  >
                    Report Lost Item
                  </Link>
                  <Link
                    to="/report-found"
                    className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-navy-900 dark:text-slate-200"
                  >
                    Report Found Item
                  </Link>
                </div>
              }
            />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {combinedReports.slice(0, 6).map((item) => (
                <ItemCard key={`${item.itemType}-${item.id}`} item={item} />
              ))}
            </div>
          )}
        </section>

        {/* Live AI Agent Activity Feed */}
        <AgentTimeline limit={8} title="Recent AI Agent Activity" />

        {/* Development Phases Tracker */}
        <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-navy-900/70">
          <div className="mb-5 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <Layers className="h-5 w-5 text-violet-600 dark:text-violet-400" />
              <h3 className="font-display text-lg font-bold text-navy-900 dark:text-white">
                FindMate AI Staged Implementation Roadmap
              </h3>
            </div>
            <StatusBadge label="Phase 9 / 9" variant="emerald" />
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {ROADMAP_PHASES.map((item) => (
              <div
                key={item.phase}
                className={`flex items-start gap-3 rounded-xl border p-3.5 ${
                  item.status === 'Completed'
                    ? 'border-emerald-200 bg-emerald-50/50 dark:border-emerald-800/60 dark:bg-emerald-950/25'
                    : item.status === 'Next Up'
                      ? 'border-violet-200 bg-violet-50/50 dark:border-violet-800/60 dark:bg-violet-950/25'
                      : 'border-slate-200 bg-slate-50/50 dark:border-slate-800 dark:bg-navy-950/40'
                }`}
              >
                {item.status === 'Completed' ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <Activity className="mt-0.5 h-4 w-4 shrink-0 text-slate-400 dark:text-slate-500" />
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                      Phase {item.phase}
                    </span>
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                      {item.status}
                    </span>
                  </div>
                  <p className="mt-1 text-xs font-medium text-slate-800 dark:text-slate-200">
                    {item.title}
                  </p>
                </div>
              </div>
            ))}
          </div>
          <div className="mt-4 flex items-center gap-2 text-xs text-slate-500">
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
            <span>Platform security hardening, RBAC, rate limiting, and audit logs active.</span>
          </div>
        </section>
      </div>
    </AppShell>
  );
}
