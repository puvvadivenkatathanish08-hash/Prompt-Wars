import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Edit3,
  Image as ImageIcon,
  Loader2,
  Lock,
  MapPin,
  ShieldCheck,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { AppShell } from '../components/layout/AppShell';
import { PublicNavbar } from '../components/layout/PublicNavbar';
import { Footer } from '../components/layout/Footer';
import { LeafletMapPicker } from '../components/map/LeafletMapPicker';
import { StatusBadge } from '../components/common/StatusBadge';
import { DemoBadge } from '../components/common/DemoBadge';
import { CardSkeleton } from '../components/common/SkeletonLoader';
import {
  formatCategoryLabel,
  formatPossessionStatus,
  WORKFLOW_STATUS_META,
} from '../components/items/ItemMetadataHelpers';
import {
  closeItemReport,
  getAuthorizedItemDetail,
  getPublicItemSummary,
  triggerAiAnalysis,
  updateItemReport,
} from '../services/items.api';
import { runMatchingForItem } from '../services/matches.api';
import { AiAttributesPanel } from '../components/items/AiAttributesPanel';
import { AgentTimeline } from '../components/agent/AgentTimeline';
import { ApiError } from '../services/api';
import { useToast } from '../components/common/ToastProvider';
import type { AuthorizedItem, ItemType, PublicItemSummary } from '../types/item.types';

