import { useState } from 'react';
import { Monitor, Moon, RotateCcw, Sun } from 'lucide-react';
import type {
  InstallScope,
  PackageManager,
  StorePreferences,
  ThemeMode,
} from '../types/store';

interface SettingsViewProps {
  preferences: StorePreferences;
  installedCount: number;
  customCount: number;
  onUpdatePreferences: (patch: Partial<StorePreferences>) => void;
  onResetAllData: () => void;
  onNotify: (text: string, tone?: 'success' | 'info') => void;
}

export function SettingsView({
  preferences,
  installedCount,
  customCount,
  onUpdatePreferences,
  onResetAllData,
  onNotify,
}: SettingsViewProps) {
  const [confirmReset, setConfirmReset] = useState(false);

  const themes: Array<{ id: ThemeMode; label: string; icon: typeof Sun }> = [
    { id: 'light', label: 'Light', icon: Sun },
    { id: 'dark', label: 'Dark', icon: Moon },
    { id: 'system', label: 'System', icon: Monitor },
  ];

  return (
    <div className="fluent-enter space-y-6 pb-12 max-w-3xl">
      <div>
        <h1 className="font-display text-[26px] font-bold tracking-tight text-[#14181F] dark:text-[#F4F6F9]">
          Settings
        </h1>
        <p className="text-[13.5px] text-[#64748B] dark:text-[#8C96A5] mt-1">
          Configure appearance and default command flags for N-Droid on this device.
        </p>
      </div>

      {/* Appearance */}
      <section className="rounded-xl bg-white dark:bg-[#2B2F36] border border-[#E2E6EC] dark:border-white/[0.08] divide-y divide-[#ECEFF4] dark:divide-white/[0.06]">
        <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-[15px] font-semibold text-[#14181F] dark:text-[#F4F6F9]">
              App theme
            </h2>
            <p className="text-[13px] text-[#64748B] dark:text-[#8C96A5] mt-0.5">
              Switch between Windows 11 Light Mica, Dark Mica, or match your system preference.
            </p>
          </div>
          <div
            role="radiogroup"
            aria-label="App theme"
            className="inline-flex p-0.5 rounded-md bg-[#EEF1F5] dark:bg-white/[0.06] self-start sm:self-center shrink-0"
          >
            {themes.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={preferences.theme === id}
                onClick={() => onUpdatePreferences({ theme: id })}
                className={`h-8 px-3 rounded-[5px] inline-flex items-center gap-1.5 text-[12.5px] font-medium transition-colors whitespace-nowrap ${
                  preferences.theme === id
                    ? 'bg-white dark:bg-[#3A3F48] text-[#14181F] dark:text-[#F4F6F9] shadow-xs'
                    : 'text-[#64748B] dark:text-[#8C96A5] hover:text-[#14181F] dark:hover:text-[#F4F6F9]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                {label}
              </button>
            ))}
          </div>
        </div>

      {/* Package manager default */}
        <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-[15px] font-semibold text-[#14181F] dark:text-[#F4F6F9]">
              Default package manager
            </h2>
            <p className="text-[13px] text-[#64748B] dark:text-[#8C96A5] mt-0.5">
              Pre-selected on app detail pages and inside the Bundle &amp; Script Builder.
            </p>
          </div>
          <select
            aria-label="Default package manager"
            value={preferences.packageManager}
            onChange={(e) =>
              onUpdatePreferences({ packageManager: e.target.value as PackageManager })
            }
            className="h-9 px-3 rounded-md text-[13px] bg-white dark:bg-[#23262B] text-[#14181F] dark:text-[#F4F6F9] border border-[#D4DAE2] dark:border-white/[0.12] self-start sm:self-center shrink-0"
          >
            <option value="winget">Winget (Recommended)</option>
            <option value="scoop">Scoop</option>
            <option value="choco">Chocolatey</option>
          </select>
        </div>

        {/* Default scope */}
        <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-[15px] font-semibold text-[#14181F] dark:text-[#F4F6F9]">
              Default install scope
            </h2>
            <p className="text-[13px] text-[#64748B] dark:text-[#8C96A5] mt-0.5">
              Install per current user or globally for all Windows accounts.
            </p>
          </div>
          <select
            aria-label="Default install scope"
            value={preferences.installScope}
            onChange={(e) =>
              onUpdatePreferences({ installScope: e.target.value as InstallScope })
            }
            className="h-9 px-3 rounded-md text-[13px] bg-white dark:bg-[#23262B] text-[#14181F] dark:text-[#F4F6F9] border border-[#D4DAE2] dark:border-white/[0.12] self-start sm:self-center shrink-0"
          >
            <option value="user">Current user</option>
            <option value="machine">All users (Machine)</option>
          </select>
        </div>

        {/* Silent install toggle */}
        <div className="p-5 flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-[15px] font-semibold text-[#14181F] dark:text-[#F4F6F9]">
              Silent installations
            </h2>
            <p className="text-[13px] text-[#64748B] dark:text-[#8C96A5] mt-0.5">
              Include <code className="font-mono text-[12px]">--silent</code> in generated install commands.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={preferences.silentInstall}
            aria-label="Toggle silent installations"
            onClick={() => onUpdatePreferences({ silentInstall: !preferences.silentInstall })}
            className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 ${
              preferences.silentInstall
                ? 'bg-[#0067C0] dark:bg-[#4CC2FF]'
                : 'bg-[#CBD5E1] dark:bg-white/[0.18]'
            }`}
          >
            <span
              className={`block w-5 h-5 rounded-full bg-white dark:bg-[#0F131A] shadow-xs transition-transform ${
                preferences.silentInstall ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        {/* Auto-accept agreements toggle */}
        <div className="p-5 flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-[15px] font-semibold text-[#14181F] dark:text-[#F4F6F9]">
              Auto-accept package agreements
            </h2>
            <p className="text-[13px] text-[#64748B] dark:text-[#8C96A5] mt-0.5">
              Pass non-interactive agreement flags so batch scripts finish unattended.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={preferences.acceptAgreements}
            aria-label="Toggle auto-accept package agreements"
            onClick={() =>
              onUpdatePreferences({ acceptAgreements: !preferences.acceptAgreements })
            }
            className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 ${
              preferences.acceptAgreements
                ? 'bg-[#0067C0] dark:bg-[#4CC2FF]'
                : 'bg-[#CBD5E1] dark:bg-white/[0.18]'
            }`}
          >
            <span
              className={`block w-5 h-5 rounded-full bg-white dark:bg-[#0F131A] shadow-xs transition-transform ${
                preferences.acceptAgreements ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        {/* Automatic Windows installer launch */}
        <div className="p-5 flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-[15px] font-semibold text-[#14181F] dark:text-[#F4F6F9]">
              Auto-start installer after download
            </h2>
            <p className="text-[13px] text-[#64748B] dark:text-[#8C96A5] mt-0.5">
              In the Windows desktop app, automatically open downloaded EXE/MSI/MSIX installers. Windows may still ask for confirmation or administrator approval.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={preferences.autoInstallAfterDownload}
            aria-label="Toggle automatic installer launch"
            onClick={() => onUpdatePreferences({ autoInstallAfterDownload: !preferences.autoInstallAfterDownload })}
            className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 ${
              preferences.autoInstallAfterDownload
                ? 'bg-[#0067C0] dark:bg-[#4CC2FF]'
                : 'bg-[#CBD5E1] dark:bg-white/[0.18]'
            }`}
          >
            <span
              className={`block w-5 h-5 rounded-full bg-white dark:bg-[#0F131A] shadow-xs transition-transform ${
                preferences.autoInstallAfterDownload ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        {/* Auto-check updates toggle */}
        <div className="p-5 flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-[15px] font-semibold text-[#14181F] dark:text-[#F4F6F9]">
              Auto-check repository updates
            </h2>
            <p className="text-[13px] text-[#64748B] dark:text-[#8C96A5] mt-0.5">
              Check installed apps against public GitHub and GitLab releases when N-Droid opens, when it returns to the foreground, and when you open an app. Background checks are cached for six hours.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={preferences.autoCheckUpdates}
            aria-label="Toggle automatic update checks"
            onClick={() =>
              onUpdatePreferences({ autoCheckUpdates: !preferences.autoCheckUpdates })
            }
            className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 ${
              preferences.autoCheckUpdates
                ? 'bg-[#0067C0] dark:bg-[#4CC2FF]'
                : 'bg-[#CBD5E1] dark:bg-white/[0.18]'
            }`}
          >
            <span
              className={`block w-5 h-5 rounded-full bg-white dark:bg-[#0F131A] shadow-xs transition-transform ${
                preferences.autoCheckUpdates ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>
      </section>

      {/* Local Storage / Reset */}
      <section className="rounded-xl bg-white dark:bg-[#2B2F36] border border-[#E2E6EC] dark:border-white/[0.08] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-[15px] font-semibold text-[#14181F] dark:text-[#F4F6F9]">
            Local library storage
          </h2>
          <p className="text-[13px] text-[#64748B] dark:text-[#8C96A5] mt-0.5 font-mono tabular-nums">
            {installedCount} installed · {customCount} custom entries stored in browser
          </p>
        </div>

        {confirmReset ? (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setConfirmReset(false)}
              className="h-9 px-3 rounded-md text-[13px] font-medium text-[#4A5568] dark:text-[#B8C0CC] hover:bg-black/[0.05] dark:hover:bg-white/[0.08]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                onResetAllData();
                setConfirmReset(false);
                onNotify('Local N-Droid data reset to defaults', 'info');
              }}
              className="h-9 px-3.5 rounded-md text-[13px] font-semibold bg-[#C42B1C] hover:bg-[#A62316] text-white"
            >
              Confirm reset
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="h-9 px-3.5 rounded-md inline-flex items-center gap-1.5 text-[13px] font-medium text-[#C42B1C] dark:text-[#FF99A4] border border-[#C42B1C]/25 hover:bg-[#C42B1C]/[0.08] transition-colors whitespace-nowrap shrink-0 self-start sm:self-center"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            Reset local data
          </button>
        )}
      </section>

      {/* About / developer credit */}
      <section className="rounded-xl bg-white dark:bg-[#2B2F36] border border-[#E2E6EC] dark:border-white/[0.08] p-5">
        <h2 className="font-display text-[15px] font-semibold text-[#14181F] dark:text-[#F4F6F9]">
          About N-Droid
        </h2>
        <p className="text-[13px] text-[#64748B] dark:text-[#8C96A5] mt-1">
          Developer: <span className="font-semibold text-[#14181F] dark:text-[#F4F6F9]">NTech</span>
        </p>
      </section>
    </div>
  );
}
