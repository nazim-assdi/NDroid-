import {
  Bookmark,
  Download,
  Globe,
  Grid2x2,
  Home,
  Menu,
  Moon,
  Settings,
  Sun,
  Terminal,
  X,
} from 'lucide-react';
import type { AppCategory, RouteEntry, RouteName, ThemeMode } from '../types/store';

interface SidebarNavProps {
  currentRoute: RouteEntry;
  collapsed: boolean;
  mobileOpen: boolean;
  queueCount: number;
  installedCount: number;
  updateCount: number;
  activeDownloadsCount: number;
  theme: ThemeMode;
  onToggleCollapse: () => void;
  onCloseMobile: () => void;
  onNavigate: (entry: RouteEntry) => void;
  onToggleTheme: () => void;
}

const MAIN_ITEMS: Array<{
  name: RouteName;
  label: string;
  icon: typeof Home;
}> = [
  { name: 'home', label: 'Home', icon: Home },
  { name: 'catalog', label: 'Apps', icon: Grid2x2 },
  { name: 'explore', label: 'Explore Online', icon: Globe },
  { name: 'downloads', label: 'Downloads', icon: Download },
  { name: 'queue', label: 'Bundles', icon: Terminal },
  { name: 'library', label: 'Library', icon: Bookmark },
];

const QUICK_CATEGORIES: AppCategory[] = [
  'Development',
  'Productivity',
  'Media & Audio',
  'Graphics & 3D',
  'Utilities',
  'Privacy & Network',
];

