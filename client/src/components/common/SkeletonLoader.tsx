export function SkeletonLoader({ className = 'h-4 w-full' }: { className?: string }) {
  return (
    <div
      className={`animate-pulse rounded-lg bg-slate-200/80 dark:bg-slate-800/80 ${className}`}
      aria-hidden="true"
    />
  );
}

export function CardSkeleton() {
  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-navy-900/70">
      <SkeletonLoader className="mb-3 h-5 w-1/3" />
      <SkeletonLoader className="mb-2 h-4 w-full" />
      <SkeletonLoader className="h-4 w-2/3" />
    </div>
  );
}
