import { useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Bell,
  Compass,
  LayoutDashboard,
  LogOut,
  Menu,
  PackageCheck,
  PackagePlus,
  PackageSearch,
  Radar,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  UserCircle,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { ThemeToggle } from '../common/ThemeToggle';
import { StatusBadge } from '../common/StatusBadge';
import { useToast } from '../common/ToastProvider';
import { fetchNotifications, subscribeNotificationStream } from '../../services/agent.api';

interface NavItem {
  to: string;
  label: string;
  icon: ReactNode;
  badgeKey?: 'notifications';
}

const ACTIVE_NAV: NavItem[] = [
  { to: '/dashboard', label: 'Dashboard', icon: <LayoutDashboard className="h-4 w-4" /> },
  { to: '/report-lost', label: 'Report Lost Item', icon: <PackageSearch className="h-4 w-4" /> },
  { to: '/report-found', label: 'Report Found Item', icon: <PackagePlus className="h-4 w-4" /> },
  { to: '/browse', label: 'Browse Items', icon: <Compass className="h-4 w-4" /> },
  { to: '/matches', label: 'AI Match Results', icon: <Sparkles className="h-4 w-4" /> },
  { to: '/verification', label: 'Ownership Verification', icon: <ShieldCheck className="h-4 w-4" /> },
  { to: '/recovery', label: 'Recovery Tracking', icon: <PackageCheck className="h-4 w-4" /> },
  {
    to: '/notifications',
    label: 'Notifications',
    icon: <Bell className="h-4 w-4" />,
    badgeKey: 'notifications',
  },
  { to: '/profile', label: 'Profile & Security', icon: <UserCircle className="h-4 w-4" /> },
];

const ADMIN_NAV: NavItem[] = [
  { to: '/admin', label: 'Admin Dashboard', icon: <Shield className="h-4 w-4" /> },
  { to: '/admin/moderation', label: 'Moderation & Disputes', icon: <ShieldAlert className="h-4 w-4" /> },
];

export function AppShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  const { user, isAdmin, logout } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    fetchNotifications({ unreadOnly: true, limit: 1 })
      .then((res) => setUnreadCount(res.unreadCount))
      .catch(() => {});

    const unsub = subscribeNotificationStream({
      onNotification: () => setUnreadCount((c) => c + 1),
    });
    return unsub;
  }, []);

  const handleLogout = async () => {
    await logout();
    showToast('Signed out securely.', 'info');
    navigate('/login');
  };

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between p-4">
      <div>
        <Link to="/" className="mb-6 flex items-center gap-2.5 px-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-navy-900 to-violet-600 text-white shadow-sm">
            <Radar className="h-5 w-5" />
          </div>
          <div>
            <div className="font-display text-base font-bold text-navy-900 dark:text-white">
              FindMate AI
            </div>
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Platform Active
            </div>
          </div>
        </Link>

        <div className="space-y-1">
          <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
            Active Workspace
          </p>
          {ACTIVE_NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                  isActive
                    ? 'bg-gradient-to-r from-navy-900 to-violet-700 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-navy-900 dark:text-slate-300 dark:hover:bg-navy-800 dark:hover:text-white'
                }`
              }
            >
              {item.icon}
              <span className="flex-1">{item.label}</span>
              {item.badgeKey === 'notifications' && unreadCount > 0 && (
                <span className="rounded-full bg-violet-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                  {unreadCount}
                </span>
              )}
            </NavLink>
          ))}
        </div>

        {isAdmin && (
          <div className="mt-7 space-y-1">
            <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              Administration
            </p>
            {ADMIN_NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                    isActive
                      ? 'bg-gradient-to-r from-navy-900 to-violet-700 text-white shadow-sm'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-navy-900 dark:text-slate-300 dark:hover:bg-navy-800 dark:hover:text-white'
                  }`
                }
              >
                {item.icon}
                <span className="flex-1">{item.label}</span>
              </NavLink>
            ))}
          </div>
        )}
      </div>

      <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
        <div className="mb-3 rounded-xl bg-slate-50 p-3 dark:bg-navy-800/60">
          <div className="flex items-center justify-between gap-2">
            <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
              {user?.fullName}
            </p>
            <StatusBadge
              label={isAdmin ? 'Admin' : 'User'}
              variant={isAdmin ? 'violet' : 'navy'}
            />
          </div>
          <p className="truncate text-xs text-slate-500 dark:text-slate-400">{user?.email}</p>
        </div>

        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 dark:border-slate-700 dark:bg-navy-900 dark:text-slate-200 dark:hover:border-rose-800 dark:hover:bg-rose-950/40 dark:hover:text-rose-300"
        >
          <LogOut className="h-4 w-4" />
          Sign out
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50 dark:bg-[#070D1F]">
      {/* Desktop Sidebar */}
      <aside className="hidden w-68 shrink-0 border-r border-slate-200 bg-white lg:block dark:border-slate-800 dark:bg-navy-950">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-72 bg-white shadow-2xl dark:bg-navy-950">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation menu"
              className="absolute top-4 right-4 rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-navy-800"
            >
              <X className="h-5 w-5" />
            </button>
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200 bg-white/85 px-4 backdrop-blur-md sm:px-6 dark:border-slate-800 dark:bg-[#070D1F]/85">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-xl border border-slate-200 p-2 text-slate-700 lg:hidden dark:border-slate-700 dark:text-slate-200"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div>
              <h1 className="font-display text-lg font-bold text-navy-900 dark:text-white">
                {title}
              </h1>
              {subtitle && (
                <p className="hidden text-xs text-slate-500 sm:block dark:text-slate-400">
                  {subtitle}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {isAdmin && (
              <span className="hidden items-center gap-1 rounded-full bg-violet-100 px-3 py-1 text-xs font-semibold text-violet-700 sm:inline-flex dark:bg-violet-950/70 dark:text-violet-300">
                <Shield className="h-3.5 w-3.5" />
                Admin RBAC Active
              </span>
            )}
            <ThemeToggle />
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 p-4 sm:p-6 lg:p-8 animate-fade-in">
          {children}
        </main>
      </div>
    </div>
  );
}