export function SidebarNav({
  currentRoute,
  collapsed,
  mobileOpen,
  queueCount,
  installedCount,
  updateCount,
  activeDownloadsCount,
  theme,
  onToggleCollapse,
  onCloseMobile,
  onNavigate,
  onToggleTheme,
}: SidebarNavProps) {
  const isRouteActive = (name: RouteName) => {
    if (name === 'catalog') {
      return currentRoute.name === 'catalog' || currentRoute.name === 'detail';
    }
    return currentRoute.name === name;
  };

  const handleSelect = (entry: RouteEntry) => {
    onNavigate(entry);
    onCloseMobile();
  };

  const navContent = (isDrawer: boolean) => {
    const narrow = collapsed && !isDrawer;
    return (
      <div className="flex flex-col h-full py-3 px-2.5 select-none">
        {/* Collapse / Close control */}
        <div className={`flex items-center mb-3 ${narrow ? 'justify-center' : 'justify-between px-1'}`}>
          {!narrow && (
            <div className="flex items-center gap-2.5 min-w-0">
              <img src="/ndroid-icon.png" alt="" draggable={false} className="w-8 h-8 shrink-0 object-contain drop-shadow-sm" />
              {!narrow && (
                <span className="font-display text-[15px] font-bold tracking-tight text-[#14181F] dark:text-[#F4F6F9] whitespace-nowrap truncate">
                  N-Droid
                </span>
              )}
            </div>
          )}
          {isDrawer ? (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation menu"
              className="w-9 h-9 rounded-md flex items-center justify-center text-[#4A5568] dark:text-[#B8C0CC] hover:bg-black/[0.05] dark:hover:bg-white/[0.07] focus-visible:outline-2 focus-visible:outline-[#0067C0]"
            >
              <X className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label={narrow ? 'Expand navigation rail' : 'Collapse navigation rail'}
              className="w-9 h-9 rounded-md flex items-center justify-center text-[#4A5568] dark:text-[#B8C0CC] hover:bg-black/[0.05] dark:hover:bg-white/[0.07] transition-colors focus-visible:outline-2 focus-visible:outline-[#0067C0]"
            >
              <Menu className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Primary navigation */}
        <nav aria-label="Primary navigation" className="flex flex-col gap-1">
          {MAIN_ITEMS.map(({ name, label, icon: Icon }) => {
            const active = isRouteActive(name);
            const count =
              name === 'downloads' && activeDownloadsCount > 0
                ? activeDownloadsCount
                : name === 'queue' && queueCount > 0
                  ? queueCount
                  : name === 'library' && updateCount > 0
                    ? updateCount
                    : name === 'library' && installedCount > 0
                      ? installedCount
                      : null;

            return (
              <button
                key={name}
                type="button"
                onClick={() =>
                  handleSelect(
                    name === 'catalog' ? { name: 'catalog', category: 'All' } : { name }
                  )
                }
                aria-current={active ? 'page' : undefined}
                aria-label={narrow ? label : undefined}
                title={narrow ? label : undefined}
                className={`relative group flex items-center rounded-md h-10 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-[#0067C0] ${
                  narrow ? 'justify-center px-0' : 'gap-3 px-3'
                } ${
                  active
                    ? 'bg-black/[0.055] dark:bg-white/[0.08] text-[#14181F] dark:text-[#F4F6F9] font-semibold'
                    : 'text-[#4A5568] dark:text-[#B8C0CC] hover:bg-black/[0.035] dark:hover:bg-white/[0.05] hover:text-[#14181F] dark:hover:text-[#F4F6F9]'
                }`}
              >
                {active && (
                  <span
                    aria-hidden="true"
                    className="w-[3px] h-[18px] rounded-full bg-[#0067C0] dark:bg-[#60CDFF] absolute left-0 top-1/2 -translate-y-1/2"
                  />
                )}
                <Icon
                  className={`w-[18px] h-[18px] shrink-0 ${
                    active ? 'text-[#0067C0] dark:text-[#60CDFF]' : ''
                  }`}
                  aria-hidden="true"
                />
                {!narrow && (
                  <>
                    <span className="text-[13.5px] whitespace-nowrap truncate flex-1 text-left">
                      {label}
                    </span>
                    {count !== null && (
                      <span className="text-[11px] font-mono tabular-nums text-[#64748B] dark:text-[#8C96A5]">
                        {count}
                      </span>
                    )}
                  </>
                )}
              </button>
            );
          })}
        </nav>

        {/* Categories section */}
        {!narrow && (
          <div className="mt-6 flex-1 min-h-0 overflow-y-auto no-scrollbar">
            <div className="px-3 mb-2 text-[11px] font-semibold text-[#64748B] dark:text-[#8C96A5]">
              Categories
            </div>
            <div className="flex flex-col gap-0.5">
              {QUICK_CATEGORIES.map((category) => {
                const active =
                  currentRoute.name === 'catalog' && currentRoute.category === category;
                return (
                  <button
                    key={category}
                    type="button"
                    onClick={() => handleSelect({ name: 'catalog', category })}
                    className={`flex items-center h-8 px-3 rounded-md text-[13px] transition-colors whitespace-nowrap truncate text-left focus-visible:outline-2 focus-visible:outline-[#0067C0] ${
                      active
                        ? 'bg-black/[0.045] dark:bg-white/[0.07] text-[#0067C0] dark:text-[#60CDFF] font-semibold'
                        : 'text-[#4A5568] dark:text-[#B8C0CC] hover:bg-black/[0.035] dark:hover:bg-white/[0.05] hover:text-[#14181F] dark:hover:text-[#F4F6F9]'
                    }`}
                  >
                    {category}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Footer controls: Theme & Settings */}
        <div className="mt-auto pt-3 border-t border-[#E2E6EC] dark:border-white/[0.07] flex flex-col gap-1">
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            className={`flex items-center h-9 rounded-md text-[#4A5568] dark:text-[#B8C0CC] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition-colors focus-visible:outline-2 focus-visible:outline-[#0067C0] ${
              narrow ? 'justify-center px-0' : 'gap-3 px-3'
            }`}
          >
            {theme === 'dark' ? (
              <Sun className="w-[17px] h-[17px] shrink-0" aria-hidden="true" />
            ) : (
              <Moon className="w-[17px] h-[17px] shrink-0" aria-hidden="true" />
            )}
            {!narrow && (
              <span className="text-[13px] whitespace-nowrap">
                {theme === 'dark' ? 'Light theme' : 'Dark theme'}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => handleSelect({ name: 'settings' })}
            aria-current={currentRoute.name === 'settings' ? 'page' : undefined}
            aria-label={narrow ? 'Settings' : undefined}
            title={narrow ? 'Settings' : undefined}
            className={`relative flex items-center h-9 rounded-md transition-colors focus-visible:outline-2 focus-visible:outline-[#0067C0] ${
              narrow ? 'justify-center px-0' : 'gap-3 px-3'
            } ${
              currentRoute.name === 'settings'
                ? 'bg-black/[0.055] dark:bg-white/[0.08] text-[#14181F] dark:text-[#F4F6F9] font-semibold'
                : 'text-[#4A5568] dark:text-[#B8C0CC] hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
            }`}
          >
            {currentRoute.name === 'settings' && (
              <span
                aria-hidden="true"
                className="w-[3px] h-4 rounded-full bg-[#0067C0] dark:bg-[#60CDFF] absolute left-0.5 top-1/2 -translate-y-1/2"
              />
            )}
            <Settings
              className={`w-[17px] h-[17px] shrink-0 ${
                currentRoute.name === 'settings' ? 'text-[#0067C0] dark:text-[#60CDFF]' : ''
              }`}
              aria-hidden="true"
            />
            {!narrow && <span className="text-[13px] whitespace-nowrap">Settings</span>}
          </button>

          <div
            className={`pt-2 text-center text-[10px] tracking-wide text-[#8490A0] dark:text-[#7F8998] ${narrow ? 'px-0' : 'px-3 text-left'}`}
            title="Developer: NTech"
            aria-label="Developer: NTech"
          >
            {narrow ? 'NTech' : <>Developer: <span className="font-semibold text-[#64748B] dark:text-[#AAB4C2]">NTech</span></>}
          </div>
        </div>
      </div>
    );
  };

  return (
    <>
      {/* Desktop persistent Fluent NavigationView rail */}
      <aside
        className={`hidden md:flex flex-col shrink-0 border-r border-[#E2E6EC]/90 dark:border-white/[0.07] transition-[width] duration-200 ${
          collapsed ? 'w-[60px]' : 'w-[228px]'
        }`}
      >
        {navContent(false)}
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-[2px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative w-[264px] max-w-[82vw] h-full bg-[#F3F5F8] dark:bg-[#1C1E22] border-r border-[#E2E6EC] dark:border-white/[0.08] shadow-xl z-10">
            {navContent(true)}
          </aside>
        </div>
      )}
    </>
  );
}
