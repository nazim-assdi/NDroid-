import { useEffect, useState } from 'react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Code2,
  FileText,
  Film,
  Layers,
  Palette,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import { APP_CATEGORIES, HERO_SLIDES, PRESET_BUNDLES } from '../data/apps';
import type { AppCategory, DownloadItem, PresetBundle, StoreApp } from '../types/store';
import { AppCard } from './AppCard';
import { AppGlyph } from './AppGlyph';

interface HomeViewProps {
  apps: StoreApp[];
  installedIds: string[];
  queueIds: string[];
  downloads: DownloadItem[];
  onOpenApp: (appId: string) => void;
  onOpenCategory: (category: AppCategory | 'All') => void;
  onExploreOnline: () => void;
  onToggleQueue: (appId: string) => void;
  onInstall: (app: StoreApp) => void;
  onQueueBundle: (bundle: PresetBundle) => void;
  onOpenQueue: () => void;
}

const CATEGORY_META: Record<AppCategory, { icon: typeof Code2; blurb: string }> = {
  Development: { icon: Code2, blurb: 'Editors, Git, terminals, engines' },
  Productivity: { icon: FileText, blurb: 'Office, mail, PDF, notes' },
  'Media & Audio': { icon: Film, blurb: 'Streaming, playback, audio' },
  'Graphics & 3D': { icon: Palette, blurb: '3D suites, vectors, painting' },
  Utilities: { icon: Wrench, blurb: 'Archives, boot tools, capture' },
  'Privacy & Network': { icon: ShieldCheck, blurb: 'Vaults, LAN share, browsers' },
};

