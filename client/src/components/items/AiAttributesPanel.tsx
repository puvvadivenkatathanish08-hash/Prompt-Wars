import { Bot, Loader2, Lock, RefreshCw, Sparkles, Tag } from 'lucide-react';
import { StatusBadge } from '../common/StatusBadge';
import { formatCategoryLabel } from './ItemMetadataHelpers';
import type { AiPublicAttributes, PrivateAiAnalysis } from '../../types/item.types';

export function AiAttributesPanel({
  aiPublicSummary,
  attributes,
  privateAnalysis,
  aiProvider,
  aiAnalyzedAt,
  canManage,
  analyzing,
  onReanalyze,
}: {
  aiPublicSummary: string | null;
  attributes: AiPublicAttributes;
  privateAnalysis?: PrivateAiAnalysis;
  aiProvider?: string | null;
  aiAnalyzedAt?: string | null;
  canManage: boolean;
  analyzing: boolean;
  onReanalyze: () => void;
}) {
  const hasAnalysis = Boolean(aiPublicSummary || attributes?.object_type);
  const effectiveMode = attributes?.provider_mode || aiProvider;
  const isFallback = effectiveMode === 'local_fallback' || attributes?.is_fallback;

  return (
    <div className="space-y-4 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-navy-900/70">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Bot className="h-5 w-5 text-violet-600 dark:text-violet-400" />
          <h2 className="font-display text-base font-bold text-navy-900 dark:text-white">
            AI Structured Attribute Extraction
          </h2>
        </div>

        <div className="flex items-center gap-2">
          {hasAnalysis && (
            <StatusBadge
              label={isFallback ? 'Local / Demo Fallback' : 'Gemini Live AI'}
              variant={isFallback ? 'violet' : 'emerald'}
              dot
            />
          )}
          {canManage && (
            <button
              type="button"
              disabled={analyzing}
              onClick={onReanalyze}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-violet-300 hover:bg-violet-50 hover:text-violet-700 disabled:opacity-60 dark:border-slate-700 dark:bg-navy-950 dark:text-slate-200 dark:hover:border-violet-700"
            >
              {analyzing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              {hasAnalysis ? 'Re-run AI Analysis' : 'Run AI Analysis'}
            </button>
          )}
        </div>
      </div>

      {!hasAnalysis ? (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          AI attribute extraction has not been run for this item yet.
        </p>
      ) : (
        <div className="space-y-4">
          {aiPublicSummary && (
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 text-xs leading-relaxed text-slate-700 dark:border-slate-800 dark:bg-navy-950/60 dark:text-slate-300">
              <span className="mb-1 flex items-center gap-1 font-semibold text-navy-900 dark:text-white">
                <Sparkles className="h-3.5 w-3.5 text-violet-600" />
                Public Non-Sensitive Summary
              </span>
              {aiPublicSummary}
            </div>
          )}

          <dl className="grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl bg-slate-50 p-2.5 dark:bg-navy-950/50">
              <dt className="text-slate-500 dark:text-slate-400">Object Type</dt>
              <dd className="mt-0.5 font-semibold text-slate-900 dark:text-white">
                {attributes.object_type || '—'}
              </dd>
            </div>
            <div className="rounded-xl bg-slate-50 p-2.5 dark:bg-navy-950/50">
              <dt className="text-slate-500 dark:text-slate-400">Likely Category</dt>
              <dd className="mt-0.5 font-semibold text-slate-900 dark:text-white">
                {attributes.likely_category ? formatCategoryLabel(attributes.likely_category) : '—'}
              </dd>
            </div>
            <div className="rounded-xl bg-slate-50 p-2.5 dark:bg-navy-950/50">
              <dt className="text-slate-500 dark:text-slate-400">Brand / Material</dt>
              <dd className="mt-0.5 font-semibold text-slate-900 dark:text-white">
                {attributes.brand ? `${attributes.brand} · ` : ''}
                {attributes.material || '—'}
              </dd>
            </div>
            <div className="rounded-xl bg-slate-50 p-2.5 dark:bg-navy-950/50">
              <dt className="text-slate-500 dark:text-slate-400">Shape &amp; Condition</dt>
              <dd className="mt-0.5 font-semibold text-slate-900 dark:text-white">
                {attributes.shape || '—'} · {attributes.visible_condition || '—'}
              </dd>
            </div>
          </dl>

          {/* Image Quality & Confidence */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <div className="mb-1 flex justify-between text-[11px] font-medium text-slate-600 dark:text-slate-400">
                <span>Image Quality Score</span>
                <span>{Math.round(attributes.image_quality_score ?? 0)} / 100</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-navy-800">
                <div
                  className="h-full rounded-full bg-violet-600"
                  style={{ width: `${Math.min(100, Math.max(0, attributes.image_quality_score ?? 0))}%` }}
                />
              </div>
            </div>
            <div>
              <div className="mb-1 flex justify-between text-[11px] font-medium text-slate-600 dark:text-slate-400">
                <span>Extraction Confidence</span>
                <span>{Math.round((attributes.confidence ?? 0) * 100)}%</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-navy-800">
                <div
                  className="h-full rounded-full bg-emerald-500"
                  style={{ width: `${Math.min(100, Math.max(0, (attributes.confidence ?? 0) * 100))}%` }}
                />
              </div>
            </div>
          </div>

          {/* Colors & Features */}
          {attributes.colors && attributes.colors.length > 0 && (
            <div>
              <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Detected Colors
              </p>
              <div className="flex flex-wrap gap-1.5">
                {attributes.colors.map((color) => (
                  <span
                    key={color}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-0.5 text-xs font-medium capitalize text-slate-700 dark:border-slate-700 dark:bg-navy-950 dark:text-slate-200"
                  >
                    {color}
                  </span>
                ))}
              </div>
            </div>
          )}

          {attributes.distinguishing_features && attributes.distinguishing_features.length > 0 && (
            <div>
              <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Visible Distinguishing Features
              </p>
              <ul className="list-inside list-disc space-y-1 text-xs text-slate-600 dark:text-slate-300">
                {attributes.distinguishing_features.map((feat) => (
                  <li key={feat}>{feat}</li>
                ))}
              </ul>
            </div>
          )}

          {attributes.extracted_keywords && attributes.extracted_keywords.length > 0 && (
            <div>
              <p className="mb-1.5 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <Tag className="h-3 w-3" />
                Extracted Keywords
              </p>
              <div className="flex flex-wrap gap-1.5">
                {attributes.extracted_keywords.map((kw) => (
                  <span
                    key={kw}
                    className="rounded-md bg-violet-50 px-2 py-0.5 text-[11px] font-medium text-violet-700 dark:bg-violet-950/60 dark:text-violet-300"
                  >
                    #{kw}
                  </span>
                ))}
              </div>
            </div>
          )}

          {canManage && privateAnalysis?.private_analysis_notes && (
            <div className="rounded-xl border border-violet-200 bg-violet-50/70 p-3 text-xs text-violet-900 dark:border-violet-800/70 dark:bg-violet-950/35 dark:text-violet-200">
              <div className="mb-1 flex items-center gap-1.5 font-semibold">
                <Lock className="h-3.5 w-3.5" />
                Private AI Verification Record (Owner/Admin Only)
              </div>
              <p className="leading-relaxed">{privateAnalysis.private_analysis_notes}</p>
              {privateAnalysis.fallback_reason && (
                <p className="mt-1 text-[11px] opacity-80">
                  Mode detail: {privateAnalysis.fallback_reason}
                </p>
              )}
            </div>
          )}

          {aiAnalyzedAt && (
            <p className="text-[11px] text-slate-400 dark:text-slate-500">
              Last analyzed: {new Date(aiAnalyzedAt).toLocaleString()}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
