import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Loader2,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import { AppShell } from '../components/layout/AppShell';
import { LeafletMapPicker } from '../components/map/LeafletMapPicker';
import { ImageUploadDropzone, type SelectedImageFile } from '../components/items/ImageUploadDropzone';
import { CATEGORY_OPTIONS, formatCategoryLabel } from '../components/items/ItemMetadataHelpers';
import { createLostItem } from '../services/items.api';
import { ApiError } from '../services/api';
import { useToast } from '../components/common/ToastProvider';
import type { ContactPreference } from '../types/auth.types';
import type { ItemCategory } from '../types/item.types';

const STEPS = ['Item Info', 'Location & Time', 'Photos & Private Secrets', 'Consent & Submit'];

function defaultLocalDateTime() {
  const now = new Date(Date.now() - 2 * 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(
    now.getHours()
  )}:${pad(now.getMinutes())}`;
}

export function ReportLostPage() {
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [step, setStep] = useState(0);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<ItemCategory>('wallet');
  const [publicDescription, setPublicDescription] = useState('');
  const [identifiableCharacteristics, setIdentifiableCharacteristics] = useState('');

  const [lostAt, setLostAt] = useState(defaultLocalDateTime);
  const [lat, setLat] = useState(37.4275);
  const [lng, setLng] = useState(-122.1697);
  const [uncertaintyRadiusM, setUncertaintyRadiusM] = useState(250);
  const [locationLabel, setLocationLabel] = useState('');

  const [images, setImages] = useState<SelectedImageFile[]>([]);
  const [privateOwnershipDetails, setPrivateOwnershipDetails] = useState('');

  const [contactPreference, setContactPreference] = useState<ContactPreference>('in_app_chat');
  const [consentAccepted, setConsentAccepted] = useState(false);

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
        setErrorMsg('Please provide a public description of at least 10 characters.');
        return false;
      }
    } else if (step === 1) {
      if (!lostAt || Number.isNaN(Date.parse(lostAt))) {
        setErrorMsg('Please provide the approximate date and time you lost the item.');
        return false;
      }
      if (locationLabel.trim().length < 2) {
        setErrorMsg('Please enter a location area label (e.g., "Near College Library").');
        return false;
      }
    } else if (step === 2) {
      if (privateOwnershipDetails.trim().length < 5) {
        setErrorMsg(
          'Please enter at least 5 characters of private ownership details so we can generate verification questions.'
        );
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
    if (!consentAccepted) {
      setErrorMsg('Please accept the image & privacy consent notice to submit your report.');
      return;
    }

    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append('title', title.trim());
      formData.append('category', category);
      formData.append('publicDescription', publicDescription.trim());
      formData.append('identifiableCharacteristics', identifiableCharacteristics.trim());
      formData.append('privateOwnershipDetails', privateOwnershipDetails.trim());
      formData.append('lostAt', new Date(lostAt).toISOString());
      formData.append('approximateLat', String(lat));
      formData.append('approximateLng', String(lng));
      formData.append('uncertaintyRadiusM', String(uncertaintyRadiusM));
      formData.append('locationLabel', locationLabel.trim());
      formData.append('contactPreference', contactPreference);
      formData.append('consentAccepted', 'true');

      images.forEach((img) => formData.append('images', img.file));

      const created = await createLostItem(formData);
      showToast('Lost item report submitted! EXIF metadata stripped securely.', 'success');
      navigate(`/items/lost/${created.id}`);
    } catch (err) {
      if (err instanceof ApiError) {
        const details = err.details?.map((d) => d.message).join(' ');
        setErrorMsg(details ? `${err.message}: ${details}` : err.message);
      } else {
        setErrorMsg('Unable to submit lost item report.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell
      title="Report Lost Item"
      subtitle="Provide public item traits and private verification details securely"
    >
      <div className="mx-auto max-w-3xl">
        {/* Stepper */}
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
                    htmlFor="lost-title"
                    className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200"
                  >
                    Item name
                  </label>
                  <input
                    id="lost-title"
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g., Black Leather Bifold Wallet"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 dark:border-slate-700 dark:bg-navy-950 dark:text-white"
                  />
                </div>

                <div>
                  <label
                    htmlFor="lost-category"
                    className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200"
                  >
                    Category
                  </label>
                  <select
                    id="lost-category"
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
                  htmlFor="lost-description"
                  className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200"
                >
                  Public description
                </label>
                <textarea
                  id="lost-description"
                  rows={4}
                  required
                  value={publicDescription}
                  onChange={(e) => setPublicDescription(e.target.value)}
                  placeholder="Describe visible traits (color, material, brand, size) WITHOUT revealing hidden verification secrets..."
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 dark:border-slate-700 dark:bg-navy-950 dark:text-white"
                />
              </div>

              <div>
                <label
                  htmlFor="lost-identifiable"
                  className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200"
                >
                  Additional visible characteristics <span className="text-xs text-slate-400">(optional)</span>
                </label>
                <input
                  id="lost-identifiable"
                  type="text"
                  value={identifiableCharacteristics}
                  onChange={(e) => setIdentifiableCharacteristics(e.target.value)}
                  placeholder="e.g., Matte texture, silver zipper pull, slightly worn corners"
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
                    htmlFor="lost-at"
                    className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200"
                  >
                    Lost date &amp; approximate time
                  </label>
                  <input
                    id="lost-at"
                    type="datetime-local"
                    required
                    value={lostAt}
                    onChange={(e) => setLostAt(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 dark:border-slate-700 dark:bg-navy-950 dark:text-white"
                  />
                </div>

                <div>
                  <label
                    htmlFor="lost-location-label"
                    className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200"
                  >
                    Last known area label
                  </label>
                  <input
                    id="lost-location-label"
                    type="text"
                    required
                    value={locationLabel}
                    onChange={(e) => setLocationLabel(e.target.value)}
                    placeholder="e.g., College Library, 2nd Floor Study Area"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 dark:border-slate-700 dark:bg-navy-950 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label
                    htmlFor="lost-radius"
                    className="text-sm font-medium text-slate-700 dark:text-slate-200"
                  >
                    Location uncertainty radius
                  </label>
                  <span className="font-mono text-xs font-semibold text-violet-600 dark:text-violet-400">
                    {uncertaintyRadiusM >= 1000
                      ? `${(uncertaintyRadiusM / 1000).toFixed(1)} km`
                      : `${uncertaintyRadiusM} m`}
                  </span>
                </div>
                <input
                  id="lost-radius"
                  type="range"
                  min={50}
                  max={5000}
                  step={50}
                  value={uncertaintyRadiusM}
                  onChange={(e) => setUncertaintyRadiusM(Number(e.target.value))}
                  className="w-full accent-violet-600"
                />
              </div>

              <div>
                <p className="mb-2 text-sm font-medium text-slate-700 dark:text-slate-200">
                  Pin approximate last known location
                </p>
                <LeafletMapPicker
                  lat={lat}
                  lng={lng}
                  radiusMeters={uncertaintyRadiusM}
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
                  Reference photos <span className="text-xs text-slate-400">(optional, up to 5)</span>
                </p>
                <ImageUploadDropzone files={images} onChange={setImages} />
              </div>

              <div className="rounded-2xl border border-violet-200 bg-violet-50/60 p-4 dark:border-violet-800/70 dark:bg-violet-950/30">
                <div className="mb-2 flex items-center gap-2 text-sm font-bold text-violet-900 dark:text-violet-200">
                  <Lock className="h-4 w-4" />
                  Private Ownership Details (Encrypted &amp; Never Public)
                </div>
                <p className="mb-3 text-xs text-violet-800/90 dark:text-violet-300">
                  Include hidden identifiers only the true owner knows: serial number, specific inside contents, sticker placement, small scratch on the left side, or lock-screen wallpaper.
                </p>
                <label htmlFor="lost-private-details" className="sr-only">
                  Private ownership details
                </label>
                <textarea
                  id="lost-private-details"
                  rows={4}
                  required
                  value={privateOwnershipDetails}
                  onChange={(e) => setPrivateOwnershipDetails(e.target.value)}
                  placeholder="e.g., Small 1cm scratch on the left edge, library pass #409 inside, and a blue coffee shop stamp card."
                  className="w-full rounded-xl border border-violet-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 dark:border-violet-800 dark:bg-navy-950 dark:text-white"
                />
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-5">
              <div>
                <label
                  htmlFor="lost-contact-pref"
                  className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200"
                >
                  Contact preference once verified &amp; approved
                </label>
                <select
                  id="lost-contact-pref"
                  value={contactPreference}
                  onChange={(e) => setContactPreference(e.target.value as ContactPreference)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 dark:border-slate-700 dark:bg-navy-950 dark:text-white"
                >
                  <option value="in_app_chat">In-app masked chat (Recommended)</option>
                  <option value="email">Email (revealed only after finder approval)</option>
                  <option value="phone">Phone (revealed only after finder approval)</option>
                </select>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs dark:border-slate-800 dark:bg-navy-950/60">
                <h3 className="mb-2 text-sm font-bold text-navy-900 dark:text-white">
                  Report Summary
                </h3>
                <dl className="grid gap-2 sm:grid-cols-2">
                  <div>
                    <dt className="text-slate-500">Item</dt>
                    <dd className="font-semibold text-slate-900 dark:text-white">
                      {title} ({formatCategoryLabel(category)})
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Area &amp; Radius</dt>
                    <dd className="font-semibold text-slate-900 dark:text-white">
                      {locationLabel} ({uncertaintyRadiusM}m)
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Photos attached</dt>
                    <dd className="font-semibold text-slate-900 dark:text-white">
                      {images.length} file(s)
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Private verification note</dt>
                    <dd className="font-semibold text-emerald-700 dark:text-emerald-400">
                      Protected &amp; Encrypted
                    </dd>
                  </div>
                </dl>
              </div>

              <label className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-xs leading-relaxed text-slate-700 dark:border-slate-700 dark:bg-navy-950/40 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={consentAccepted}
                  onChange={(e) => setConsentAccepted(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-violet-600 focus:ring-violet-500"
                />
                <span>
                  <strong className="flex items-center gap-1 text-navy-900 dark:text-white">
                    <ShieldCheck className="h-3.5 w-3.5 text-violet-600" />
                    Image &amp; Data Consent Notice
                  </strong>
                  I consent to FindMate AI analyzing uploaded photos and descriptions to search for matching found items. I understand EXIF location data is stripped, private ownership details remain hidden, and AI matches require verification and human approval.
                </span>
              </label>
            </div>
          )}

          {/* Wizard Navigation */}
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
                    Submit Lost Report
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
