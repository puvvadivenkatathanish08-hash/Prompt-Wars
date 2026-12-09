import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Image as ImageIcon,
  MapPin,
  Scale,
  ShieldCheck,
  Sparkles,
  XCircle,
} from 'lucide-react';
import type { MatchClassification, MatchRecord } from '../../types/match.types';
import { StatusBadge } from '../common/StatusBadge';
import { DemoBadge } from '../common/DemoBadge';

const CLASSIFICATION_META: Record<
  MatchClassification,
  { label: string; variant: 'emerald' | 'violet' | 'amber' | 'slate' }
> = {
  very_high: { label: 'Very High Match (90–100)', variant: 'emerald' },
  high: { label: 'High Match (75–89)', variant: 'violet' },
  possible: { label: 'Possible Match (50–74)', variant: 'amber' },
  low: { label: 'Low Match (<50)', variant: 'slate' },
};

export function MatchScoreCard({
  match,
  onDismiss,
  dismissing = false,
}: {
  match: MatchRecord;
  onDismiss?: (matchId: string) => void;
  dismissing?: boolean;
}) {
  const clsMeta = CLASSIFICATION_META[match.classification] || CLASSIFICATION_META.possible;

  const signals = [
    { label: 'Image Similarity', weight: '35%', score: match.imageSimilarity },
    { label: 'Description Semantics', weight: '25%', score: match.descriptionSimilarity },
    { label: 'Attribute Overlap', weight: '15%', score: match.attributeSimilarity },
    { label: 'Location Proximity', weight: '15%', score: match.locationScore },
    { label: 'Time Proximity', weight: '10%', score: match.timeScore },
  ];

  return (
    <article className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs transition hover:shadow-md dark:border-slate-800 dark:bg-navy-900/70">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4 dark:border-slate-800">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-navy-900 to-violet-700 px-3 py-1.5 font-display text-sm font-bold text-white">
            <Sparkles className="h-4 w-4 text-violet-200" />
            {Math.round(match.confidenceScore)}% Confidence
          </span>
          <StatusBadge label={clsMeta.label} variant={clsMeta.variant} dot />
          {match.distanceMeters !== null && (
            <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600 dark:bg-navy-800 dark:text-slate-300">
              <MapPin className="h-3 w-3 text-violet-500" />
              {match.distanceMeters >= 1000
                ? `${(match.distanceMeters / 1000).toFixed(1)} km apart`
                : `${match.distanceMeters} m apart`}
            </span>
          )}
          {match.isDemo && <DemoBadge label="Demo Match" />}
        </div>

        <div className="flex items-center gap-2">
          <StatusBadge
            label={`Status: ${match.status.replace('_', ' ')}`}
            variant={match.status === 'rejected' ? 'rose' : 'navy'}
          />
          {match.status !== 'rejected' && (
            <Link
              to={`/verification/${match.id}`}
              className="inline-flex items-center gap-1 rounded-xl bg-navy-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-navy-800 dark:bg-violet-700 dark:hover:bg-violet-600"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              Verify Ownership
            </Link>
          )}
          {onDismiss && match.status === 'pending' && (
            <button
              type="button"
              disabled={dismissing}
              onClick={() => onDismiss(match.id)}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:border-rose-800 dark:hover:bg-rose-950/40"
            >
              <XCircle className="h-3.5 w-3.5" />
              Dismiss
            </button>
          )}
        </div>
      </div>

      {/* Lost vs Found Side-by-Side */}
      <div className="mt-5 grid gap-4 md:grid-cols-2">
        {[
          { label: 'Lost Report', data: match.lostItem, accent: 'rose' as const },
          { label: 'Found Report', data: match.foundItem, accent: 'violet' as const },
        ].map(({ label, data, accent }) => (
          <div
            key={label}
            className="flex gap-3.5 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-navy-950/60"
          >
            <div className="h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-slate-200 dark:bg-navy-800">
              {data?.primaryThumbnailUrl ? (
                <img
                  src={data.primaryThumbnailUrl}
                  alt={data.title}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-slate-400">
                  <ImageIcon className="h-6 w-6" />
                </div>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="mb-1 flex items-center gap-1.5">
                <StatusBadge label={label} variant={accent} />
                {data?.isDemo && <DemoBadge label="Demo" />}
              </div>
              {data ? (
                <>
                  <Link
                    to={`/items/${data.itemType}/${data.id}`}
                    className="line-clamp-1 font-display text-sm font-bold text-navy-900 hover:text-violet-600 dark:text-white dark:hover:text-violet-400"
                  >
                    {data.title}
                  </Link>
                  <p className="mt-1 line-clamp-2 text-xs text-slate-600 dark:text-slate-400">
                    {data.aiPublicSummary || data.publicDescription}
                  </p>
                  <p className="mt-1.5 text-[11px] text-slate-500">
                    {data.locationLabel} &bull; {new Date(data.eventAt).toLocaleDateString()}
                  </p>
                </>
              ) : (
                <p className="text-xs text-slate-500">Item unavailable</p>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* 5-Signal Breakdown */}
      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <div className="space-y-2.5 rounded-xl border border-slate-100 bg-slate-50/50 p-4 dark:border-slate-800 dark:bg-navy-950/40">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Signal Breakdown
          </h3>
          {signals.map((sig) => (
            <div key={sig.label}>
              <div className="mb-1 flex justify-between text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  {sig.label} <span className="text-slate-400">({sig.weight})</span>
                </span>
                <span className="font-semibold text-navy-900 dark:text-white">
                  {Math.round(sig.score)}%
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-navy-800">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-navy-800 to-violet-600"
                  style={{ width: `${Math.min(100, Math.max(0, sig.score))}%` }}
                />
              </div>
            </div>
          ))}
        </div>

        <div className="space-y-3 text-xs">
          <div className="rounded-xl border border-slate-100 bg-slate-50/50 p-4 dark:border-slate-800 dark:bg-navy-950/40">
            <h3 className="mb-1.5 font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              AI Investigative Explanation
            </h3>
            <p className="leading-relaxed text-slate-700 dark:text-slate-300">
              {match.aiExplanation}
            </p>
          </div>

          {match.matchingCharacteristics.length > 0 && (
            <div>
              <p className="mb-1 font-semibold text-emerald-700 dark:text-emerald-400">
                Matching Characteristics
              </p>
              <ul className="space-y-1 text-slate-600 dark:text-slate-300">
                {match.matchingCharacteristics.map((item) => (
                  <li key={item} className="flex items-start gap-1.5">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {match.differencesAndUncertainty.length > 0 && (
            <div>
              <p className="mb-1 font-semibold text-amber-700 dark:text-amber-400">
                Differences &amp; Uncertainty
              </p>
              <ul className="space-y-1 text-slate-600 dark:text-slate-300">
                {match.differencesAndUncertainty.map((item) => (
                  <li key={item} className="flex items-start gap-1.5">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>

      {/* Investigative Disclaimer */}
      <div className="mt-5 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/35 dark:text-amber-200">
        <Scale className="h-4 w-4 shrink-0" />
        <span>
          <strong>Notice:</strong> {match.investigativeDisclaimer}
        </span>
      </div>
    </article>
  );
}
