import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, CheckCheck, CheckCircle2, Radio, Sparkles } from 'lucide-react';
import { AppShell } from '../components/layout/AppShell';
import { StatusBadge } from '../components/common/StatusBadge';
import { CardSkeleton } from '../components/common/SkeletonLoader';
import { EmptyState } from '../components/common/EmptyState';
import { useToast } from '../components/common/ToastProvider';
import {
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  subscribeNotificationStream,
} from '../services/agent.api';
import { ApiError } from '../services/api';
import type { NotificationRecord } from '../types/agent.types';

export function NotificationsPage() {
  const { showToast } = useToast();
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [sseConnected, setSseConnected] = useState(false);

  const loadNotifications = useCallback(async () => {
    try {
      const res = await fetchNotifications({ unreadOnly, limit: 50 });
      setNotifications(res.notifications);
      setUnreadCount(res.unreadCount);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Unable to load notifications.', 'error');
    } finally {
      setLoading(false);
    }
  }, [unreadOnly, showToast]);

  useEffect(() => {
    loadNotifications();

    const unsubscribe = subscribeNotificationStream({
      onStatusChange: setSseConnected,
      onNotification: (notif) => {
        setNotifications((prev) => [notif, ...prev.filter((n) => n.id !== notif.id)]);
        setUnreadCount((c) => c + 1);
        showToast(notif.title, 'info');
      },
    });

    const pollTimer = setInterval(loadNotifications, 20000);
    return () => {
      unsubscribe();
      clearInterval(pollTimer);
    };
  }, [loadNotifications, showToast]);

  const handleMarkRead = async (id: string) => {
    try {
      await markNotificationRead(id);
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, is_read: true } : n))
      );
      setUnreadCount((c) => Math.max(0, c - 1));
    } catch {
      showToast('Failed to mark notification as read.', 'error');
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await markAllNotificationsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
      setUnreadCount(0);
      showToast('All notifications marked as read.', 'success');
    } catch {
      showToast('Failed to mark all as read.', 'error');
    }
  };

  return (
    <AppShell
      title="Notifications"
      subtitle="Real-time alerts from FindMate Recovery Agent, matches, and verifications"
    >
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-navy-900/70">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setUnreadOnly(false)}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
                !unreadOnly
                  ? 'bg-navy-900 text-white dark:bg-violet-700'
                  : 'bg-slate-100 text-slate-600 dark:bg-navy-950 dark:text-slate-300'
              }`}
            >
              All Alerts
            </button>
            <button
              type="button"
              onClick={() => setUnreadOnly(true)}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
                unreadOnly
                  ? 'bg-navy-900 text-white dark:bg-violet-700'
                  : 'bg-slate-100 text-slate-600 dark:bg-navy-950 dark:text-slate-300'
              }`}
            >
              Unread ({unreadCount})
            </button>

            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-600 dark:border-slate-700 dark:text-slate-300">
              <Radio
                className={`h-3 w-3 ${
                  sseConnected ? 'text-emerald-500' : 'text-amber-500'
                }`}
              />
              {sseConnected ? 'Live SSE Stream' : 'Polling Fallback'}
            </span>
          </div>

          {unreadCount > 0 && (
            <button
              type="button"
              onClick={handleMarkAllRead}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-violet-300 hover:text-violet-700 dark:border-slate-700 dark:bg-navy-950 dark:text-slate-200"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              Mark All Read
            </button>
          )}
        </div>

        {loading ? (
          <div className="space-y-3">
            <CardSkeleton />
            <CardSkeleton />
          </div>
        ) : notifications.length === 0 ? (
          <EmptyState
            icon={<Bell className="h-6 w-6" />}
            title="No notifications yet"
            description="When FindMate Recovery Agent detects a potential match or updates a verification, alerts appear here automatically."
            action={
              <Link
                to="/matches"
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-navy-900 to-violet-700 px-4 py-2 text-xs font-semibold text-white"
              >
                <Sparkles className="h-3.5 w-3.5" />
                View AI Match Results
              </Link>
            }
          />
        ) : (
          <div className="space-y-3">
            {notifications.map((notif) => (
              <div
                key={notif.id}
                className={`flex flex-col justify-between gap-3 rounded-2xl border p-4 transition sm:flex-row sm:items-center ${
                  notif.is_read
                    ? 'border-slate-200/80 bg-white dark:border-slate-800 dark:bg-navy-900/50'
                    : 'border-violet-300 bg-violet-50/50 shadow-xs dark:border-violet-700 dark:bg-violet-950/30'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge
                      label={notif.type.replace('_', ' ')}
                      variant={notif.is_read ? 'slate' : 'violet'}
                      dot={!notif.is_read}
                    />
                    <span className="text-[11px] text-slate-400">
                      {new Date(notif.created_at).toLocaleString()}
                    </span>
                  </div>
                  <h3 className="font-display text-sm font-bold text-navy-900 dark:text-white">
                    {notif.title}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300">{notif.message}</p>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  {notif.related_match_id && (
                    <Link
                      to={
                        notif.type === 'verification_requested' || notif.type === 'verification_result'
                          ? `/verification/${notif.related_match_id}`
                          : notif.type === 'recovery_update'
                            ? `/recovery/${notif.related_match_id}`
                            : '/matches'
                      }
                      className="rounded-xl bg-navy-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-navy-800 dark:bg-violet-700"
                    >
                      {notif.type === 'verification_requested'
                        ? 'Answer Questions'
                        : notif.type === 'verification_result'
                          ? 'View Verification'
                          : notif.type === 'recovery_update'
                            ? 'Track Recovery'
                            : 'Review Match'}
                    </Link>
                  )}
                  {!notif.is_read && (
                    <button
                      type="button"
                      onClick={() => handleMarkRead(notif.id)}
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-emerald-300 hover:text-emerald-700 dark:border-slate-700 dark:bg-navy-950 dark:text-slate-200"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Mark read
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
