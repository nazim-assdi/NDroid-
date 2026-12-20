import { ArrowLeft, ArrowRight, Layers, Menu, Search, Terminal, X } from 'lucide-react';
import type { RefObject } from 'react';

interface TopBarProps {
  searchQuery: string;
  searchInputRef: RefObject<HTMLInputElement | null>;
  canGoBack: boolean;
  canGoForward: boolean;
  queueCount: number;
  onSearchChange: (q: string) => void;
  onClearSearch: () => void;
  onGoBack: () => void;
  onGoForward: () => void;
  onOpenMobileMenu: () => void;
  onOpenQueue: () => void;
  onGoHome: () => void;
}

export function TopBar({
  searchQuery,
  searchInputRef,
  canGoBack,
  canGoForward,
  queueCount,
  onSearchChange,
  onClearSearch,
  onGoBack,
  onGoForward,
  onOpenMobileMenu,
  onOpenQueue,
  onGoHome,
}: TopBarProps) {
  return (
    <header className="h-[54px] shrink-0 flex items-center justify-between gap-4 px-3 sm:px-5 border-b border-[#E2E6EC]/90 dark:border-white/[0.07]">
      {/* Left zone: history navigation + mobile menu/brand */}
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="md:hidden w-9 h-9 rounded-md flex items-center justify-center text-[#4A5568] dark:text-[#B8C0CC] hover:bg-black/[0.05] dark:hover:bg-white/[0.07] focus-visible:outline-2 focus-visible:outline-[#0067C0]"
        >
          <Menu className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={onGoHome}
          aria-label="Go to N-Droid home"
          className="md:hidden flex items-center gap-2 pr-0.5 text-[#14181F] dark:text-[#F4F6F9] shrink-0"
        >
          <span className="w-7 h-7 rounded-[7px] bg-[#0067C0] dark:bg-[#4CC2FF] flex items-center justify-center shrink-0">
            <Layers className="w-4 h-4 text-white dark:text-[#0A1926]" aria-hidden="true" />
          </span>
          <span className="hidden sm:inline font-display text-[15px] font-bold tracking-tight whitespace-nowrap shrink-0">
            N-Droid
          </span>
        </button>

        <div className="hidden md:flex items-center gap-0.5">
          <button
            type="button"
            onClick={onGoBack}
            disabled={!canGoBack}
            aria-label="Navigate back"
            className="w-8 h-8 rounded-md flex items-center justify-center text-[#4A5568] dark:text-[#B8C0CC] hover:bg-black/[0.05] dark:hover:bg-white/[0.07] disabled:opacity-35 disabled:pointer-events-none transition-colors focus-visible:outline-2 focus-visible:outline-[#0067C0]"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onGoForward}
            disabled={!canGoForward}
            aria-label="Navigate forward"
            className="w-8 h-8 rounded-md flex items-center justify-center text-[#4A5568] dark:text-[#B8C0CC] hover:bg-black/[0.05] dark:hover:bg-white/[0.07] disabled:opacity-35 disabled:pointer-events-none transition-colors focus-visible:outline-2 focus-visible:outline-[#0067C0]"
          >
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Center zone: Native Fluent search bar */}
      <div className="flex-1 max-w-[460px] min-w-0">
        <div className="relative flex items-center">
          <Search
            className="w-4 h-4 text-[#64748B] dark:text-[#8C96A5] absolute left-3 pointer-events-none"
            aria-hidden="true"
          />
          <input
            ref={searchInputRef}
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search apps, publishers, Winget IDs"
            aria-label="Search open-source apps"
            className="w-full h-9 pl-9 pr-9 sm:pr-16 rounded-md text-[13px] bg-white dark:bg-[#2B2F36] text-[#14181F] dark:text-[#F4F6F9] placeholder:text-[#64748B] dark:placeholder:text-[#8C96A5] border border-[#D4DAE2] dark:border-white/[0.1] border-b-[#9AA5B4] dark:border-b-white/[0.22] focus:outline-none focus:border-[#0067C0] dark:focus:border-[#60CDFF] focus:border-b-2 transition-colors [&::-webkit-search-cancel-button]:hidden"
          />
          {searchQuery ? (
            <button
              type="button"
              onClick={onClearSearch}
              aria-label="Clear search"
              className="absolute right-2 w-6 h-6 rounded flex items-center justify-center text-[#64748B] dark:text-[#8C96A5] hover:bg-black/[0.06] dark:hover:bg-white/[0.08]"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          ) : (
            <kbd
              aria-hidden="true"
              className="hidden sm:inline-block absolute right-2.5 text-[11px] font-mono text-[#64748B] dark:text-[#8C96A5] pointer-events-none select-none"
            >
              Ctrl+K
            </kbd>
          )}
        </div>
      </div>

      {/* Right zone: single primary queue/script action */}
      <div className="flex items-center shrink-0">
        <button
          type="button"
          onClick={onOpenQueue}
          aria-label={`Open install queue with ${queueCount} apps`}
          className="h-9 px-3.5 rounded-md inline-flex items-center gap-2 text-[13px] font-medium bg-[#0067C0] hover:bg-[#005A9E] active:bg-[#004E8C] text-white dark:bg-[#4CC2FF] dark:hover:bg-[#60CDFF] dark:text-[#0A1926] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0067C0]"
        >
          <Terminal className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span className="hidden sm:inline">Script Queue</span>
          <span className="font-mono text-[12px] tabular-nums opacity-90">
            {queueCount}
          </span>
        </button>
      </div>
    </header>
  );
}
