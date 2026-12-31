import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, FilePlus2, RotateCcw, Search, SlidersHorizontal } from 'lucide-react';
import { useAuthMode } from '@/app/AuthModeProvider';
import { CAMPUS_ZONES, ITEM_CATEGORIES, ITEM_COLORS } from '@/domain/constants';
import type { ItemFilterParams, ItemReport } from '@/domain/models';
import {
  AlertBanner,
  Button,
  Card,
  EmptyState,
  Input,
  NativeSelect,
  PageHeader,
  SkeletonCard,
  cn,
} from '@/components/ui/primitives';
import { ItemCard } from '@/components/items/ItemCard';

export function BrowsePage() {
  const { repository, user } = useAuthMode();
  const [filters, setFilters] = useState<ItemFilterParams>({
    search: '',
    kind: 'all',
    category: 'all',
    campusZone: 'all',
    color: 'all',
    status: 'active',
    dateFrom: '',
    dateTo: '',
    page: 1,
    pageSize: 6,
  });
  const [items, setItems] = useState<ItemReport[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showFilters, setShowFilters] = useState(true);

  const loadItems = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [pageResult, saved] = await Promise.all([
        repository.listItems(filters),
        user ? repository.listSavedItemIds() : Promise.resolve([]),
      ]);
      setItems(pageResult.items);
      setTotal(pageResult.total);
      setTotalPages(pageResult.totalPages);
      setSavedIds(saved);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch campus items.');
    } finally {
      setLoading(false);
    }
  }, [filters, repository, user]);

  useEffect(() => {
    let active = true;
    void Promise.all([
      repository.listItems(filters),
      user ? repository.listSavedItemIds() : Promise.resolve([]),
    ])
      .then(([pageResult, saved]) => {
        if (!active) return;
        setItems(pageResult.items);
        setTotal(pageResult.total);
        setTotalPages(pageResult.totalPages);
        setSavedIds(saved);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to fetch campus items.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [filters, repository, user]);

  function updateFilter<K extends keyof ItemFilterParams>(key: K, value: ItemFilterParams[K]) {
    setFilters((prev) => ({
      ...prev,
      [key]: value,
      page: key === 'page' ? Number(value) : 1,
    }));
  }

  function resetFilters() {
    setFilters({
      search: '',
      kind: 'all',
      category: 'all',
      campusZone: 'all',
      color: 'all',
      status: 'active',
      dateFrom: '',
      dateTo: '',
      page: 1,
      pageSize: 6,
    });
  }

  async function handleToggleSave(itemId: string) {
    if (!user) return;
    const isNowSaved = await repository.toggleSaveItem(itemId);
    setSavedIds((prev) => (isNowSaved ? [...prev, itemId] : prev.filter((id) => id !== itemId)));
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Campus Registry"
        title="Browse Lost & Found Items"
        description="Search verified campus reports by category, zone, color, and date range."
        actions={
          <Link to="/report">
            <Button>
              <FilePlus2 className="h-4 w-4" aria-hidden="true" />
              Report Lost / Found
            </Button>
          </Link>
        }
      />

      {/* Search & Filter Controls */}
      <Card className="p-4 sm:p-5">
        <div className="flex flex-col gap-3 md:flex-row md:items-center">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <Input
              aria-label="Search lost and found items"
              placeholder="Search by item title, brand, or description (e.g. Sony, Casio, Wildcraft)..."
              value={filters.search ?? ''}
              onChange={(e) => updateFilter('search', e.target.value)}
              className="pl-10"
            />
          </div>

          <div
            role="group"
            aria-label="Filter by report kind"
            className="inline-flex rounded-xl border border-[#D9D2C5] bg-[#FAF8F5] p-1 dark:border-[#223656] dark:bg-[#0D1A2E]"
          >
            {(['all', 'found', 'lost'] as const).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => updateFilter('kind', k)}
                className={cn(
                  'rounded-lg px-3 py-1.5 text-xs font-semibold capitalize cursor-pointer',
                  filters.kind === k
                    ? 'bg-[#0F1E36] text-white dark:bg-emerald-500 dark:text-slate-950'
                    : 'text-slate-600 hover:text-[#0F1E36] dark:text-slate-300',
                )}
              >
                {k === 'all' ? 'All Reports' : k}
              </button>
            ))}
          </div>

          <Button
            variant="outline"
            size="md"
            onClick={() => setShowFilters((s) => !s)}
            aria-expanded={showFilters}
          >
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            Filters
          </Button>
        </div>

        {showFilters ? (
          <div className="mt-4 grid gap-3 border-t border-[#E5E0D5] pt-4 dark:border-[#223656] sm:grid-cols-2 lg:grid-cols-6">
            <div>
              <label htmlFor="filter-category" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                Category
              </label>
              <NativeSelect
                id="filter-category"
                value={filters.category ?? 'all'}
                onChange={(e) => updateFilter('category', e.target.value as ItemFilterParams['category'])}
              >
                <option value="all">All Categories</option>
                {ITEM_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </NativeSelect>
            </div>

            <div>
              <label htmlFor="filter-zone" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                Campus Zone
              </label>
              <NativeSelect
                id="filter-zone"
                value={filters.campusZone ?? 'all'}
                onChange={(e) => updateFilter('campusZone', e.target.value as ItemFilterParams['campusZone'])}
              >
                <option value="all">All Zones</option>
                {CAMPUS_ZONES.map((zone) => (
                  <option key={zone} value={zone}>
                    {zone}
                  </option>
                ))}
              </NativeSelect>
            </div>

            <div>
              <label htmlFor="filter-color" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                Color
              </label>
              <NativeSelect
                id="filter-color"
                value={filters.color ?? 'all'}
                onChange={(e) => updateFilter('color', e.target.value as ItemFilterParams['color'])}
              >
                <option value="all">All Colors</option>
                {ITEM_COLORS.map((color) => (
                  <option key={color} value={color}>
                    {color}
                  </option>
                ))}
              </NativeSelect>
            </div>

            <div>
              <label htmlFor="filter-status" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                Status
              </label>
              <NativeSelect
                id="filter-status"
                value={filters.status ?? 'active'}
                onChange={(e) => updateFilter('status', e.target.value as ItemFilterParams['status'])}
              >
                <option value="active">Active Only</option>
                <option value="all">All Statuses</option>
                <option value="open">Open</option>
                <option value="matched">Matched</option>
                <option value="claim_pending">Claim Pending</option>
                <option value="approved_for_handover">Ready for Pickup</option>
                <option value="returned">Returned</option>
              </NativeSelect>
            </div>

            <div>
              <label htmlFor="filter-date-from" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                Date From
              </label>
              <Input
                id="filter-date-from"
                type="date"
                value={filters.dateFrom ?? ''}
                onChange={(e) => updateFilter('dateFrom', e.target.value)}
              />
            </div>

            <div className="flex flex-col justify-between">
              <div>
                <label htmlFor="filter-date-to" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                  Date To
                </label>
                <Input
                  id="filter-date-to"
                  type="date"
                  value={filters.dateTo ?? ''}
                  onChange={(e) => updateFilter('dateTo', e.target.value)}
                />
              </div>
            </div>
          </div>
        ) : null}

        <div className="mt-3 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
          <span>
            Showing <strong>{items.length}</strong> of <strong>{total}</strong> reports
          </span>
          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:underline dark:text-emerald-400 cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            Reset Filters
          </button>
        </div>
      </Card>

      {error ? (
        <AlertBanner
          tone="error"
          title="Unable to load campus items"
          message={error}
          action={
            <Button size="sm" variant="outline" onClick={() => void loadItems()}>
              Retry
            </Button>
          }
        />
      ) : null}

      {loading ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Search className="h-5 w-5" />}
          title="No items match these filters"
          description="Try broadening your search keyword, switching status to All, or resetting filters."
          action={
            <Button variant="outline" onClick={resetFilters}>
              Clear All Filters
            </Button>
          }
        />
      ) : (
        <>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((item) => (
              <ItemCard
                key={item.id}
                item={item}
                isSaved={savedIds.includes(item.id)}
                onToggleSave={user ? (id) => void handleToggleSave(id) : undefined}
              />
            ))}
          </div>

          {/* Pagination */}
          {totalPages > 1 ? (
            <nav aria-label="Pagination" className="flex items-center justify-center gap-2 pt-2">
              <Button
                variant="outline"
                size="sm"
                disabled={(filters.page ?? 1) <= 1}
                onClick={() => updateFilter('page', (filters.page ?? 1) - 1)}
              >
                <ChevronLeft className="h-4 w-4" />
                Previous
              </Button>
              <span className="px-3 text-xs font-semibold text-slate-600 dark:text-slate-300">
                Page {filters.page ?? 1} of {totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={(filters.page ?? 1) >= totalPages}
                onClick={() => updateFilter('page', (filters.page ?? 1) + 1)}
              >
                Next
                <ChevronRight className="h-4 w-4" />
              </Button>
            </nav>
          ) : null}
        </>
      )}
    </div>
  );
}
