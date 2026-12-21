import { useMemo, useState } from 'react';
import { Check, Copy, Download, Trash2, X } from 'lucide-react';
import { PRESET_BUNDLES } from '../data/apps';
import type {
  InstallScope,
  PackageManager,
  PresetBundle,
  ScriptFormat,
  StoreApp,
  StorePreferences,
} from '../types/store';
import {
  buildBatchScript,
  computeTotalSizeMB,
  formatSizeMB,
} from '../utils/storeLogic';
import { AppGlyph } from './AppGlyph';

interface QueueViewProps {
  apps: StoreApp[];
  queueIds: string[];
  preferences: StorePreferences;
  onToggleQueue: (appId: string) => void;
  onClearQueue: () => void;
  onQueueBundle: (bundle: PresetBundle) => void;
  onOpenApp: (appId: string) => void;
  onMarkAllInstalled: (appIds: string[]) => void;
  onNotify: (text: string, tone?: 'success' | 'info') => void;
}

export function QueueView({
  apps,
  queueIds,
  preferences,
  onToggleQueue,
  onClearQueue,
  onQueueBundle,
  onOpenApp,
  onMarkAllInstalled,
  onNotify,
}: QueueViewProps) {
  const [manager, setManager] = useState<PackageManager>(preferences.packageManager);
  const [format, setFormat] = useState<ScriptFormat>('ps1');
  const [scope, setScope] = useState<InstallScope>(preferences.installScope);
  const [silent, setSilent] = useState(preferences.silentInstall);
  const [acceptAgreements, setAcceptAgreements] = useState(preferences.acceptAgreements);
  const [copied, setCopied] = useState(false);

  const queuedApps = useMemo(
    () =>
      queueIds
        .map((id) => apps.find((a) => a.id === id))
        .filter((a): a is StoreApp => Boolean(a)),
    [apps, queueIds]
  );

  const totalSizeMB = useMemo(() => computeTotalSizeMB(queuedApps), [queuedApps]);

  const scriptText = useMemo(() => {
    try {
      return buildBatchScript(queuedApps, format, {
        manager,
        scope,
        silent,
        acceptAgreements,
      });
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'An invalid package ID was found.';
      return `# Script not generated: ${reason}\n# Remove or correct the affected app's package ID, then try again.`;
    }
  }, [queuedApps, format, manager, scope, silent, acceptAgreements]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(scriptText);
      setCopied(true);
      onNotify(`Copied ${format.toUpperCase()} script for ${queuedApps.length} apps`);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      onNotify('Could not access clipboard.', 'info');
    }
  };

  const handleDownload = () => {
    if (queuedApps.length === 0) return;
    const ext = format === 'cmd' ? 'cmd' : format === 'ps1' ? 'ps1' : 'txt';
    const blob = new Blob([scriptText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `ndroid-setup-${manager}.${ext}`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    onNotify(`Downloaded ndroid-setup-${manager}.${ext}`);
  };

  return (
    <div className="fluent-enter space-y-6 pb-12">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[26px] font-bold tracking-tight text-[#14181F] dark:text-[#F4F6F9]">
            Bundle &amp; Script Builder
          </h1>
          <p className="text-[13.5px] text-[#64748B] dark:text-[#8C96A5] mt-1">
            Combine multiple open-source Windows apps into one clean Winget, Scoop, or Chocolatey script.
          </p>
        </div>

        {queuedApps.length > 0 && (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onMarkAllInstalled(queuedApps.map((a) => a.id))}
              className="h-9 px-3.5 rounded-md text-[13px] font-medium bg-[#EEF1F5] dark:bg-white/[0.08] text-[#14181F] dark:text-[#F4F6F9] hover:bg-[#E2E7EE] dark:hover:bg-white/[0.13] transition-colors whitespace-nowrap"
            >
              Mark all installed
            </button>
            <button
              type="button"
              onClick={onClearQueue}
              className="h-9 px-3 rounded-md inline-flex items-center gap-1.5 text-[13px] font-medium text-[#C42B1C] dark:text-[#FF99A4] hover:bg-[#C42B1C]/[0.08] transition-colors whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              Clear
            </button>
          </div>
        )}
      </div>

      {/* Quick Starter Packs */}
      <section aria-label="Preset starter bundles">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {PRESET_BUNDLES.map((bundle) => (
            <button
              key={bundle.id}
              type="button"
              onClick={() => onQueueBundle(bundle)}
              className="p-3.5 rounded-lg text-left bg-white dark:bg-[#2B2F36] border border-[#E2E6EC] dark:border-white/[0.08] hover:border-[#0067C0]/50 dark:hover:border-[#60CDFF]/50 hover:bg-[#F7F9FC] dark:hover:bg-[#323740] transition-colors focus-visible:outline-2 focus-visible:outline-[#0067C0]"
            >
              <div className="font-display text-[14px] font-semibold text-[#14181F] dark:text-[#F4F6F9]">
                {bundle.name}
              </div>
              <div className="text-[12px] text-[#64748B] dark:text-[#8C96A5] mt-0.5">
                {bundle.tagline} · Add to queue
              </div>
            </button>
          ))}
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Queued Apps List */}
        <section className="lg:col-span-5 space-y-3">
          <div className="flex items-baseline justify-between gap-2 px-1">
            <h2 className="font-display text-[15px] font-semibold text-[#14181F] dark:text-[#F4F6F9]">
              Queued apps ({queuedApps.length})
            </h2>
            <span className="font-mono text-[12px] tabular-nums text-[#64748B] dark:text-[#8C96A5]">
              Total: {formatSizeMB(totalSizeMB)}
            </span>
          </div>

          {queuedApps.length === 0 ? (
            <div className="rounded-xl bg-white dark:bg-[#2B2F36] border border-[#E2E6EC] dark:border-white/[0.08] p-8 text-center">
              <p className="font-display text-[15px] font-semibold text-[#14181F] dark:text-[#F4F6F9]">
                Your script queue is empty
              </p>
              <p className="text-[13px] text-[#64748B] dark:text-[#8C96A5] mt-1">
                Pick a starter bundle above or click Queue on any app card.
              </p>
            </div>
          ) : (
            <div className="rounded-xl bg-white dark:bg-[#2B2F36] border border-[#E2E6EC] dark:border-white/[0.08] divide-y divide-[#ECEFF4] dark:divide-white/[0.06]">
              {queuedApps.map((app) => (
                <div key={app.id} className="flex items-center gap-3 px-3.5 py-2.5">
                  <button
                    type="button"
                    onClick={() => onOpenApp(app.id)}
                    className="flex items-center gap-3 flex-1 min-w-0 text-left focus-visible:outline-2 focus-visible:outline-[#0067C0] rounded"
                  >
                    <AppGlyph
                      appId={app.id}
                      name={app.name}
                      accentColor={app.accentColor}
                      size="sm"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="font-display text-[13.5px] font-semibold text-[#14181F] dark:text-[#F4F6F9] truncate">
                        {app.name}
                      </div>
                      <div className="font-mono text-[11.5px] text-[#64748B] dark:text-[#8C96A5] truncate tabular-nums">
                        {app.wingetId} · {formatSizeMB(app.sizeMB)}
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleQueue(app.id)}
                    aria-label={`Remove ${app.name} from queue`}
                    className="w-7 h-7 rounded-md flex items-center justify-center text-[#64748B] dark:text-[#8C96A5] hover:bg-black/[0.06] dark:hover:bg-white/[0.08] hover:text-[#C42B1C] dark:hover:text-[#FF99A4] shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Live Generated Script */}
        <section className="lg:col-span-7 rounded-xl bg-white dark:bg-[#2B2F36] border border-[#E2E6EC] dark:border-white/[0.08] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <div
                role="tablist"
                aria-label="Package manager"
                className="inline-flex p-0.5 rounded-md bg-[#EEF1F5] dark:bg-white/[0.06]"
              >
                {(['winget', 'scoop', 'choco'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    role="tab"
                    aria-selected={manager === m}
                    onClick={() => setManager(m)}
                    className={`h-7 px-3 rounded-[5px] text-[12.5px] font-medium capitalize transition-colors ${
                      manager === m
                        ? 'bg-white dark:bg-[#3A3F48] text-[#14181F] dark:text-[#F4F6F9] shadow-xs'
                        : 'text-[#64748B] dark:text-[#8C96A5] hover:text-[#14181F] dark:hover:text-[#F4F6F9]'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>

              <div
                role="tablist"
                aria-label="Script format"
                className="inline-flex p-0.5 rounded-md bg-[#EEF1F5] dark:bg-white/[0.06]"
              >
                {(
                  [
                    { id: 'ps1', label: 'PowerShell' },
                    { id: 'cmd', label: 'Batch (.cmd)' },
                    { id: 'oneliner', label: 'One-liner' },
                  ] as const
                ).map((fmt) => (
                  <button
                    key={fmt.id}
                    type="button"
                    role="tab"
                    aria-selected={format === fmt.id}
                    onClick={() => setFormat(fmt.id)}
                    className={`h-7 px-2.5 rounded-[5px] text-[12px] font-medium transition-colors whitespace-nowrap ${
                      format === fmt.id
                        ? 'bg-white dark:bg-[#3A3F48] text-[#14181F] dark:text-[#F4F6F9] shadow-xs'
                        : 'text-[#64748B] dark:text-[#8C96A5] hover:text-[#14181F] dark:hover:text-[#F4F6F9]'
                    }`}
                  >
                    {fmt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px] text-[#4A5568] dark:text-[#B8C0CC]">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={silent}
                onChange={(e) => setSilent(e.target.checked)}
                className="rounded accent-[#0067C0]"
              />
              Silent install
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={acceptAgreements}
                onChange={(e) => setAcceptAgreements(e.target.checked)}
                className="rounded accent-[#0067C0]"
              />
              Auto-accept agreements
            </label>
            <label className="inline-flex items-center gap-2">
              <span>Scope:</span>
              <select
                value={scope}
                onChange={(e) => setScope(e.target.value as InstallScope)}
                aria-label="Install scope"
                className="h-7 px-2 rounded border border-[#D4DAE2] dark:border-white/[0.12] bg-white dark:bg-[#23262B] text-[12.5px] text-[#14181F] dark:text-[#F4F6F9]"
              >
                <option value="user">User</option>
                <option value="machine">Machine</option>
              </select>
            </label>
          </div>

          <pre className="rounded-lg bg-[#161920] text-[#E6EDF5] font-mono text-[12px] leading-relaxed p-4 whitespace-pre-wrap break-words overflow-y-auto max-h-[380px] border border-white/[0.08]">
            <code>{scriptText}</code>
          </pre>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={queuedApps.length === 0}
              onClick={handleCopy}
              className="h-9 px-4 rounded-md inline-flex items-center gap-2 text-[13px] font-semibold bg-[#0067C0] hover:bg-[#005A9E] text-white dark:bg-[#4CC2FF] dark:hover:bg-[#60CDFF] dark:text-[#0A1926] disabled:opacity-40 disabled:pointer-events-none transition-colors whitespace-nowrap"
            >
              {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              {copied ? 'Copied script' : 'Copy script'}
            </button>
            <button
              type="button"
              disabled={queuedApps.length === 0}
              onClick={handleDownload}
              className="h-9 px-4 rounded-md inline-flex items-center gap-2 text-[13px] font-medium bg-[#EEF1F5] dark:bg-white/[0.08] text-[#14181F] dark:text-[#F4F6F9] hover:bg-[#E2E7EE] dark:hover:bg-white/[0.14] disabled:opacity-40 disabled:pointer-events-none transition-colors whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              Download .{format === 'cmd' ? 'cmd' : format === 'ps1' ? 'ps1' : 'txt'}
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
