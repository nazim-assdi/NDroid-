import { useCallback, useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import {
  ArrowUpCircle,
  Bookmark,
  Check,
  Download,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import { APP_CATEGORIES } from '../data/apps';
import type {
  AppCategory,
  CustomAppInput,
  StoreApp,
  UpdateInfo,
  PackageManager,
} from '../types/store';
import { formatBytes, parseRepoFromUrl } from '../utils/releaseUtils';
import { formatSizeMB, validateCustomApp } from '../utils/storeLogic';
import { AppGlyph } from './AppGlyph';

interface LibraryViewProps {
  apps: StoreApp[];
  installedIds: string[];
  installedVersions: Record<string, string>;
  bookmarkIds: string[];
  queueIds: string[];
  autoCheckUpdates: boolean;
  packageManager: PackageManager;
  isNative: boolean;
  onUninstallApp: (app: StoreApp) => void;
  onOpenApp: (appId: string) => void;
  onToggleInstalled: (appId: string, version?: string) => void;
  onToggleBookmark: (appId: string) => void;
  onToggleQueue: (appId: string) => void;
  onAddCustomApp: (input: CustomAppInput) => StoreApp;
  onRemoveCustomApp: (appId: string) => void;
  onStartDownload: (input: {
    appId: string;
    appName: string;
    appAccent: string;
    fileName: string;
    version: string;
    url: string;
    totalBytes: number;
    isUpdate?: boolean;
    autoInstall?: boolean;
  }) => void;
  onNotify: (text: string, tone?: 'success' | 'info') => void;
}

const EMPTY_FORM: CustomAppInput = {
  name: '',
  publisher: '',
  category: 'Utilities',
  summary: '',
  wingetId: '',
  scoopPkg: '',
  chocoId: '',
  license: 'MIT',
  version: '1.0.0',
  sizeMB: '25',
  repoUrl: 'https://github.com/',
  portable: false,
};

export function LibraryView({
  apps,
  installedIds,
  installedVersions,
  bookmarkIds,
  queueIds,
  autoCheckUpdates,
  packageManager,
  isNative,
  onUninstallApp,
  onOpenApp,
  onToggleInstalled,
  onToggleBookmark,
  onToggleQueue,
  onAddCustomApp,
  onRemoveCustomApp,
  onStartDownload,
  onNotify,
}: LibraryViewProps) {
  const [tab, setTab] = useState<'installed' | 'saved' | 'custom'>('installed');
  const [showAddForm, setShowAddForm] = useState(false);
  const [form, setForm] = useState<CustomAppInput>(EMPTY_FORM);
  const [errors, setErrors] = useState<Partial<Record<keyof CustomAppInput, string>>>({});

  const [checkingUpdates, setCheckingUpdates] = useState(false);
  const [updatesMap, setUpdatesMap] = useState<Record<string, UpdateInfo>>({});

  const installedApps = useMemo(
    () =>
      installedIds
        .map((id) => apps.find((a) => a.id === id))
        .filter((a): a is StoreApp => Boolean(a)),
    [apps, installedIds]
  );

  const savedApps = useMemo(
    () =>
      bookmarkIds
        .map((id) => apps.find((a) => a.id === id))
        .filter((a): a is StoreApp => Boolean(a)),
    [apps, bookmarkIds]
  );

  const customApps = useMemo(() => apps.filter((a) => a.isCustom), [apps]);

  const checkInstalledUpdates = useCallback(
    async (silent = false) => {
      const payloadApps = installedApps
        .map((app) => {
          const parsed = parseRepoFromUrl(app.repoUrl);
          if (!parsed) return null;
          return {
            id: app.id,
            owner: parsed.owner,
            repo: parsed.repo,
            currentVersion: installedVersions[app.id] || app.version,
          };
        })
        .filter(Boolean);

      if (payloadApps.length === 0) {
        if (!silent) onNotify('No GitHub-backed installed apps to check.', 'info');
        return;
      }

      setCheckingUpdates(true);
      try {
        const resp = await fetch('/api/updates/check', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ apps: payloadApps }),
        });
        if (!resp.ok) throw new Error(`Update check failed (${resp.status})`);
        const data = (await resp.json()) as {
          checkedAt: string;
          results: Array<{
            id: string;
            latestVersion: string | null;
            hasUpdate: boolean;
            publishedAt: string | null;
            releaseUrl: string | null;
            recommendedAsset?: { name: string; browserDownloadUrl: string; size: number } | null;
            error?: string;
          }>;
        };

        const nextMap: Record<string, UpdateInfo> = {};
        let updateCount = 0;
        for (const r of data.results) {
          if (r.hasUpdate) updateCount += 1;
          nextMap[r.id] = {
            id: r.id,
            latestVersion: r.latestVersion,
            hasUpdate: r.hasUpdate,
            publishedAt: r.publishedAt,
            releaseUrl: r.releaseUrl,
            recommendedAssetName: r.recommendedAsset?.name ?? null,
            recommendedAssetUrl: r.recommendedAsset?.browserDownloadUrl ?? null,
            recommendedAssetSize: r.recommendedAsset?.size ?? null,
            checkedAt: data.checkedAt,
            error: r.error,
          };
        }
        setUpdatesMap(nextMap);

        if (!silent) {
          onNotify(
            updateCount > 0
              ? `${updateCount} ${updateCount === 1 ? 'update' : 'updates'} available`
              : 'All installed apps are up to date',
            updateCount > 0 ? 'success' : 'info'
          );
        }
      } catch {
        if (!silent) onNotify('Could not check GitHub updates right now.', 'info');
      } finally {
        setCheckingUpdates(false);
      }
    },
    [installedApps, installedVersions, onNotify]
  );

  useEffect(() => {
    if (autoCheckUpdates && installedApps.length > 0 && Object.keys(updatesMap).length === 0) {
      void checkInstalledUpdates(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const availableUpdatesCount = Object.values(updatesMap).filter((u) => u.hasUpdate).length;

  const activeList =
    tab === 'installed' ? installedApps : tab === 'saved' ? savedApps : customApps;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const result = validateCustomApp(form);
    if (!result.valid) {
      setErrors(result.errors);
      return;
    }
    const created = onAddCustomApp(form);
    setForm(EMPTY_FORM);
    setErrors({});
    setShowAddForm(false);
    setTab('custom');
    onNotify(`Added ${created.name} to your local catalog`);
  };

  return (
    <div className="fluent-enter space-y-6 pb-12">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[26px] font-bold tracking-tight text-[#14181F] dark:text-[#F4F6F9]">
            Library
          </h1>
          <p className="text-[13.5px] text-[#64748B] dark:text-[#8C96A5] mt-1">
            {availableUpdatesCount > 0
              ? `${availableUpdatesCount} ${availableUpdatesCount === 1 ? 'update' : 'updates'} ready from GitHub Releases.`
              : 'Track installed packages, auto-check updates, saved bookmarks, and custom entries.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={checkingUpdates}
            onClick={() => void checkInstalledUpdates(false)}
            className="h-9 px-3.5 rounded-md inline-flex items-center gap-2 text-[13px] font-medium bg-white dark:bg-[#2B2F36] border border-[#D4DAE2] dark:border-white/[0.12] text-[#14181F] dark:text-[#F4F6F9] hover:bg-[#F3F5F8] dark:hover:bg-[#323740] disabled:opacity-60 whitespace-nowrap"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${checkingUpdates ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            {checkingUpdates ? 'Checking…' : 'Check updates'}
          </button>

          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="h-9 px-4 rounded-md inline-flex items-center gap-2 text-[13px] font-semibold bg-[#0067C0] hover:bg-[#005A9E] text-white dark:bg-[#4CC2FF] dark:hover:bg-[#60CDFF] dark:text-[#0A1926] transition-colors whitespace-nowrap"
          >
            {showAddForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            {showAddForm ? 'Close form' : 'Add custom app'}
          </button>
        </div>
      </div>

      {/* Add Custom Open-Source App Form */}
      {showAddForm && (
        <form
          onSubmit={handleSubmit}
          noValidate
          className="rounded-xl bg-white dark:bg-[#2B2F36] border border-[#E2E6EC] dark:border-white/[0.08] p-6 space-y-4"
        >
          <h2 className="font-display text-[17px] font-semibold text-[#14181F] dark:text-[#F4F6F9]">
            Add an open-source Windows package
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label htmlFor="custom-name" className="block text-[12.5px] font-medium text-[#4A5568] dark:text-[#B8C0CC] mb-1">
                App name
              </label>
              <input
                id="custom-name"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g., Kdenlive"
                className="w-full h-9 px-3 rounded-md text-[13px] bg-white dark:bg-[#23262B] text-[#14181F] dark:text-[#F4F6F9] border border-[#D4DAE2] dark:border-white/[0.12] focus:outline-none focus:border-[#0067C0]"
              />
              {errors.name && <p className="text-[11.5px] text-[#C42B1C] dark:text-[#FF99A4] mt-1">{errors.name}</p>}
            </div>

            <div>
              <label htmlFor="custom-publisher" className="block text-[12.5px] font-medium text-[#4A5568] dark:text-[#B8C0CC] mb-1">
                Publisher
              </label>
              <input
                id="custom-publisher"
                value={form.publisher}
                onChange={(e) => setForm({ ...form, publisher: e.target.value })}
                placeholder="e.g., KDE"
                className="w-full h-9 px-3 rounded-md text-[13px] bg-white dark:bg-[#23262B] text-[#14181F] dark:text-[#F4F6F9] border border-[#D4DAE2] dark:border-white/[0.12] focus:outline-none focus:border-[#0067C0]"
              />
              {errors.publisher && <p className="text-[11.5px] text-[#C42B1C] dark:text-[#FF99A4] mt-1">{errors.publisher}</p>}
            </div>

            <div>
              <label htmlFor="custom-winget" className="block text-[12.5px] font-medium text-[#4A5568] dark:text-[#B8C0CC] mb-1">
                Winget ID
              </label>
              <input
                id="custom-winget"
                value={form.wingetId}
                onChange={(e) => setForm({ ...form, wingetId: e.target.value })}
                placeholder="e.g., KDE.Kdenlive"
                className="w-full h-9 px-3 rounded-md text-[13px] font-mono bg-white dark:bg-[#23262B] text-[#14181F] dark:text-[#F4F6F9] border border-[#D4DAE2] dark:border-white/[0.12] focus:outline-none focus:border-[#0067C0]"
              />
              {errors.wingetId && <p className="text-[11.5px] text-[#C42B1C] dark:text-[#FF99A4] mt-1">{errors.wingetId}</p>}
            </div>

            <div>
              <label htmlFor="custom-category" className="block text-[12.5px] font-medium text-[#4A5568] dark:text-[#B8C0CC] mb-1">
                Category
              </label>
              <select
                id="custom-category"
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value as AppCategory })}
                className="w-full h-9 px-3 rounded-md text-[13px] bg-white dark:bg-[#23262B] text-[#14181F] dark:text-[#F4F6F9] border border-[#D4DAE2] dark:border-white/[0.12]"
              >
                {APP_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="custom-license" className="block text-[12.5px] font-medium text-[#4A5568] dark:text-[#B8C0CC] mb-1">
                License
              </label>
              <select
                id="custom-license"
                value={form.license}
                onChange={(e) =>
                  setForm({ ...form, license: e.target.value as StoreApp['license'] })
                }
                className="w-full h-9 px-3 rounded-md text-[13px] bg-white dark:bg-[#23262B] text-[#14181F] dark:text-[#F4F6F9] border border-[#D4DAE2] dark:border-white/[0.12]"
              >
                {(['MIT', 'GPL-3.0', 'GPL-2.0', 'Apache-2.0', 'MPL-2.0', 'LGPL-2.1', 'BSD-3-Clause'] as const).map(
                  (lic) => (
                    <option key={lic} value={lic}>
                      {lic}
                    </option>
                  )
                )}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="custom-version" className="block text-[12.5px] font-medium text-[#4A5568] dark:text-[#B8C0CC] mb-1">
                  Version
                </label>
                <input
                  id="custom-version"
                  value={form.version}
                  onChange={(e) => setForm({ ...form, version: e.target.value })}
                  placeholder="1.0.0"
                  className="w-full h-9 px-3 rounded-md text-[13px] font-mono bg-white dark:bg-[#23262B] text-[#14181F] dark:text-[#F4F6F9] border border-[#D4DAE2] dark:border-white/[0.12]"
                />
                {errors.version && <p className="text-[11px] text-[#C42B1C] dark:text-[#FF99A4] mt-1">{errors.version}</p>}
              </div>
              <div>
                <label htmlFor="custom-size" className="block text-[12.5px] font-medium text-[#4A5568] dark:text-[#B8C0CC] mb-1">
                  Size (MB)
                </label>
                <input
                  id="custom-size"
                  type="number"
                  step="0.1"
                  value={form.sizeMB}
                  onChange={(e) => setForm({ ...form, sizeMB: e.target.value })}
                  className="w-full h-9 px-3 rounded-md text-[13px] font-mono bg-white dark:bg-[#23262B] text-[#14181F] dark:text-[#F4F6F9] border border-[#D4DAE2] dark:border-white/[0.12]"
                />
                {errors.sizeMB && <p className="text-[11px] text-[#C42B1C] dark:text-[#FF99A4] mt-1">{errors.sizeMB}</p>}
              </div>
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="custom-summary" className="block text-[12.5px] font-medium text-[#4A5568] dark:text-[#B8C0CC] mb-1">
                Short summary
              </label>
              <input
                id="custom-summary"
                value={form.summary}
                onChange={(e) => setForm({ ...form, summary: e.target.value })}
                placeholder="Describe what this Windows app does in one sentence"
                className="w-full h-9 px-3 rounded-md text-[13px] bg-white dark:bg-[#23262B] text-[#14181F] dark:text-[#F4F6F9] border border-[#D4DAE2] dark:border-white/[0.12]"
              />
              {errors.summary && <p className="text-[11.5px] text-[#C42B1C] dark:text-[#FF99A4] mt-1">{errors.summary}</p>}
            </div>

            <div>
              <label htmlFor="custom-repo" className="block text-[12.5px] font-medium text-[#4A5568] dark:text-[#B8C0CC] mb-1">
                Repository URL
              </label>
              <input
                id="custom-repo"
                value={form.repoUrl}
                onChange={(e) => setForm({ ...form, repoUrl: e.target.value })}
                placeholder="https://github.com/org/repo"
                className="w-full h-9 px-3 rounded-md text-[13px] font-mono bg-white dark:bg-[#23262B] text-[#14181F] dark:text-[#F4F6F9] border border-[#D4DAE2] dark:border-white/[0.12]"
              />
              {errors.repoUrl && <p className="text-[11px] text-[#C42B1C] dark:text-[#FF99A4] mt-1">{errors.repoUrl}</p>}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <label className="inline-flex items-center gap-2 text-[13px] text-[#4A5568] dark:text-[#B8C0CC] cursor-pointer">
              <input
                type="checkbox"
                checked={form.portable}
                onChange={(e) => setForm({ ...form, portable: e.target.checked })}
                className="rounded accent-[#0067C0]"
              />
              Portable build available
            </label>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setForm(EMPTY_FORM);
                  setErrors({});
                  setShowAddForm(false);
                }}
                className="h-9 px-4 rounded-md text-[13px] font-medium text-[#4A5568] dark:text-[#B8C0CC] hover:bg-black/[0.05] dark:hover:bg-white/[0.08]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="h-9 px-4 rounded-md text-[13px] font-semibold bg-[#0067C0] hover:bg-[#005A9E] text-white dark:bg-[#4CC2FF] dark:text-[#0A1926]"
              >
                Save to catalog
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="Library sections"
        className="inline-flex items-center p-0.5 rounded-lg bg-[#E8ECF2] dark:bg-white/[0.06]"
      >
        {(
          [
            { id: 'installed', label: `Installed (${installedApps.length})` },
            { id: 'saved', label: `Saved (${savedApps.length})` },
            { id: 'custom', label: `Custom (${customApps.length})` },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            onClick={() => setTab(item.id)}
            className={`h-8 px-4 rounded-md text-[13px] font-medium tabular-nums transition-colors whitespace-nowrap ${
              tab === item.id
                ? 'bg-white dark:bg-[#3A3F48] text-[#14181F] dark:text-[#F4F6F9] shadow-xs'
                : 'text-[#64748B] dark:text-[#8C96A5] hover:text-[#14181F] dark:hover:text-[#F4F6F9]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'installed' && !isNative && (
        <p className="text-[12px] text-[#64748B] dark:text-[#8C96A5]">
          Web mode can track your library. Actual Windows uninstall controls are available in the N-Droid desktop app.
        </p>
      )}

      {/* App Rows */}
      {activeList.length === 0 ? (
        <div className="rounded-xl bg-white dark:bg-[#2B2F36] border border-[#E2E6EC] dark:border-white/[0.08] py-14 px-6 text-center">
          <h2 className="font-display text-[16px] font-semibold text-[#14181F] dark:text-[#F4F6F9]">
            {tab === 'installed'
              ? 'No apps marked installed yet'
              : tab === 'saved'
                ? 'No saved apps yet'
                : 'No custom apps added yet'}
          </h2>
          <p className="text-[13px] text-[#64748B] dark:text-[#8C96A5] mt-1 max-w-md mx-auto">
            {tab === 'installed'
              ? 'Open any app detail page and click Mark Installed to track it here.'
              : tab === 'saved'
                ? 'Bookmark your favorite open-source tools to keep them handy.'
                : 'Use Add custom app above to register any Winget package locally.'}
          </p>
        </div>
      ) : (
        <div className="rounded-xl bg-white dark:bg-[#2B2F36] border border-[#E2E6EC] dark:border-white/[0.08] divide-y divide-[#ECEFF4] dark:divide-white/[0.06]">
          {activeList.map((app) => {
            const isInstalled = installedIds.includes(app.id);
            const currentVer = installedVersions[app.id] || app.version;
            const update = updatesMap[app.id];
            const isSaved = bookmarkIds.includes(app.id);
            const isQueued = queueIds.includes(app.id);
            const uninstallPackageId = packageManager === 'winget' ? app.wingetId : packageManager === 'scoop' ? app.scoopPkg : app.chocoId;

            return (
              <div key={app.id} className="flex flex-col sm:flex-row sm:items-center gap-3 px-4 py-3.5">
                <button
                  type="button"
                  onClick={() => onOpenApp(app.id)}
                  className="flex items-center gap-3.5 flex-1 min-w-0 text-left rounded focus-visible:outline-2 focus-visible:outline-[#0067C0]"
                >
                  <AppGlyph appId={app.id} name={app.name} accentColor={app.accentColor} size="md" />
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-baseline gap-2">
                      <span className="font-display text-[14.5px] font-semibold text-[#14181F] dark:text-[#F4F6F9] truncate">
                        {app.name}
                      </span>
                      {update?.hasUpdate && update.latestVersion && (
                        <span className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[#0067C0] dark:text-[#60CDFF]">
                          <ArrowUpCircle className="w-3.5 h-3.5" aria-hidden="true" />
                          Update v{update.latestVersion}
                        </span>
                      )}
                    </div>
                    <div className="text-[12px] text-[#64748B] dark:text-[#8C96A5] font-mono tabular-nums truncate mt-0.5">
                      v{currentVer} · {app.license} · {formatSizeMB(app.sizeMB)}
                    </div>
                  </div>
                </button>

                <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                  {tab === 'installed' && update?.hasUpdate && update.recommendedAssetUrl && update.recommendedAssetName && (
                    <button
                      type="button"
                      onClick={() =>
                        onStartDownload({
                          appId: app.id,
                          appName: app.name,
                          appAccent: app.accentColor,
                          fileName: update.recommendedAssetName!,
                          version: update.latestVersion || app.version,
                          url: update.recommendedAssetUrl!,
                          totalBytes: update.recommendedAssetSize || 0,
                          isUpdate: true,
                          autoInstall: true,
                        })
                      }
                      className="h-8 px-3 rounded-md inline-flex items-center gap-1.5 text-[12.5px] font-semibold bg-[#0067C0] hover:bg-[#005A9E] text-white dark:bg-[#4CC2FF] dark:text-[#0A1926] whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5" aria-hidden="true" />
                      Update {update.recommendedAssetSize ? `(${formatBytes(update.recommendedAssetSize)})` : ''}
                    </button>
                  )}

                  {tab === 'saved' && !isInstalled && (
                    <button
                      type="button"
                      onClick={() => onToggleQueue(app.id)}
                      className="h-8 px-3 rounded-md text-[12.5px] font-medium bg-[#EEF1F5] dark:bg-white/[0.08] text-[#14181F] dark:text-[#F4F6F9] hover:bg-[#E2E7EE] dark:hover:bg-white/[0.14]"
                    >
                      {isQueued ? 'Queued' : 'Queue'}
                    </button>
                  )}

                  {tab === 'saved' && (
                    <button
                      type="button"
                      onClick={() => onToggleBookmark(app.id)}
                      aria-label={`Unsave ${app.name}`}
                      className="h-8 px-2.5 rounded-md text-[#0067C0] dark:text-[#60CDFF] hover:bg-[#0067C0]/[0.08]"
                    >
                      <Bookmark className={`w-4 h-4 ${isSaved ? 'fill-current' : ''}`} />
                    </button>
                  )}

                  {tab === 'installed' && isNative && Boolean(uninstallPackageId) && (
                    <button
                      type="button"
                      onClick={() => onUninstallApp(app)}
                      className="h-8 px-3 rounded-md inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[#C42B1C] dark:text-[#FF99A4] bg-[#C42B1C]/[0.08] dark:bg-[#FF99A4]/[0.1] hover:bg-[#C42B1C]/[0.15]"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      Uninstall
                    </button>
                  )}

                  {tab === 'installed' && (!isNative || !uninstallPackageId) && (
                    <button
                      type="button"
                      onClick={() => onToggleInstalled(app.id)}
                      title={!isNative ? 'This only removes the catalogue marker; use the Windows desktop app to uninstall software.' : 'No package ID is set for the selected package manager.'}
                      className="h-8 px-3 rounded-md inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[#64748B] dark:text-[#B8C0CC] bg-[#EEF1F5] dark:bg-white/[0.08] hover:bg-[#E2E7EE] dark:hover:bg-white/[0.14]"
                    >
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                      Untrack
                    </button>
                  )}

                  {tab === 'custom' && (
                    <button
                      type="button"
                      onClick={() => onRemoveCustomApp(app.id)}
                      aria-label={`Delete ${app.name}`}
                      className="h-8 px-2.5 rounded-md text-[#C42B1C] dark:text-[#FF99A4] hover:bg-[#C42B1C]/[0.1]"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
