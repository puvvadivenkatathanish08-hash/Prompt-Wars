import { Link } from 'react-router-dom';
import { Calendar, Image as ImageIcon, MapPin, ArrowUpRight } from 'lucide-react';
import type { PublicItemSummary } from '../../types/item.types';
import { StatusBadge } from '../common/StatusBadge';
import { DemoBadge } from '../common/DemoBadge';
import { formatCategoryLabel, WORKFLOW_STATUS_META } from './ItemMetadataHelpers';

export function ItemCard({ item }: { item: PublicItemSummary }) {
  const statusMeta = WORKFLOW_STATUS_META[item.status] || {
    label: item.status,
    variant: 'slate' as const,
  };

  return (
    <Link
      to={`/items/${item.itemType}/${item.id}`}
      className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs transition hover:-translate-y-0.5 hover:border-violet-300 hover:shadow-md dark:border-slate-800 dark:bg-navy-900/70 dark:hover:border-violet-700"
    >
      <div className="relative h-44 w-full overflow-hidden bg-slate-100 dark:bg-navy-950">
        {item.primaryThumbnailUrl ? (
          <img
            src={item.primaryThumbnailUrl}
            alt={item.title}
            className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center text-slate-400 dark:text-slate-600">
            <ImageIcon className="h-8 w-8" />
            <span className="mt-1 text-xs font-medium">No photo attached</span>
          </div>
        )}

        <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
          <StatusBadge
            label={item.itemType === 'lost' ? 'Lost' : 'Found'}
            variant={item.itemType === 'lost' ? 'rose' : 'violet'}
          />
          {item.isDemo && <DemoBadge label="Demo image" />}
        </div>

        <div className="absolute right-3 bottom-3 rounded-full bg-white/90 p-1.5 text-navy-900 opacity-0 shadow-sm transition group-hover:opacity-100 dark:bg-navy-900/90 dark:text-white">
          <ArrowUpRight className="h-4 w-4" />
        </div>
      </div>

      <div className="flex flex-1 flex-col justify-between p-4">
        <div>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-violet-600 dark:text-violet-400">
              {formatCategoryLabel(item.category)}
            </span>
            <StatusBadge label={statusMeta.label} variant={statusMeta.variant} />
          </div>

          <h3 className="line-clamp-1 font-display text-base font-bold text-navy-900 dark:text-white">
            {item.title}
          </h3>
          <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
            {item.aiPublicSummary || item.publicDescription}
          </p>

          {item.aiPublicAttributes?.colors && item.aiPublicAttributes.colors.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1">
              {item.aiPublicAttributes.colors.slice(0, 2).map((color) => (
                <span
                  key={color}
                  className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium capitalize text-slate-600 dark:bg-navy-800 dark:text-slate-300"
                >
                  {color}
                </span>
              ))}
              {item.aiPublicAttributes.brand && (
                <span className="rounded-md bg-violet-50 px-1.5 py-0.5 text-[10px] font-medium text-violet-700 dark:bg-violet-950/60 dark:text-violet-300">
                  {item.aiPublicAttributes.brand}
                </span>
              )}
            </div>
          )}
        </div>

        <div className="mt-4 space-y-1.5 border-t border-slate-100 pt-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
          <div className="flex items-center gap-1.5 truncate">
            <MapPin className="h-3.5 w-3.5 shrink-0 text-violet-500" />
            <span className="truncate">{item.locationLabel}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <Calendar className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            <span>{new Date(item.eventAt).toLocaleDateString()}</span>
          </div>
        </div>
      </div>
    </Link>
  );
}
