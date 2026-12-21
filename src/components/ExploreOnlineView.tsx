import { useCallback, useEffect, useState } from 'react';
import {
  ArrowUpRight,
  BookmarkPlus,
  Download,
  ExternalLink,
  FolderPlus,
  Info,
  Link2,
  Loader2,
  RefreshCw,
  Search,
  Star,
} from 'lucide-react';
import { parseGitLabProjectPath, parseRepoFromUrl, type OnlineRepoSummary } from '../utils/releaseUtils';
import { formatCount } from '../utils/storeLogic';

interface ExploreOnlineViewProps {
  onOpenOnlineRepo: (repo: OnlineRepoSummary) => void;
  onSaveOnlineRepo: (repo: OnlineRepoSummary) => void;
  onSaveManyOnlineRepos: (repos: OnlineRepoSummary[]) => void;
  onInstallOnlineRepo: (repo: OnlineRepoSummary) => void;
  savedRepoUrls: Set<string>;
}

const QUICK_TOPICS: Array<{ label: string; query: string; scope?: 'windows' | 'all' }> = [
  { label: 'Desktop Apps', query: '', scope: 'windows' },
  { label: 'Tauri Apps', query: 'topic:tauri', scope: 'all' },
  { label: 'Electron Apps', query: 'topic:electron app', scope: 'all' },
  { label: 'WinUI Apps', query: 'topic:winui', scope: 'all' },
  { label: 'Media & Video', query: 'video player', scope: 'windows' },
  { label: 'Terminals & CLI', query: 'terminal rust', scope: 'windows' },
  { label: 'Screen Capture', query: 'screenshot recorder', scope: 'windows' },
  { label: 'File Managers', query: 'file manager', scope: 'windows' },
  { label: 'Privacy & VPN', query: 'privacy vpn', scope: 'windows' },
  { label: 'AI & Local LLM', query: 'local llm desktop', scope: 'all' },
];

type RepoSourceFilter = 'all' | 'github' | 'gitlab';
type RepoScopeFilter = 'windows' | 'all';

type DirectRepoInput =
  | { source: 'github'; owner: string; repo: string }
  | { source: 'gitlab'; path: string };

