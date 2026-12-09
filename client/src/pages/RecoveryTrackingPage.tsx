import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Loader2,
  Lock,
  MapPin,
  MessageSquare,
  PackageCheck,
  QrCode,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { AppShell } from '../components/layout/AppShell';
import { StatusBadge } from '../components/common/StatusBadge';
import { CardSkeleton } from '../components/common/SkeletonLoader';
import { EmptyState } from '../components/common/EmptyState';
import { useToast } from '../components/common/ToastProvider';
import {
  closeRecoveryCase,
  confirmHandover,
  finderApproveHandover,
  getRecoveryCase,
  listRecoveryCases,
  listRecoveryMessages,
  sendRecoveryMessage,
} from '../services/recovery.api';
import { ApiError } from '../services/api';
import type { WorkflowStatus } from '../types/item.types';
import type { RecoveryCase, RecoveryChatMessage } from '../types/recovery.types';

const LIFECYCLE_STEPS: Array<{ key: WorkflowStatus; label: string }> = [
  { key: 'report_submitted', label: 'Report Submitted' },
  { key: 'searching_for_matches', label: 'Searching for Matches' },
  { key: 'potential_match_found', label: 'Potential Match Found' },
  { key: 'verification_pending', label: 'Verification Pending' },
  { key: 'verification_passed', label: 'Verification Passed' },
  { key: 'handover_scheduled', label: 'Handover Scheduled' },
  { key: 'successfully_recovered', label: 'Successfully Recovered' },
  { key: 'closed', label: 'Closed' },
];

