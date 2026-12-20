import { Loader2, Pause, Play, X } from 'lucide-react';
import type { DownloadItem } from '../types/store';
import { formatBytes, formatSpeed } from '../utils/releaseUtils';

interface DownloadDockProps {
  downloads: DownloadItem[];
  onOpenDownloads: () => void;
  onPause: (id: string) => void;
  onResume: (id: string) => void;
  onCancel: (id: string) => void;
}

export function DownloadDock({
  downloads,
  onOpenDownloads,
  onPause,
  onResume,
  onCancel,
}: DownloadDockProps) {
  const active =
    downloads.find((d) => d.status === 'installing') ??
    downloads.find((d) => d.status === 'downloading') ??
    downloads.find((d) => d.status === 'resolving') ??
    downloads.find((d) => d.status === 'paused');
  if (!active) return null;

  const pct =
    active.status === 'installing'
      ? 100
      : active.totalBytes > 0
        ? Math.min(100, Math.round((active.receivedBytes / active.totalBytes) * 100))
        : 0;

  const statusText = (() => {
    if (active.status === 'resolving') return 'Finding installer…';
    if (active.status === 'installing') return 'Preparing installer…';
    if (active.status === 'downloading') return `${pct}% · ${formatSpeed(active.speedBps)}`;
    return `Paused · ${formatBytes(active.receivedBytes)}`;
  })();

  return (
    <div
      role="region"
      aria-label="Active installer transfer"
      className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-24px)] max-w-[540px] rounded-lg bg-white/95 dark:bg-[#2B2F36]/95 backdrop-blur-md border border-[#D4DAE2] dark:border-white/[0.12] shadow-lg px-3.5 py-2.5"
    >
      <div className="flex items-center gap-3">
        {(active.status === 'resolving' || active.status === 'installing') && (
          <Loader2
            className="w-4 h-4 text-[#0067C0] dark:text-[#60CDFF] animate-spin shrink-0"
            aria-hidden="true"
          />
        )}

        <button
          type="button"
          onClick={onOpenDownloads}
          className="flex-1 min-w-0 text-left focus-visible:outline-2 focus-visible:outline-[#0067C0] rounded"
        >
          <div className="flex items-center justify-between gap-2 text-[12.5px]">
            <span className="font-display font-semibold text-[#14181F] dark:text-[#F4F6F9] truncate">
              {active.appName}
            </span>
            <span className="font-mono text-[11.5px] tabular-nums text-[#64748B] dark:text-[#8C96A5] shrink-0">
              {statusText}
            </span>
          </div>
          <div className="w-full h-1 rounded-full bg-[#E8ECF2] dark:bg-white/[0.1] overflow-hidden mt-1.5">
            <div
              className={`h-full rounded-full ${
                active.status === 'paused'
                  ? 'bg-amber-500'
                  : active.status === 'installing'
                    ? 'bg-[#0F7B0F] dark:bg-[#6CCB5F]'
                    : active.status === 'resolving'
                      ? 'bg-[#0067C0]/60 dark:bg-[#4CC2FF]/60 w-1/3 animate-pulse'
                      : 'bg-[#0067C0] dark:bg-[#4CC2FF] transition-[width] duration-100'
              }`}
              style={active.status === 'resolving' ? undefined : { width: `${pct}%` }}
            />
          </div>
        </button>

        <div className="flex items-center gap-1 shrink-0">
          {active.status === 'downloading' && (
            <button
              type="button"
              onClick={() => onPause(active.id)}
              aria-label={`Pause ${active.appName}`}
              className="w-8 h-8 rounded-md flex items-center justify-center text-[#4A5568] dark:text-[#B8C0CC] hover:bg-black/[0.06] dark:hover:bg-white/[0.09]"
            >
              <Pause className="w-3.5 h-3.5" />
            </button>
          )}
          {active.status === 'paused' && (
            <button
              type="button"
              onClick={() => onResume(active.id)}
              aria-label={`Resume ${active.appName}`}
              className="w-8 h-8 rounded-md flex items-center justify-center text-[#0067C0] dark:text-[#60CDFF] hover:bg-black/[0.06] dark:hover:bg-white/[0.09]"
            >
              <Play className="w-3.5 h-3.5" />
            </button>
          )}
          {active.status !== 'installing' && (
            <button
              type="button"
              onClick={() => onCancel(active.id)}
              aria-label={`Cancel ${active.appName}`}
              className="w-8 h-8 rounded-md flex items-center justify-center text-[#C42B1C] dark:text-[#FF99A4] hover:bg-[#C42B1C]/[0.1]"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
