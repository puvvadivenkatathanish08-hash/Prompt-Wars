import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Grid,
  Map as MapIcon,
  PlusCircle,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { AppShell } from '../components/layout/AppShell';
import { PublicNavbar } from '../components/layout/PublicNavbar';
import { Footer } from '../components/layout/Footer';
import { ItemCard } from '../components/items/ItemCard';
import { LeafletOverviewMap } from '../components/map/LeafletOverviewMap';
import { CATEGORY_OPTIONS, WORKFLOW_STATUS_META } from '../components/items/ItemMetadataHelpers';
import { CardSkeleton } from '../components/common/SkeletonLoader';
import { EmptyState } from '../components/common/EmptyState';
import { browseItems } from '../services/items.api';
import type {
  ItemCategory,
  ItemType,
  PublicItemSummary,
  WorkflowStatus,
} from '../types/item.types';

export function BrowseItemsPage() {
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();

  const [typeFilter, setTypeFilter] = useState<'all' | ItemType>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | ItemCategory>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | WorkflowStatus>('all');
  const [datasetFilter, setDatasetFilter] = useState<'all' | 'real' | 'demo'>('all');
  const [query, setQuery] = useState('');
  const [viewMode, setViewMode] = useState<'grid' | 'map'>('grid');
  const [page, setPage] = useState(1);

  const [items, setItems] = useState<PublicItemSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadItems = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await browseItems({
        type: typeFilter,
        category: categoryFilter,
        status: statusFilter,
        dataset: datasetFilter,
        q: query.trim() || undefined,
        page,
        limit: 12,
      });
      setItems(res.items);
      setTotal(res.pagination.total);
      setTotalPages(res.pagination.totalPages);
    } catch {
      setError('Unable to load items right now. Ensure the API and Supabase database are connected.');
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [typeFilter, categoryFilter, statusFilter, datasetFilter, query, page]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadItems();
    }, 200);
    return () => clearTimeout(timer);
  }, [loadItems]);

  const content = (
    <div className="space-y-6">
      {/* Header Controls */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs sm:p-5 dark:border-slate-800 dark:bg-navy-900/70">
        <div className="flex flex-col gap-3 md:flex-row md:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => {
                setPage(1);
                setQuery(e.target.value);
              }}
              placeholder="Search items, colors, locations (e.g., black wallet, library)..."
              className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-4 pl-10 text-sm text-slate-900 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 dark:border-slate-700 dark:bg-navy-950 dark:text-white"
            />
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1 dark:border-slate-800 dark:bg-navy-950">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  viewMode === 'grid'
                    ? 'bg-white text-navy-900 shadow-xs dark:bg-navy-800 dark:text-white'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                }`}
              >
                <Grid className="h-3.5 w-3.5" />
                Grid
              </button>
              <button
                type="button"
                onClick={() => setViewMode('map')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  viewMode === 'map'
                    ? 'bg-white text-navy-900 shadow-xs dark:bg-navy-800 dark:text-white'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                }`}
              >
                <MapIcon className="h-3.5 w-3.5" />
                Map
              </button>
            </div>

            {isAuthenticated && (
              <Link
                to="/report-lost"
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-navy-900 to-violet-700 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:opacity-95"
              >
                <PlusCircle className="h-3.5 w-3.5" />
                Report Item
              </Link>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 border-t border-slate-100 pt-3 dark:border-slate-800">
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Filters:
          </span>

          <select
            aria-label="Filter by item type"
            value={typeFilter}
            onChange={(e) => {
              setPage(1);
              setTypeFilter(e.target.value as 'all' | ItemType);
            }}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 outline-none focus:border-violet-500 dark:border-slate-700 dark:bg-navy-950 dark:text-slate-200"
          >
            <option value="all">All Types (Lost &amp; Found)</option>
            <option value="lost">Lost Reports Only</option>
            <option value="found">Found Reports Only</option>
          </select>

          <select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => {
              setPage(1);
              setCategoryFilter(e.target.value as 'all' | ItemCategory);
            }}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 outline-none focus:border-violet-500 dark:border-slate-700 dark:bg-navy-950 dark:text-slate-200"
          >
            <option value="all">All Categories</option>
            {CATEGORY_OPTIONS.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => {
              setPage(1);
              setStatusFilter(e.target.value as 'all' | WorkflowStatus);
            }}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 outline-none focus:border-violet-500 dark:border-slate-700 dark:bg-navy-950 dark:text-slate-200"
          >
            <option value="all">All Statuses</option>
            {Object.entries(WORKFLOW_STATUS_META).map(([key, meta]) => (
              <option key={key} value={key}>
                {meta.label}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by dataset"
            value={datasetFilter}
            onChange={(e) => {
              setPage(1);
              setDatasetFilter(e.target.value as 'all' | 'real' | 'demo');
            }}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 outline-none focus:border-violet-500 dark:border-slate-700 dark:bg-navy-950 dark:text-slate-200"
          >
            <option value="all">Real + Demo Data</option>
            <option value="real">User Submissions Only</option>
            <option value="demo">Demo Dataset Only</option>
          </select>

          <span className="ml-auto text-xs text-slate-500 dark:text-slate-400">
            {total} public summary record{total === 1 ? '' : 's'}
          </span>
        </div>
      </div>

      {error && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Search className="h-6 w-6" />}
          title="No matching lost or found summaries"
          description="Try broadening your search filters, or submit a new lost or found report to get started."
          action={
            <Link
              to={isAuthenticated ? '/report-lost' : '/register'}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-navy-900 to-violet-700 px-4 py-2 text-sm font-semibold text-white"
            >
              <PlusCircle className="h-4 w-4" />
              {isAuthenticated ? 'Report an Item' : 'Create Account to Report'}
            </Link>
          }
        />
      ) : viewMode === 'map' ? (
        <LeafletOverviewMap
          items={items}
          onSelectItem={(item) => navigate(`/items/${item.itemType}/${item.id}`)}
        />
      ) : (
        <>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((item) => (
              <ItemCard key={`${item.itemType}-${item.id}`} item={item} />
            ))}
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 disabled:opacity-40 dark:border-slate-700 dark:bg-navy-900 dark:text-slate-200"
              >
                Previous
              </button>
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Page {page} of {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 disabled:opacity-40 dark:border-slate-700 dark:bg-navy-900 dark:text-slate-200"
              >
                Next
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );

  if (isAuthenticated) {
    return (
      <AppShell
        title="Browse Lost & Found Items"
        subtitle="Non-sensitive public summaries — hidden details & contacts stay protected"
      >
        {content}
      </AppShell>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 dark:bg-[#070D1F]">
      <PublicNavbar />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-6">
          <h1 className="font-display text-2xl font-bold text-navy-900 dark:text-white">
            Browse Lost &amp; Found Summaries
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Only approximate locations and sanitized descriptions are shown publicly.
          </p>
        </div>
        {content}
      </main>
      <Footer />
    </div>
  );
}
