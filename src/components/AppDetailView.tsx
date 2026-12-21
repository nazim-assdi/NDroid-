import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpCircle,
  Bookmark,
  BookmarkPlus,
  Check,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  Pause,
  Play,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import type {
  DownloadItem,
  PackageManager,
  StoreApp,
  StorePreferences,
} from '../types/store';
import {
  compareVersions,
  formatBytes,
  formatSpeed,
  parseGitLabProjectPath,
  parseRepoFromUrl,
  type GitHubReleaseInfo,
  type ReleaseAssetInfo,
} from '../utils/releaseUtils';
import {
  buildInstallCommand,
  formatCount,
  formatSizeMB,
  getRelatedApps,
} from '../utils/storeLogic';
import { AppCard } from './AppCard';
import { AppGlyph } from './AppGlyph';

interface AppDetailViewProps {
  app: StoreApp;
  allApps: StoreApp[];
  installed: boolean;
  installedVersion?: string;
  queued: boolean;
  bookmarked: boolean;
  isPinnedInCatalog: boolean;
  installedIds: string[];
  queueIds: string[];
  preferences: StorePreferences;
  downloads: DownloadItem[];
  onBack: () => void;
  onOpenApp: (appId: string) => void;
  onToggleInstalled: (appId: string, version?: string) => void;
  onToggleQueue: (appId: string) => void;
  onToggleBookmark: (appId: string) => void;
  onPinOnlineApp: (app: StoreApp) => void;
  onRemoveCustom: (appId: string) => void;
  onStartDownload: (input: {
    appId: string;
    appName: string;
    appAccent: string;
    fileName: string;
    version: string;
    url: string;
    totalBytes: number;
    isUpdate?: boolean;
    isSourceArchive?: boolean;
  }) => void;
  onInstallApp: (app: StoreApp, isUpdate?: boolean, manager?: PackageManager) => Promise<void>;
  onPauseDownload: (id: string) => void;
  onResumeDownload: (id: string) => void;
  onCancelDownload: (id: string) => void;
  onOpenDownloads: () => void;
  onNotify: (text: string, tone?: 'success' | 'info') => void;
}

const MANAGERS: Array<{ id: PackageManager; label: string }> = [
  { id: 'winget', label: 'Winget' },
  { id: 'scoop', label: 'Scoop' },
  { id: 'choco', label: 'Chocolatey' },
];

