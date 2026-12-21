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
import type { PresetBundle, StoreApp } from './types/store';
import type { OnlineRepoSummary } from './utils/releaseUtils';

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
                onInstallApp={(target, isUpdate) => void installApp(target, isUpdate)}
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
                autoCheckUpdates={preferences.autoCheckUpdates}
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
