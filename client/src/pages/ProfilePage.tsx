import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  KeyRound,
  Loader2,
  Save,
  Shield,
  User,
} from 'lucide-react';
import { AppShell } from '../components/layout/AppShell';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/common/ToastProvider';
import { StatusBadge } from '../components/common/StatusBadge';
import { ApiError } from '../services/api';
import { changeUserPassword, verifyAdminAccess } from '../services/auth.api';
import type { ContactPreference } from '../types/auth.types';

export function ProfilePage() {
  const { user, isAdmin, saveProfile } = useAuth();
  const { showToast } = useToast();

  const [fullName, setFullName] = useState(user?.fullName || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [preferredContact, setPreferredContact] = useState<ContactPreference>(
    user?.preferredContact || 'in_app_chat'
  );
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [changingPassword, setChangingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  const [adminCheckResult, setAdminCheckResult] = useState<string | null>(null);

  const handleProfileSave = async (e: FormEvent) => {
    e.preventDefault();
    setProfileError(null);
    setSavingProfile(true);
    try {
      await saveProfile({
        fullName: fullName.trim(),
        phone: phone.trim() || null,
        preferredContact,
      });
      showToast('Profile settings saved.', 'success');
    } catch (err) {
      setProfileError(err instanceof ApiError ? err.message : 'Unable to save profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePasswordChange = async (e: FormEvent) => {
    e.preventDefault();
    setPasswordError(null);
    setChangingPassword(true);
    try {
      await changeUserPassword({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      showToast('Password updated successfully.', 'success');
    } catch (err) {
      setPasswordError(err instanceof ApiError ? err.message : 'Unable to change password.');
    } finally {
      setChangingPassword(false);
    }
  };

  const handleVerifyAdmin = async () => {
    try {
      const res = await verifyAdminAccess();
      setAdminCheckResult(`Verified: role=${res.role}, userId=${res.userId}`);
      showToast('Admin RBAC verification passed.', 'success');
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Access denied';
      setAdminCheckResult(`Denied: ${msg}`);
      showToast(msg, 'error');
    }
  };

  return (
    <AppShell
      title="Profile & Security"
      subtitle="Manage your contact preferences, password, and role permissions"
    >
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Profile Form */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs lg:col-span-2 dark:border-slate-800 dark:bg-navy-900/70">
          <div className="mb-5 flex items-center gap-2.5">
            <User className="h-5 w-5 text-violet-600 dark:text-violet-400" />
            <h2 className="font-display text-lg font-bold text-navy-900 dark:text-white">
              Personal Details &amp; Contact Privacy
            </h2>
          </div>

          {profileError && (
            <div
              role="alert"
              className="mb-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-200"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{profileError}</span>
            </div>
          )}

          <form onSubmit={handleProfileSave} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="profile-name"
                  className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200"
                >
                  Full name
                </label>
                <input
                  id="profile-name"
                  type="text"
                  required
                  minLength={2}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 dark:border-slate-700 dark:bg-navy-950 dark:text-white"
                />
              </div>

              <div>
                <label
                  htmlFor="profile-email"
                  className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200"
                >
                  Email address
                </label>
                <input
                  id="profile-email"
                  type="email"
                  disabled
                  value={user?.email || ''}
                  className="w-full cursor-not-allowed rounded-xl border border-slate-200 bg-slate-100 px-3.5 py-2.5 text-sm text-slate-500 dark:border-slate-800 dark:bg-navy-950/50 dark:text-slate-400"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="profile-phone"
                  className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200"
                >
                  Phone number
                </label>
                <input
                  id="profile-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+1 555 234 5678"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 dark:border-slate-700 dark:bg-navy-950 dark:text-white"
                />
              </div>

              <div>
                <label
                  htmlFor="profile-contact"
                  className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200"
                >
                  Preferred recovery contact
                </label>
                <select
                  id="profile-contact"
                  value={preferredContact}
                  onChange={(e) => setPreferredContact(e.target.value as ContactPreference)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 dark:border-slate-700 dark:bg-navy-950 dark:text-white"
                >
                  <option value="in_app_chat">In-app masked chat</option>
                  <option value="email">Email (post-verification)</option>
                  <option value="phone">Phone (post-verification)</option>
                </select>
              </div>
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={savingProfile}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-navy-900 to-violet-700 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:opacity-95 disabled:opacity-60"
              >
                {savingProfile ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                Save Changes
              </button>
            </div>
          </form>
        </div>

        {/* Account & RBAC Card */}
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-navy-900/70">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Shield className="h-5 w-5 text-violet-600 dark:text-violet-400" />
                <h2 className="font-display text-base font-bold text-navy-900 dark:text-white">
                  Role &amp; Session
                </h2>
              </div>
              <StatusBadge
                label={isAdmin ? 'Admin' : 'Standard User'}
                variant={isAdmin ? 'violet' : 'emerald'}
              />
            </div>

            <dl className="space-y-2.5 text-xs">
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500 dark:text-slate-400">Account status</dt>
                <dd className="flex items-center gap-1 font-semibold text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Active
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500 dark:text-slate-400">Member since</dt>
                <dd className="font-medium text-slate-700 dark:text-slate-200">
                  {user?.createdAt ? new Date(user.createdAt).toLocaleDateString() : '—'}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500 dark:text-slate-400">User ID</dt>
                <dd className="truncate font-mono text-[11px] text-slate-600 dark:text-slate-300">
                  {user?.id}
                </dd>
              </div>
            </dl>

            <div className="mt-4 border-t border-slate-200 pt-4 dark:border-slate-800">
              <button
                type="button"
                onClick={handleVerifyAdmin}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:border-violet-300 hover:bg-violet-50 dark:border-slate-700 dark:bg-navy-950 dark:text-slate-200 dark:hover:border-violet-700"
              >
                Test RBAC Admin Endpoint
              </button>
              {adminCheckResult && (
                <p className="mt-2 rounded-lg bg-slate-100 p-2 font-mono text-[11px] text-slate-700 dark:bg-navy-950 dark:text-slate-300">
                  {adminCheckResult}
                </p>
              )}
            </div>
          </div>

          {/* Change Password */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-navy-900/70">
            <div className="mb-4 flex items-center gap-2">
              <KeyRound className="h-5 w-5 text-violet-600 dark:text-violet-400" />
              <h2 className="font-display text-base font-bold text-navy-900 dark:text-white">
                Change Password
              </h2>
            </div>

            {passwordError && (
              <div
                role="alert"
                className="mb-3 rounded-xl border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-800 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-200"
              >
                {passwordError}
              </div>
            )}

            <form onSubmit={handlePasswordChange} className="space-y-3">
              <div>
                <label
                  htmlFor="current-pw"
                  className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-200"
                >
                  Current password
                </label>
                <input
                  id="current-pw"
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 dark:border-slate-700 dark:bg-navy-950 dark:text-white"
                />
              </div>

              <div>
                <label
                  htmlFor="new-pw"
                  className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-200"
                >
                  New password
                </label>
                <input
                  id="new-pw"
                  type="password"
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Min 8 chars, upper, lower & number"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 dark:border-slate-700 dark:bg-navy-950 dark:text-white"
                />
              </div>

              <button
                type="submit"
                disabled={changingPassword}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-navy-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-navy-800 disabled:opacity-60 dark:bg-violet-700 dark:hover:bg-violet-600"
              >
                {changingPassword && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Update Password
              </button>
            </form>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