function parseDirectRepoInput(raw: string): DirectRepoInput | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) {
    const github = parseRepoFromUrl(trimmed);
    if (github) return { source: 'github', ...github };
    const gitlab = parseGitLabProjectPath(trimmed);
    if (gitlab) return { source: 'gitlab', path: gitlab };
    return null;
  }
  if (/^gitlab\.com\//i.test(trimmed)) {
    const path = trimmed.replace(/^gitlab\.com\//i, '').replace(/\.git$/i, '').replace(/^\/+|\/+$/g, '');
    const parts = path.split('/');
    if (parts.length >= 2 && parts.length <= 12 && parts.every((part) => /^[A-Za-z0-9._-]+$/.test(part) && part !== '.' && part !== '..')) {
      return { source: 'gitlab', path };
    }
    return null;
  }
  const clean = trimmed.replace(/^github\.com\//i, '').replace(/\.git$/i, '').replace(/^\/+|\/+$/g, '');
  const parts = clean.split('/');
  if (parts.length !== 2) return null;
  const [owner, repo] = parts;
  const safeSegment = /^[A-Za-z0-9._-]+$/;
  if (!safeSegment.test(owner) || !safeSegment.test(repo)) return null;
  if (owner === '.' || owner === '..' || repo === '.' || repo === '..') return null;
  return { source: 'github', owner, repo };
}

export function ExploreOnlineView({
  onOpenOnlineRepo,
  onSaveOnlineRepo,
  onSaveManyOnlineRepos,
  onInstallOnlineRepo,
  savedRepoUrls,
}: ExploreOnlineViewProps) {
  const [inputValue, setInputValue] = useState('');
  const [activeQuery, setActiveQuery] = useState('');
  const [source, setSource] = useState<RepoSourceFilter>('all');
  const [scope, setScope] = useState<RepoScopeFilter>('windows');
  const [sort, setSort] = useState<'stars' | 'updated'>('stars');
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);

  const [items, setItems] = useState<OnlineRepoSummary[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Direct owner/repo or GitHub URL import state
  const [directInput, setDirectInput] = useState('');
  const [directLoading, setDirectLoading] = useState(false);
  const [directError, setDirectError] = useState<string | null>(null);

  const fetchRepos = useCallback(
    async (
      q: string,
      sortBy: 'stars' | 'updated',
      sourceBy: RepoSourceFilter,
      scopeBy: RepoScopeFilter,
      pageNum: number,
      append: boolean,
      skipClientCache = false
    ) => {
      const sessionKey = `ndroid_online_v1:${sourceBy}:${scopeBy}:${sortBy}:${pageNum}:${q.toLowerCase()}`;
      if (!append && !skipClientCache) {
        try {
          const cachedRaw = sessionStorage.getItem(sessionKey);
          if (cachedRaw) {
            const parsed = JSON.parse(cachedRaw) as {
              expiresAt: number;
              items: OnlineRepoSummary[];
              totalCount: number;
              hasMore: boolean;
              notice?: string | null;
            };
            if (Date.now() < parsed.expiresAt && Array.isArray(parsed.items)) {
              setItems(parsed.items);
              setTotalCount(parsed.totalCount);
              setHasMore(parsed.hasMore);
              setPage(pageNum);
              setNotice(parsed.notice ?? null);
              setError(null);
              setLoading(false);
              return;
            }
          }
        } catch {
          // Ignore storage read failures
        }
      }

      if (append) setLoadingMore(true);
      else setLoading(true);
      setError(null);
      if (!append) setNotice(null);
      try {
        const url =
          `/api/github/search?q=${encodeURIComponent(q)}` +
          `&sort=${sortBy}&source=${sourceBy}&scope=${scopeBy}&page=${pageNum}`;
        const resp = await fetch(url);
        const data = (await resp.json()) as {
          items?: OnlineRepoSummary[];
          totalCount?: number;
          hasMore?: boolean;
          page?: number;
          notice?: string;
          fallback?: boolean;
          stale?: boolean;
          error?: string;
        };
        if (!resp.ok) {
          throw new Error(data.error || `Request failed (${resp.status})`);
        }
        const nextItems = Array.isArray(data.items) ? data.items : [];
        const nextTotal = Number(data.totalCount ?? nextItems.length);
        const nextHasMore = Boolean(data.hasMore);
        const nextNotice = typeof data.notice === 'string' && data.notice.trim() ? data.notice : null;

        setItems((prev) => {
          if (!append) return nextItems;
          const seen = new Set(prev.map((r) => String(r.id)));
          const unique = nextItems.filter((r) => !seen.has(String(r.id)));
          return [...prev, ...unique];
        });
        setTotalCount(nextTotal);
        setHasMore(nextHasMore);
        setPage(pageNum);
        setNotice(nextNotice);

        if (!append && !data.fallback && !data.stale && nextItems.length > 0) {
          try {
            sessionStorage.setItem(
              sessionKey,
              JSON.stringify({
                expiresAt: Date.now() + 10 * 60 * 1000,
                items: nextItems,
                totalCount: nextTotal,
                hasMore: nextHasMore,
                notice: null,
              })
            );
          } catch {
            // Ignore quota issues
          }
        }
      } catch (err) {
        if (!append) {
          setError(err instanceof Error ? err.message : 'Unable to reach online repository search.');
          setItems([]);
          setHasMore(false);
        }
      } finally {
        if (append) setLoadingMore(false);
        else setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    void fetchRepos(activeQuery, sort, source, scope, 1, false);
  }, [activeQuery, sort, source, scope, fetchRepos]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setActiveQuery(inputValue.trim());
  };

  const handleDirectLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseDirectRepoInput(directInput);
    if (!parsed) {
      setDirectError('Enter owner/repo, a GitHub URL, or a GitLab URL with its full group/project path.')
      return;
    }
    setDirectLoading(true);
    setDirectError(null);
    try {
      const lookupUrl = parsed.source === 'gitlab'
        ? `/api/gitlab/project?path=${encodeURIComponent(parsed.path)}`
        : `/api/github/repo/${encodeURIComponent(parsed.owner)}/${encodeURIComponent(parsed.repo)}`;
      const resp = await fetch(lookupUrl);
      const data = (await resp.json()) as { repo?: OnlineRepoSummary; error?: string };
      if (!resp.ok || !data.repo) {
        const displayName = parsed.source === 'gitlab' ? parsed.path : `${parsed.owner}/${parsed.repo}`;
        throw new Error(data.error || `Repository "${displayName}" not found.`);
      }
      setDirectInput('');
      onOpenOnlineRepo(data.repo);
    } catch (err) {
      setDirectError(err instanceof Error ? err.message : 'Could not load that GitHub repository.');
    } finally {
      setDirectLoading(false);
    }
  };

  const unsavedItems = items.filter((r) => !savedRepoUrls.has(r.htmlUrl.toLowerCase()));

  return (
    <div className="fluent-enter space-y-5 pb-12">
      <div>
        <h1 className="font-display text-[26px] font-bold tracking-tight text-[#14181F] dark:text-[#F4F6F9]">
          Explore Public Repositories
        </h1>
        <p className="text-[13.5px] text-[#64748B] dark:text-[#8C96A5] mt-1">
          Discover and install public apps from GitHub &amp; GitLab, load pages across thousands of repos, or add any repository directly by URL or <span className="font-mono text-[12.5px]">owner/repo</span>.
        </p>
      </div>

      {/* Open any public GitHub or GitLab repository */}
      <form
        onSubmit={(e) => void handleDirectLookup(e)}
        className="rounded-xl bg-white dark:bg-[#2B2F36] border border-[#E2E6EC] dark:border-white/[0.08] p-4 space-y-2"
      >
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Link2
              className="w-4 h-4 text-[#64748B] dark:text-[#8C96A5] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={directInput}
              onChange={(e) => {
                setDirectInput(e.target.value);
                if (directError) setDirectError(null);
              }}
              placeholder="GitHub owner/repo or GitHub / GitLab repository URL"
              aria-label="Open any public GitHub or GitLab repository by URL or owner/repo"
              className="w-full h-9 pl-9 pr-3 rounded-md text-[13px] font-mono bg-[#F7F9FC] dark:bg-[#23262B] text-[#14181F] dark:text-[#F4F6F9] placeholder:font-sans placeholder:text-[#64748B] dark:placeholder:text-[#8C96A5] border border-[#D4DAE2] dark:border-white/[0.1] focus:outline-none focus:border-[#0067C0] dark:focus:border-[#60CDFF]"
            />
          </div>
          <button
            type="submit"
            disabled={directLoading}
            className="h-9 px-4 rounded-md inline-flex items-center justify-center gap-1.5 text-[13px] font-semibold bg-[#0067C0] hover:bg-[#005A9E] text-white dark:bg-[#4CC2FF] dark:hover:bg-[#60CDFF] dark:text-[#0A1926] whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            {directLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
            Open / Add Repo
          </button>
        </div>
        {directError && (
          <p className="text-[12.5px] text-[#C42B1C] dark:text-[#FF99A4]">{directError}</p>
        )}
      </form>

      {/* Live Search Toolbar */}
      <form onSubmit={handleSubmit} className="flex flex-col lg:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search
            className="w-4 h-4 text-[#64748B] dark:text-[#8C96A5] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            placeholder="Search public apps across GitHub + GitLab (e.g. Blender, browser, terminal, notes)"
            aria-label="Search online repositories"
            className="w-full h-10 pl-9 pr-4 rounded-md text-[13.5px] bg-white dark:bg-[#2B2F36] text-[#14181F] dark:text-[#F4F6F9] placeholder:text-[#64748B] dark:placeholder:text-[#8C96A5] border border-[#D4DAE2] dark:border-white/[0.1] border-b-[#9AA5B4] dark:border-b-white/[0.22] focus:outline-none focus:border-[#0067C0] dark:focus:border-[#60CDFF]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <select
            aria-label="Search scope"
            value={scope}
            onChange={(e) => setScope(e.target.value as RepoScopeFilter)}
            className="h-10 px-3 rounded-md text-[13px] bg-white dark:bg-[#2B2F36] text-[#14181F] dark:text-[#F4F6F9] border border-[#D4DAE2] dark:border-white/[0.1]"
          >
            <option value="windows">Windows apps</option>
            <option value="all">All public repositories</option>
          </select>

          <select
            aria-label="Repository source"
            value={source}
            onChange={(e) => setSource(e.target.value as RepoSourceFilter)}
            className="h-10 px-3 rounded-md text-[13px] bg-white dark:bg-[#2B2F36] text-[#14181F] dark:text-[#F4F6F9] border border-[#D4DAE2] dark:border-white/[0.1]"
          >
            <option value="github">GitHub</option>
            <option value="all">GitHub + GitLab</option>
            <option value="gitlab">GitLab</option>
          </select>

          <select
            aria-label="Sort repositories"
            value={sort}
            onChange={(e) => setSort(e.target.value as 'stars' | 'updated')}
            className="h-10 px-3 rounded-md text-[13px] bg-white dark:bg-[#2B2F36] text-[#14181F] dark:text-[#F4F6F9] border border-[#D4DAE2] dark:border-white/[0.1]"
          >
            <option value="stars">Most starred</option>
            <option value="updated">Recently updated</option>
          </select>

          <button
            type="submit"
            className="h-10 px-4 rounded-md text-[13.5px] font-semibold bg-[#0067C0] hover:bg-[#005A9E] text-white dark:bg-[#4CC2FF] dark:hover:bg-[#60CDFF] dark:text-[#0A1926] transition-colors whitespace-nowrap"
          >
            Search
          </button>
        </div>
      </form>

      {/* Topic buttons */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
        {QUICK_TOPICS.map((topic) => {
          const targetScope = topic.scope ?? 'windows';
          const active = activeQuery === topic.query && scope === targetScope;
          return (
            <button
              key={topic.label}
              type="button"
              onClick={() => {
                setInputValue(topic.query);
                setScope(targetScope);
                setActiveQuery(topic.query);
              }}
              aria-pressed={active}
              className={`h-8 px-3 rounded-md text-[12.5px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                active
                  ? 'bg-[#0067C0] text-white dark:bg-[#4CC2FF] dark:text-[#0A1926]'
                  : 'bg-white dark:bg-[#2B2F36] text-[#4A5568] dark:text-[#B8C0CC] border border-[#E2E6EC] dark:border-white/[0.08] hover:bg-[#F7F9FC] dark:hover:bg-[#323740]'
              }`}
            >
              {topic.label}
            </button>
          );
        })}
      </div>

      {/* Cache and upstream rate-limit information */}
      {!loading && notice && (
        <div
          role="status"
          className="rounded-lg bg-[#0067C0]/[0.06] dark:bg-[#4CC2FF]/[0.08] border border-[#0067C0]/20 dark:border-[#60CDFF]/25 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 text-[13px] text-[#14181F] dark:text-[#E8ECF2]">
            <Info className="w-4 h-4 text-[#0067C0] dark:text-[#60CDFF] shrink-0 mt-0.5" aria-hidden="true" />
            <span>{notice}</span>
          </div>
          <button
            type="button"
            onClick={() => void fetchRepos(activeQuery, sort, source, scope, 1, false, true)}
            className="h-8 px-3 rounded-md inline-flex items-center gap-1.5 text-[12.5px] font-medium bg-white dark:bg-[#2B2F36] border border-[#D4DAE2] dark:border-white/[0.12] text-[#14181F] dark:text-[#F4F6F9] hover:bg-[#F3F5F8] dark:hover:bg-[#323740] whitespace-nowrap shrink-0 self-start sm:self-center"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            Retry live search
          </button>
        </div>
      )}

      {/* Results meta + Bulk Pin to Catalog */}
      {!loading && !error && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-[12.5px] font-mono tabular-nums text-[#64748B] dark:text-[#8C96A5]">
            Showing {items.length} of {totalCount.toLocaleString()} public repositories
            {source === 'all' ? ' (GitHub + GitLab)' : source === 'github' ? ' (GitHub)' : ' (GitLab)'}
            {scope === 'all' ? ' · all public projects' : ' · desktop / Windows apps'}
            {activeQuery ? ` for “${activeQuery}”` : ''}
          </p>

          {unsavedItems.length > 0 && (
            <button
              type="button"
              onClick={() => onSaveManyOnlineRepos(unsavedItems)}
              className="h-8 px-3 rounded-md inline-flex items-center gap-1.5 text-[12.5px] font-medium bg-[#EEF1F5] dark:bg-white/[0.08] text-[#14181F] dark:text-[#F4F6F9] hover:bg-[#E2E7EE] dark:hover:bg-white/[0.14] whitespace-nowrap"
            >
              <FolderPlus className="w-3.5 h-3.5" aria-hidden="true" />
              Add all {unsavedItems.length} shown to store
            </button>
          )}
        </div>
      )}

      {/* States */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5" aria-busy="true">
          {Array.from({ length: 9 }).map((_, idx) => (
            <div
              key={idx}
              className="h-[172px] rounded-lg bg-white dark:bg-[#2B2F36] border border-[#E2E6EC] dark:border-white/[0.08] p-4 animate-pulse"
            >
              <div className="h-4 w-2/3 rounded bg-[#E2E6EC] dark:bg-white/[0.08]" />
              <div className="h-3 w-1/3 rounded bg-[#ECEFF4] dark:bg-white/[0.06] mt-2" />
              <div className="h-3 w-full rounded bg-[#ECEFF4] dark:bg-white/[0.05] mt-5" />
              <div className="h-3 w-4/5 rounded bg-[#ECEFF4] dark:bg-white/[0.05] mt-2" />
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="rounded-xl bg-white dark:bg-[#2B2F36] border border-[#E2E6EC] dark:border-white/[0.08] p-10 text-center">
          <h2 className="font-display text-[17px] font-semibold text-[#14181F] dark:text-[#F4F6F9]">
            Unable to load online repositories
          </h2>
          <p className="text-[13.5px] text-[#64748B] dark:text-[#8C96A5] mt-1.5 max-w-md mx-auto">
            {error}
          </p>
          <button
            type="button"
            onClick={() => void fetchRepos(activeQuery, sort, source, scope, 1, false)}
            className="mt-4 h-9 px-4 rounded-md text-[13px] font-semibold bg-[#0067C0] hover:bg-[#005A9E] text-white dark:bg-[#4CC2FF] dark:text-[#0A1926]"
          >
            Try again
          </button>
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-xl bg-white dark:bg-[#2B2F36] border border-[#E2E6EC] dark:border-white/[0.08] p-12 text-center">
          <h2 className="font-display text-[17px] font-semibold text-[#14181F] dark:text-[#F4F6F9]">
            No matching repositories found
          </h2>
          <p className="text-[13.5px] text-[#64748B] dark:text-[#8C96A5] mt-1">
            Try “All public repositories”, change the source, or paste a GitHub / GitLab URL above.
          </p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 items-stretch">
            {items.map((repo) => {
              const isSaved = savedRepoUrls.has(repo.htmlUrl.toLowerCase());
              const srcLabel = repo.source === 'gitlab' ? 'GitLab' : 'GitHub';
              return (
                <article
                  key={repo.id}
                  className="flex flex-col h-full p-4 rounded-lg bg-white dark:bg-[#2B2F36] border border-[#E2E6EC] dark:border-white/[0.08] hover:border-[#CFD6DF] dark:hover:border-white/[0.15] hover:bg-[#F7F9FC] dark:hover:bg-[#323740] fluent-panel"
                >
                  <button
                    type="button"
                    onClick={() => onOpenOnlineRepo(repo)}
                    className="flex flex-col items-start text-left flex-1 w-full rounded focus-visible:outline-2 focus-visible:outline-[#0067C0]"
                  >
                    <div className="flex items-start justify-between gap-2 w-full">
                      <div className="min-w-0">
                        <h2 className="font-display text-[15px] font-semibold text-[#14181F] dark:text-[#F4F6F9] truncate">
                          {repo.repo}
                        </h2>
                        <p className="text-[12px] text-[#64748B] dark:text-[#8C96A5] truncate">
                          {repo.owner}
                        </p>
                      </div>
                      <span className="inline-flex items-center gap-1 font-mono text-[12px] tabular-nums text-[#4A5568] dark:text-[#B8C0CC] shrink-0 pt-0.5">
                        <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" aria-hidden="true" />
                        {formatCount(repo.stars)}
                      </span>
                    </div>

                    <p className="text-[13px] text-[#4A5568] dark:text-[#B8C0CC] mt-2.5 leading-relaxed line-clamp-2 flex-1">
                      {repo.description}
                    </p>

                    <div className="flex items-center gap-1.5 text-[11.5px] text-[#64748B] dark:text-[#8C96A5] mt-3 font-mono tabular-nums truncate w-full">
                      <span className="font-sans font-medium text-[#0067C0] dark:text-[#60CDFF] shrink-0">
                        {srcLabel}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-sans truncate">{repo.language}</span>
                      <span aria-hidden="true">·</span>
                      <span className="shrink-0">{repo.updatedAt}</span>
                    </div>
                  </button>

                  <div className="flex items-center justify-between gap-2 mt-3.5 pt-3 border-t border-[#ECEFF4] dark:border-white/[0.06]">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onInstallOnlineRepo(repo)}
                        className="h-7 px-2.5 rounded-md inline-flex items-center gap-1 text-[12px] font-semibold bg-[#0067C0] hover:bg-[#005A9E] text-white dark:bg-[#4CC2FF] dark:hover:bg-[#60CDFF] dark:text-[#0A1926] whitespace-nowrap"
                      >
                        <Download className="w-3.5 h-3.5" aria-hidden="true" />
                        Install
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenOnlineRepo(repo)}
                        className="h-7 px-2.5 rounded-md inline-flex items-center gap-1 text-[12px] font-medium bg-[#EEF1F5] dark:bg-white/[0.08] text-[#14181F] dark:text-[#F4F6F9] hover:bg-[#E2E7EE] dark:hover:bg-white/[0.13] whitespace-nowrap"
                      >
                        Releases
                        <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                      </button>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={isSaved}
                        onClick={() => onSaveOnlineRepo(repo)}
                        aria-label={isSaved ? `${repo.repo} saved in store` : `Add ${repo.repo} to store`}
                        className="h-7 px-2 rounded-md inline-flex items-center gap-1 text-[12px] font-medium text-[#4A5568] dark:text-[#B8C0CC] hover:bg-black/[0.06] dark:hover:bg-white/[0.08] disabled:opacity-50"
                      >
                        <BookmarkPlus className="w-3.5 h-3.5" aria-hidden="true" />
                        <span className="hidden sm:inline">{isSaved ? 'Added' : 'Add'}</span>
                      </button>
                      <a
                        href={repo.htmlUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Open ${repo.fullName} on ${srcLabel}`}
                        className="h-7 w-7 rounded-md flex items-center justify-center text-[#64748B] dark:text-[#8C96A5] hover:bg-black/[0.06] dark:hover:bg-white/[0.08]"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {hasMore && (
            <div className="flex justify-center pt-3">
              <button
                type="button"
                disabled={loadingMore}
                onClick={() => void fetchRepos(activeQuery, sort, source, scope, page + 1, true)}
                className="h-10 px-6 rounded-md inline-flex items-center gap-2 text-[13.5px] font-semibold bg-white dark:bg-[#2B2F36] text-[#14181F] dark:text-[#F4F6F9] border border-[#D4DAE2] dark:border-white/[0.12] hover:bg-[#F3F5F8] dark:hover:bg-[#323740] disabled:opacity-60 transition-colors"
              >
                {loadingMore && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                {loadingMore ? 'Loading more repositories…' : 'Load more repositories'}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
