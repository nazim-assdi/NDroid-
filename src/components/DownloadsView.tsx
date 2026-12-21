import {
  AlertCircle,
  CheckCircle2,
  Download,
  ExternalLink,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import type { DownloadItem } from '../types/store';
import { formatBytes, formatSpeed } from '../utils/releaseUtils';
import { AppGlyph } from './AppGlyph';

interface DownloadsViewProps {
  downloads: DownloadItem[];
  onPause: (id: string) => void;
  onResume: (id: string) => void;
  onCancel: (id: string) => void;
  onDownloadSource: (id: string) => void;
  onRetry: (id: string) => void;
  onSaveAgain: (id: string) => void;
  onRemove: (id: string) => void;
  onClearCompleted: () => void;
  onPauseAll: () => void;
  onResumeAll: () => void;
  onExploreOnline: () => void;
  onOpenApp: (appId: string) => void;
  onOpenInstaller?: (fileName: string) => void;
}

export function DownloadsView({
  downloads,
  onPause,
  onResume,
  onCancel,
  onDownloadSource,
  onRetry,
  onSaveAgain,
  onRemove,
  onClearCompleted,
  onPauseAll,
  onResumeAll,
  onExploreOnline,
  onOpenApp,
  onOpenInstaller,
}: DownloadsViewProps) {
  const hasActive = downloads.some((d) => d.status === 'downloading');
  const hasPaused = downloads.some((d) => d.status === 'paused');
  const hasClearable = downloads.some(
    (d) => d.status === 'completed' || d.status === 'canceled'
  );
  const totalSpeedBps = downloads
    .filter((d) => d.status === 'downloading')
    .reduce((sum, d) => sum + d.speedBps, 0);

  return (
    <div className="fluent-enter space-y-6 pb-12">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[26px] font-bold tracking-tight text-[#14181F] dark:text-[#F4F6F9]">
            Downloads &amp; Installs
          </h1>
          <p className="text-[13.5px] text-[#64748B] dark:text-[#8C96A5] mt-1 font-mono tabular-nums">
            {downloads.length === 0
              ? 'No installer transfers yet'
              : hasActive
                ? `Active transfer rate: ${formatSpeed(totalSpeedBps)}`
                : `${downloads.length} ${downloads.length === 1 ? 'item' : 'items'} in history`}
          </p>
          <p className="text-[12.5px] text-[#64748B] dark:text-[#8C96A5] mt-1">
            Verified installers stream live from GitHub, GitLab, or official mirrors. Browsers require your OS confirmation to launch downloaded .exe/.msi files.
          </p>
        </div>

        {downloads.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {hasActive && (
              <button
                type="button"
                onClick={onPauseAll}
                className="h-9 px-3 rounded-md inline-flex items-center gap-1.5 text-[13px] font-medium bg-[#EEF1F5] dark:bg-white/[0.08] text-[#14181F] dark:text-[#F4F6F9] hover:bg-[#E2E7EE] dark:hover:bg-white/[0.14]"
              >
                <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                Pause all
              </button>
            )}
            {hasPaused && (
              <button
                type="button"
                onClick={onResumeAll}
                className="h-9 px-3 rounded-md inline-flex items-center gap-1.5 text-[13px] font-medium bg-[#0067C0] hover:bg-[#005A9E] text-white dark:bg-[#4CC2FF] dark:text-[#0A1926]"
              >
                <Play className="w-3.5 h-3.5" aria-hidden="true" />
                Resume all
              </button>
            )}
            {hasClearable && (
              <button
                type="button"
                onClick={onClearCompleted}
                className="h-9 px-3 rounded-md inline-flex items-center gap-1.5 text-[13px] font-medium text-[#4A5568] dark:text-[#B8C0CC] hover:bg-black/[0.05] dark:hover:bg-white/[0.08]"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                Clear finished
              </button>
            )}
          </div>
        )}
      </div>

      {downloads.length === 0 ? (
        <div className="rounded-xl bg-white dark:bg-[#2B2F36] border border-[#E2E6EC] dark:border-white/[0.08] py-16 px-6 text-center">
          <Download
            className="w-8 h-8 text-[#64748B] dark:text-[#8C96A5] mx-auto mb-3"
            aria-hidden="true"
          />
          <h2 className="font-display text-[17px] font-semibold text-[#14181F] dark:text-[#F4F6F9]">
            Live installer queue is empty
          </h2>
          <p className="text-[13.5px] text-[#64748B] dark:text-[#8C96A5] mt-1.5 max-w-md mx-auto">
            Click Install on any app card or search GitHub and GitLab online repositories to stream real Windows installers with pause, resume, and cancel controls.
          </p>
          <button
            type="button"
            onClick={onExploreOnline}
            className="mt-5 h-9 px-4 rounded-md text-[13px] font-semibold bg-[#0067C0] hover:bg-[#005A9E] text-white dark:bg-[#4CC2FF] dark:text-[#0A1926] transition-colors"
          >
            Explore online repositories
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {downloads.map((item) => {
            const canLaunchInstaller = /\\.(exe|msi|msix|appx|msixbundle|appxbundle)$/i.test(item.fileName);
            const pct =
              item.status === 'completed' || item.status === 'installing'
                ? 100
                : item.totalBytes > 0
                  ? Math.min(100, Math.round((item.receivedBytes / item.totalBytes) * 100))
                  : 0;

            const statusLabel = (() => {
              if (item.status === 'resolving') return 'Finding Windows installer…';
              if (item.status === 'installing') {
                return item.isSourceArchive ? 'Preparing source archive…' : 'Preparing installer…';
              }
              if (item.status === 'completed') {
                if (item.isSourceArchive) return 'Source archive (.zip) downloaded';
                return canLaunchInstaller
                  ? 'Installer downloaded — not installed'
                  : 'Portable/archive downloaded — not an installer';
              }
              if (item.status === 'error' && item.errorMessage) return item.errorMessage;
              return item.status;
            })();

            return (
              <article
                key={item.id}
                className="rounded-xl bg-white dark:bg-[#2B2F36] border border-[#E2E6EC] dark:border-white/[0.08] p-4 sm:p-5 space-y-3.5"
              >
                <div className="flex flex-col sm:flex-row sm:items-center gap-3.5">
                  <button
                    type="button"
                    onClick={() => onOpenApp(item.appId)}
                    className="flex items-center gap-3.5 flex-1 min-w-0 text-left rounded focus-visible:outline-2 focus-visible:outline-[#0067C0]"
                  >
                    <AppGlyph
                      appId={item.appId}
                      name={item.appName}
                      accentColor={item.appAccent}
                      size="md"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-baseline gap-2 min-w-0">
                        <h2 className="font-display text-[15px] font-semibold text-[#14181F] dark:text-[#F4F6F9] truncate">
                          {item.appName}
                        </h2>
                        <span className="font-mono text-[12px] text-[#64748B] dark:text-[#8C96A5]">
                          v{item.version}
                        </span>
                        {item.isUpdate && (
                          <span className="text-[11.5px] font-medium text-[#0067C0] dark:text-[#60CDFF]">
                            Update
                          </span>
                        )}
                      </div>
                      <p className="font-mono text-[12px] text-[#64748B] dark:text-[#8C96A5] truncate mt-0.5">
                        {item.fileName}
                      </p>
                    </div>
                  </button>

                  {/* Action Controls */}
                  <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                    {item.status === 'resolving' && (
                      <button
                        type="button"
                        onClick={() => onCancel(item.id)}
                        aria-label={`Cancel ${item.appName}`}
                        className="h-8 px-3 rounded-md inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[#C42B1C] dark:text-[#FF99A4] hover:bg-[#C42B1C]/[0.1]"
                      >
                        <X className="w-3.5 h-3.5" aria-hidden="true" />
                        Cancel
                      </button>
                    )}

                    {item.status === 'installing' && (
                      <span className="h-8 px-3 rounded-md inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[#0F7B0F] dark:text-[#6CCB5F] bg-[#0F7B0F]/[0.09] dark:bg-[#6CCB5F]/[0.14]">
                        <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                        Preparing
                      </span>
                    )}

                    {item.status === 'downloading' && (
                      <>
                        <button
                          type="button"
                          onClick={() => onPause(item.id)}
                          aria-label={`Pause ${item.fileName}`}
                          className="h-8 px-3 rounded-md inline-flex items-center gap-1.5 text-[12.5px] font-medium bg-[#EEF1F5] dark:bg-white/[0.08] text-[#14181F] dark:text-[#F4F6F9] hover:bg-[#E2E7EE] dark:hover:bg-white/[0.14]"
                        >
                          <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                          Pause
                        </button>
                        <button
                          type="button"
                          onClick={() => onCancel(item.id)}
                          aria-label={`Cancel ${item.fileName}`}
                          className="h-8 px-3 rounded-md inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[#C42B1C] dark:text-[#FF99A4] hover:bg-[#C42B1C]/[0.1]"
                        >
                          <X className="w-3.5 h-3.5" aria-hidden="true" />
                          Cancel
                        </button>
                      </>
                    )}

                    {item.status === 'paused' && (
                      <>
                        <button
                          type="button"
                          onClick={() => onResume(item.id)}
                          aria-label={`Resume ${item.fileName}`}
                          className="h-8 px-3 rounded-md inline-flex items-center gap-1.5 text-[12.5px] font-semibold bg-[#0067C0] hover:bg-[#005A9E] text-white dark:bg-[#4CC2FF] dark:text-[#0A1926]"
                        >
                          <Play className="w-3.5 h-3.5" aria-hidden="true" />
                          Resume
                        </button>
                        <button
                          type="button"
                          onClick={() => onCancel(item.id)}
                          aria-label={`Cancel ${item.fileName}`}
                          className="h-8 px-3 rounded-md inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[#C42B1C] dark:text-[#FF99A4] hover:bg-[#C42B1C]/[0.1]"
                        >
                          <X className="w-3.5 h-3.5" aria-hidden="true" />
                          Cancel
                        </button>
                      </>
                    )}

                    {(item.status === 'canceled' || item.status === 'error') && (
                      <>
                        {item.proxyUrl ? (
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => onRetry(item.id)}
                              aria-label={`Retry ${item.fileName}`}
                              className="h-8 px-3 rounded-md inline-flex items-center gap-1.5 text-[12.5px] font-medium bg-[#EEF1F5] dark:bg-white/[0.08] text-[#14181F] dark:text-[#F4F6F9] hover:bg-[#E2E7EE] dark:hover:bg-white/[0.14]"
                            >
                              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                              Retry
                            </button>
                            {item.url && item.url.startsWith('https://') && (
                              <a
                                href={item.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="h-8 px-3 rounded-md inline-flex items-center gap-1.5 text-[12.5px] font-semibold bg-[#0067C0] hover:bg-[#005A9E] text-white dark:bg-[#4CC2FF] dark:text-[#0A1926] whitespace-nowrap"
                              >
                                Direct download
                                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                              </a>
                            )}
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center gap-2">
                            {item.fallbackDownloadUrl && item.fallbackFileName && (
                              <button
                                type="button"
                                onClick={() => onDownloadSource(item.id)}
                                className="h-8 px-3 rounded-md inline-flex items-center gap-1.5 text-[12.5px] font-semibold bg-[#0067C0] hover:bg-[#005A9E] text-white dark:bg-[#4CC2FF] dark:text-[#0A1926] whitespace-nowrap"
                              >
                                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                                Download source (.zip)
                              </button>
                            )}
                            {item.url && (
                              <a
                                href={item.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="h-8 px-3 rounded-md inline-flex items-center gap-1.5 text-[12.5px] font-medium bg-[#EEF1F5] dark:bg-white/[0.08] text-[#14181F] dark:text-[#F4F6F9] hover:bg-[#E2E7EE] dark:hover:bg-white/[0.14] whitespace-nowrap"
                              >
                                {item.fallbackDownloadUrl ? 'Open repo' : 'Official download'}
                                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                              </a>
                            )}
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={() => onRemove(item.id)}
                          aria-label={`Remove ${item.fileName}`}
                          className="h-8 w-8 rounded-md flex items-center justify-center text-[#64748B] dark:text-[#8C96A5] hover:bg-black/[0.06] dark:hover:bg-white/[0.08]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}

                    {item.status === 'completed' && (
                      <>
                        {!item.isSourceArchive && canLaunchInstaller && onOpenInstaller && (
                          <button
                            type="button"
                            onClick={() => onOpenInstaller(item.fileName)}
                            className="h-8 px-3 rounded-md inline-flex items-center gap-1.5 text-[12.5px] font-semibold bg-[#0F7B0F]/[0.09] dark:bg-[#6CCB5F]/[0.14] text-[#0F7B0F] dark:text-[#6CCB5F] hover:bg-[#0F7B0F]/[0.16] whitespace-nowrap"
                          >
                            <Play className="w-3.5 h-3.5" aria-hidden="true" />
                            Run installer
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onSaveAgain(item.id)}
                          className="h-8 px-3 rounded-md inline-flex items-center gap-1.5 text-[12.5px] font-medium bg-[#EEF1F5] dark:bg-white/[0.08] text-[#14181F] dark:text-[#F4F6F9] hover:bg-[#E2E7EE] dark:hover:bg-white/[0.14] whitespace-nowrap"
                        >
                          <Download className="w-3.5 h-3.5" aria-hidden="true" />
                          Save again
                        </button>
                        <a
                          href={item.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Open direct source link for ${item.fileName}`}
                          className="h-8 w-8 rounded-md flex items-center justify-center text-[#64748B] dark:text-[#8C96A5] hover:bg-black/[0.06] dark:hover:bg-white/[0.08]"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                        <button
                          type="button"
                          onClick={() => onRemove(item.id)}
                          aria-label={`Remove ${item.fileName} from history`}
                          className="h-8 w-8 rounded-md flex items-center justify-center text-[#64748B] dark:text-[#8C96A5] hover:bg-black/[0.06] dark:hover:bg-white/[0.08]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* Progress bar */}
                <div className="space-y-1.5">
                  <div className="w-full h-1.5 rounded-full bg-[#E8ECF2] dark:bg-white/[0.08] overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        item.status === 'completed' || item.status === 'installing'
                          ? 'bg-[#0F7B0F] dark:bg-[#6CCB5F]'
                          : item.status === 'paused'
                            ? 'bg-amber-500 transition-[width] duration-100'
                            : item.status === 'canceled' || item.status === 'error'
                              ? 'bg-[#C42B1C] dark:bg-[#FF99A4]'
                              : item.status === 'resolving'
                                ? 'bg-[#0067C0]/60 dark:bg-[#4CC2FF]/60 w-1/3 animate-pulse'
                                : 'bg-[#0067C0] dark:bg-[#4CC2FF] transition-[width] duration-100'
                      }`}
                      style={item.status === 'resolving' ? undefined : { width: `${pct}%` }}
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] font-mono tabular-nums text-[#64748B] dark:text-[#8C96A5]">
                    <div className="flex items-center gap-2 min-w-0">
                      {(item.status === 'resolving' || item.status === 'installing') && (
                        <Loader2
                          className="w-3.5 h-3.5 text-[#0067C0] dark:text-[#60CDFF] animate-spin shrink-0"
                          aria-hidden="true"
                        />
                      )}
                      {item.status === 'completed' && (
                        <CheckCircle2
                          className="w-3.5 h-3.5 text-[#0F7B0F] dark:text-[#6CCB5F] shrink-0"
                          aria-hidden="true"
                        />
                      )}
                      {(item.status === 'error' || item.status === 'canceled') && (
                        <AlertCircle
                          className="w-3.5 h-3.5 text-[#C42B1C] dark:text-[#FF99A4] shrink-0"
                          aria-hidden="true"
                        />
                      )}
                      <span className="truncate">{statusLabel}</span>
                      {item.status !== 'resolving' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="shrink-0">
                            {formatBytes(item.receivedBytes)}
                            {item.totalBytes > 0 ? ` / ${formatBytes(item.totalBytes)}` : ''}
                          </span>
                        </>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {item.status === 'downloading' && (
                        <>
                          <span>{formatSpeed(item.speedBps)}</span>
                          <span aria-hidden="true">·</span>
                          <span>ETA {item.etaText}</span>
                          <span aria-hidden="true">·</span>
                        </>
                      )}
                      <span>{item.status === 'resolving' ? '…' : `${pct}%`}</span>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
