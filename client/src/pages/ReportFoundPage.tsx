import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Loader2,
  Lock,
  ShieldAlert,
} from 'lucide-react';
import { AppShell } from '../components/layout/AppShell';
import { LeafletMapPicker } from '../components/map/LeafletMapPicker';
import { ImageUploadDropzone, type SelectedImageFile } from '../components/items/ImageUploadDropzone';
import {
  CATEGORY_OPTIONS,
  formatCategoryLabel,
  formatPossessionStatus,
} from '../components/items/ItemMetadataHelpers';
import { createFoundItem } from '../services/items.api';
import { ApiError } from '../services/api';
import { useToast } from '../components/common/ToastProvider';
import type { ContactPreference } from '../types/auth.types';
import type { ItemCategory, PossessionStatus } from '../types/item.types';

const STEPS = ['Item Info', 'Found Location', 'Photos & Custody', 'Privacy Pledge & Submit'];

function defaultLocalDateTime() {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(
    now.getHours()
  )}:${pad(now.getMinutes())}`;
}

export function ReportFoundPage() {
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [step, setStep] = useState(0);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<ItemCategory>('wallet');
  const [publicDescription, setPublicDescription] = useState('');
  const [distinctiveCharacteristics, setDistinctiveCharacteristics] = useState('');

  const [foundAt, setFoundAt] = useState(defaultLocalDateTime);
  const [lat, setLat] = useState(37.4278);
  const [lng, setLng] = useState(-122.1701);
  const [locationLabel, setLocationLabel] = useState('');

  const [images, setImages] = useState<SelectedImageFile[]>([]);
  const [possessionStatus, setPossessionStatus] = useState<PossessionStatus>('with_finder');
  const [possessionNotes, setPossessionNotes] = useState('');
  const [privateOwnershipDetails, setPrivateOwnershipDetails] = useState('');

  const [contactPreference, setContactPreference] = useState<ContactPreference>('in_app_chat');
  const [privacyPledgeAccepted, setPrivacyPledgeAccepted] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const validateCurrentStep = (): boolean => {
    setErrorMsg(null);
    if (step === 0) {
      if (title.trim().length < 2) {
        setErrorMsg('Please enter an item name (at least 2 characters).');
        return false;
      }
      if (publicDescription.trim().length < 10) {
        setErrorMsg('Please provide a description of at least 10 characters.');
        return false;
      }
    } else if (step === 1) {
      if (!foundAt || Number.isNaN(Date.parse(foundAt))) {
        setErrorMsg('Please enter the date and time the item was found.');
        return false;
      }
      if (locationLabel.trim().length < 2) {
        setErrorMsg('Please provide a found location label (e.g., "Main Library Entrance").');
        return false;
      }
    }
    return true;
  };

  const handleNext = () => {
    if (validateCurrentStep()) {
      setStep((s) => Math.min(STEPS.length - 1, s + 1));
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!privacyPledgeAccepted) {
      setErrorMsg('Please accept the finder privacy pledge before submitting.');
      return;
    }

    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append('title', title.trim());
      formData.append('category', category);
      formData.append('publicDescription', publicDescription.trim());
      formData.append('distinctiveCharacteristics', distinctiveCharacteristics.trim());
      formData.append('privateOwnershipDetails', privateOwnershipDetails.trim());
      formData.append('foundAt', new Date(foundAt).toISOString());
      formData.append('approximateLat', String(lat));
      formData.append('approximateLng', String(lng));
      formData.append('locationLabel', locationLabel.trim());
      formData.append('possessionStatus', possessionStatus);
      formData.append('possessionNotes', possessionNotes.trim());
      formData.append('contactPreference', contactPreference);
      formData.append('privacyPledgeAccepted', 'true');

      images.forEach((img) => formData.append('images', img.file));

      const created = await createFoundItem(formData);
      showToast('Found item report submitted safely!', 'success');
      navigate(`/items/found/${created.id}`);
    } catch (err) {
      if (err instanceof ApiError) {
        const details = err.details?.map((d) => d.message).join(' ');
        setErrorMsg(details ? `${err.message}: ${details}` : err.message);
      } else {
        setErrorMsg('Unable to submit found item report.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell
      title="Report Found Item"
      subtitle="Help return a found item without exposing sensitive personal contents"
    >
      <div className="mx-auto max-w-3xl">
        <ol className="mb-6 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {STEPS.map((label, idx) => (
            <li
              key={label}
              className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold transition ${
                idx === step
                  ? 'border-violet-500 bg-violet-50 text-violet-800 dark:border-violet-600 dark:bg-violet-950/60 dark:text-violet-200'
                  : idx < step
                    ? 'border-emerald-200 bg-emerald-50/70 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-300'
                    : 'border-slate-200 bg-white text-slate-500 dark:border-slate-800 dark:bg-navy-900/50 dark:text-slate-400'
              }`}
            >
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-current/15 text-[11px]">
                {idx < step ? <CheckCircle2 className="h-3.5 w-3.5" /> : idx + 1}
              </span>
              <span className="truncate">{label}</span>
            </li>
          ))}
        </ol>

        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs sm:p-8 dark:border-slate-800 dark:bg-navy-900/70"
        >
          {errorMsg && (
            <div
              role="alert"
              className="mb-5 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-200"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {step === 0 && (
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="found-title"
                    className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200"
                  >
                    Item name
                  </label>
                  <input
                    id="found-title"
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g., Black Wallet Found on Bench"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 dark:border-slate-700 dark:bg-navy-950 dark:text-white"
                  />
                </div>

                <div>
                  <label
                    htmlFor="found-category"
                    className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200"
                  >
                    Category
                  </label>
                  <select
                    id="found-category"
                    value={category}
                    onChange={(e) => setCategory(e.target.value as ItemCategory)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 dark:border-slate-700 dark:bg-navy-950 dark:text-white"
                  >
                    {CATEGORY_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="found-description"
                  className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200"
                >
                  Public description (non-sensitive outer appearance)
                </label>
                <textarea
                  id="found-description"
                  rows={4}
                  required
                  value={publicDescription}
                  onChange={(e) => setPublicDescription(e.target.value)}
                  placeholder="Describe general appearance without posting ID numbers, card numbers, or private contents..."
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 dark:border-slate-700 dark:bg-navy-950 dark:text-white"
                />
              </div>

              <div>
                <label
                  htmlFor="found-distinctive"
                  className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200"
                >
                  Distinctive characteristics <span className="text-xs text-slate-400">(optional)</span>
                </label>
                <input
                  id="found-distinctive"
                  type="text"
                  value={distinctiveCharacteristics}
                  onChange={(e) => setDistinctiveCharacteristics(e.target.value)}
                  placeholder="e.g., Leather exterior, visible scuff mark on one edge"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 dark:border-slate-700 dark:bg-navy-950 dark:text-white"
                />
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="found-at"
                    className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200"
                  >
                    Found date &amp; time
                  </label>
                  <input
                    id="found-at"
                    type="datetime-local"
                    required
                    value={foundAt}
                    onChange={(e) => setFoundAt(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 dark:border-slate-700 dark:bg-navy-950 dark:text-white"
                  />
                </div>

                <div>
                  <label
                    htmlFor="found-location-label"
                    className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200"
                  >
                    Found location label
                  </label>
                  <input
                    id="found-location-label"
                    type="text"
                    required
                    value={locationLabel}
                    onChange={(e) => setLocationLabel(e.target.value)}
                    placeholder="e.g., Outside Main College Library"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 dark:border-slate-700 dark:bg-navy-950 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <p className="mb-2 text-sm font-medium text-slate-700 dark:text-slate-200">
                  Pin approximate found location on map
                </p>
                <LeafletMapPicker
                  lat={lat}
                  lng={lng}
                  radiusMeters={150}
                  pinColor="#0B1633"
                  onChange={({ lat: nextLat, lng: nextLng, suggestedLabel }) => {
                    setLat(nextLat);
                    setLng(nextLng);
                    if (suggestedLabel && !locationLabel.trim()) {
                      setLocationLabel(suggestedLabel);
                    }
                  }}
                />
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-6">
              <div>
                <p className="mb-2 text-sm font-medium text-slate-700 dark:text-slate-200">
                  Item photos <span className="text-xs text-slate-400">(keep sensitive contents closed/covered)</span>
                </p>
                <ImageUploadDropzone files={images} onChange={setImages} />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="found-possession"
                    className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200"
                  >
                    Current possession status
                  </label>
                  <select
                    id="found-possession"
                    value={possessionStatus}
                    onChange={(e) => setPossessionStatus(e.target.value as PossessionStatus)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 dark:border-slate-700 dark:bg-navy-950 dark:text-white"
                  >
                    <option value="with_finder">With finder (me)</option>
                    <option value="submitted_to_desk">Submitted to lost-and-found desk</option>
                    <option value="other">Other</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="found-custody-notes"
                    className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200"
                  >
                    Custody note <span className="text-xs text-slate-400">(optional)</span>
                  </label>
                  <input
                    id="found-custody-notes"
                    type="text"
                    value={possessionNotes}
                    onChange={(e) => setPossessionNotes(e.target.value)}
                    placeholder="e.g., Left at Student Union Desk B"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 dark:border-slate-700 dark:bg-navy-950 dark:text-white"
                  />
                </div>
              </div>

              <div className="rounded-2xl border border-violet-200 bg-violet-50/60 p-4 dark:border-violet-800/70 dark:bg-violet-950/30">
                <div className="mb-1.5 flex items-center gap-2 text-sm font-bold text-violet-900 dark:text-violet-200">
                  <Lock className="h-4 w-4" />
                  Private Finder Verification Notes <span className="text-xs font-normal">(optional, never public)</span>
                </div>
                <p className="mb-2.5 text-xs text-violet-800/90 dark:text-violet-300">
                  Note a private detail (e.g., inside card name/brand or hidden scratch) so AI verification can verify the real claimant without exposing it publicly.
                </p>
                <textarea
                  rows={3}
                  value={privateOwnershipDetails}
                  onChange={(e) => setPrivateOwnershipDetails(e.target.value)}
                  placeholder="Optional hidden detail observed..."
                  className="w-full rounded-xl border border-violet-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 dark:border-violet-800 dark:bg-navy-950 dark:text-white"
                />
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-5">
              <div>
                <label
                  htmlFor="found-contact-pref"
                  className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200"
                >
                  Finder contact preference
                </label>
                <select
                  id="found-contact-pref"
                  value={contactPreference}
                  onChange={(e) => setContactPreference(e.target.value as ContactPreference)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 dark:border-slate-700 dark:bg-navy-950 dark:text-white"
                >
                  <option value="in_app_chat">In-app masked chat (Recommended)</option>
                  <option value="email">Email (only after verification &amp; my approval)</option>
                  <option value="phone">Phone (only after verification &amp; my approval)</option>
                </select>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs dark:border-slate-800 dark:bg-navy-950/60">
                <h3 className="mb-2 text-sm font-bold text-navy-900 dark:text-white">
                  Found Report Summary
                </h3>
                <dl className="grid gap-2 sm:grid-cols-2">
                  <div>
                    <dt className="text-slate-500">Item</dt>
                    <dd className="font-semibold text-slate-900 dark:text-white">
                      {title} ({formatCategoryLabel(category)})
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Found Location</dt>
                    <dd className="font-semibold text-slate-900 dark:text-white">{locationLabel}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Custody</dt>
                    <dd className="font-semibold text-slate-900 dark:text-white">
                      {formatPossessionStatus(possessionStatus)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Photos attached</dt>
                    <dd className="font-semibold text-slate-900 dark:text-white">
                      {images.length} file(s)
                    </dd>
                  </div>
                </dl>
              </div>

              <label className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50/70 p-4 text-xs leading-relaxed text-amber-950 dark:border-amber-800/70 dark:bg-amber-950/30 dark:text-amber-100">
                <input
                  type="checkbox"
                  checked={privacyPledgeAccepted}
                  onChange={(e) => setPrivacyPledgeAccepted(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-amber-400 text-violet-600 focus:ring-violet-500"
                />
                <span>
                  <strong className="flex items-center gap-1">
                    <ShieldAlert className="h-3.5 w-3.5 text-amber-700 dark:text-amber-300" />
                    Finder Privacy Pledge
                  </strong>
                  I confirm that I have not publicly exposed sensitive contents, personal identification numbers, financial cards, or private personal information in the public description or photos.
                </span>
              </label>
            </div>
          )}

          <div className="mt-8 flex items-center justify-between border-t border-slate-200 pt-5 dark:border-slate-800">
            <button
              type="button"
              disabled={step === 0 || submitting}
              onClick={() => {
                setErrorMsg(null);
                setStep((s) => Math.max(0, s - 1));
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-navy-950 dark:text-slate-200"
            >
              <ArrowLeft className="h-4 w-4" />
              Back
            </button>

            {step < STEPS.length - 1 ? (
              <button
                type="button"
                onClick={handleNext}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-navy-900 to-violet-700 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:opacity-95"
              >
                Continue
                <ArrowRight className="h-4 w-4" />
              </button>
            ) : (
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-navy-900 to-violet-700 px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:opacity-95 disabled:opacity-60"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Uploading &amp; Saving...
                  </>
                ) : (
                  <>
                    Submit Found Report
                    <CheckCircle2 className="h-4 w-4" />
                  </>
                )}
              </button>
            )}
          </div>
        </form>
      </div>
    </AppShell>
  );
}
