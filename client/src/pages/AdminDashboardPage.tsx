import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, Shield, Users } from 'lucide-react';
import { AppShell } from '../components/layout/AppShell';
import { AnalyticsCharts } from '../components/common/AnalyticsCharts';
import { StatusBadge } from '../components/common/StatusBadge';
import { CardSkeleton } from '../components/common/SkeletonLoader';
import { useToast } from '../components/common/ToastProvider';
import {
  fetchAdminOverview,
  fetchAdminSystemLogs,
  listAdminUsers,
  updateAdminUserStatus,
  type AdminOverview,
} from '../services/admin.api';
import { ApiError } from '../services/api';

export function AdminDashboardPage() {
  const { showToast } = useToast();
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [users, setUsers] = useState<Awaited<ReturnType<typeof listAdminUsers>>>([]);
  const [logs, setLogs] = useState<Awaited<ReturnType<typeof fetchAdminSystemLogs>> | null>(null);
  const [loading, setLoading] = useState(true);

  const loadAdminData = useCallback(async () => {
    try {
      const [ov, u, l] = await Promise.all([
        fetchAdminOverview(),
        listAdminUsers(),
        fetchAdminSystemLogs(),
      ]);
      setOverview(ov);
      setUsers(u);
      setLogs(l);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Unable to load admin console.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadAdminData();
  }, [loadAdminData]);

  const handleToggleUserActive = async (userId: string, currentActive: boolean) => {
    const reason = window.prompt(
      `Enter audit reason to ${currentActive ? 'suspend' : 'reactivate'} this user:`
    );
    if (!reason || reason.trim().length < 3) return;
    try {
      await updateAdminUserStatus(userId, { isActive: !currentActive, reason: reason.trim() });
      showToast('User status updated and logged.', 'success');
      await loadAdminData();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Failed to update user.', 'error');
    }
  };

  return (
    <AppShell
      title="Administrator Dashboard"
      subtitle="Platform analytics, user management, system audit logs, and global AI agent logs"
    >
      {loading ? (
        <div className="space-y-4">
          <CardSkeleton />
          <CardSkeleton />
        </div>
      ) : (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-gradient-to-r from-navy-900 to-violet-900 p-5 text-white">
            <div className="flex items-center gap-2.5">
              <Shield className="h-5 w-5 text-violet-300" />
              <div>
                <h2 className="font-display text-lg font-bold">Admin Operations Center</h2>
                <p className="text-xs text-slate-300">
                  Every administrative action is recorded in both admin_actions and immutable audit_logs.
                </p>
              </div>
            </div>
            <Link
              to="/admin/moderation"
              className="rounded-xl bg-white px-4 py-2 text-xs font-semibold text-navy-900 transition hover:bg-violet-50"
            >
              Open Moderation &amp; Disputes &rarr;
            </Link>
          </div>

          {overview && (
            <>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                <div className="rounded-2xl border border-slate-200/80 bg-white p-4 dark:border-slate-800 dark:bg-navy-900/70">
                  <span className="text-xs text-slate-500">Users (Active)</span>
                  <p className="mt-1 font-display text-2xl font-bold text-navy-900 dark:text-white">
                    {overview.kpis.totalUsers}{' '}
                    <span className="text-sm font-normal text-emerald-600">
                      ({overview.kpis.activeUsers})
                    </span>
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-200/80 bg-white p-4 dark:border-slate-800 dark:bg-navy-900/70">
                  <span className="text-xs text-slate-500">Lost / Found Reports</span>
                  <p className="mt-1 font-display text-2xl font-bold text-navy-900 dark:text-white">
                    {overview.kpis.totalLost} / {overview.kpis.totalFound}
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-200/80 bg-white p-4 dark:border-slate-800 dark:bg-navy-900/70">
                  <span className="text-xs text-slate-500">Total AI Matches</span>
                  <p className="mt-1 font-display text-2xl font-bold text-violet-600">
                    {overview.kpis.totalMatches}
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-200/80 bg-white p-4 dark:border-slate-800 dark:bg-navy-900/70">
                  <span className="text-xs text-slate-500">Disputed Claims</span>
                  <p className="mt-1 font-display text-2xl font-bold text-rose-600">
                    {overview.kpis.disputedMatches}
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-200/80 bg-white p-4 dark:border-slate-800 dark:bg-navy-900/70">
                  <span className="text-xs text-slate-500">Recovery Rate</span>
                  <p className="mt-1 font-display text-2xl font-bold text-emerald-600">
                    {overview.kpis.recoverySuccessRate}%
                  </p>
                </div>
              </div>

              <AnalyticsCharts
                byCategory={overview.charts.byCategory}
                byMatchStatus={overview.charts.byMatchStatus}
                recoveryOutcomes={overview.charts.recoveryOutcomes}
              />
            </>
          )}

          {/* User Management */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-navy-900/70">
            <div className="mb-4 flex items-center gap-2">
              <Users className="h-4 w-4 text-violet-600" />
              <h3 className="font-display text-base font-bold text-navy-900 dark:text-white">
                User Management
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
                  <tr>
                    <th className="py-2 pr-4">Name</th>
                    <th className="py-2 pr-4">Email</th>
                    <th className="py-2 pr-4">Role</th>
                    <th className="py-2 pr-4">Status</th>
                    <th className="py-2">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {users.map((u) => (
                    <tr key={u.id}>
                      <td className="py-2.5 pr-4 font-semibold text-navy-900 dark:text-white">
                        {u.full_name}
                      </td>
                      <td className="py-2.5 pr-4 text-slate-600 dark:text-slate-300">{u.email}</td>
                      <td className="py-2.5 pr-4">
                        <StatusBadge
                          label={u.role}
                          variant={u.role === 'admin' ? 'violet' : 'navy'}
                        />
                      </td>
                      <td className="py-2.5 pr-4">
                        <StatusBadge
                          label={u.is_active ? 'Active' : 'Suspended'}
                          variant={u.is_active ? 'emerald' : 'rose'}
                        />
                      </td>
                      <td className="py-2.5">
                        <button
                          type="button"
                          onClick={() => handleToggleUserActive(u.id, u.is_active)}
                          className="rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-violet-400 dark:border-slate-700 dark:text-slate-200"
                        >
                          {u.is_active ? 'Suspend' : 'Activate'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* System & Agent Logs */}
          {logs && (
            <div className="grid gap-6 lg:grid-cols-2">
              <div className="rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-navy-900/70">
                <div className="mb-3 flex items-center gap-2">
                  <Activity className="h-4 w-4 text-violet-600" />
                  <h3 className="font-display text-sm font-bold text-navy-900 dark:text-white">
                    System Audit &amp; Admin Logs
                  </h3>
                </div>
                <div className="max-h-72 space-y-2 overflow-y-auto text-xs">
                  {logs.auditLogs.map((l) => (
                    <div
                      key={l.id}
                      className="rounded-xl bg-slate-50 p-2.5 dark:bg-navy-950/60"
                    >
                      <div className="flex justify-between font-semibold text-navy-900 dark:text-white">
                        <span>{l.action}</span>
                        <span className="text-[11px] text-slate-400">
                          {new Date(l.created_at).toLocaleString()}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500">
                        Resource: {l.resource_type} &bull; Role: {l.actor_role || 'system'}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-navy-900/70">
                <div className="mb-3 flex items-center gap-2">
                  <Activity className="h-4 w-4 text-emerald-600" />
                  <h3 className="font-display text-sm font-bold text-navy-900 dark:text-white">
                    Global FindMate Agent Logs
                  </h3>
                </div>
                <div className="max-h-72 space-y-2 overflow-y-auto text-xs">
                  {logs.agentLogs.map((l) => (
                    <div
                      key={l.id}
                      className="rounded-xl bg-slate-50 p-2.5 dark:bg-navy-950/60"
                    >
                      <div className="flex justify-between font-semibold text-navy-900 dark:text-white">
                        <span>{l.agent_name}</span>
                        <span className="text-[11px] text-slate-400">
                          {new Date(l.created_at).toLocaleString()}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300">
                        {l.message}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </AppShell>
  );
}