export function RecoveryTrackingPage() {
  const { matchId } = useParams<{ matchId?: string }>();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [cases, setCases] = useState<RecoveryCase[]>([]);
  const [activeCase, setActiveCase] = useState<RecoveryCase | null>(null);
  const [messages, setMessages] = useState<RecoveryChatMessage[]>([]);
  const [loading, setLoading] = useState(true);

  // Finder schedule form
  const [handoverLocation, setHandoverLocation] = useState('');
  const [handoverScheduledAt, setHandoverScheduledAt] = useState(() => {
    const d = new Date(Date.now() + 24 * 3600 * 1000);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:00`;
  });
  const [handoverNotes, setHandoverNotes] = useState('');
  const [approving, setApproving] = useState(false);

  // Confirm handover
  const [pickupCodeInput, setPickupCodeInput] = useState('');
  const [confirming, setConfirming] = useState(false);

  // Chat
  const [chatInput, setChatInput] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);

  const loadData = useCallback(async () => {
    try {
      if (!matchId) {
        const list = await listRecoveryCases();
        setCases(list);
        setActiveCase(null);
      } else {
        const [rc, msgs] = await Promise.all([
          getRecoveryCase(matchId),
          listRecoveryMessages(matchId),
        ]);
        setActiveCase(rc);
        setMessages(msgs);
        if (rc.pickupCode && !pickupCodeInput) {
          setPickupCodeInput(rc.pickupCode);
        }
      }
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Unable to load recovery tracking.', 'error');
    } finally {
      setLoading(false);
    }
  }, [matchId, showToast]);

  useEffect(() => {
    loadData();
    if (!matchId) return;
    const poll = setInterval(loadData, 10000);
    return () => clearInterval(poll);
  }, [loadData, matchId]);

  const handleFinderApprove = async (e: FormEvent) => {
    e.preventDefault();
    if (!matchId) return;
    setApproving(true);
    try {
      const updated = await finderApproveHandover(matchId, {
        handoverLocation: handoverLocation.trim(),
        handoverScheduledAt: new Date(handoverScheduledAt).toISOString(),
        handoverNotes: handoverNotes.trim(),
      });
      setActiveCase(updated);
      showToast('Handover approved & pickup code generated!', 'success');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Failed to approve handover.', 'error');
    } finally {
      setApproving(false);
    }
  };

  const handleConfirmHandover = async (e: FormEvent) => {
    e.preventDefault();
    if (!matchId) return;
    setConfirming(true);
    try {
      const updated = await confirmHandover(
        matchId,
        activeCase?.viewerRole === 'admin' ? undefined : pickupCodeInput.trim()
      );
      setActiveCase(updated);
      showToast(
        updated.status === 'successfully_recovered'
          ? 'Both parties confirmed — item marked Successfully Recovered!'
          : 'Your handover confirmation has been recorded.',
        'success'
      );
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Unable to confirm handover.', 'error');
    } finally {
      setConfirming(false);
    }
  };

  const handleCloseCase = async () => {
    if (!matchId) return;
    try {
      const updated = await closeRecoveryCase(matchId);
      setActiveCase(updated);
      showToast('Recovery case closed.', 'info');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Unable to close case.', 'error');
    }
  };

  const handleSendMessage = async (e: FormEvent) => {
    e.preventDefault();
    if (!matchId || !chatInput.trim()) return;
    setSendingMsg(true);
    try {
      const msg = await sendRecoveryMessage(matchId, chatInput.trim());
      setMessages((prev) => [...prev, msg]);
      setChatInput('');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Failed to send message.', 'error');
    } finally {
      setSendingMsg(false);
    }
  };

  const currentStepIdx = activeCase
    ? LIFECYCLE_STEPS.findIndex((s) => s.key === activeCase.status)
    : -1;

  return (
    <AppShell
      title="Recovery Tracking"
      subtitle="Human-approved handover scheduling, one-time pickup verification, and masked chat"
    >
      {loading ? (
        <div className="space-y-4">
          <CardSkeleton />
          <CardSkeleton />
        </div>
      ) : !matchId ? (
        cases.length === 0 ? (
          <EmptyState
            icon={<PackageCheck className="h-6 w-6" />}
            title="No active recovery cases"
            description="Recovery cases appear here once an ownership verification passes."
            action={
              <Link
                to="/verification"
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-navy-900 to-violet-700 px-4 py-2 text-xs font-semibold text-white"
              >
                Open Ownership Verification
              </Link>
            }
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {cases.map((rc) => (
              <div
                key={rc.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-navy-900/70"
              >
                <div>
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <StatusBadge
                      label={rc.status.replace(/_/g, ' ')}
                      variant={rc.status === 'successfully_recovered' ? 'emerald' : 'violet'}
                      dot
                    />
                    <span className="text-xs font-medium capitalize text-slate-500">
                      Role: {rc.viewerRole}
                    </span>
                  </div>
                  <h2 className="font-display text-base font-bold text-navy-900 dark:text-white">
                    {rc.lostItem?.title || 'Lost Item'} &harr; {rc.foundItem?.title || 'Found Item'}
                  </h2>
                  {rc.handoverLocation && (
                    <p className="mt-1.5 flex items-center gap-1 text-xs text-slate-500">
                      <MapPin className="h-3.5 w-3.5 text-violet-500" />
                      {rc.handoverLocation}
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => navigate(`/recovery/${rc.matchId}`)}
                  className="mt-4 inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-navy-900 to-violet-700 px-4 py-2 text-xs font-semibold text-white"
                >
                  Track Recovery
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )
      ) : !activeCase ? (
        <EmptyState
          icon={<PackageCheck className="h-6 w-6" />}
          title="Recovery case not found"
          description="Verify that ownership verification has passed for this match."
        />
      ) : (
        <div className="space-y-6">
          {/* 8-Step Lifecycle Stepper */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-navy-900/70">
            <h2 className="mb-4 font-display text-sm font-bold text-navy-900 dark:text-white">
              8-Stage Recovery Lifecycle
            </h2>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-8">
              {LIFECYCLE_STEPS.map((step, idx) => {
                const done = idx <= currentStepIdx;
                return (
                  <div
                    key={step.key}
                    className={`rounded-xl border p-2.5 text-center text-[11px] font-semibold transition ${
                      idx === currentStepIdx
                        ? 'border-violet-500 bg-violet-50 text-violet-800 dark:border-violet-500 dark:bg-violet-950/60 dark:text-violet-200'
                        : done
                          ? 'border-emerald-200 bg-emerald-50/70 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-300'
                          : 'border-slate-200 bg-slate-50/50 text-slate-400 dark:border-slate-800 dark:bg-navy-950/40'
                    }`}
                  >
                    <div className="mb-1 text-[10px] opacity-75">Step {idx + 1}</div>
                    <div className="leading-tight">{step.label}</div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-5">
            {/* Left: Approval, Handover OTP/QR & Contact Privacy */}
            <div className="space-y-6 lg:col-span-3">
              {/* Finder Approval Form */}
              {!activeCase.finderApproved && (
                <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-navy-900/70">
                  <div className="mb-3 flex items-center gap-2">
                    <ShieldCheck className="h-5 w-5 text-violet-600" />
                    <h3 className="font-display text-base font-bold text-navy-900 dark:text-white">
                      Finder Handover Approval
                    </h3>
                  </div>

                  {activeCase.viewerRole === 'finder' || activeCase.viewerRole === 'admin' ? (
                    <form onSubmit={handleFinderApprove} className="space-y-4">
                      <p className="text-xs text-slate-600 dark:text-slate-300">
                        The claimant passed ownership verification. Propose a safe public location (e.g., Campus Security Desk or Library Front Desk) to reveal contact details and generate a one-time pickup code.
                      </p>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div>
                          <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-200">
                            Safe handover location
                          </label>
                          <input
                            type="text"
                            required
                            value={handoverLocation}
                            onChange={(e) => setHandoverLocation(e.target.value)}
                            placeholder="e.g., College Library Info Desk"
                            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-navy-950 dark:text-white"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-200">
                            Proposed date &amp; time
                          </label>
                          <input
                            type="datetime-local"
                            required
                            value={handoverScheduledAt}
                            onChange={(e) => setHandoverScheduledAt(e.target.value)}
                            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-navy-950 dark:text-white"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-200">
                          Handover notes <span className="text-slate-400">(optional)</span>
                        </label>
                        <input
                          type="text"
                          value={handoverNotes}
                          onChange={(e) => setHandoverNotes(e.target.value)}
                          placeholder="e.g., Ask for the blue desk clerk"
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-navy-950 dark:text-white"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={approving}
                        className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-navy-900 to-violet-700 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
                      >
                        {approving && <Loader2 className="h-4 w-4 animate-spin" />}
                        Approve Handover &amp; Generate Pickup Code
                      </button>
                    </form>
                  ) : (
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      Waiting for the finder to review your verified status, approve handover, and propose a safe public meetup location.
                    </p>
                  )}
                </div>
              )}

              {/* Handover Details & Pickup Code / QR */}
              {activeCase.finderApproved && (
                <div className="rounded-2xl border border-emerald-200 bg-white p-6 shadow-xs dark:border-emerald-800/60 dark:bg-navy-900/70">
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <CalendarClock className="h-5 w-5 text-emerald-600" />
                      <h3 className="font-display text-base font-bold text-navy-900 dark:text-white">
                        Scheduled Handover &amp; Pickup Verification
                      </h3>
                    </div>
                    <StatusBadge label="Finder Approved" variant="emerald" dot />
                  </div>

                  <dl className="grid gap-3 rounded-xl bg-slate-50 p-4 text-xs sm:grid-cols-2 dark:bg-navy-950/60">
                    <div>
                      <dt className="text-slate-500">Meetup Location</dt>
                      <dd className="font-semibold text-slate-900 dark:text-white">
                        {activeCase.handoverLocation}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Scheduled Time</dt>
                      <dd className="font-semibold text-slate-900 dark:text-white">
                        {activeCase.handoverScheduledAt
                          ? new Date(activeCase.handoverScheduledAt).toLocaleString()
                          : '—'}
                      </dd>
                    </div>
                    {activeCase.pickupCode && (
                      <div className="sm:col-span-2">
                        <dt className="text-slate-500">One-Time Owner Pickup Code</dt>
                        <dd className="mt-1 flex items-center gap-3">
                          <span className="rounded-xl bg-navy-900 px-4 py-2 font-mono text-lg font-bold tracking-widest text-white dark:bg-violet-700">
                            {activeCase.pickupCode}
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-[11px] text-slate-700 dark:border-slate-700 dark:bg-navy-900 dark:text-slate-200">
                            <QrCode className="h-4 w-4 text-violet-600" />
                            {activeCase.qrToken}
                          </span>
                        </dd>
                      </div>
                    )}
                  </dl>

                  {activeCase.status === 'handover_scheduled' && (
                    <form onSubmit={handleConfirmHandover} className="mt-5 space-y-3 border-t border-slate-100 pt-4 dark:border-slate-800">
                      <div className="flex flex-wrap items-center gap-3 text-xs">
                        <StatusBadge
                          label={activeCase.ownerConfirmedHandover ? 'Owner Confirmed' : 'Awaiting Owner'}
                          variant={activeCase.ownerConfirmedHandover ? 'emerald' : 'amber'}
                        />
                        <StatusBadge
                          label={activeCase.finderConfirmedHandover ? 'Finder Confirmed' : 'Awaiting Finder'}
                          variant={activeCase.finderConfirmedHandover ? 'emerald' : 'amber'}
                        />
                      </div>

                      {activeCase.viewerRole !== 'admin' && (
                        <div>
                          <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-200">
                            Enter 6-digit pickup code to confirm handover
                          </label>
                          <input
                            type="text"
                            required
                            maxLength={6}
                            value={pickupCodeInput}
                            onChange={(e) => setPickupCodeInput(e.target.value)}
                            placeholder="6-digit OTP"
                            className="w-48 rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-sm tracking-widest dark:border-slate-700 dark:bg-navy-950 dark:text-white"
                          />
                        </div>
                      )}

                      <button
                        type="submit"
                        disabled={confirming}
                        className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-60"
                      >
                        {confirming ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                        Confirm Handover Completed
                      </button>
                    </form>
                  )}

                  {activeCase.status === 'successfully_recovered' && (
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-100">
                      <span className="font-semibold">
                        Successfully Recovered! Both parties confirmed the handover.
                      </span>
                      <button
                        type="button"
                        onClick={handleCloseCase}
                        className="rounded-lg bg-navy-900 px-3 py-1.5 text-xs font-semibold text-white dark:bg-violet-700"
                      >
                        Close Case
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Contact Privacy Card */}
              <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-navy-900/70">
                <div className="mb-3 flex items-center justify-between">
                  <div className="flex items-center gap-2 text-sm font-bold text-navy-900 dark:text-white">
                    <Lock className="h-4 w-4 text-violet-600" />
                    Contact Privacy Status
                  </div>
                  <StatusBadge
                    label={activeCase.contactRevealed ? 'Revealed (Approved)' : 'Masked Until Approval'}
                    variant={activeCase.contactRevealed ? 'emerald' : 'amber'}
                  />
                </div>
                <div className="grid gap-3 text-xs sm:grid-cols-2">
                  {[
                    { role: 'Owner', party: activeCase.owner },
                    { role: 'Finder', party: activeCase.finder },
                  ].map(({ role, party }) => (
                    <div key={role} className="rounded-xl bg-slate-50 p-3 dark:bg-navy-950/60">
                      <p className="font-semibold text-navy-900 dark:text-white">
                        {role}: {party?.fullName || '—'}
                      </p>
                      <p className="mt-1 text-slate-500">
                        Email: {party?.email || 'Hidden until finder approval'}
                      </p>
                      <p className="text-slate-500">
                        Phone: {party?.phone || (activeCase.contactRevealed ? 'Not provided' : 'Hidden until finder approval')}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Right: Masked In-App Chat */}
            <div className="flex h-[520px] flex-col rounded-2xl border border-slate-200/80 bg-white shadow-xs lg:col-span-2 dark:border-slate-800 dark:bg-navy-900/70">
              <div className="border-b border-slate-100 p-4 dark:border-slate-800">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <MessageSquare className="h-4 w-4 text-violet-600" />
                    <h3 className="font-display text-sm font-bold text-navy-900 dark:text-white">
                      In-App Recovery Chat
                    </h3>
                  </div>
                  <StatusBadge
                    label={activeCase.contactRevealed ? 'Unmasked' : 'Contact Masked'}
                    variant={activeCase.contactRevealed ? 'emerald' : 'violet'}
                  />
                </div>
                <p className="mt-1 text-[11px] text-slate-500">
                  {activeCase.contactRevealed
                    ? 'Finder approved handover — safe coordination unlocked.'
                    : 'Phone numbers & emails are automatically masked until finder approval.'}
                </p>
              </div>

              <div className="flex-1 space-y-2.5 overflow-y-auto p-4">
                {messages.length === 0 ? (
                  <p className="py-10 text-center text-xs text-slate-400">
                    No messages yet. Coordinate safe meetup details here.
                  </p>
                ) : (
                  messages.map((m) => (
                    <div
                      key={m.id}
                      className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs ${
                        m.isSelf
                          ? 'ml-auto bg-gradient-to-r from-navy-900 to-violet-700 text-white'
                          : 'bg-slate-100 text-slate-800 dark:bg-navy-950 dark:text-slate-200'
                      }`}
                    >
                      <p className="leading-relaxed">{m.content}</p>
                      <p className="mt-1 text-[10px] opacity-70">
                        {new Date(m.createdAt).toLocaleTimeString()}
                        {m.containsMaskedContact ? ' • masked' : ''}
                      </p>
                    </div>
                  ))
                )}
              </div>

              <form
                onSubmit={handleSendMessage}
                className="flex items-center gap-2 border-t border-slate-100 p-3 dark:border-slate-800"
              >
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Write a message..."
                  className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-violet-500 dark:border-slate-700 dark:bg-navy-950 dark:text-white"
                />
                <button
                  type="submit"
                  disabled={sendingMsg || !chatInput.trim()}
                  aria-label="Send message"
                  className="inline-flex items-center justify-center rounded-xl bg-violet-600 p-2 text-white transition hover:bg-violet-500 disabled:opacity-50"
                >
                  <Send className="h-4 w-4" />
                </button>
              </form>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
