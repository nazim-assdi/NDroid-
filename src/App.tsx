import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppDetailView } from './components/AppDetailView';
import { CatalogView } from './components/CatalogView';
import { DownloadDock } from './components/DownloadDock';
import { DownloadsView } from './components/DownloadsView';
import { ExploreOnlineView } from './components/ExploreOnlineView';
import { HomeView } from './components/HomeView';
import { LibraryView } from './components/LibraryView';
import { QueueView } from './components/QueueView';
import { SettingsView } from './components/SettingsView';
import { SidebarNav } from './components/SidebarNav';
import { ToastBar, type ToastMessage } from './components/ToastBar';
import { TopBar } from './components/TopBar';
import { useDownloadManager } from './hooks/useDownloadManager';
import { useStoreState } from './hooks/useStoreState';
import type { PresetBundle, StoreApp, UpdateInfo } from './types/store';
import { parseGitLabProjectPath, parseRepoFromUrl, type OnlineRepoSummary } from './utils/releaseUtils';
import { isValidPackageManagerId } from './utils/storeLogic';

const REPOSITORY_UPDATE_STORAGE_KEY = 'ndroid_repository_updates_v1';
const REPOSITORY_UPDATE_INTERVAL_MS = 6 * 60 * 60 * 1000;

function readRepositoryUpdateCache(): { checkedAt: string; updates: Record<string, UpdateInfo> } {
  try {
    const raw = localStorage.getItem(REPOSITORY_UPDATE_STORAGE_KEY);
    if (!raw) return { checkedAt: '', updates: {} };
    const parsed = JSON.parse(raw) as { checkedAt?: string; updates?: Record<string, UpdateInfo> };
    return {
      checkedAt: typeof parsed.checkedAt === 'string' ? parsed.checkedAt : '',
      updates: parsed.updates && typeof parsed.updates === 'object' ? parsed.updates : {},
    };
  } catch {
    return { checkedAt: '', updates: {} };
  }
}

function repoToStoreApp(repo: OnlineRepoSummary): StoreApp {
  const isGitLab = repo.source === 'gitlab';
  const sourceLabel = isGitLab ? 'GitLab' : 'GitHub';
  return {
    id: `${isGitLab ? 'gl' : 'gh'}-${repo.owner.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${repo.repo.toLowerCase()}`,
    name: repo.repo,
    publisher: repo.owner,
    category: 'Utilities',
    summary: repo.description || `Open-source repository hosted on ${sourceLabel}.`,
    description: repo.description || `Open-source repository hosted on ${sourceLabel}.`,
    version: '0.0.0',
    updatedAt: repo.updatedAt,
    sizeMB: 0,
    license: repo.license || 'Open Source',
    rating: 4.8,
    reviewsCount: repo.stars,
    wingetId: '',
    repoUrl: repo.htmlUrl,
    homepageUrl: repo.homepage || repo.htmlUrl,
    sourceType: isGitLab ? 'gitlab' : 'github',
    architectures: ['x64'],
    windowsMin: 'Windows 10 / 11',
    tags: repo.topics,
    accentColor: isGitLab ? '#E24329' : '#0B63A6',
    isOnlineRepo: true,
    highlights: [
      `Public ${sourceLabel} repository: ${repo.fullName}`,
      `Primary language: ${repo.language}`,
      `Forks: ${repo.forks.toLocaleString()} · Stars: ${repo.stars.toLocaleString()}`,
    ],
    privacyNotes: [
      {
        label: 'Live upstream repository',
        detail: `Inspect source code, issues, and release artifacts directly on ${sourceLabel}.`,
        positive: true,
      },
      {
        label: 'Direct artifact download',
        detail: `Streamed directly from official ${sourceLabel} releases over HTTPS.`,
        positive: true,
      },
    ],
    releases: [],
  };
}

