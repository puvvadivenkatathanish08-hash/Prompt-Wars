import { Sparkles } from 'lucide-react';

export function DemoBadge({ label = 'Demo Data' }: { label?: string }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-violet-300/70 bg-violet-100/80 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-violet-800 dark:border-violet-700 dark:bg-violet-950/80 dark:text-violet-200">
      <Sparkles className="h-3 w-3" />
      {label}
    </span>
  );
}
