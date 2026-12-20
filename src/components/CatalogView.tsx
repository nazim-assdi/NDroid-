import { useMemo, useState } from 'react';
import { LayoutGrid, List, RotateCcw } from 'lucide-react';
import { APP_CATEGORIES } from '../data/apps';
import type {
  AppCategory,
  ArchOption,
  DownloadItem,
  LicenseFilter,
  SortOption,
  StoreApp,
} from '../types/store';
import { filterAndSortApps } from '../utils/storeLogic';
import { AppCard } from './AppCard';

interface CatalogViewProps {
  apps: StoreApp[];
  searchQuery: string;
  initialCategory: AppCategory | 'All';
  catalogView: 'grid' | 'list';
  installedIds: string[];
  queueIds: string[];
  downloads: DownloadItem[];
  onCategoryChange: (category: AppCategory | 'All') => void;
  onViewChange: (view: 'grid' | 'list') => void;
  onClearSearch: () => void;
  onOpenApp: (appId: string) => void;
  onToggleQueue: (appId: string) => void;
  onInstall: (app: StoreApp) => void;
}

const LICENSES: LicenseFilter[] = [
  'all',
  'MIT',
  'GPL-3.0',
  'GPL-2.0',
  'Apache-2.0',
  'MPL-2.0',
  'LGPL-2.1',
];

const ARCHS: ArchOption[] = ['all', 'x64', 'ARM64', 'Portable'];