export default function App() {
  const {
    allApps,
    customApps,
    installedIds,
    installedVersions,
    queueIds,
    bookmarkIds,
    preferences,
    currentRoute,
    canGoBack,
    canGoForward,
    navigate,
    goBack,
    goForward,
    openApp,
    openCategory,
    toggleInstalled,
    markAppVersionInstalled,
    toggleQueue,
    addManyToQueue,
    clearQueue,
    toggleBookmark,
    pinOnlineApp,
    pinManyOnlineApps,
    addCustomApp,
    removeCustomApp,
    updatePreferences,
    resetAllData,
  } = useStoreState();

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [onlineCache, setOnlineCache] = useState<Record<string, StoreApp>>({});
  const [repositoryUpdateCache, setRepositoryUpdateCache] = useState(readRepositoryUpdateCache);
  const [checkingRepositoryUpdates, setCheckingRepositoryUpdates] = useState(false);
  const repositoryUpdateCheckRef = useRef(false);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const mainRef = useRef<HTMLElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const notify = useCallback((text: string, tone: 'success' | 'info' = 'success') => {
    setToast({ id: Date.now(), text, tone });
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 2800);
  }, []);

  const {
    downloads,
    activeCount: activeDownloadsCount,
    startDownload,
    installApp,
    pauseDownload,
    resumeDownload,
    cancelDownload,
    downloadSourceArchive,
    retryDownload,
    saveAgain,
    removeDownload,
    clearCompleted,
    pauseAll,
    resumeAll,
  } = useDownloadManager(notify, preferences.autoInstallAfterDownload);

  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0 });
  }, [currentRoute.name, currentRoute.appId, currentRoute.category]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA' &&
        document.activeElement?.tagName !== 'SELECT'
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.altKey && e.key === 'ArrowLeft' && canGoBack) {
        e.preventDefault();
        goBack();
      } else if (e.altKey && e.key === 'ArrowRight' && canGoForward) {
        e.preventDefault();
        goForward();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [canGoBack, canGoForward, goBack, goForward]);

  const savedRepoUrls = useMemo(
    () => new Set(allApps.map((a) => a.repoUrl.toLowerCase())),
    [allApps]
  );

  const checkRepositoryUpdates = useCallback(async (silent = true, force = false) => {
    if (repositoryUpdateCheckRef.current) return;
    const previousCheckedAt = Date.parse(repositoryUpdateCache.checkedAt);
    if (
      !force &&
      Number.isFinite(previousCheckedAt) &&
      previousCheckedAt > 0 &&
      Date.now() - previousCheckedAt < REPOSITORY_UPDATE_INTERVAL_MS
    ) {
      if (!silent) notify(`Repository checks were refreshed ${new Date(previousCheckedAt).toLocaleString()}.`, 'info');
      return;
    }

    const payloadApps = installedIds
      .map((id) => {
        const app = allApps.find((item) => item.id === id);
        if (!app) return null;
        const github = parseRepoFromUrl(app.repoUrl);
        const gitlab = parseGitLabProjectPath(app.repoUrl);
        if (!github && !gitlab) return null;
        return {
          id: app.id,
          owner: github?.owner ?? '',
          repo: github?.repo ?? '',
          repoUrl: app.repoUrl,
          currentVersion: installedVersions[id] || app.version,
        };
      })
      .filter((item) => item !== null);

    if (payloadApps.length === 0) {
      if (!silent) notify('No installed apps with a public GitHub / GitLab release source were found.', 'info');
      return;
    }

    repositoryUpdateCheckRef.current = true;
    setCheckingRepositoryUpdates(true);
    try {
      const resp = await fetch('/api/updates/check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ apps: payloadApps.slice(0, 80) }),
        signal: AbortSignal.timeout(60000),
      });
      const data = (await resp.json()) as {
        checkedAt?: string;
        results?: Array<{
          id: string;
          latestVersion: string | null;
          hasUpdate: boolean;
          publishedAt: string | null;
          releaseUrl: string | null;
          recommendedAsset?: { name: string; browserDownloadUrl: string; size: number } | null;
          error?: string;
        }>;
        error?: string;
      };
      if (!resp.ok) throw new Error(data.error || `Repository check failed (${resp.status}).`);

      const checkedAt = data.checkedAt || new Date().toISOString();
      const updates: Record<string, UpdateInfo> = {};
      for (const result of data.results ?? []) {
        updates[result.id] = {
          id: result.id,
          latestVersion: result.latestVersion,
          hasUpdate: Boolean(result.hasUpdate),
          publishedAt: result.publishedAt,
          releaseUrl: result.releaseUrl,
          recommendedAssetName: result.recommendedAsset?.name ?? null,
          recommendedAssetUrl: result.recommendedAsset?.browserDownloadUrl ?? null,
          recommendedAssetSize: result.recommendedAsset?.size ?? null,
          checkedAt,
          error: result.error,
        };
      }

      const nextCache = { checkedAt, updates };
      setRepositoryUpdateCache(nextCache);
      try {
        localStorage.setItem(REPOSITORY_UPDATE_STORAGE_KEY, JSON.stringify(nextCache));
      } catch {
        // Keep the live in-memory result if local storage is unavailable.
      }

      const updateCount = Object.values(updates).filter((item) => item.hasUpdate).length;
      if (!silent) {
        notify(
          updateCount > 0
            ? `${updateCount} app update${updateCount === 1 ? '' : 's'} available. Open Library to review.`
            : 'All checked installed apps are up to date.',
          updateCount > 0 ? 'success' : 'info'
        );
      } else if (updateCount > 0) {
        notify(
          `${updateCount} app update${updateCount === 1 ? '' : 's'} found from GitHub / GitLab. See Library.`,
          'success'
        );
      }
    } catch (error) {
      if (!silent) {
        notify(error instanceof Error ? error.message : 'Could not refresh public repository releases.', 'info');
      }
    } finally {
      repositoryUpdateCheckRef.current = false;
      setCheckingRepositoryUpdates(false);
    }
  }, [allApps, installedIds, installedVersions, notify, repositoryUpdateCache.checkedAt]);

  useEffect(() => {
    if (!preferences.autoCheckUpdates) return;
    const maybeRefresh = () => {
      if (document.visibilityState === 'hidden') return;
      void checkRepositoryUpdates(true, false);
    };
    maybeRefresh();
    window.addEventListener('focus', maybeRefresh);
    document.addEventListener('visibilitychange', maybeRefresh);
    return () => {
      window.removeEventListener('focus', maybeRefresh);
      document.removeEventListener('visibilitychange', maybeRefresh);
    };
  }, [checkRepositoryUpdates, preferences.autoCheckUpdates]);

  const repositoryUpdateCount = installedIds.filter(
    (id) => repositoryUpdateCache.updates[id]?.hasUpdate
  ).length;

  const handleOpenInstaller = useCallback(async (fileName: string) => {
    const bridge = window.ndroidNative;
    if (!bridge) return;
    try {
      const result = await bridge.openDownloadedInstaller(fileName);
      notify(result.ok ? `Opened ${fileName}` : (result.error || 'Could not open the installer.'), result.ok ? 'success' : 'info');
    } catch {
      notify('Windows could not open this installer file.', 'info');
    }
  }, [notify]);

  const handleInstallApp = useCallback(
    async (app: StoreApp, isUpdate = false, selectedManager = preferences.packageManager) => {
      const packageId =
        selectedManager === 'winget' ? app.wingetId :
        selectedManager === 'scoop' ? app.scoopPkg || app.id :
        app.chocoId || app.id;

      if (window.ndroidNative && isValidPackageManagerId(selectedManager, packageId)) {
        notify(`Installing ${app.name} with ${selectedManager}…`, 'info');
        try {
          const result = await window.ndroidNative.installApp({
            manager: selectedManager,
            packageId,
            scope: preferences.installScope,
            silent: preferences.silentInstall,
            acceptAgreements: preferences.acceptAgreements,
          });
          if (result.ok) {
            markAppVersionInstalled(app.id, app.version);
            notify(`Installed ${app.name} using ${selectedManager}.`, 'success');
            return;
          }
          notify(
            `${selectedManager} could not install ${app.name}. Trying its published Windows installer instead…`,
            'info'
          );
        } catch {
          notify(
            `${selectedManager} could not start. Trying the published Windows installer instead…`,
            'info'
          );
        }
      }

      // Browser installs and missing package-manager IDs fall back to the verified release/official installer flow.
      await installApp(app, isUpdate);
    },
    [
      installApp,
      markAppVersionInstalled,
      notify,
      preferences.acceptAgreements,
      preferences.installScope,
      preferences.packageManager,
      preferences.silentInstall,
    ]
  );

  const handleUninstallApp = useCallback(async (app: StoreApp) => {
    const manager = preferences.packageManager;
    const packageId =
      manager === 'winget' ? app.wingetId :
      manager === 'scoop' ? app.scoopPkg || '' :
      app.chocoId || '';

    if (!window.ndroidNative) {
      notify('Uninstall is available in the Windows desktop EXE, not in a browser tab.', 'info');
      return;
    }
    if (!packageId) {
      notify(`No ${manager} package ID is configured for ${app.name}.`, 'info');
      return;
    }
    if (!window.confirm(`Uninstall ${app.name} using ${manager}? Windows may request administrator approval.`)) {
      return;
    }

    try {
      const result = await window.ndroidNative.uninstallApp({ manager, packageId });
      if (!result.ok) {
        notify(result.error || `Could not uninstall ${app.name}.`, 'info');
        return;
      }
      if (installedIds.includes(app.id)) toggleInstalled(app.id);
      notify(`${app.name} uninstall command completed`);
    } catch {
      notify(`Could not run the ${manager} uninstaller for ${app.name}.`, 'info');
    }
  }, [installedIds, notify, preferences.packageManager, toggleInstalled]);

  const handleSearchChange = (q: string) => {
    setSearchQuery(q);
    if (q.trim() && currentRoute.name !== 'catalog') {
      navigate({ name: 'catalog', category: 'All' });
    }
  };

  const handleClearSearch = () => {
    setSearchQuery('');
  };

  const handleToggleQueue = (appId: string) => {
    const app = allApps.find((a) => a.id === appId);
    const wasQueued = queueIds.includes(appId);
    toggleQueue(appId);
    if (app) {
      notify(
        wasQueued ? `Removed ${app.name} from queue` : `Added ${app.name} to queue`,
        wasQueued ? 'info' : 'success'
      );
    }
  };

  const handleToggleInstalled = (appId: string, version?: string) => {
    const app = allApps.find((a) => a.id === appId) ?? onlineCache[appId];
    const wasInstalled = installedIds.includes(appId);
    toggleInstalled(appId, version ?? app?.version);
    if (app) {
      notify(
        wasInstalled
          ? `Removed ${app.name} from installed list`
          : `Marked ${app.name} as installed`
      );
    }
  };

  const handleToggleBookmark = (appId: string) => {
    const app = allApps.find((a) => a.id === appId) ?? onlineCache[appId];
    const wasSaved = bookmarkIds.includes(appId);
    toggleBookmark(appId);
    if (app) {
      notify(wasSaved ? `Removed ${app.name} from saved` : `Saved ${app.name} to library`);
    }
  };

  const handleQueueBundle = (bundle: PresetBundle) => {
    addManyToQueue(bundle.appIds);
    notify(`Added ${bundle.name} (${bundle.appIds.length} apps) to script queue`);
  };

  const handleMarkAllInstalled = (ids: string[]) => {
    for (const id of ids) {
      const target = allApps.find((a) => a.id === id);
      if (target && !installedIds.includes(id)) {
        markAppVersionInstalled(id, target.version);
      }
    }
    clearQueue();
    notify(`Marked ${ids.length} queued apps as installed`);
  };

  const handleOpenOnlineRepo = (repo: OnlineRepoSummary) => {
    const app = repoToStoreApp(repo);
    setOnlineCache((prev) => ({ ...prev, [app.id]: app }));
    navigate({ name: 'detail', appId: app.id, owner: repo.owner, repo: repo.repo });
  };

  const handleSaveOnlineRepo = (repo: OnlineRepoSummary) => {
    const app = repoToStoreApp(repo);
    pinOnlineApp(app);
    notify(`Added ${repo.repo} to your store catalog`);
  };

  const handleSaveManyOnlineRepos = (repos: OnlineRepoSummary[]) => {
    const newOnes = repos.filter((r) => !savedRepoUrls.has(r.htmlUrl.toLowerCase()));
    if (newOnes.length === 0) {
      notify('All shown repositories are already in your store catalog', 'info');
      return;
    }
    pinManyOnlineApps(newOnes.map(repoToStoreApp));
    notify(`Added ${newOnes.length} public ${newOnes.length === 1 ? 'repository' : 'repositories'} to your store catalog`);
  };

  const handleInstallOnlineRepo = (repo: OnlineRepoSummary) => {
    const app = repoToStoreApp(repo);
    setOnlineCache((prev) => ({ ...prev, [app.id]: app }));
    void installApp(app);
  };

  const handlePinOnlineApp = (app: StoreApp) => {
    pinOnlineApp(app);
    notify(`Saved ${app.name} to your local catalog`);
  };

  const handleRemoveCustom = (appId: string) => {
    const app = allApps.find((a) => a.id === appId);
    removeCustomApp(appId);
    if (currentRoute.name === 'detail' && currentRoute.appId === appId) {
      navigate({ name: 'library' });
    }
    if (app) {
      notify(`Deleted ${app.name} from local catalog`, 'info');
    }
  };

  const activeTheme =
    preferences.theme === 'dark' ||
    (preferences.theme === 'system' &&
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches)
      ? 'dark'
      : 'light';

  const detailApp =
    currentRoute.name === 'detail' && currentRoute.appId
      ? allApps.find((a) => a.id === currentRoute.appId) ??
        onlineCache[currentRoute.appId] ??
        null
      : null;

  return (
    <div className="mica-shell min-h-screen h-screen flex overflow-hidden text-[#14181F] dark:text-[#F4F6F9]">
      <SidebarNav
        currentRoute={currentRoute}
        collapsed={sidebarCollapsed}
        mobileOpen={mobileMenuOpen}
        queueCount={queueIds.length}
        installedCount={installedIds.length}
        updateCount={repositoryUpdateCount}
        activeDownloadsCount={activeDownloadsCount}
        theme={activeTheme}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        onCloseMobile={() => setMobileMenuOpen(false)}
        onNavigate={navigate}
        onToggleTheme={() =>
          updatePreferences({ theme: activeTheme === 'dark' ? 'light' : 'dark' })
        }
      />

      <div className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden">
        <TopBar
          searchQuery={searchQuery}
          searchInputRef={searchInputRef}
          canGoBack={canGoBack}
          canGoForward={canGoForward}
          queueCount={queueIds.length}
          onSearchChange={handleSearchChange}
          onClearSearch={handleClearSearch}
          onGoBack={goBack}
          onGoForward={goForward}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onOpenQueue={() => navigate({ name: 'queue' })}
          onGoHome={() => navigate({ name: 'home' })}
        />

        <main
          ref={mainRef}
          className="flex-1 overflow-y-auto px-4 sm:px-6 lg:px-8 pt-6 rounded-tl-xl bg-[#F9FAFC]/80 dark:bg-[#23262B]/90 border-t border-l border-[#E2E6EC]/80 dark:border-white/[0.06]"
        >
          <div className={`max-w-[1260px] mx-auto ${activeDownloadsCount > 0 && currentRoute.name !== 'downloads' ? 'pb-20' : ''}`}>
            {currentRoute.name === 'home' && (
              <HomeView
                apps={allApps}
                installedIds={installedIds}
                queueIds={queueIds}
                downloads={downloads}
                onOpenApp={openApp}
                onOpenCategory={openCategory}
                onExploreOnline={() => navigate({ name: 'explore' })}
                onToggleQueue={handleToggleQueue}
                onInstall={(target) => void installApp(target)}
                onQueueBundle={handleQueueBundle}
                onOpenQueue={() => navigate({ name: 'queue' })}
              />
            )}

            {currentRoute.name === 'catalog' && (
              <CatalogView
                apps={allApps}
                searchQuery={searchQuery}
                initialCategory={currentRoute.category ?? 'All'}
                catalogView={preferences.catalogView}
                installedIds={installedIds}
                queueIds={queueIds}
                downloads={downloads}
                onCategoryChange={(category) => openCategory(category)}
                onViewChange={(catalogView) => updatePreferences({ catalogView })}
                onClearSearch={handleClearSearch}
                onOpenApp={openApp}
                onToggleQueue={handleToggleQueue}
                onInstall={(target) => void installApp(target)}
              />
            )}

            {currentRoute.name === 'explore' && (
              <ExploreOnlineView
                onOpenOnlineRepo={handleOpenOnlineRepo}
                onSaveOnlineRepo={handleSaveOnlineRepo}
                onSaveManyOnlineRepos={handleSaveManyOnlineRepos}
                onInstallOnlineRepo={handleInstallOnlineRepo}
                savedRepoUrls={savedRepoUrls}
              />
            )}

            {currentRoute.name === 'downloads' && (
              <DownloadsView
                downloads={downloads}
                onOpenInstaller={typeof window !== 'undefined' && window.ndroidNative ? handleOpenInstaller : undefined}
                onPause={pauseDownload}
                onResume={resumeDownload}
                onCancel={cancelDownload}
                onDownloadSource={downloadSourceArchive}
                onRetry={retryDownload}
                onSaveAgain={saveAgain}
                onRemove={removeDownload}
                onClearCompleted={clearCompleted}
                onPauseAll={pauseAll}
                onResumeAll={resumeAll}
                onExploreOnline={() => navigate({ name: 'explore' })}
                onOpenApp={openApp}
              />
            )}

            {currentRoute.name === 'detail' && detailApp && (
              <AppDetailView
                app={detailApp}
                allApps={allApps}
                installed={installedIds.includes(detailApp.id)}
                installedVersion={installedVersions[detailApp.id]}
                queued={queueIds.includes(detailApp.id)}
                bookmarked={bookmarkIds.includes(detailApp.id)}
                isPinnedInCatalog={savedRepoUrls.has(detailApp.repoUrl.toLowerCase())}
                installedIds={installedIds}
                queueIds={queueIds}
                preferences={preferences}
                downloads={downloads}
                onBack={canGoBack ? goBack : () => navigate({ name: 'catalog', category: 'All' })}
                onOpenApp={openApp}
                onToggleInstalled={handleToggleInstalled}
                onToggleQueue={handleToggleQueue}
                onToggleBookmark={handleToggleBookmark}
                onPinOnlineApp={handlePinOnlineApp}
                onRemoveCustom={handleRemoveCustom}
                onStartDownload={startDownload}
                onInstallApp={handleInstallApp}
                onPauseDownload={pauseDownload}
                onResumeDownload={resumeDownload}
                onCancelDownload={cancelDownload}
                onOpenDownloads={() => navigate({ name: 'downloads' })}
                onNotify={notify}
              />
            )}

            {currentRoute.name === 'detail' && !detailApp && (
              <div className="py-16 text-center">
                <h1 className="font-display text-[20px] font-semibold">App not found</h1>
                <button
                  type="button"
                  onClick={() => navigate({ name: 'catalog', category: 'All' })}
                  className="mt-4 h-9 px-4 rounded-md text-[13px] font-medium bg-[#0067C0] text-white dark:bg-[#4CC2FF] dark:text-[#0A1926]"
                >
                  Browse all apps
                </button>
              </div>
            )}

            {currentRoute.name === 'queue' && (
              <QueueView
                apps={allApps}
                queueIds={queueIds}
                preferences={preferences}
                onToggleQueue={handleToggleQueue}
                onClearQueue={() => {
                  clearQueue();
                  notify('Cleared script queue', 'info');
                }}
                onQueueBundle={handleQueueBundle}
                onOpenApp={openApp}
                onMarkAllInstalled={handleMarkAllInstalled}
                onNotify={notify}
              />
            )}

            {currentRoute.name === 'library' && (
              <LibraryView
                apps={allApps}
                installedIds={installedIds}
                installedVersions={installedVersions}
                bookmarkIds={bookmarkIds}
                queueIds={queueIds}
                repositoryUpdates={repositoryUpdateCache.updates}
                checkingUpdates={checkingRepositoryUpdates}
                updatesCheckedAt={repositoryUpdateCache.checkedAt}
                onCheckUpdates={() => void checkRepositoryUpdates(false, true)}
                packageManager={preferences.packageManager}
                isNative={typeof window !== 'undefined' && Boolean(window.ndroidNative)}
                onUninstallApp={handleUninstallApp}
                onOpenApp={openApp}
                onToggleInstalled={handleToggleInstalled}
                onToggleBookmark={handleToggleBookmark}
                onToggleQueue={handleToggleQueue}
                onAddCustomApp={addCustomApp}
                onRemoveCustomApp={handleRemoveCustom}
                onStartDownload={startDownload}
                onNotify={notify}
              />
            )}

            {currentRoute.name === 'settings' && (
              <SettingsView
                preferences={preferences}
                installedCount={installedIds.length}
                customCount={customApps.length}
                onUpdatePreferences={updatePreferences}
                onResetAllData={resetAllData}
                onNotify={notify}
              />
            )}
          </div>
        </main>
      </div>

      {currentRoute.name !== 'downloads' && (
        <DownloadDock
          downloads={downloads}
          onOpenDownloads={() => navigate({ name: 'downloads' })}
          onPause={pauseDownload}
          onResume={resumeDownload}
          onCancel={cancelDownload}
        />
      )}

      <ToastBar toast={toast} />
    </div>
  );
}