export function HomeView({
  apps,
  installedIds,
  queueIds,
  downloads,
  onOpenApp,
  onOpenCategory,
  onExploreOnline,
  onToggleQueue,
  onInstall,
  onQueueBundle,
  onOpenQueue,
}: HomeViewProps) {
  const [slideIndex, setSlideIndex] = useState(0);
  const [imgErrorIds, setImgErrorIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const timer = window.setInterval(() => {
      setSlideIndex((prev) => (prev + 1) % HERO_SLIDES.length);
    }, 8000);
    return () => window.clearInterval(timer);
  }, []);

  const activeSlide = HERO_SLIDES[slideIndex];
  const featuredApps = apps.filter((a) => a.featured).slice(0, 8);
  const recentlyUpdated = [...apps]
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, 6);

  const handlePrimarySlideAction = () => {
    if (activeSlide.bundleId) {
      const bundle = PRESET_BUNDLES.find((b) => b.id === activeSlide.bundleId);
      if (bundle) {
        if (activeSlide.id === 'slide-ndroid') {
          onOpenCategory('All');
        } else {
          onQueueBundle(bundle);
          onOpenQueue();
        }
        return;
      }
    }
    onOpenCategory('All');
  };

  const handleSecondarySlideAction = () => {
    if (activeSlide.appId) {
      onOpenApp(activeSlide.appId);
    } else {
      onOpenQueue();
    }
  };

  return (
    <div className="fluent-enter space-y-8 pb-12">
      {/* Hero Spotlight Carousel (authentic Microsoft Store hero frame) */}
      <section aria-label="Featured open-source collections" className="relative">
        <div className="relative rounded-xl overflow-hidden min-h-[280px] sm:min-h-[296px] bg-[#181C22] border border-[#DCE1E8] dark:border-white/[0.08] flex items-end">
          {!imgErrorIds[activeSlide.id] ? (
            <img
              key={activeSlide.imageSrc}
              src={activeSlide.imageSrc}
              alt={activeSlide.imageAlt}
              referrerPolicy="no-referrer"
              onError={() =>
                setImgErrorIds((prev) => ({ ...prev, [activeSlide.id]: true }))
              }
              className="absolute inset-0 w-full h-full object-cover object-center transition-opacity duration-300"
            />
          ) : (
            <div
              className="absolute inset-0 flex items-center justify-end pr-12"
              style={{
                background:
                  'linear-gradient(120deg, #12161E 0%, #1B2938 60%, #0F4B7A 100%)',
              }}
              aria-hidden="true"
            >
              <Layers className="w-40 h-40 text-white/10" />
            </div>
          )}

          {/* Measured left-to-right scrim ensuring strong WCAG AA contrast over artwork */}
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-r from-[#0F131A]/95 via-[#0F131A]/80 to-[#0F131A]/45 sm:via-[#0F131A]/75 sm:to-[#0F131A]/15"
          />

          <div className="relative z-10 w-full p-6 sm:p-8 flex flex-col justify-between gap-5">
            <div className="max-w-xl">
              <p className="text-[12.5px] font-medium text-[#7CD4FF] mb-2">
                {activeSlide.kicker}
              </p>
              <h1 className="font-display text-[clamp(1.65rem,3.2vw,2.5rem)] font-bold tracking-[-0.02em] leading-[1.12] text-white">
                {activeSlide.title}
              </h1>
              <p className="text-[14.5px] text-slate-200/90 leading-relaxed mt-3 max-w-[54ch]">
                {activeSlide.subtitle}
              </p>

              <div className="flex flex-wrap items-center gap-3 mt-6">
                <button
                  type="button"
                  onClick={handlePrimarySlideAction}
                  className="h-10 px-5 rounded-md inline-flex items-center gap-2 text-[13.5px] font-semibold bg-[#4CC2FF] hover:bg-[#60CDFF] text-[#0A1926] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                  {activeSlide.primaryLabel}
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={handleSecondarySlideAction}
                  className="h-10 px-4 rounded-md inline-flex items-center gap-2 text-[13.5px] font-medium text-white bg-white/[0.12] hover:bg-white/[0.2] border border-white/[0.18] backdrop-blur-sm transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                  {activeSlide.secondaryLabel}
                </button>
              </div>
            </div>

            {/* Carousel navigation row */}
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2" role="tablist" aria-label="Featured slides">
                {HERO_SLIDES.map((slide, idx) => (
                  <button
                    key={slide.id}
                    type="button"
                    role="tab"
                    aria-selected={idx === slideIndex}
                    aria-label={`Show slide ${idx + 1}: ${slide.kicker}`}
                    onClick={() => setSlideIndex(idx)}
                    className={`h-1.5 rounded-full transition-all duration-200 focus-visible:outline-2 focus-visible:outline-white ${
                      idx === slideIndex
                        ? 'w-7 bg-[#60CDFF]'
                        : 'w-2 bg-white/40 hover:bg-white/70'
                    }`}
                  />
                ))}
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setSlideIndex((prev) => (prev - 1 + HERO_SLIDES.length) % HERO_SLIDES.length)
                  }
                  aria-label="Previous featured slide"
                  className="w-8 h-8 rounded-md flex items-center justify-center text-white/90 bg-white/[0.12] hover:bg-white/[0.22] transition-colors focus-visible:outline-2 focus-visible:outline-white"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setSlideIndex((prev) => (prev + 1) % HERO_SLIDES.length)}
                  aria-label="Next featured slide"
                  className="w-8 h-8 rounded-md flex items-center justify-center text-white/90 bg-white/[0.12] hover:bg-white/[0.22] transition-colors focus-visible:outline-2 focus-visible:outline-white"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Browse by Category */}
      <section aria-labelledby="categories-heading">
        <div className="flex items-baseline justify-between gap-4 mb-4">
          <h2
            id="categories-heading"
            className="font-display text-[19px] font-semibold tracking-tight text-[#14181F] dark:text-[#F4F6F9]"
          >
            Browse by category
          </h2>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={onExploreOnline}
              className="hidden sm:inline text-[13px] font-medium text-[#4A5568] dark:text-[#B8C0CC] hover:text-[#0067C0] dark:hover:text-[#60CDFF] whitespace-nowrap shrink-0"
            >
              Explore online
            </button>
            <button
              type="button"
              onClick={() => onOpenCategory('All')}
              className="text-[13px] font-medium text-[#0067C0] dark:text-[#60CDFF] hover:underline whitespace-nowrap shrink-0"
            >
              See all {apps.length} apps
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {APP_CATEGORIES.map((category) => {
            const meta = CATEGORY_META[category];
            const Icon = meta.icon;
            const count = apps.filter((a) => a.category === category).length;
            return (
              <button
                key={category}
                type="button"
                onClick={() => onOpenCategory(category)}
                className="flex flex-col items-start px-3.5 py-3 rounded-lg text-left bg-white dark:bg-[#2B2F36] border border-[#E2E6EC] dark:border-white/[0.08] hover:bg-[#F7F9FC] dark:hover:bg-[#323740] hover:border-[#CFD6DF] dark:hover:border-white/[0.14] fluent-panel focus-visible:outline-2 focus-visible:outline-[#0067C0]"
              >
                <Icon
                  className="w-[18px] h-[18px] text-[#0067C0] dark:text-[#60CDFF] mb-2"
                  aria-hidden="true"
                />
                <span className="font-display text-[13.5px] font-semibold text-[#14181F] dark:text-[#F4F6F9] leading-tight">
                  {category}
                </span>
                <span className="text-[11.5px] text-[#64748B] dark:text-[#8C96A5] mt-1 font-mono tabular-nums">
                  {count} {count === 1 ? 'app' : 'apps'}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Essential Open-Source Picks */}
      <section aria-labelledby="featured-heading">
        <div className="flex items-baseline justify-between gap-4 mb-4">
          <h2
            id="featured-heading"
            className="font-display text-[19px] font-semibold tracking-tight text-[#14181F] dark:text-[#F4F6F9]"
          >
            Essential open-source picks
          </h2>
          <button
            type="button"
            onClick={() => onOpenCategory('All')}
            className="text-[13px] font-medium text-[#0067C0] dark:text-[#60CDFF] hover:underline whitespace-nowrap shrink-0"
          >
            View full catalog
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 items-stretch">
          {featuredApps.map((app) => (
            <AppCard
              key={app.id}
              app={app}
              installed={installedIds.includes(app.id)}
              queued={queueIds.includes(app.id)}
              activeDownload={downloads.find(
                (d) =>
                  d.appId === app.id &&
                  (d.status === 'resolving' ||
                    d.status === 'downloading' ||
                    d.status === 'paused' ||
                    d.status === 'installing')
              )}
              onOpen={onOpenApp}
              onToggleQueue={onToggleQueue}
              onInstall={onInstall}
            />
          ))}
        </div>
      </section>

      {/* Starter Bundles + Recently Updated split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section aria-labelledby="bundles-heading" className="lg:col-span-7">
          <div className="flex items-baseline justify-between gap-4 mb-4">
            <h2
              id="bundles-heading"
              className="font-display text-[19px] font-semibold tracking-tight text-[#14181F] dark:text-[#F4F6F9]"
            >
              Starter setup bundles
            </h2>
            <button
              type="button"
              onClick={onOpenQueue}
              className="text-[13px] font-medium text-[#0067C0] dark:text-[#60CDFF] hover:underline whitespace-nowrap shrink-0"
            >
              Open script builder
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {PRESET_BUNDLES.map((bundle) => {
              const bundleApps = bundle.appIds
                .map((id) => apps.find((a) => a.id === id))
                .filter((a): a is StoreApp => Boolean(a));

              return (
                <div
                  key={bundle.id}
                  className="flex flex-col p-4 rounded-lg bg-white dark:bg-[#2B2F36] border border-[#E2E6EC] dark:border-white/[0.08]"
                >
                  <div className="flex items-center gap-1.5 mb-3">
                    {bundleApps.slice(0, 5).map((app) => (
                      <AppGlyph
                        key={app.id}
                        appId={app.id}
                        name={app.name}
                        accentColor={app.accentColor}
                        size="sm"
                      />
                    ))}
                  </div>
                  <h3 className="font-display text-[15px] font-semibold text-[#14181F] dark:text-[#F4F6F9]">
                    {bundle.name}
                  </h3>
                  <p className="text-[12px] text-[#64748B] dark:text-[#8C96A5] mt-0.5">
                    {bundle.tagline}
                  </p>
                  <p className="text-[13px] text-[#4A5568] dark:text-[#B8C0CC] mt-2 leading-relaxed flex-1">
                    {bundle.description}
                  </p>
                  <button
                    type="button"
                    onClick={() => onQueueBundle(bundle)}
                    className="mt-4 h-8 px-3 self-start rounded-md text-[12.5px] font-medium bg-[#EEF1F5] dark:bg-white/[0.08] text-[#14181F] dark:text-[#F4F6F9] hover:bg-[#0067C0] hover:text-white dark:hover:bg-[#4CC2FF] dark:hover:text-[#0A1926] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#0067C0]"
                  >
                    Add bundle to queue
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        <section aria-labelledby="recent-heading" className="lg:col-span-5">
          <div className="flex items-baseline justify-between gap-4 mb-4">
            <h2
              id="recent-heading"
              className="font-display text-[19px] font-semibold tracking-tight text-[#14181F] dark:text-[#F4F6F9]"
            >
              Recently updated
            </h2>
          </div>

          <div className="rounded-lg bg-white dark:bg-[#2B2F36] border border-[#E2E6EC] dark:border-white/[0.08] divide-y divide-[#ECEFF4] dark:divide-white/[0.06] overflow-hidden">
            {recentlyUpdated.map((app) => (
              <button
                key={app.id}
                type="button"
                onClick={() => onOpenApp(app.id)}
                className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-[#F7F9FC] dark:hover:bg-[#323740] transition-colors focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#0067C0]"
              >
                <AppGlyph appId={app.id} name={app.name} accentColor={app.accentColor} size="sm" />
                <div className="flex-1 min-w-0">
                  <div className="font-display text-[14px] font-semibold text-[#14181F] dark:text-[#F4F6F9] truncate">
                    {app.name}
                  </div>
                  <div className="text-[12px] text-[#64748B] dark:text-[#8C96A5] truncate">
                    {app.category} · {app.license}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-mono text-[12px] tabular-nums text-[#14181F] dark:text-[#F4F6F9]">
                    v{app.version}
                  </div>
                  <div className="font-mono text-[11px] tabular-nums text-[#64748B] dark:text-[#8C96A5]">
                    {app.updatedAt}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
