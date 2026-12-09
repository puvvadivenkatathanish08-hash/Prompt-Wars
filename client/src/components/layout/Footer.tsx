import { Radar, ShieldCheck } from 'lucide-react';

export function Footer() {
  return (
    <footer className="border-t border-slate-200 bg-white py-10 dark:border-slate-800 dark:bg-navy-950">
      <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-6 px-4 sm:flex-row sm:items-center sm:px-6 lg:px-8">
        <div className="flex items-center gap-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-navy-900 to-violet-600 text-white">
            <Radar className="h-4 w-4" />
          </div>
          <div>
            <p className="text-sm font-semibold text-navy-900 dark:text-white">
              FindMate AI — Intelligent Lost &amp; Found Platform
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              AI matching is an investigative aid, not proof of ownership. Human approval required before handover.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-600 dark:border-slate-800 dark:bg-navy-900 dark:text-slate-300">
          <ShieldCheck className="h-4 w-4 text-violet-600 dark:text-violet-400" />
          Privacy-First Recovery Architecture
        </div>
      </div>
    </footer>
  );
}
