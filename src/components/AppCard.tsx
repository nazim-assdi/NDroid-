import { Check, Download, Loader2, Plus, Star } from 'lucide-react';
import type { DownloadItem, StoreApp } from '../types/store';
import { formatSizeMB } from '../utils/storeLogic';
import { AppGlyph } from './AppGlyph';

interface AppCardProps {
  app: StoreApp;
  installed: boolean;
  queued: boolean;
  activeDownload?: DownloadItem;
  onOpen: (appId: string) => void;
  onToggleQueue: (appId: string) => void;
  onInstall?: (app: StoreApp) => void;
  layout?: 'grid' | 'row';
}

function getSourceLabel(app: StoreApp): string {
  if (app.sourceType === 'gitlab') return 'GitLab';
  if (app.sourceType === 'codeberg') return 'Codeberg';
  if (app.sourceType === 'sourceforge') return 'SourceForge';
  if (app.sourceType === 'official') return 'Official';
  return 'GitHub';
}

export function AppCard({
  app,
  installed,
  queued,
  activeDownload,
  onOpen,
  onToggleQueue,
  onInstall,
  layout = 'grid',
}: AppCardProps) {
  const isBusy =
    activeDownload &&
    (activeDownload.status === 'resolving' ||
      activeDownload.status === 'downloading' ||
      activeDownload.status === 'installing');
  const isPaused = activeDownload?.status === 'paused';
  const pct =
    activeDownload && activeDownload.totalBytes > 0
      ? Math.min(100, Math.round((activeDownload.receivedBytes / activeDownload.totalBytes) * 100))
      : 0;

  const installLabel = (() => {
    if (activeDownload?.status === 'resolving') return 'Finding…';
    if (activeDownload?.status === 'installing') return 'Installing…';
    if (activeDownload?.status === 'downloading') return pct > 0 ? `${pct}%` : 'Downloading';
    if (isPaused) return `Paused ${pct}%`;
    if (installed) return 'Installed';
    return 'Install';
  })();

  if (layout === 'row') {
    return (
      <div className="group flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4 px-4 py-3 rounded-lg bg-white dark:bg-[#2B2F36] border border-[#E2E6EC] dark:border-white/[0.08] hover:bg-[#F7F9FC] dark:hover:bg-[#323740] hover:border-[#CFD6DF] dark:hover:border-white/[0.14] fluent-panel">
        <button
          type="button"
          onClick={() => onOpen(app.id)}
          className="flex items-center gap-3.5 flex-1 min-w-0 text-left focus-visible:outline-2 focus-visible:outline-[#0067C0] rounded-md"
        >
          <AppGlyph appId={app.id} name={app.name} accentColor={app.accentColor} size="md" />
          <div className="flex-1 min-w-0">
            <div className="flex items-baseline gap-2.5 min-w-0">
              <h3 className="font-display text-[14.5px] font-semibold text-[#14181F] dark:text-[#F4F6F9] truncate">
                {app.name}
              </h3>
              <span className="hidden sm:inline text-[12px] text-[#64748B] dark:text-[#8C96A5] truncate">
                {app.publisher}
              </span>
            </div>
            <p className="text-[12.5px] text-[#4A5568] dark:text-[#B8C0CC] truncate mt-0.5">
              {app.summary}
            </p>
            <div className="flex items-center gap-2 text-[11.5px] text-[#64748B] dark:text-[#8C96A5] mt-1 font-mono tabular-nums truncate">
              <span className="font-sans">{app.category}</span>
              <span aria-hidden="true">·</span>
              <span className="font-sans">{getSourceLabel(app)}</span>
              <span aria-hidden="true">·</span>
              <span>{app.license}</span>
              <span aria-hidden="true">·</span>
              <span>{formatSizeMB(app.sizeMB)}</span>
              <span aria-hidden="true" className="hidden md:inline">·</span>
              <span className="hidden md:inline">v{app.version}</span>
            </div>
          </div>
        </button>

        <div className="flex items-center justify-end gap-2 shrink-0">
          <div className="hidden lg:flex items-center gap-1 text-[12px] font-mono tabular-nums text-[#4A5568] dark:text-[#B8C0CC] mr-1">
            <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" aria-hidden="true" />
            <span>{app.rating.toFixed(1)}</span>
          </div>

          {onInstall && (
            <button
              type="button"
              disabled={Boolean(isBusy)}
              onClick={() => (installed && !isBusy ? onOpen(app.id) : onInstall(app))}
              aria-label={`Install ${app.name}`}
              className={`h-8 px-3 rounded-md inline-flex items-center gap-1.5 text-[12.5px] font-semibold whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-[#0067C0] disabled:opacity-90 ${
                installed && !isBusy && !isPaused
                  ? 'text-[#0F7B0F] dark:text-[#6CCB5F] bg-[#0F7B0F]/[0.09] dark:bg-[#6CCB5F]/[0.14]'
                  : isPaused
                    ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                    : 'bg-[#0067C0] hover:bg-[#005A9E] text-white dark:bg-[#4CC2FF] dark:hover:bg-[#60CDFF] dark:text-[#0A1926]'
              }`}
            >
              {isBusy ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : installed && !isPaused ? (
                <Check className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span className={activeDownload?.status === 'downloading' ? 'font-mono tabular-nums' : ''}>
                {installLabel}
              </span>
            </button>
          )}

          {!installed && (
            <button
              type="button"
              onClick={() => onToggleQueue(app.id)}
              aria-label={queued ? `Remove ${app.name} from queue` : `Queue ${app.name} for install`}
              className={`h-8 px-3 rounded-md inline-flex items-center gap-1.5 text-[12.5px] font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-[#0067C0] ${
                queued
                  ? 'bg-[#0067C0]/[0.12] text-[#0067C0] dark:bg-[#4CC2FF]/[0.18] dark:text-[#60CDFF]'
                  : 'bg-[#EEF1F5] dark:bg-white/[0.08] text-[#14181F] dark:text-[#F4F6F9] hover:bg-[#E2E7EE] dark:hover:bg-white/[0.13]'
              }`}
            >
              {queued ? (
                <>
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  Queued
                </>
              ) : (
                <>
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  Queue
                </>
              )}
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <article className="flex flex-col h-full p-4 rounded-lg bg-white dark:bg-[#2B2F36] border border-[#E2E6EC] dark:border-white/[0.08] hover:bg-[#F7F9FC] dark:hover:bg-[#323740] hover:border-[#CFD6DF] dark:hover:border-white/[0.14] fluent-panel">
      <button
        type="button"
        onClick={() => onOpen(app.id)}
        className="flex flex-col items-start text-left flex-1 w-full focus-visible:outline-2 focus-visible:outline-[#0067C0] rounded-md"
      >
        <div className="flex items-start justify-between gap-3 w-full">
          <AppGlyph appId={app.id} name={app.name} accentColor={app.accentColor} size="md" />
          <div className="flex items-center gap-1 text-[12px] font-mono tabular-nums text-[#4A5568] dark:text-[#B8C0CC] pt-0.5">
            <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" aria-hidden="true" />
            <span>{app.rating.toFixed(1)}</span>
          </div>
        </div>

        <h3 className="font-display text-[15px] font-semibold text-[#14181F] dark:text-[#F4F6F9] mt-3 leading-snug line-clamp-1">
          {app.name}
        </h3>
        <p className="text-[12px] text-[#64748B] dark:text-[#8C96A5] mt-0.5 line-clamp-1">
          {app.publisher}
        </p>
        <p className="text-[13px] text-[#4A5568] dark:text-[#B8C0CC] mt-2 leading-relaxed line-clamp-2 flex-1">
          {app.summary}
        </p>

        <div className="flex items-center gap-1.5 text-[11.5px] text-[#64748B] dark:text-[#8C96A5] mt-2.5 w-full truncate">
          <span className="shrink-0">{getSourceLabel(app)}</span>
          <span aria-hidden="true">·</span>
          <span className="truncate">{app.license}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums shrink-0">{formatSizeMB(app.sizeMB)}</span>
        </div>
      </button>

      {/* Install + Queue directly side by side */}
      <div className="flex items-center gap-2 mt-3 pt-3 border-t border-[#ECEFF4] dark:border-white/[0.06]">
        {onInstall && (
          <button
            type="button"
            disabled={Boolean(isBusy)}
            onClick={() => (installed && !isBusy ? onOpen(app.id) : onInstall(app))}
            aria-label={`Install ${app.name}`}
            className={`flex-1 h-8 px-2.5 rounded-md inline-flex items-center justify-center gap-1.5 text-[12px] font-semibold whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-[#0067C0] disabled:opacity-90 ${
              installed && !isBusy && !isPaused
                ? 'text-[#0F7B0F] dark:text-[#6CCB5F] bg-[#0F7B0F]/[0.09] dark:bg-[#6CCB5F]/[0.14]'
                : isPaused
                  ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                  : 'bg-[#0067C0] hover:bg-[#005A9E] text-white dark:bg-[#4CC2FF] dark:hover:bg-[#60CDFF] dark:text-[#0A1926]'
            }`}
          >
            {isBusy ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
            ) : installed && !isPaused ? (
              <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            ) : (
              <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            )}
            <span className={activeDownload?.status === 'downloading' ? 'font-mono tabular-nums' : ''}>
              {installLabel}
            </span>
          </button>
        )}

        {!installed && (
          <button
            type="button"
            onClick={() => onToggleQueue(app.id)}
            aria-label={queued ? `Remove ${app.name} from queue` : `Queue ${app.name} for install`}
            className={`h-8 px-2.5 rounded-md inline-flex items-center justify-center gap-1 text-[12px] font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-[#0067C0] ${
              !onInstall ? 'flex-1' : ''
            } ${
              queued
                ? 'bg-[#0067C0]/[0.12] text-[#0067C0] dark:bg-[#4CC2FF]/[0.18] dark:text-[#60CDFF]'
                : 'bg-[#EEF1F5] dark:bg-white/[0.08] text-[#14181F] dark:text-[#F4F6F9] hover:bg-[#E2E7EE] dark:hover:bg-white/[0.13]'
            }`}
          >
            {queued ? (
              <>
                <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                Queued
              </>
            ) : (
              <>
                <Plus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                Queue
              </>
            )}
          </button>
        )}
      </div>
    </article>
  );
}