export function AppDetailView({
  app,
  allApps,
  installed,
  installedVersion,
  queued,
  bookmarked,
  isPinnedInCatalog,
  installedIds,
  queueIds,
  preferences,
  downloads,
  onBack,
  onOpenApp,
  onToggleInstalled,
  onToggleQueue,
  onToggleBookmark,
  onPinOnlineApp,
  onRemoveCustom,
  onStartDownload,
  onInstallApp,
  onPauseDownload,
  onResumeDownload,
  onCancelDownload,
  onOpenDownloads,
  onNotify,
}: AppDetailViewProps) {
  const [manager, setManager] = useState<PackageManager>(preferences.packageManager);
  const [copied, setCopied] = useState(false);
  const [installing, setInstalling] = useState(false);

  const [release, setRelease] = useState<GitHubReleaseInfo | null>(null);
  const [releaseLoading, setReleaseLoading] = useState(false);
  const [releaseError, setReleaseError] = useState<string | null>(null);
  const [checkedOnce, setCheckedOnce] = useState(false);

  const parsedRepo = parseRepoFromUrl(app.repoUrl);
  const parsedGitLab = parseGitLabProjectPath(app.repoUrl);
  const canCheckUpstream = Boolean(parsedRepo || parsedGitLab);
  const repoDisplayPath = parsedRepo
    ? `${parsedRepo.owner}/${parsedRepo.repo}`
    : parsedGitLab ?? app.repoUrl;
  const sourceName = parsedGitLab ? 'GitLab' : parsedRepo ? 'GitHub' : 'Official';

  const activeDownload = downloads.find(
    (d) =>
      d.appId === app.id &&
      (d.status === 'resolving' ||
        d.status === 'downloading' ||
        d.status === 'paused' ||
        d.status === 'installing')
  );

  const fetchRelease = useCallback(
    async (manual = false) => {
      if (!canCheckUpstream) return;
      setReleaseLoading(true);
      setReleaseError(null);
      try {
        const resp = await fetch('/api/app/resolve-artifact', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            repoUrl: app.repoUrl,
            installerUrl: app.installerUrl,
            installerFileName: app.installerFileName,
            version: app.version,
            name: app.name,
          }),
        });
        const data = (await resp.json()) as {
          release?: GitHubReleaseInfo | null;
          error?: string;
        };
        if (!resp.ok) {
          throw new Error(data.error || `Release lookup failed (${resp.status})`);
        }
        setRelease(data.release ?? null);
        setCheckedOnce(true);

        if (manual) {
          if (data.release) {
            const baseline = installedVersion || app.version;
            const hasBaseline = Boolean(baseline) && baseline !== '0.0.0';
            const newer = hasBaseline && compareVersions(data.release.version, baseline) > 0;
            onNotify(
              !hasBaseline
                ? `Latest release for ${app.name}: v${data.release.version}`
                : newer
                  ? `Update found for ${app.name}: v${data.release.version}`
                  : `${app.name} is up to date (v${data.release.version})`,
              newer ? 'success' : 'info'
            );
          } else {
            onNotify(`No live release artifacts published on ${sourceName} for ${app.name}`, 'info');
          }
        }
      } catch (err) {
        setReleaseError(err instanceof Error ? err.message : `Unable to check ${sourceName} releases.`);
        setCheckedOnce(true);
      } finally {
        setReleaseLoading(false);
      }
    },
    [app.installerFileName, app.installerUrl, app.name, app.repoUrl, app.version, canCheckUpstream, installedVersion, onNotify, sourceName]
  );

  // Auto-check repository release & updates when entering the app/repository view
  useEffect(() => {
    setRelease(null);
    setReleaseError(null);
    setCheckedOnce(false);
    if (canCheckUpstream && (preferences.autoCheckUpdates || app.isOnlineRepo)) {
      void fetchRelease(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [app.id]);

  const currentVersionBaseline = installedVersion || app.version;
  const hasBaselineVersion = Boolean(currentVersionBaseline) && currentVersionBaseline !== '0.0.0';
  const hasUpdate =
    Boolean(release) &&
    hasBaselineVersion &&
    compareVersions(release!.version, currentVersionBaseline) > 0;

  let installCommand = '';
  let installCommandError = '';
  try {
    installCommand = buildInstallCommand(app, {
      manager,
      scope: preferences.installScope,
      silent: preferences.silentInstall,
      acceptAgreements: preferences.acceptAgreements,
    });
  } catch (error) {
    installCommandError = error instanceof Error ? error.message : 'This package manager command is unavailable for this app.';
  }

  const related = getRelatedApps(app, allApps, 4);

  const handleCopy = async () => {
    if (!installCommand) {
      onNotify(installCommandError || `No ${manager} package ID is configured for ${app.name}.`, 'info');
      return;
    }
    try {
      await navigator.clipboard.writeText(installCommand);
      setCopied(true);
      onNotify(`Copied ${manager} command for ${app.name}`);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      onNotify('Could not access clipboard. Select the command to copy.', 'info');
    }
  };

  const handleInstall = async (isUpdate = false) => {
    setInstalling(true);
    try {
      await onInstallApp(app, isUpdate, manager);
    } finally {
      setInstalling(false);
    }
  };

  const startAssetDownload = (asset: ReleaseAssetInfo, isUpdate = false) => {
    onStartDownload({
      appId: app.id,
      appName: app.name,
      appAccent: app.accentColor,
      fileName: asset.name,
      version: release?.version || app.version,
      url: asset.browserDownloadUrl,
      totalBytes: asset.size,
      isUpdate,
    });
  };

  const activePct =
    activeDownload && activeDownload.totalBytes > 0
      ? Math.min(100, Math.round((activeDownload.receivedBytes / activeDownload.totalBytes) * 100))
      : 0;

  return (
    <div className="fluent-enter space-y-6 pb-12">
      {/* Back bar + Live update status */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#4A5568] dark:text-[#B8C0CC] hover:text-[#14181F] dark:hover:text-[#F4F6F9] transition-colors"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          Back
        </button>

        {canCheckUpstream && (
          <button
            type="button"
            disabled={releaseLoading}
            onClick={() => void fetchRelease(true)}
            className="h-8 px-3 rounded-md inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[#4A5568] dark:text-[#B8C0CC] bg-white dark:bg-[#2B2F36] border border-[#E2E6EC] dark:border-white/[0.08] hover:bg-[#F7F9FC] dark:hover:bg-[#323740] disabled:opacity-60 transition-colors"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${releaseLoading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            {releaseLoading ? 'Checking release…' : 'Check for updates'}
          </button>
        )}
      </div>

      {/* Auto-Update Banner */}
      {hasUpdate && release && (
        <div
          role="region"
          aria-label="Update available"
          className="rounded-xl bg-[#0067C0]/[0.07] dark:bg-[#4CC2FF]/[0.1] border border-[#0067C0]/25 dark:border-[#60CDFF]/30 px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3">
            <ArrowUpCircle
              className="w-5 h-5 text-[#0067C0] dark:text-[#60CDFF] shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div>
              <h2 className="font-display text-[15px] font-semibold text-[#14181F] dark:text-[#F4F6F9]">
                New release available: v{release.version}
              </h2>
              <p className="text-[13px] text-[#4A5568] dark:text-[#B8C0CC] mt-0.5 font-mono tabular-nums">
                Current: v{currentVersionBaseline} · Published {release.publishedAt || 'recently'}
              </p>
            </div>
          </div>

          {release.recommendedAsset ? (
            <button
              type="button"
              onClick={() => void handleInstall(true)}
              disabled={installing}
              className="h-9 px-4 rounded-md inline-flex items-center gap-2 text-[13px] font-semibold bg-[#0067C0] hover:bg-[#005A9E] text-white dark:bg-[#4CC2FF] dark:hover:bg-[#60CDFF] dark:text-[#0A1926] whitespace-nowrap shrink-0 self-start sm:self-center disabled:opacity-60"
            >
              {installing ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <Download className="w-4 h-4" aria-hidden="true" />}
              {installing ? 'Installing…' : 'Install update'}
            </button>
          ) : (
            <a
              href={release.htmlUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="h-9 px-4 rounded-md inline-flex items-center gap-2 text-[13px] font-semibold bg-[#0067C0] hover:bg-[#005A9E] text-white dark:bg-[#4CC2FF] dark:text-[#0A1926] whitespace-nowrap shrink-0 self-start sm:self-center"
            >
              View release
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            </a>
          )}
        </div>
      )}

      {/* App Hero Header */}
      <section className="rounded-xl bg-white dark:bg-[#2B2F36] border border-[#E2E6EC] dark:border-white/[0.08] p-6 sm:p-8">
        <div className="flex flex-col md:flex-row md:items-start gap-6">
          <AppGlyph appId={app.id} name={app.name} accentColor={app.accentColor} size="xl" />

          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h1 className="font-display text-[28px] sm:text-[32px] font-bold tracking-tight text-[#14181F] dark:text-[#F4F6F9] leading-tight">
                {app.name}
              </h1>
              {app.isOnlineRepo && (
                <span className="text-[12px] font-medium text-[#0067C0] dark:text-[#60CDFF]">
                  Live {sourceName} Repository
                </span>
              )}
              {checkedOnce && !hasUpdate && release && (
                <span className="text-[12px] font-medium text-[#0F7B0F] dark:text-[#6CCB5F]">
                  Up to date · v{release.version}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 text-[13px] text-[#4A5568] dark:text-[#B8C0CC] mt-1.5">
              <span className="font-medium text-[#0067C0] dark:text-[#60CDFF]">
                {app.publisher}
              </span>
              <span aria-hidden="true">·</span>
              <span>{app.category}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono text-[12.5px]">{app.license}</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 font-mono tabular-nums text-[12.5px]">
                <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" aria-hidden="true" />
                {app.isOnlineRepo
                  ? `${formatCount(app.reviewsCount)} stars`
                  : `${app.rating.toFixed(1)} (${formatCount(app.reviewsCount)})`}
              </span>
            </div>

            <p className="text-[14.5px] text-[#4A5568] dark:text-[#B8C0CC] mt-4 max-w-[68ch] leading-relaxed">
              {app.summary}
            </p>

            {/* Primary Actions Bar: Install directly beside Queue */}
            <div className="flex flex-wrap items-center gap-2.5 mt-6">
              {!activeDownload && (
                <button
                  type="button"
                  onClick={() => void handleInstall(hasUpdate)}
                  disabled={installing}
                  className="h-10 px-5 rounded-md inline-flex items-center gap-2 text-[13.5px] font-semibold bg-[#0067C0] hover:bg-[#005A9E] text-white dark:bg-[#4CC2FF] dark:hover:bg-[#60CDFF] dark:text-[#0A1926] transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
                >
                  {installing ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <Download className="w-4 h-4" aria-hidden="true" />}
                  {installing ? 'Installing…' : hasUpdate ? 'Install update' : installed ? 'Reinstall' : 'Install'}
                </button>
              )}

              {activeDownload && (
                <button
                  type="button"
                  onClick={onOpenDownloads}
                  className="h-10 px-5 rounded-md inline-flex items-center gap-2 text-[13.5px] font-semibold bg-[#0067C0] hover:bg-[#005A9E] text-white dark:bg-[#4CC2FF] dark:text-[#0A1926] whitespace-nowrap shrink-0"
                >
                  <Loader2 className={`w-4 h-4 ${activeDownload.status === 'paused' ? '' : 'animate-spin'}`} aria-hidden="true" />
                  {activeDownload.status === 'resolving'
                    ? 'Finding installer…'
                    : activeDownload.status === 'installing'
                      ? 'Preparing installer…'
                      : activeDownload.status === 'paused'
                        ? `Paused (${activePct}%)`
                        : `Downloading ${activePct}%`}
                </button>
              )}

              {installed && (
                <button
                  type="button"
                  onClick={() => onToggleInstalled(app.id, release?.version || app.version)}
                  className="h-10 px-3.5 rounded-md inline-flex items-center gap-1.5 text-[13px] font-medium border border-[#0F7B0F]/30 text-[#0F7B0F] dark:text-[#6CCB5F] bg-[#0F7B0F]/[0.07] whitespace-nowrap shrink-0"
                >
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  Installed v{installedVersion || app.version}
                </button>
              )}

              {app.isOnlineRepo && !isPinnedInCatalog && (
                <button
                  type="button"
                  onClick={() => onPinOnlineApp(app)}
                  className="h-10 px-3.5 rounded-md inline-flex items-center gap-1.5 text-[13px] font-medium border border-[#D4DAE2] dark:border-white/[0.12] text-[#14181F] dark:text-[#F4F6F9] hover:bg-[#F3F5F8] dark:hover:bg-white/[0.06] whitespace-nowrap shrink-0"
                >
                  <BookmarkPlus className="w-4 h-4" aria-hidden="true" />
                  Save to catalog
                </button>
              )}

              {!app.isOnlineRepo && !installed && (
                <button
                  type="button"
                  onClick={() => onToggleQueue(app.id)}
                  className={`h-10 px-4 rounded-md inline-flex items-center gap-2 text-[13.5px] font-medium border transition-colors whitespace-nowrap shrink-0 ${
                    queued
                      ? 'border-[#0067C0] dark:border-[#60CDFF] text-[#0067C0] dark:text-[#60CDFF] bg-[#0067C0]/[0.07] dark:bg-[#60CDFF]/[0.1]'
                      : 'border-[#D4DAE2] dark:border-white/[0.12] bg-[#F7F9FC] dark:bg-white/[0.05] text-[#14181F] dark:text-[#F4F6F9] hover:bg-[#ECEFF4] dark:hover:bg-white/[0.1]'
                  }`}
                >
                  {queued ? (
                    <>
                      <Check className="w-4 h-4" aria-hidden="true" />
                      In Script Queue
                    </>
                  ) : (
                    <>
                      <Plus className="w-4 h-4" aria-hidden="true" />
                      Add to Queue
                    </>
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={() => onToggleBookmark(app.id)}
                aria-pressed={bookmarked}
                aria-label={bookmarked ? `Remove ${app.name} from saved` : `Save ${app.name}`}
                className={`h-10 px-3.5 rounded-md inline-flex items-center gap-1.5 text-[13px] font-medium border transition-colors whitespace-nowrap shrink-0 ${
                  bookmarked
                    ? 'border-[#0067C0]/40 dark:border-[#60CDFF]/40 text-[#0067C0] dark:text-[#60CDFF] bg-[#0067C0]/[0.06]'
                    : 'border-[#D4DAE2] dark:border-white/[0.12] text-[#4A5568] dark:text-[#B8C0CC] hover:bg-[#F3F5F8] dark:hover:bg-white/[0.06]'
                }`}
              >
                <Bookmark className={`w-4 h-4 ${bookmarked ? 'fill-current' : ''}`} aria-hidden="true" />
                {bookmarked ? 'Saved' : 'Save'}
              </button>

              <a
                href={app.repoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="h-10 px-3.5 rounded-md inline-flex items-center gap-1.5 text-[13px] font-medium text-[#4A5568] dark:text-[#B8C0CC] hover:bg-[#F3F5F8] dark:hover:bg-white/[0.06] border border-[#D4DAE2] dark:border-white/[0.12] transition-colors whitespace-nowrap shrink-0"
              >
                Source code
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              </a>

              {app.isCustom && (
                <button
                  type="button"
                  onClick={() => onRemoveCustom(app.id)}
                  className="h-10 px-3.5 rounded-md inline-flex items-center gap-1.5 text-[13px] font-medium text-[#C42B1C] dark:text-[#FF99A4] hover:bg-[#C42B1C]/[0.08] border border-[#C42B1C]/25 transition-colors whitespace-nowrap shrink-0"
                >
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                  Delete
                </button>
              )}
            </div>

            {/* Inline Live Transfer Progress Bar if downloading/installing this app */}
            {activeDownload && (
              <div className="mt-5 p-4 rounded-lg bg-[#F4F7FB] dark:bg-[#23262B] border border-[#D8E1EC] dark:border-white/[0.09] space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={onOpenDownloads}
                    className="text-[13px] font-medium text-[#14181F] dark:text-[#F4F6F9] hover:underline truncate"
                  >
                    {activeDownload.status === 'resolving'
                      ? 'Finding installer'
                      : activeDownload.status === 'installing'
                        ? 'Preparing installer'
                        : activeDownload.status === 'downloading'
                          ? 'Downloading'
                          : 'Paused'}
                    : <span className="font-mono text-[12px]">{activeDownload.fileName}</span>
                  </button>

                  <div className="flex items-center gap-2 shrink-0">
                    {activeDownload.status === 'downloading' && (
                      <button
                        type="button"
                        onClick={() => onPauseDownload(activeDownload.id)}
                        className="h-7 px-2.5 rounded-md inline-flex items-center gap-1 text-[12px] font-medium bg-white dark:bg-[#323740] border border-[#D4DAE2] dark:border-white/[0.1] text-[#14181F] dark:text-[#F4F6F9]"
                      >
                        <Pause className="w-3 h-3" />
                        Pause
                      </button>
                    )}
                    {activeDownload.status === 'paused' && (
                      <button
                        type="button"
                        onClick={() => onResumeDownload(activeDownload.id)}
                        className="h-7 px-2.5 rounded-md inline-flex items-center gap-1 text-[12px] font-semibold bg-[#0067C0] text-white dark:bg-[#4CC2FF] dark:text-[#0A1926]"
                      >
                        <Play className="w-3 h-3" />
                        Resume
                      </button>
                    )}
                    {activeDownload.status !== 'installing' && (
                      <button
                        type="button"
                        onClick={() => onCancelDownload(activeDownload.id)}
                        className="h-7 px-2.5 rounded-md inline-flex items-center gap-1 text-[12px] font-medium text-[#C42B1C] dark:text-[#FF99A4] hover:bg-[#C42B1C]/[0.1]"
                      >
                        <X className="w-3 h-3" />
                        Cancel
                      </button>
                    )}
                  </div>
                </div>

                <div className="w-full h-1.5 rounded-full bg-[#DCE2EA] dark:bg-white/[0.1] overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      activeDownload.status === 'paused'
                        ? 'bg-amber-500'
                        : activeDownload.status === 'installing'
                          ? 'bg-[#0F7B0F] dark:bg-[#6CCB5F]'
                          : activeDownload.status === 'resolving'
                            ? 'bg-[#0067C0]/60 dark:bg-[#4CC2FF]/60 w-1/3 animate-pulse'
                            : 'bg-[#0067C0] dark:bg-[#4CC2FF] transition-[width] duration-100'
                    }`}
                    style={
                      activeDownload.status === 'resolving'
                        ? undefined
                        : { width: `${activeDownload.status === 'installing' ? 100 : activePct}%` }
                    }
                  />
                </div>

                <div className="flex items-center justify-between text-[12px] font-mono tabular-nums text-[#64748B] dark:text-[#8C96A5]">
                  <span>
                    {activeDownload.status === 'resolving'
                      ? 'Checking upstream releases…'
                      : `${formatBytes(activeDownload.receivedBytes)}${activeDownload.totalBytes > 0 ? ` / ${formatBytes(activeDownload.totalBytes)}` : ''}`}
                  </span>
                  <span>
                    {activeDownload.status === 'downloading'
                      ? `${formatSpeed(activeDownload.speedBps)} · ETA ${activeDownload.etaText} · ${activePct}%`
                      : activeDownload.status === 'installing'
                        ? 'Ready to launch OS save dialog'
                        : activeDownload.status === 'paused'
                          ? `Paused · ${activePct}%`
                          : ''}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Package Manager CLI Bar */}
        {!app.isOnlineRepo && (
          <div className="mt-7 pt-6 border-t border-[#ECEFF4] dark:border-white/[0.07]">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
              <h2 className="font-display text-[14px] font-semibold text-[#14181F] dark:text-[#F4F6F9]">
                Optional: terminal package manager command
              </h2>
              <div
                role="tablist"
                aria-label="Choose package manager"
                className="inline-flex items-center p-0.5 rounded-md bg-[#EEF1F5] dark:bg-white/[0.06] self-start sm:self-auto"
              >
                {MANAGERS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={manager === item.id}
                    onClick={() => setManager(item.id)}
                    className={`h-7 px-3 rounded-[5px] text-[12.5px] font-medium transition-colors whitespace-nowrap ${
                      manager === item.id
                        ? 'bg-white dark:bg-[#3A3F48] text-[#14181F] dark:text-[#F4F6F9] shadow-xs'
                        : 'text-[#64748B] dark:text-[#8C96A5] hover:text-[#14181F] dark:hover:text-[#F4F6F9]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2 rounded-lg bg-[#161920] border border-white/[0.08] pl-4 pr-2 py-2">
              {installCommand ? (
                <code className="flex-1 min-w-0 font-mono text-[13px] text-[#E6EDF5] overflow-x-auto whitespace-nowrap no-scrollbar">
                  {installCommand}
                </code>
              ) : (
                <p className="flex-1 min-w-0 text-[12px] leading-5 text-[#D7B98B]">
                  {manager} package ID is not configured for this repository. Use the official download or release assets below.
                </p>
              )}
              <button
                type="button"
                onClick={handleCopy}
                disabled={!installCommand}
                aria-label="Copy install command"
                className="h-8 px-3 rounded-md inline-flex items-center gap-1.5 text-[12.5px] font-medium bg-white/[0.1] hover:bg-white/[0.18] disabled:opacity-40 disabled:cursor-not-allowed text-white transition-colors whitespace-nowrap shrink-0"
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#6CCB5F]" aria-hidden="true" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    Copy
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Live Windows Release Artifacts */}
      {canCheckUpstream && (
        <section className="rounded-xl bg-white dark:bg-[#2B2F36] border border-[#E2E6EC] dark:border-white/[0.08] p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
            <div>
              <h2 className="font-display text-[17px] font-semibold text-[#14181F] dark:text-[#F4F6F9]">
                Windows release artifacts
              </h2>
              <p className="text-[12.5px] text-[#64748B] dark:text-[#8C96A5] mt-0.5 font-mono">
                {repoDisplayPath}
                {release ? ` · ${release.tagName} (${release.publishedAt})` : ''}
              </p>
            </div>
            {release?.htmlUrl && (
              <a
                href={release.htmlUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[12.5px] font-medium text-[#0067C0] dark:text-[#60CDFF] hover:underline"
              >
                {sourceName} Release
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              </a>
            )}
          </div>

          {releaseLoading && !release ? (
            <div className="space-y-2.5" aria-busy="true">
              {Array.from({ length: 3 }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-14 rounded-lg bg-[#F4F6F9] dark:bg-white/[0.04] animate-pulse"
                />
              ))}
            </div>
          ) : releaseError ? (
            <div className="text-[13px] text-[#64748B] dark:text-[#8C96A5] flex flex-wrap items-center justify-between gap-3">
              <span>{releaseError}</span>
              <button
                type="button"
                onClick={() => void fetchRelease(true)}
                className="text-[#0067C0] dark:text-[#60CDFF] font-medium hover:underline"
              >
                Retry lookup
              </button>
            </div>
          ) : !release || release.assets.length === 0 ? (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-[13.5px] text-[#64748B] dark:text-[#8C96A5]">
                {checkedOnce
                  ? 'No Windows installer artifacts (.exe, .msi, .zip) were published in recent releases for this repository. You can download the source code (.zip) or open the repository.'
                  : 'Auto-update checking is off in Settings. Click Check for updates to inspect live GitHub Windows installers.'}
              </p>
              {checkedOnce && parsedRepo && (
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      const resp = await fetch('/api/app/resolve-artifact', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                          repoUrl: app.repoUrl,
                          name: app.name,
                          version: app.version,
                        }),
                      });
                      const data = (await resp.json()) as {
                        sourceArchive?: { name: string; url: string; branch: string } | null;
                      };
                      if (data.sourceArchive?.url && data.sourceArchive?.name) {
                        onStartDownload({
                          appId: app.id,
                          appName: app.name,
                          appAccent: app.accentColor,
                          fileName: data.sourceArchive.name,
                          version: data.sourceArchive.branch,
                          url: data.sourceArchive.url,
                          totalBytes: 0,
                          isSourceArchive: true,
                        });
                      } else {
                        onNotify(`Could not locate source archive for ${app.name}.`, 'info');
                      }
                    } catch {
                      onNotify(`Could not start source archive download for ${app.name}.`, 'info');
                    }
                  }}
                  className="h-9 px-3.5 rounded-md inline-flex items-center gap-1.5 text-[12.5px] font-semibold bg-[#0067C0] hover:bg-[#005A9E] text-white dark:bg-[#4CC2FF] dark:text-[#0A1926] whitespace-nowrap shrink-0 self-start sm:self-center"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  Download source (.zip)
                </button>
              )}
            </div>
          ) : (
            <div className="divide-y divide-[#ECEFF4] dark:divide-white/[0.06]">
              {release.assets.map((asset, idx) => (
                <div
                  key={asset.id}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline gap-2">
                      <span className="font-mono text-[13px] font-medium text-[#14181F] dark:text-[#F4F6F9] break-all">
                        {asset.name}
                      </span>
                      {idx === 0 && (
                        <span className="text-[11.5px] font-medium text-[#0F7B0F] dark:text-[#6CCB5F]">
                          Recommended
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 text-[12px] font-mono tabular-nums text-[#64748B] dark:text-[#8C96A5] mt-0.5">
                      <span>{asset.kind.toUpperCase()}</span>
                      <span aria-hidden="true">·</span>
                      <span>{asset.arch}</span>
                      {asset.portable && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>Portable</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span>{formatBytes(asset.size)}</span>
                      {asset.downloadCount > 0 && (
                        <>
                          <span aria-hidden="true" className="hidden sm:inline">·</span>
                          <span className="hidden sm:inline">
                            {formatCount(asset.downloadCount)} downloads
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 self-start sm:self-center">
                    <button
                      type="button"
                      onClick={() => startAssetDownload(asset, hasUpdate)}
                      className="h-8 px-3 rounded-md inline-flex items-center gap-1.5 text-[12.5px] font-medium bg-[#0067C0] hover:bg-[#005A9E] text-white dark:bg-[#4CC2FF] dark:hover:bg-[#60CDFF] dark:text-[#0A1926] whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5" aria-hidden="true" />
                      Download
                    </button>
                    <a
                      href={asset.browserDownloadUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Direct download link for ${asset.name}`}
                      className="h-8 w-8 rounded-md flex items-center justify-center text-[#64748B] dark:text-[#8C96A5] hover:bg-black/[0.06] dark:hover:bg-white/[0.08]"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Overview / Transparency / Metadata */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 space-y-6">
          <section className="rounded-xl bg-white dark:bg-[#2B2F36] border border-[#E2E6EC] dark:border-white/[0.08] p-6">
            <h2 className="font-display text-[17px] font-semibold text-[#14181F] dark:text-[#F4F6F9]">
              Overview
            </h2>
            <p className="text-[14.5px] text-[#4A5568] dark:text-[#B8C0CC] leading-[1.68] mt-3 max-w-[68ch]">
              {app.description}
            </p>

            {app.highlights.length > 0 && (
              <>
                <h3 className="font-display text-[14.5px] font-semibold text-[#14181F] dark:text-[#F4F6F9] mt-6 mb-3">
                  Key capabilities
                </h3>
                <ul className="space-y-2 text-[14px] text-[#4A5568] dark:text-[#B8C0CC]">
                  {app.highlights.map((item) => (
                    <li key={item} className="flex items-start gap-2.5">
                      <Check
                        className="w-4 h-4 text-[#0067C0] dark:text-[#60CDFF] shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>

          <section className="rounded-xl bg-white dark:bg-[#2B2F36] border border-[#E2E6EC] dark:border-white/[0.08] p-6">
            <h2 className="font-display text-[17px] font-semibold text-[#14181F] dark:text-[#F4F6F9] mb-4">
              {release ? `Release notes — v${release.version}` : "What's new"}
            </h2>
            {release && release.body ? (
              <pre className="whitespace-pre-wrap break-words font-sans text-[13.5px] leading-relaxed text-[#4A5568] dark:text-[#B8C0CC] max-h-[320px] overflow-y-auto">
                {release.body}
              </pre>
            ) : (
              <div className="space-y-5 divide-y divide-[#ECEFF4] dark:divide-white/[0.06]">
                {app.releases.map((rel, idx) => (
                  <div key={rel.version} className={idx > 0 ? 'pt-5' : ''}>
                    <div className="flex items-baseline justify-between gap-4">
                      <span className="font-mono text-[13.5px] font-semibold tabular-nums text-[#14181F] dark:text-[#F4F6F9]">
                        Version {rel.version}
                      </span>
                      <span className="font-mono text-[12px] tabular-nums text-[#64748B] dark:text-[#8C96A5]">
                        {rel.date}
                      </span>
                    </div>
                    <ul className="mt-2.5 space-y-1.5 text-[13.5px] text-[#4A5568] dark:text-[#B8C0CC] list-disc pl-5">
                      {rel.notes.map((note) => (
                        <li key={note}>{note}</li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        <div className="lg:col-span-4 space-y-6">
          <section className="rounded-xl bg-white dark:bg-[#2B2F36] border border-[#E2E6EC] dark:border-white/[0.08] p-6">
            <h2 className="font-display text-[16px] font-semibold text-[#14181F] dark:text-[#F4F6F9] mb-4">
              Privacy &amp; transparency
            </h2>
            <div className="space-y-3.5">
              {app.privacyNotes.map((note) => (
                <div key={note.label} className="flex items-start gap-2.5">
                  {note.positive ? (
                    <ShieldCheck
                      className="w-4 h-4 text-[#0F7B0F] dark:text-[#6CCB5F] shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                  ) : (
                    <ShieldAlert
                      className="w-4 h-4 text-[#9D5D00] dark:text-[#FCE100] shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                  )}
                  <div>
                    <div className="text-[13.5px] font-semibold text-[#14181F] dark:text-[#F4F6F9]">
                      {note.label}
                    </div>
                    <p className="text-[12.5px] text-[#64748B] dark:text-[#8C96A5] leading-snug mt-0.5">
                      {note.detail}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-xl bg-white dark:bg-[#2B2F36] border border-[#E2E6EC] dark:border-white/[0.08] p-6">
            <h2 className="font-display text-[16px] font-semibold text-[#14181F] dark:text-[#F4F6F9] mb-3">
              Package details
            </h2>
            <dl className="divide-y divide-[#ECEFF4] dark:divide-white/[0.06] text-[13px]">
              <div className="py-2.5 flex items-baseline justify-between gap-3">
                <dt className="text-[#64748B] dark:text-[#8C96A5]">Latest version</dt>
                <dd className="font-mono tabular-nums text-[#14181F] dark:text-[#F4F6F9] font-medium">
                  {release?.version || app.version}
                </dd>
              </div>
              <div className="py-2.5 flex items-baseline justify-between gap-3">
                <dt className="text-[#64748B] dark:text-[#8C96A5]">Download size</dt>
                <dd className="font-mono tabular-nums text-[#14181F] dark:text-[#F4F6F9]">
                  {release?.recommendedAsset
                    ? formatBytes(release.recommendedAsset.size)
                    : formatSizeMB(app.sizeMB)}
                </dd>
              </div>
              <div className="py-2.5 flex items-baseline justify-between gap-3">
                <dt className="text-[#64748B] dark:text-[#8C96A5]">License</dt>
                <dd className="font-mono text-[#14181F] dark:text-[#F4F6F9]">{app.license}</dd>
              </div>
              <div className="py-2.5 flex items-baseline justify-between gap-3">
                <dt className="text-[#64748B] dark:text-[#8C96A5]">Architectures</dt>
                <dd className="text-[#14181F] dark:text-[#F4F6F9] text-right">
                  {app.architectures.join(', ')}
                </dd>
              </div>
              <div className="py-2.5 flex items-baseline justify-between gap-3">
                <dt className="text-[#64748B] dark:text-[#8C96A5]">Minimum OS</dt>
                <dd className="text-[#14181F] dark:text-[#F4F6F9] text-right">{app.windowsMin}</dd>
              </div>
              {app.wingetId && (
                <div className="py-2.5 flex items-baseline justify-between gap-3">
                  <dt className="text-[#64748B] dark:text-[#8C96A5]">Winget ID</dt>
                  <dd className="font-mono text-[12px] text-[#14181F] dark:text-[#F4F6F9] text-right break-all">
                    {app.wingetId}
                  </dd>
                </div>
              )}
              <div className="py-2.5 flex items-baseline justify-between gap-3">
                <dt className="text-[#64748B] dark:text-[#8C96A5]">Updated</dt>
                <dd className="font-mono tabular-nums text-[#14181F] dark:text-[#F4F6F9]">
                  {release?.publishedAt || app.updatedAt}
                </dd>
              </div>
            </dl>
            {app.homepageUrl && (
              <div className="mt-4 pt-3 border-t border-[#ECEFF4] dark:border-white/[0.06]">
                <a
                  href={app.homepageUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#0067C0] dark:text-[#60CDFF] hover:underline"
                >
                  Visit official website
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                </a>
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Related Apps */}
      {!app.isOnlineRepo && related.length > 0 && (
        <section aria-labelledby="related-heading" className="pt-2">
          <h2
            id="related-heading"
            className="font-display text-[19px] font-semibold tracking-tight text-[#14181F] dark:text-[#F4F6F9] mb-4"
          >
            Similar open-source apps
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 items-stretch">
            {related.map((item) => (
              <AppCard
                key={item.id}
                app={item}
                installed={installedIds.includes(item.id)}
                queued={queueIds.includes(item.id)}
                activeDownload={downloads.find(
                  (d) =>
                    d.appId === item.id &&
                    (d.status === 'resolving' ||
                      d.status === 'downloading' ||
                      d.status === 'paused' ||
                      d.status === 'installing')
                )}
                onOpen={onOpenApp}
                onToggleQueue={onToggleQueue}
                onInstall={(target) => onInstallApp(target)}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