export function ItemDetailPage() {
  const { type, id } = useParams<{ type: string; id: string }>();
  const itemType: ItemType = type === 'found' ? 'found' : 'lost';
  const { isAuthenticated, isAdmin } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [item, setItem] = useState<AuthorizedItem | PublicItemSummary | null>(null);
  const [accessLevel, setAccessLevel] = useState<string>('public_summary');
  const [selectedImageIdx, setSelectedImageIdx] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Owner edit modal state
  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editLocationLabel, setEditLocationLabel] = useState('');
  const [editPrivateDetails, setEditPrivateDetails] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [analyzingAi, setAnalyzingAi] = useState(false);
  const [runningMatch, setRunningMatch] = useState(false);

  const loadDetail = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      if (isAuthenticated) {
        try {
          const authRes = await getAuthorizedItemDetail(itemType, id);
          setItem(authRes.item);
          setAccessLevel(authRes.accessLevel);
          setEditTitle(authRes.item.title);
          setEditDesc(authRes.item.publicDescription);
          setEditLocationLabel(authRes.item.locationLabel);
          setEditPrivateDetails(authRes.item.privateOwnershipDetails || '');
          return;
        } catch (err) {
          if (!(err instanceof ApiError && err.status === 403)) {
            throw err;
          }
        }
      }

      const publicRes = await getPublicItemSummary(itemType, id);
      setItem(publicRes.item);
      setAccessLevel(publicRes.accessLevel);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load item details.');
    } finally {
      setLoading(false);
    }
  }, [id, itemType, isAuthenticated]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const canManage = accessLevel === 'owner' || accessLevel === 'admin' || isAdmin;

  const handleSaveEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!id) return;
    setSavingEdit(true);
    try {
      const updated = await updateItemReport(itemType, id, {
        title: editTitle.trim(),
        publicDescription: editDesc.trim(),
        locationLabel: editLocationLabel.trim(),
        ...(editPrivateDetails.trim()
          ? { privateOwnershipDetails: editPrivateDetails.trim() }
          : {}),
      });
      setItem(updated);
      setEditing(false);
      showToast('Report updated successfully.', 'success');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Failed to update report.', 'error');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleCloseReport = async () => {
    if (!id) return;
    if (!window.confirm('Are you sure you want to close this report?')) return;
    try {
      await closeItemReport(itemType, id);
      showToast('Report closed.', 'info');
      await loadDetail();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Failed to close report.', 'error');
    }
  };

  const handleReanalyze = async () => {
    if (!id) return;
    setAnalyzingAi(true);
    try {
      const res = await triggerAiAnalysis(itemType, id);
      showToast(
        res.isFallback
          ? 'AI attributes extracted via labeled local fallback.'
          : 'Gemini AI structured analysis complete!',
        'success'
      );
      await loadDetail();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'AI analysis failed.', 'error');
    } finally {
      setAnalyzingAi(false);
    }
  };

  const handleFindMatches = async () => {
    if (!id) return;
    setRunningMatch(true);
    try {
      const res = await runMatchingForItem(itemType, id);
      showToast(
        res.matchesCount > 0
          ? `Found ${res.matchesCount} potential match(es)!`
          : `Evaluated ${res.evaluatedCount} candidate(s) — no matches >= 50% yet.`,
        res.matchesCount > 0 ? 'success' : 'info'
      );
      if (res.matchesCount > 0) {
        navigate('/matches');
      } else {
        await loadDetail();
      }
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Failed to run matching engine.', 'error');
    } finally {
      setRunningMatch(false);
    }
  };

  const images = item?.images || [];
  const activeImage = images[selectedImageIdx] || null;
  const activeImageUrl = activeImage?.url || activeImage?.thumbnailUrl || item?.primaryThumbnailUrl;

  const body = loading ? (
    <div className="space-y-4">
      <CardSkeleton />
      <CardSkeleton />
    </div>
  ) : error || !item ? (
    <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-200">
      <div className="flex items-center gap-2 font-semibold">
        <AlertCircle className="h-5 w-5" />
        {error || 'Item report not found.'}
      </div>
      <Link
        to="/browse"
        className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold underline"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to Browse Items
      </Link>
    </div>
  ) : (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-800 dark:bg-navy-900 dark:text-slate-200"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back
        </button>

        {canManage && item.status !== 'closed' && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={runningMatch}
              onClick={handleFindMatches}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-navy-900 to-violet-700 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:opacity-95 disabled:opacity-60"
            >
              {runningMatch ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
              Find AI Matches
            </button>
            <button
              type="button"
              onClick={() => setEditing((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:border-violet-300 hover:text-violet-700 dark:border-slate-700 dark:bg-navy-900 dark:text-slate-200"
            >
              <Edit3 className="h-3.5 w-3.5" />
              {editing ? 'Cancel Edit' : 'Edit Report'}
            </button>
            <button
              type="button"
              onClick={handleCloseReport}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300"
            >
              <XCircle className="h-3.5 w-3.5" />
              Close Report
            </button>
          </div>
        )}
      </div>

      {editing && canManage && (
        <form
          onSubmit={handleSaveEdit}
          className="space-y-4 rounded-2xl border border-violet-200 bg-white p-6 shadow-xs dark:border-violet-800 dark:bg-navy-900/80"
        >
          <h2 className="font-display text-base font-bold text-navy-900 dark:text-white">
            Edit Item Report
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                Item name
              </label>
              <input
                type="text"
                required
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-navy-950 dark:text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                Location label
              </label>
              <input
                type="text"
                required
                value={editLocationLabel}
                onChange={(e) => setEditLocationLabel(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-navy-950 dark:text-white"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
              Public description
            </label>
            <textarea
              rows={3}
              required
              value={editDesc}
              onChange={(e) => setEditDesc(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-navy-950 dark:text-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
              Private ownership details (encrypted)
            </label>
            <textarea
              rows={2}
              value={editPrivateDetails}
              onChange={(e) => setEditPrivateDetails(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-navy-950 dark:text-white"
            />
          </div>
          <button
            type="submit"
            disabled={savingEdit}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-navy-900 to-violet-700 px-4 py-2 text-xs font-semibold text-white"
          >
            {savingEdit ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
            Save Report Changes
          </button>
        </form>
      )}

      <div className="grid gap-6 lg:grid-cols-5">
        {/* Left Column: Gallery + Map */}
        <div className="space-y-6 lg:col-span-3">
          <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs dark:border-slate-800 dark:bg-navy-900/70">
            <div className="relative h-80 w-full bg-slate-100 dark:bg-navy-950">
              {activeImageUrl ? (
                <img
                  src={activeImageUrl}
                  alt={item.title}
                  className="h-full w-full object-contain"
                />
              ) : (
                <div className="flex h-full flex-col items-center justify-center text-slate-400">
                  <ImageIcon className="h-10 w-10" />
                  <span className="mt-2 text-xs font-medium">No image uploaded for this report</span>
                </div>
              )}

              <div className="absolute top-3 left-3 flex flex-wrap gap-2">
                <StatusBadge
                  label={itemType === 'lost' ? 'Lost Report' : 'Found Report'}
                  variant={itemType === 'lost' ? 'rose' : 'violet'}
                />
                {item.isDemo && <DemoBadge label="Demo image" />}
                {activeImage?.exifStripped && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-950/80 px-2.5 py-0.5 text-[11px] font-medium text-emerald-200 backdrop-blur-xs">
                    <ShieldCheck className="h-3 w-3" />
                    EXIF Stripped
                  </span>
                )}
              </div>
            </div>

            {images.length > 1 && (
              <div className="flex gap-2 overflow-x-auto border-t border-slate-100 p-3 dark:border-slate-800">
                {images.map((img, idx) => (
                  <button
                    key={img.id}
                    type="button"
                    onClick={() => setSelectedImageIdx(idx)}
                    className={`h-16 w-16 shrink-0 overflow-hidden rounded-xl border-2 transition ${
                      idx === selectedImageIdx
                        ? 'border-violet-600'
                        : 'border-transparent opacity-70 hover:opacity-100'
                    }`}
                  >
                    <img
                      src={img.thumbnailUrl || img.url || ''}
                      alt={`Thumbnail ${idx + 1}`}
                      className="h-full w-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-navy-900/70">
            <h2 className="mb-3 font-display text-base font-bold text-navy-900 dark:text-white">
              Approximate Location Pin
            </h2>
            <LeafletMapPicker
              lat={item.approximateLat}
              lng={item.approximateLng}
              radiusMeters={item.uncertaintyRadiusM || 200}
              pinColor={itemType === 'lost' ? '#E11D48' : '#7C3AED'}
              readOnly
              heightClass="h-64"
            />
          </div>
        </div>

        {/* Right Column: Metadata, Private Vault & Agent Status */}
        <div className="space-y-6 lg:col-span-2">
          <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-navy-900/70">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-violet-600 dark:text-violet-400">
                {formatCategoryLabel(item.category)}
              </span>
              <StatusBadge
                label={WORKFLOW_STATUS_META[item.status]?.label || item.status}
                variant={WORKFLOW_STATUS_META[item.status]?.variant || 'slate'}
                dot
              />
            </div>

            <h1 className="font-display text-2xl font-bold text-navy-900 dark:text-white">
              {item.title}
            </h1>

            <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              {item.publicDescription}
            </p>

            {item.identifiableCharacteristics && (
              <div className="mt-4 rounded-xl bg-slate-50 p-3 text-xs text-slate-700 dark:bg-navy-950/60 dark:text-slate-300">
                <span className="font-semibold">Visible characteristics: </span>
                {item.identifiableCharacteristics}
              </div>
            )}

            <dl className="mt-5 space-y-2.5 border-t border-slate-100 pt-4 text-xs dark:border-slate-800">
              <div className="flex items-start justify-between gap-2">
                <dt className="flex items-center gap-1.5 text-slate-500">
                  <MapPin className="h-3.5 w-3.5 text-violet-500" />
                  Area
                </dt>
                <dd className="text-right font-semibold text-slate-900 dark:text-white">
                  {item.locationLabel}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-2">
                <dt className="flex items-center gap-1.5 text-slate-500">
                  <Calendar className="h-3.5 w-3.5 text-slate-400" />
                  {itemType === 'lost' ? 'Lost around' : 'Found around'}
                </dt>
                <dd className="text-right font-semibold text-slate-900 dark:text-white">
                  {new Date(item.eventAt).toLocaleString()}
                </dd>
              </div>
              {itemType === 'found' && (
                <div className="flex items-start justify-between gap-2">
                  <dt className="text-slate-500">Possession</dt>
                  <dd className="text-right font-semibold text-slate-900 dark:text-white">
                    {formatPossessionStatus(item.possessionStatus)}
                  </dd>
                </div>
              )}
            </dl>
          </div>

          {/* Private Ownership Vault */}
          {canManage && 'privateOwnershipDetails' in item && item.privateOwnershipDetails ? (
            <div className="rounded-2xl border border-violet-200 bg-violet-50/70 p-5 dark:border-violet-800/70 dark:bg-violet-950/35">
              <div className="mb-2 flex items-center gap-2 text-sm font-bold text-violet-900 dark:text-violet-200">
                <Lock className="h-4 w-4" />
                Private Ownership Details (Owner-Only View)
              </div>
              <p className="text-xs leading-relaxed text-violet-900/90 dark:text-violet-200/90">
                {item.privateOwnershipDetails}
              </p>
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5 text-xs text-slate-600 dark:border-slate-800 dark:bg-navy-900/50 dark:text-slate-400">
              <div className="mb-1.5 flex items-center gap-2 font-semibold text-navy-900 dark:text-white">
                <Lock className="h-4 w-4 text-violet-600" />
                Protected Ownership Privacy
              </div>
              Private verification details and reporter contact info are hidden from public view until an AI match passes verification and receives human approval.
            </div>
          )}

          {/* AI Structured Attribute Extraction */}
          <AiAttributesPanel
            aiPublicSummary={item.aiPublicSummary}
            attributes={item.aiPublicAttributes || {}}
            privateAnalysis={'privateAiAnalysis' in item ? item.privateAiAnalysis : undefined}
            aiProvider={'aiProvider' in item ? item.aiProvider : undefined}
            aiAnalyzedAt={'aiAnalyzedAt' in item ? item.aiAnalyzedAt : undefined}
            canManage={canManage}
            analyzing={analyzingAi}
            onReanalyze={handleReanalyze}
          />

          {canManage && (
            <AgentTimeline
              itemType={itemType}
              itemId={item.id}
              canTrigger={canManage}
              title="Item Agent Activity Log"
            />
          )}
        </div>
      </div>
    </div>
  );

  if (isAuthenticated) {
    return (
      <AppShell title="Item Report Details" subtitle={`${itemType.toUpperCase()} report record`}>
        {body}
      </AppShell>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 dark:bg-[#070D1F]">
      <PublicNavbar />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 lg:px-8">{body}</main>
      <Footer />
    </div>
  );
}