export function CatalogView({
  apps,
  searchQuery,
  initialCategory,
  catalogView,
  installedIds,
  queueIds,
  downloads,
  onCategoryChange,
  onViewChange,
  onClearSearch,
  onOpenApp,
  onToggleQueue,
  onInstall,
}: CatalogViewProps) {
  const [license, setLicense] = useState<LicenseFilter>('all');
  const [arch, setArch] = useState<ArchOption>('all');
  const [sort, setSort] = useState<SortOption>('featured');

  const filteredApps = useMemo(
    () =>
      filterAndSortApps(apps, {
        query: searchQuery,
        category: initialCategory,
        license,
        arch,
        sort,
      }),
    [apps, searchQuery, initialCategory, license, arch, sort]
  );

  const hasFilters =
    searchQuery.trim() !== '' ||
    initialCategory !== 'All' ||
    license !== 'all' ||
    arch !== 'all';

  const handleReset = () => {
    onClearSearch();
    onCategoryChange('All');
    setLicense('all');
    setArch('all');
    setSort('featured');
  };

  return (
    <div className="fluent-enter space-y-6 pb-12">
      {/* Header row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[26px] font-bold tracking-tight text-[#14181F] dark:text-[#F4F6F9]">
            {initialCategory === 'All' ? 'All Open-Source Apps' : initialCategory}
          </h1>
          <p className="text-[13.5px] text-[#64748B] dark:text-[#8C96A5] mt-1 font-mono tabular-nums">
            {filteredApps.length} {filteredApps.length === 1 ? 'package' : 'packages'}
            {searchQuery.trim() ? ` matching “${searchQuery.trim()}”` : ''}
          </p>
        </div>

        {/* Controls row */}
        <div className="flex flex-wrap items-center gap-2.5">
          <label className="sr-only" htmlFor="catalog-license-select">
            Filter by license
          </label>
          <select
            id="catalog-license-select"
            value={license}
            onChange={(e) => setLicense(e.target.value as LicenseFilter)}
            className="h-9 px-3 rounded-md text-[13px] bg-white dark:bg-[#2B2F36] text-[#14181F] dark:text-[#F4F6F9] border border-[#D4DAE2] dark:border-white/[0.1] focus:outline-none focus:border-[#0067C0] dark:focus:border-[#60CDFF]"
          >
            {LICENSES.map((item) => (
              <option key={item} value={item}>
                {item === 'all' ? 'All licenses' : item}
              </option>
            ))}
          </select>

          <label className="sr-only" htmlFor="catalog-arch-select">
            Filter by architecture
          </label>
          <select
            id="catalog-arch-select"
            value={arch}
            onChange={(e) => setArch(e.target.value as ArchOption)}
            className="h-9 px-3 rounded-md text-[13px] bg-white dark:bg-[#2B2F36] text-[#14181F] dark:text-[#F4F6F9] border border-[#D4DAE2] dark:border-white/[0.1] focus:outline-none focus:border-[#0067C0] dark:focus:border-[#60CDFF]"
          >
            {ARCHS.map((item) => (
              <option key={item} value={item}>
                {item === 'all' ? 'Any architecture' : item}
              </option>
            ))}
          </select>

          <label className="sr-only" htmlFor="catalog-sort-select">
            Sort packages
          </label>
          <select
            id="catalog-sort-select"
            value={sort}
            onChange={(e) => setSort(e.target.value as SortOption)}
            className="h-9 px-3 rounded-md text-[13px] bg-white dark:bg-[#2B2F36] text-[#14181F] dark:text-[#F4F6F9] border border-[#D4DAE2] dark:border-white/[0.1] focus:outline-none focus:border-[#0067C0] dark:focus:border-[#60CDFF]"
          >
            <option value="featured">Sort: Featured</option>
            <option value="rating">Sort: Highest rated</option>
            <option value="updated">Sort: Recently updated</option>
            <option value="name">Sort: Name (A–Z)</option>
            <option value="size">Sort: Smallest size</option>
          </select>

          <div
            role="group"
            aria-label="Layout toggle"
            className="flex items-center p-0.5 rounded-md bg-[#E8ECF2] dark:bg-white/[0.06] border border-[#D4DAE2]/60 dark:border-white/[0.08]"
          >
            <button
              type="button"
              onClick={() => onViewChange('grid')}
              aria-pressed={catalogView === 'grid'}
              aria-label="Grid view"
              className={`w-8 h-8 rounded-[5px] flex items-center justify-center transition-colors ${
                catalogView === 'grid'
                  ? 'bg-white dark:bg-[#3A3F48] text-[#14181F] dark:text-[#F4F6F9] shadow-xs'
                  : 'text-[#64748B] dark:text-[#8C96A5] hover:text-[#14181F] dark:hover:text-[#F4F6F9]'
              }`}
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onViewChange('list')}
              aria-pressed={catalogView === 'list'}
              aria-label="List view"
              className={`w-8 h-8 rounded-[5px] flex items-center justify-center transition-colors ${
                catalogView === 'list'
                  ? 'bg-white dark:bg-[#3A3F48] text-[#14181F] dark:text-[#F4F6F9] shadow-xs'
                  : 'text-[#64748B] dark:text-[#8C96A5] hover:text-[#14181F] dark:hover:text-[#F4F6F9]'
              }`}
            >
              <List className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Category segmented bar */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
        {(['All', ...APP_CATEGORIES] as const).map((cat) => {
          const active = initialCategory === cat;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => onCategoryChange(cat)}
              aria-pressed={active}
              className={`h-8 px-3 rounded-md text-[13px] font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-[#0067C0] ${
                active
                  ? 'bg-[#0067C0] text-white dark:bg-[#4CC2FF] dark:text-[#0A1926]'
                  : 'bg-white dark:bg-[#2B2F36] text-[#4A5568] dark:text-[#B8C0CC] border border-[#E2E6EC] dark:border-white/[0.08] hover:bg-[#F7F9FC] dark:hover:bg-[#323740]'
              }`}
            >
              {cat}
            </button>
          );
        })}

        {hasFilters && (
          <button
            type="button"
            onClick={handleReset}
            className="h-8 px-3 rounded-md inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[#64748B] dark:text-[#8C96A5] hover:text-[#14181F] dark:hover:text-[#F4F6F9] whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            Reset
          </button>
        )}
      </div>

      {/* Results */}
      {filteredApps.length === 0 ? (
        <div className="rounded-xl bg-white dark:bg-[#2B2F36] border border-[#E2E6EC] dark:border-white/[0.08] py-16 px-6 text-center">
          <h2 className="font-display text-[17px] font-semibold text-[#14181F] dark:text-[#F4F6F9]">
            No matching open-source apps
          </h2>
          <p className="text-[13.5px] text-[#64748B] dark:text-[#8C96A5] mt-1.5 max-w-md mx-auto">
            Try clearing your search query or adjusting the category, license, or architecture filters.
          </p>
          <button
            type="button"
            onClick={handleReset}
            className="mt-5 h-9 px-4 rounded-md text-[13px] font-medium bg-[#0067C0] hover:bg-[#005A9E] text-white dark:bg-[#4CC2FF] dark:text-[#0A1926] transition-colors"
          >
            Reset all filters
          </button>
        </div>
      ) : catalogView === 'grid' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5 items-stretch">
          {filteredApps.map((app) => (
            <AppCard
              key={app.id}
              app={app}
              installed={installedIds.includes(app.id)}
              queued={queueIds.includes(app.id)}
              activeDownload={downloads.find(
                (d) =>
                  d.appId === app.id &&
                  (d.status === 'resolving' ||
                    d.status === 'downloading' ||
                    d.status === 'paused' ||
                    d.status === 'installing')
              )}
              onOpen={onOpenApp}
              onToggleQueue={onToggleQueue}
              onInstall={onInstall}
              layout="grid"
            />
          ))}
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredApps.map((app) => (
            <AppCard
              key={app.id}
              app={app}
              installed={installedIds.includes(app.id)}
              queued={queueIds.includes(app.id)}
              activeDownload={downloads.find(
                (d) =>
                  d.appId === app.id &&
                  (d.status === 'resolving' ||
                    d.status === 'downloading' ||
                    d.status === 'paused' ||
                    d.status === 'installing')
              )}
              onOpen={onOpenApp}
              onToggleQueue={onToggleQueue}
              onInstall={onInstall}
              layout="row"
            />
          ))}
        </div>
      )}
    </div>
  );
}
