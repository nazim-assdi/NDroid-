import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { lookup as dnsLookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { Readable } from 'stream';
import { fileURLToPath } from 'url';
import {
  ALLOWED_REDIRECTOR_HOSTS,
  classifyAsset,
  compareVersions,
  isAllowedDownloadUrl,
  isPublicIpAddress,
  normalizeVersion,
  parseGitHubExpandedAssetsHtml,
  parseGitLabProjectPath,
  parseRepoFromUrl,
  sanitizeFilename,
  type GitHubReleaseInfo,
  type OnlineRepoSummary,
} from './src/utils/releaseUtils.ts';
import { INITIAL_APPS } from './src/data/apps.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// In-memory TTL cache + stale-if-error retention + in-flight dedupe to survive shared-IP rate limits
const cache = new Map<string, { expiresAt: number; data: unknown }>();
const staleCache = new Map<string, { expiresAt: number; data: unknown }>();
const inFlight = new Map<string, Promise<unknown>>();
const CACHE_TTL_MS = 15 * 60 * 1000;
const SEARCH_CACHE_TTL_MS = 30 * 60 * 1000;
const STALE_TTL_MS = 24 * 60 * 60 * 1000;

function getCached<T>(key: string): T | null {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    cache.delete(key);
    return null;
  }
  return entry.data as T;
}

function getStaleCached<T>(key: string): T | null {
  const entry = staleCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    staleCache.delete(key);
    return null;
  }
  return entry.data as T;
}

function setCached(key: string, data: unknown, ttlMs = CACHE_TTL_MS) {
  if (cache.size > 500) {
    const firstKey = cache.keys().next().value;
    if (firstKey) cache.delete(firstKey);
  }
  if (staleCache.size > 600) {
    const firstStale = staleCache.keys().next().value;
    if (firstStale) staleCache.delete(firstStale);
  }
  cache.set(key, { expiresAt: Date.now() + ttlMs, data });
  staleCache.set(key, { expiresAt: Date.now() + STALE_TTL_MS, data });
}

function getRateLimitResetSeconds(resp: globalThis.Response): number | null {
  const resetRaw = resp.headers.get('x-ratelimit-reset');
  const retryRaw = resp.headers.get('retry-after');
  if (retryRaw) {
    const secs = Number.parseInt(retryRaw, 10);
    if (Number.isFinite(secs) && secs > 0) return Math.min(secs, 3600);
  }
  if (resetRaw) {
    const epoch = Number.parseInt(resetRaw, 10);
    if (Number.isFinite(epoch) && epoch > 0) {
      const diff = epoch - Math.floor(Date.now() / 1000);
      if (diff > 0) return Math.min(diff, 3600);
    }
  }
  return null;
}

function formatRateLimitNotice(
  resetSeconds: number | null,
  usingStale: boolean,
  sourceLabel = 'GitHub'
): string {
  const wait =
    resetSeconds && resetSeconds >= 60
      ? `resets in ~${Math.ceil(resetSeconds / 60)} min`
      : resetSeconds && resetSeconds > 0
        ? `resets in ~${resetSeconds}s`
        : 'cooling down';
  return usingStale
    ? `${sourceLabel} live search limit reached (${wait}) — showing cached live results.`
    : `${sourceLabel} live search limit reached (${wait}) — showing verified open-source catalog repositories. Downloads and direct owner/repo imports still work.`;
}

const CATALOG_ONLINE_REPOS: OnlineRepoSummary[] = INITIAL_APPS.map((app) => {
  const gh = app.repoUrl ? parseRepoFromUrl(app.repoUrl) : null;
  const glPath = !gh && app.repoUrl ? parseGitLabProjectPath(app.repoUrl) : null;
  if (!gh && !glPath) return null;
  const owner = gh ? gh.owner : glPath!.split('/').slice(0, -1).join('/');
  const repo = gh ? gh.repo : glPath!.split('/').pop()!;
  return {
    id: `cat-${app.id}`,
    source: glPath ? 'gitlab' : 'github',
    fullName: gh ? `${gh.owner}/${gh.repo}` : glPath!,
    owner,
    repo,
    description: app.summary,
    stars: app.reviewsCount,
    forks: Math.round(app.reviewsCount * 0.14),
    language: app.category,
    license: app.license,
    updatedAt: app.updatedAt,
    htmlUrl: app.repoUrl,
    homepage: app.homepageUrl,
    topics: app.tags.slice(0, 4),
    avatarUrl: '',
  } as OnlineRepoSummary;
}).filter((item): item is OnlineRepoSummary => item !== null);

function buildCatalogFallback(
  rawQ: string,
  sourceParam: 'all' | 'github' | 'gitlab',
  sortParam: 'stars' | 'updated',
  pageNum: number,
  perPage: number
): { totalCount: number; page: number; hasMore: boolean; items: OnlineRepoSummary[] } {
  const cleanQuery = rawQ.replace(/^topic:/i, '').trim().toLowerCase();
  const terms = cleanQuery ? cleanQuery.split(/\s+/).filter(Boolean) : [];

  const filtered = CATALOG_ONLINE_REPOS.filter((repo) => {
    if (sourceParam === 'github' && repo.source !== 'github') return false;
    if (sourceParam === 'gitlab' && repo.source !== 'gitlab') return false;
    if (terms.length === 0) return true;
    const haystack = `${repo.fullName} ${repo.description} ${repo.language} ${repo.topics.join(' ')}`.toLowerCase();
    return terms.some((term) => haystack.includes(term));
  });

  const sourceMatches = CATALOG_ONLINE_REPOS.filter((r) =>
    sourceParam === 'all' ? true : r.source === sourceParam
  );
  const baseList =
    filtered.length > 0
      ? filtered
      : sourceMatches.length >= 3
        ? sourceMatches
        : CATALOG_ONLINE_REPOS;

  const sorted = [...baseList].sort((a, b) =>
    sortParam === 'updated' ? b.updatedAt.localeCompare(a.updatedAt) : b.stars - a.stars
  );

  const start = (pageNum - 1) * perPage;
  const items = sorted.slice(start, start + perPage);
  return {
    totalCount: sorted.length,
    page: pageNum,
    hasMore: start + perPage < sorted.length,
    items,
  };
}

function githubHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'N-Droid-Windows-Store/1.0',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  if (process.env.GITHUB_TOKEN && process.env.GITHUB_TOKEN.trim()) {
    headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN.trim()}`;
  }
  return headers;
}

const SAFE_SEGMENT = /^[A-Za-z0-9._-]+$/;

async function fetchGitHubReleaseWebFallback(
  owner: string,
  repo: string
): Promise<GitHubReleaseInfo | null> {
  try {
    const latestUrl = `https://github.com/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/releases/latest`;
    const headResp = await fetch(latestUrl, {
      method: 'HEAD',
      redirect: 'manual',
      headers: { 'User-Agent': 'N-Droid-Windows-Store/1.0' },
      signal: AbortSignal.timeout(7000),
    });
    const loc = headResp.headers.get('location') || '';
    const tagMatch = loc.match(/\/releases\/tag\/([^/?#]+)/i);
    if (!tagMatch) return null;

    const rawTag = decodeURIComponent(tagMatch[1]);
    const assetsUrl =
      `https://github.com/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}` +
      `/releases/expanded_assets/${encodeURIComponent(rawTag)}`;
    const htmlResp = await fetch(assetsUrl, {
      headers: {
        'User-Agent': 'N-Droid-Windows-Store/1.0',
        Accept: 'text/html',
      },
      signal: AbortSignal.timeout(8000),
    });
    if (!htmlResp.ok) return null;
    const html = await htmlResp.text();
    const assets = parseGitHubExpandedAssetsHtml(html, owner, repo, rawTag);

    return {
      tagName: rawTag,
      version: normalizeVersion(rawTag) || rawTag,
      name: `${repo} ${rawTag}`,
      body: '',
      publishedAt: '',
      htmlUrl: `https://github.com/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/releases/tag/${encodeURIComponent(rawTag)}`,
      prerelease: false,
      assets,
      recommendedAsset: assets[0] ?? null,
    };
  } catch {
    return null;
  }
}

async function fetchLatestRelease(owner: string, repo: string): Promise<GitHubReleaseInfo | null> {
  const cacheKey = `rel:${owner.toLowerCase()}/${repo.toLowerCase()}`;
  const cached = getCached<GitHubReleaseInfo | null>(cacheKey);
  if (cached !== null) return cached;

  const findBestFromList = async (): Promise<GitHubReleaseInfo | null> => {
    const listResp = await fetch(
      `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/releases?per_page=10`,
      { headers: githubHeaders(), signal: AbortSignal.timeout(8000) }
    );
    if (!listResp.ok) {
      if (listResp.status === 404) return null;
      throw new Error(`GitHub API error (${listResp.status})`);
    }
    const list = (await listResp.json()) as Array<Record<string, unknown>>;
    if (!Array.isArray(list) || list.length === 0) return null;
    const mappedList = list.map((item) => mapGitHubRelease(item));
    return mappedList.find((r) => Boolean(r.recommendedAsset)) ?? mappedList[0];
  };

  try {
    const apiUrl = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/releases/latest`;
    const resp = await fetch(apiUrl, { headers: githubHeaders(), signal: AbortSignal.timeout(8000) });

    if (resp.status === 404) {
      const best = await findBestFromList();
      setCached(cacheKey, best, best ? CACHE_TTL_MS : 2 * 60 * 1000);
      return best;
    }

    if (!resp.ok) {
      const stale = getStaleCached<GitHubReleaseInfo | null>(cacheKey);
      if (stale !== null && (resp.status === 403 || resp.status === 429)) {
        return stale;
      }
      if (resp.status === 403 || resp.status === 429) {
        const webFallback = await fetchGitHubReleaseWebFallback(owner, repo);
        if (webFallback) {
          setCached(cacheKey, webFallback, 20 * 60 * 1000);
          return webFallback;
        }
      }
      throw new Error(`GitHub API error (${resp.status})`);
    }

    const raw = (await resp.json()) as Record<string, unknown>;
    const mapped = mapGitHubRelease(raw);
    if (!mapped.recommendedAsset) {
      try {
        const withWin = await findBestFromList();
        if (withWin && withWin.recommendedAsset) {
          setCached(cacheKey, withWin);
          return withWin;
        }
      } catch {
        // Keep latest mapped release metadata
      }
    }
    setCached(cacheKey, mapped);
    return mapped;
  } catch (err) {
    const stale = getStaleCached<GitHubReleaseInfo | null>(cacheKey);
    if (stale !== null) return stale;
    const webFallback = await fetchGitHubReleaseWebFallback(owner, repo);
    if (webFallback) {
      setCached(cacheKey, webFallback, 20 * 60 * 1000);
      return webFallback;
    }
    throw err;
  }
}

async function resolveGitHubSourceArchive(
  owner: string,
  repo: string
): Promise<{ name: string; url: string; branch: string } | null> {
  const branchKey = `branch:${owner.toLowerCase()}/${repo.toLowerCase()}`;
  let branch = getCached<string>(branchKey);

  if (!branch) {
    try {
      const repoResp = await fetch(
        `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`,
        { headers: githubHeaders(), signal: AbortSignal.timeout(7000) }
      );
      if (repoResp.ok) {
        const meta = (await repoResp.json()) as { default_branch?: string };
        if (meta.default_branch && SAFE_SEGMENT.test(meta.default_branch)) {
          branch = meta.default_branch;
        }
      }
    } catch {
      // Fall through to codeload HEAD probe
    }
  }

  if (!branch) {
    for (const candidate of ['main', 'master']) {
      try {
        const probe = await fetch(
          `https://codeload.github.com/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/zip/refs/heads/${candidate}`,
          { method: 'HEAD', signal: AbortSignal.timeout(5000) }
        );
        if (probe.ok) {
          branch = candidate;
          break;
        }
      } catch {
        // Try next default branch name
      }
    }
  }

  if (!branch) return null;
  setCached(branchKey, branch, 30 * 60 * 1000);
  const url = `https://codeload.github.com/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/zip/refs/heads/${encodeURIComponent(branch)}`;
  if (!isAllowedDownloadUrl(url)) return null;
  return {
    name: sanitizeFilename(`${repo}-${branch}-source.zip`),
    url,
    branch,
  };
}

function mapGitHubRelease(raw: Record<string, unknown>): GitHubReleaseInfo {
  const tagName = String(raw.tag_name ?? '');
  const rawAssets = Array.isArray(raw.assets) ? raw.assets : [];

  const assets = rawAssets
    .map((asset) => {
      const a = asset as {
        id: number;
        name: string;
        size: number;
        download_count?: number;
        browser_download_url: string;
        content_type?: string;
      };
      if (!a || typeof a.name !== 'string' || typeof a.browser_download_url !== 'string') {
        return null;
      }
      if (!isAllowedDownloadUrl(a.browser_download_url)) return null;
      return classifyAsset(a);
    })
    .filter((item): item is NonNullable<typeof item> => item !== null)
    .sort((a, b) => b.priority - a.priority || b.downloadCount - a.downloadCount);

  return {
    tagName,
    version: normalizeVersion(tagName) || tagName,
    name: String(raw.name ?? tagName),
    body: String(raw.body ?? '').slice(0, 6000),
    publishedAt: String(raw.published_at ?? '').slice(0, 10),
    htmlUrl: typeof raw.html_url === 'string' && raw.html_url.startsWith('https://') ? raw.html_url : '',
    prerelease: Boolean(raw.prerelease),
    assets,
    recommendedAsset: assets[0] ?? null,
  };
}

async function fetchGitLabRelease(projectPath: string): Promise<GitHubReleaseInfo | null> {
  const cacheKey = `glrel:${projectPath.toLowerCase()}`;
  const cached = getCached<GitHubReleaseInfo | null>(cacheKey);
  if (cached !== null) return cached;

  const apiUrl = `https://gitlab.com/api/v4/projects/${encodeURIComponent(projectPath)}/releases?per_page=3`;
  const resp = await fetch(apiUrl, {
    headers: {
      Accept: 'application/json',
      'User-Agent': 'N-Droid-Windows-Store/1.0',
    },
    signal: AbortSignal.timeout(8000),
  });

  if (resp.status === 404) {
    setCached(cacheKey, null, 2 * 60 * 1000);
    return null;
  }
  if (!resp.ok) {
    throw new Error(`GitLab API error (${resp.status})`);
  }

  const list = (await resp.json()) as Array<Record<string, unknown>>;
  if (!Array.isArray(list) || list.length === 0) {
    setCached(cacheKey, null, 2 * 60 * 1000);
    return null;
  }

  const latest = list[0];
  const tagName = String(latest.tag_name ?? '');
  const assetsObj = (latest.assets ?? {}) as { links?: Array<Record<string, unknown>> };
  const rawLinks = Array.isArray(assetsObj.links) ? assetsObj.links : [];

  const assets = rawLinks
    .map((link, idx) => {
      const url = String(link.direct_asset_url ?? link.url ?? '').trim();
      const linkName = String(link.name ?? '').trim();
      const fallbackName = (() => {
        try {
          return new URL(url).pathname.split('/').pop() || linkName;
        } catch {
          return linkName;
        }
      })();
      if (!url || !isAllowedDownloadUrl(url)) return null;
      const candidateName = /\.(exe|msi|msix|appx|msixbundle|appxbundle|zip|7z)$/i.test(linkName) ? linkName : fallbackName;
      return classifyAsset({
        id: Number(link.id ?? idx + 1),
        name: candidateName,
        size: 0,
        download_count: 0,
        browser_download_url: url,
        content_type: 'application/octet-stream',
      });
    })
    .filter((item): item is NonNullable<typeof item> => item !== null)
    .sort((a, b) => b.priority - a.priority);

  const linksMeta = (latest._links ?? {}) as { self?: string };
  const mapped: GitHubReleaseInfo = {
    tagName,
    version: normalizeVersion(tagName) || tagName,
    name: String(latest.name ?? tagName),
    body: String(latest.description ?? '').slice(0, 6000),
    publishedAt: String(latest.released_at ?? latest.created_at ?? '').slice(0, 10),
    htmlUrl: typeof linksMeta.self === 'string' && linksMeta.self.startsWith('https://')
      ? linksMeta.self
      : `https://gitlab.com/${projectPath}/-/releases`,
    prerelease: Boolean(latest.upcoming_release),
    assets,
    recommendedAsset: assets[0] ?? null,
  };

  setCached(cacheKey, mapped);
  return mapped;
}

async function searchGitLabProjects(
  rawQ: string,
  sortParam: string,
  pageNum: number,
  scopeParam: 'windows' | 'all' = 'windows'
): Promise<{ totalCount: number; items: OnlineRepoSummary[] }> {
  const normalizedQuery = rawQ
    .replace(/\btopic:([A-Za-z0-9._-]+)/gi, '$1')
    .replace(/\b(?:stars|forks|language|user|org):[^\s]+/gi, ' ')
    .trim()
    .slice(0, 100);
  const searchTerm = scopeParam === 'windows'
    ? (normalizedQuery ? `${normalizedQuery} windows` : 'windows desktop')
    : normalizedQuery;
  const orderBy = sortParam === 'updated' ? 'last_activity_at' : 'star_count';
  const perPage = 10;
  const params = new URLSearchParams({
    visibility: 'public',
    order_by: orderBy,
    sort: 'desc',
    per_page: String(perPage),
    page: String(pageNum),
    simple: 'false',
  });
  if (searchTerm) params.set('search', searchTerm);
  const apiUrl = `https://gitlab.com/api/v4/projects?${params.toString()}`;
  const resp = await fetch(apiUrl, {
    headers: { Accept: 'application/json', 'User-Agent': 'N-Droid-Windows-Store/1.0' },
    signal: AbortSignal.timeout(9000),
  });

  if (resp.status === 429) {
    throw Object.assign(
      new Error('GitLab rate limit reached right now. Switch source to GitHub or try again shortly.'),
      { statusCode: 429 }
    );
  }
  if (!resp.ok) {
    throw Object.assign(new Error(`GitLab search failed (${resp.status})`), { statusCode: 502 });
  }

  const totalHeader = Number.parseInt(resp.headers.get('x-total') ?? '0', 10);
  const rawList = (await resp.json()) as Array<Record<string, unknown>>;
  const items: OnlineRepoSummary[] = (Array.isArray(rawList) ? rawList : []).map((proj) => {
    const pathWithNs = String(proj.path_with_namespace ?? '');
    const nsParts = pathWithNs.split('/');
    const repo = String(proj.path ?? nsParts[nsParts.length - 1] ?? '');
    const owner = nsParts.length > 1 ? nsParts.slice(0, -1).join('/') : '';
    const namespace = (proj.namespace ?? {}) as { avatar_url?: string };
    const license = (proj.license ?? {}) as { key?: string; name?: string };
    return {
      id: `gl-${String(proj.id ?? pathWithNs)}`,
      source: 'gitlab',
      fullName: pathWithNs,
      owner,
      repo,
      description: String(proj.description ?? 'Public repository on GitLab.'),
      stars: Number(proj.star_count ?? 0),
      forks: Number(proj.forks_count ?? 0),
      language: 'GitLab',
      license: String(license.key ?? license.name ?? 'Open Source'),
      updatedAt: String(proj.last_activity_at ?? proj.created_at ?? '').slice(0, 10),
      htmlUrl: String(proj.web_url ?? ''),
      homepage: String(proj.web_url ?? ''),
      topics: Array.isArray(proj.topics) ? proj.topics.slice(0, 6).map((t) => String(t)) : [],
      avatarUrl: String(proj.avatar_url ?? namespace.avatar_url ?? ''),
    };
  });
  const totalCount = Number.isFinite(totalHeader) && totalHeader > 0
    ? totalHeader
    : (pageNum - 1) * perPage + items.length + (items.length === perPage ? 1 : 0);
  return { totalCount, items };
}
async function isVerifiedPublicMirrorUrl(rawUrl: string): Promise<boolean> {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password) return false;
    if (parsed.port && parsed.port !== '443') return false;

    const host = parsed.hostname.toLowerCase();
    if (!host || host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) {
      return false;
    }
    if (isIP(host) !== 0) {
      return false;
    }

    const records = await dnsLookup(host, { all: true });
    if (!records || records.length === 0) return false;
    return records.every((rec) => isPublicIpAddress(rec.address));
  } catch {
    return false;
  }
}

// Validate redirect hops manually to prevent SSRF bypasses while supporting official GeoIP mirrors
async function fetchAllowedDownload(
  startUrl: string,
  rangeHeader?: string,
  signal?: AbortSignal
): Promise<globalThis.Response> {
  if (!isAllowedDownloadUrl(startUrl)) {
    throw new Error('Blocked disallowed download host');
  }

  let currentUrl = startUrl;
  let viaOfficialRedirector = false;
  const maxRedirects = 6;

  for (let hop = 0; hop <= maxRedirects; hop += 1) {
    const currentHost = new URL(currentUrl).hostname.toLowerCase();

    if (hop > 0) {
      const trustedHost = isAllowedDownloadUrl(currentUrl);
      if (!trustedHost) {
        if (!viaOfficialRedirector || !(await isVerifiedPublicMirrorUrl(currentUrl))) {
          throw new Error(`Blocked unverified mirror redirect (${currentHost})`);
        }
      }
    }

    if (ALLOWED_REDIRECTOR_HOSTS.has(currentHost)) {
      viaOfficialRedirector = true;
    }

    const headers: Record<string, string> = {
      'User-Agent': 'N-Droid-Windows-Store/1.0',
      Accept: '*/*',
    };
    if (rangeHeader && /^bytes=\d*-\d*$/.test(rangeHeader.trim())) {
      headers.Range = rangeHeader.trim();
    }

    const upstream = await fetch(currentUrl, {
      method: 'GET',
      headers,
      redirect: 'manual',
      signal,
    });

    if (upstream.status >= 300 && upstream.status < 400) {
      const location = upstream.headers.get('location');
      upstream.body?.cancel().catch(() => {});
      if (!location) {
        throw new Error('Redirect without location header');
      }
      currentUrl = new URL(location, currentUrl).toString();
      continue;
    }

    return upstream;
  }

  throw new Error('Too many redirects');
}

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '128kb' }));
  app.use((req: Request, res: Response, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Range');
    res.setHeader('Access-Control-Expose-Headers', 'Accept-Ranges,Content-Length,Content-Range,Content-Disposition');
    if (req.method === 'OPTIONS') { res.status(204).end(); return; }
    next();
  });

  // Search open-source repositories across GitHub and GitLab
  app.get('/api/github/search', async (req: Request, res: Response) => {
    try {
      const rawQ = String(req.query.q ?? '').trim();
      const sortParam = req.query.sort === 'updated' ? 'updated' : 'stars';
      const sourceParam =
        req.query.source === 'github' || req.query.source === 'gitlab'
          ? req.query.source
          : 'all';
      const scopeParam = req.query.scope === 'all' ? 'all' : 'windows';
      const pageNum = Math.min(Math.max(Number.parseInt(String(req.query.page ?? '1'), 10) || 1, 1), 5000);
      const perPageGh = sourceParam === 'github' ? 30 : 24;

      // Default discovery targets real installable desktop/Windows apps rather than markdown lists
      const queryText = rawQ
        ? scopeParam === 'all'
          ? rawQ.slice(0, 120)
          : `${rawQ.slice(0, 100)} windows`
        : scopeParam === 'all'
          ? 'is:public fork:false'
          : 'windows desktop app stars:>10 fork:false';

      const cacheKey = `search:${sourceParam}:${scopeParam}:${sortParam}:${pageNum}:${queryText.toLowerCase()}`;
      const cached = getCached<{
        totalCount: number;
        hasMore: boolean;
        page: number;
        items: OnlineRepoSummary[];
      }>(cacheKey);
      if (cached) {
        res.json(cached);
        return;
      }

      const fetchGitHub = async (): Promise<{
        totalCount: number;
        items: OnlineRepoSummary[];
        resetSeconds?: number | null;
      }> => {
        const apiUrl =
          `https://api.github.com/search/repositories?q=${encodeURIComponent(queryText)}` +
          `&sort=${sortParam}&order=desc&per_page=${perPageGh}&page=${pageNum}`;

        let pending = inFlight.get(apiUrl) as
          | Promise<{ totalCount: number; items: OnlineRepoSummary[] }>
          | undefined;

        if (!pending) {
          pending = (async () => {
            const upstream = await fetch(apiUrl, {
              headers: githubHeaders(),
              signal: AbortSignal.timeout(9000),
            });
            if (upstream.status === 403 || upstream.status === 429) {
              const resetSeconds = getRateLimitResetSeconds(upstream);
              throw Object.assign(
                new Error('GitHub rate limit reached. Try again shortly or configure a server GITHUB_TOKEN.'),
                { statusCode: 429, resetSeconds }
              );
            }
            if (!upstream.ok) {
              throw Object.assign(new Error(`GitHub search failed (${upstream.status}).`), {
                statusCode: 502,
              });
            }

            const json = (await upstream.json()) as {
              total_count?: number;
              items?: Array<Record<string, unknown>>;
            };

            const items: OnlineRepoSummary[] = (json.items ?? []).map((repo) => {
              const ownerObj = (repo.owner ?? {}) as { login?: string; avatar_url?: string };
              const licenseObj = (repo.license ?? {}) as { spdx_id?: string };
              return {
                id: Number(repo.id ?? 0),
                source: 'github',
                fullName: String(repo.full_name ?? ''),
                owner: String(ownerObj.login ?? ''),
                repo: String(repo.name ?? ''),
                description: String(repo.description ?? 'Open-source repository on GitHub.'),
                stars: Number(repo.stargazers_count ?? 0),
                forks: Number(repo.forks_count ?? 0),
                language: String(repo.language ?? 'Multi'),
                license:
                  licenseObj.spdx_id && licenseObj.spdx_id !== 'NOASSERTION'
                    ? String(licenseObj.spdx_id)
                    : 'Open Source',
                updatedAt: String(repo.pushed_at ?? repo.updated_at ?? '').slice(0, 10),
                htmlUrl: String(repo.html_url ?? ''),
                homepage: String(repo.homepage ?? ''),
                topics: Array.isArray(repo.topics)
                  ? repo.topics.slice(0, 4).map((t) => String(t))
                  : [],
                avatarUrl: String(ownerObj.avatar_url ?? ''),
              };
            });

            return {
              totalCount: Number(json.total_count ?? items.length),
              items,
            };
          })();

          inFlight.set(apiUrl, pending);
          pending.finally(() => {
            inFlight.delete(apiUrl);
          });
        }

        return pending;
      };

      const sendGracefulFallback = (resetSeconds: number | null, sourceLabel = 'GitHub') => {
        const stale = getStaleCached<{
          totalCount: number;
          hasMore: boolean;
          page: number;
          items: OnlineRepoSummary[];
        }>(cacheKey);
        if (stale) {
          res.json({
            ...stale,
            stale: true,
            retryAfterSeconds: resetSeconds,
            notice: formatRateLimitNotice(resetSeconds, true, sourceLabel),
          });
          return;
        }
        const fallback = buildCatalogFallback(rawQ, sourceParam, sortParam, pageNum, perPageGh);
        const itemsToUse =
          fallback.items.length < 3 && !rawQ
            ? buildCatalogFallback('', 'all', sortParam, pageNum, perPageGh)
            : fallback;
        res.json({
          ...itemsToUse,
          fallback: true,
          retryAfterSeconds: resetSeconds,
          notice: formatRateLimitNotice(resetSeconds, false, sourceLabel),
        });
      };

      if (sourceParam === 'github') {
        try {
          const ghResult = await fetchGitHub();
          const payload = {
            ...ghResult,
            page: pageNum,
            hasMore:
              pageNum * perPageGh < Math.min(ghResult.totalCount, 1000) &&
              ghResult.items.length > 0,
          };
          setCached(cacheKey, payload, SEARCH_CACHE_TTL_MS);
          res.json(payload);
        } catch (err) {
          const customErr = err as { statusCode?: number; resetSeconds?: number | null };
          if (customErr?.statusCode === 429) {
            sendGracefulFallback(customErr.resetSeconds ?? null, 'GitHub');
            return;
          }
          throw err;
        }
        return;
      }

      if (sourceParam === 'gitlab') {
        try {
          const glResult = await searchGitLabProjects(rawQ, sortParam, pageNum, scopeParam);
          const payload = {
            ...glResult,
            page: pageNum,
            hasMore: pageNum * 10 < glResult.totalCount && glResult.items.length > 0,
          };
          setCached(cacheKey, payload, SEARCH_CACHE_TTL_MS);
          res.json(payload);
        } catch (err) {
          const customErr = err as { statusCode?: number };
          if (customErr?.statusCode === 429) {
            sendGracefulFallback(null, 'GitLab');
            return;
          }
          throw err;
        }
        return;
      }

      // Combined GitHub + GitLab search — resilient if one or both upstreams hit rate limits
      const [ghSettled, glSettled] = await Promise.allSettled([
        fetchGitHub(),
        searchGitLabProjects(rawQ, sortParam, pageNum),
      ]);

      const ghItems = ghSettled.status === 'fulfilled' ? ghSettled.value.items : [];
      const ghTotal = ghSettled.status === 'fulfilled' ? ghSettled.value.totalCount : 0;
      const glItems = glSettled.status === 'fulfilled' ? glSettled.value.items : [];
      const glTotal = glSettled.status === 'fulfilled' ? glSettled.value.totalCount : 0;

      if (ghSettled.status === 'rejected' && glSettled.status === 'rejected') {
        const err = ghSettled.reason as { statusCode?: number; resetSeconds?: number | null; message?: string };
        if (err?.statusCode === 429) {
          sendGracefulFallback(err.resetSeconds ?? null);
          return;
        }
        res.status(err?.statusCode ?? 502).json({
          error: err?.message ?? 'Unable to search online repositories right now.',
        });
        return;
      }

      const merged = [...ghItems, ...glItems].sort((a, b) => {
        if (sortParam === 'updated') {
          return b.updatedAt.localeCompare(a.updatedAt);
        }
        return b.stars - a.stars;
      });

      const payload = {
        totalCount: ghTotal + glTotal,
        page: pageNum,
        hasMore:
          (pageNum * perPageGh < Math.min(ghTotal, 1000) && ghItems.length > 0) ||
          (pageNum * 10 < glTotal && glItems.length > 0),
        items: merged,
      };
      setCached(cacheKey, payload, SEARCH_CACHE_TTL_MS);
      res.json(payload);
    } catch (err) {
      const customErr = err as { statusCode?: number; message?: string };
      if (customErr?.statusCode) {
        res.status(customErr.statusCode).json({ error: customErr.message ?? 'Search failed.' });
        return;
      }
      console.error('Online repository search error:', err);
      res.status(500).json({ error: 'Unable to search online repositories right now.' });
    }
  });

  // Lookup any specific public GitHub repository by owner/repo
  app.get('/api/github/repo/:owner/:repo', async (req: Request, res: Response) => {
    const owner = String(req.params.owner ?? '').trim();
    const repo = String(req.params.repo ?? '').trim().replace(/\.git$/i, '');
    if (
      !SAFE_SEGMENT.test(owner) ||
      !SAFE_SEGMENT.test(repo) ||
      owner === '.' ||
      owner === '..' ||
      repo === '.' ||
      repo === '..'
    ) {
      res.status(400).json({ error: 'Invalid GitHub repository identifier.' });
      return;
    }

    const cacheKey = `repo:${owner.toLowerCase()}/${repo.toLowerCase()}`;
    const cached = getCached<{ repo: OnlineRepoSummary }>(cacheKey);
    if (cached) {
      res.json(cached);
      return;
    }

    try {
      const apiUrl = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
      const upstream = await fetch(apiUrl, { headers: githubHeaders(), signal: AbortSignal.timeout(8000) });
      if (upstream.status === 404) {
        res.status(404).json({ error: `Public repository "${owner}/${repo}" was not found on GitHub.` });
        return;
      }
      if (upstream.status === 403 || upstream.status === 429) {
        const stale = getStaleCached<{ repo: OnlineRepoSummary }>(cacheKey);
        if (stale) {
          res.json({ ...stale, stale: true });
          return;
        }
        const catalogHit = CATALOG_ONLINE_REPOS.find(
          (item) => item.fullName.toLowerCase() === `${owner}/${repo}`.toLowerCase()
        );
        if (catalogHit) {
          res.json({ repo: catalogHit, fallback: true });
          return;
        }
        const resetSeconds = getRateLimitResetSeconds(upstream);
        const waitHint =
          resetSeconds && resetSeconds >= 60
            ? `Try again in about ${Math.ceil(resetSeconds / 60)} min.`
            : 'Try again shortly.';
        res.status(429).json({ error: `GitHub rate limit reached. ${waitHint}` });
        return;
      }
      if (!upstream.ok) {
        res.status(502).json({ error: `GitHub API returned HTTP ${upstream.status}.` });
        return;
      }
      const data = (await upstream.json()) as Record<string, unknown>;
      const ownerObj = (data.owner ?? {}) as { login?: string; avatar_url?: string };
      const licenseObj = (data.license ?? {}) as { spdx_id?: string };
      const summary: OnlineRepoSummary = {
        id: Number(data.id ?? 0),
        source: 'github',
        fullName: String(data.full_name ?? `${owner}/${repo}`),
        owner: String(ownerObj.login ?? owner),
        repo: String(data.name ?? repo),
        description: String(data.description ?? 'Open-source repository on GitHub.'),
        stars: Number(data.stargazers_count ?? 0),
        forks: Number(data.forks_count ?? 0),
        language: String(data.language ?? 'Multi'),
        license:
          licenseObj.spdx_id && licenseObj.spdx_id !== 'NOASSERTION'
            ? String(licenseObj.spdx_id)
            : 'Open Source',
        updatedAt: String(data.pushed_at ?? data.updated_at ?? '').slice(0, 10),
        htmlUrl: String(data.html_url ?? `https://github.com/${owner}/${repo}`),
        homepage: String(data.homepage ?? ''),
        topics: Array.isArray(data.topics) ? data.topics.slice(0, 4).map((t) => String(t)) : [],
        avatarUrl: String(ownerObj.avatar_url ?? ''),
      };
      const payload = { repo: summary };
      setCached(cacheKey, payload, 20 * 60 * 1000);
      res.json(payload);
    } catch (err) {
      const stale = getStaleCached<{ repo: OnlineRepoSummary }>(cacheKey);
      if (stale) {
        res.json({ ...stale, stale: true });
        return;
      }
      console.error('GitHub repo lookup error:', err);
      res.status(502).json({ error: 'Unable to fetch repository metadata from GitHub.' });
    }
  });

  // Look up a public GitLab project by its complete namespace/project path.
  app.get('/api/gitlab/project', async (req: Request, res: Response) => {
    const rawPath = String(req.query.path ?? '').trim().replace(/^\/+|\/+$/g, '');
    const parts = rawPath.split('/');
    if (
      parts.length < 2 ||
      parts.length > 12 ||
      parts.some((part) => !SAFE_SEGMENT.test(part) || part === '.' || part === '..')
    ) {
      res.status(400).json({ error: 'Invalid GitLab project path.' });
      return;
    }
    const projectPath = parts.join('/');
    const cacheKey = `gitlab-project:${projectPath.toLowerCase()}`;
    const cached = getCached<{ repo: OnlineRepoSummary }>(cacheKey);
    if (cached) {
      res.json(cached);
      return;
    }
    try {
      const apiUrl = `https://gitlab.com/api/v4/projects/${encodeURIComponent(projectPath)}`;
      const upstream = await fetch(apiUrl, {
        headers: { Accept: 'application/json', 'User-Agent': 'N-Droid-Windows-Store/1.0' },
        signal: AbortSignal.timeout(8000),
      });
      if (upstream.status === 404) {
        res.status(404).json({ error: `Public GitLab project "${projectPath}" was not found.` });
        return;
      }
      if (upstream.status === 429) {
        res.status(429).json({ error: 'GitLab rate limit reached. Try again shortly.' });
        return;
      }
      if (!upstream.ok) {
        res.status(502).json({ error: `GitLab API returned HTTP ${upstream.status}.` });
        return;
      }
      const data = (await upstream.json()) as Record<string, unknown>;
      if (String(data.visibility ?? '') !== 'public') {
        res.status(404).json({ error: 'Only public GitLab projects can be added to N-Droid.' });
        return;
      }
      const namespace = (data.namespace ?? {}) as { full_path?: string; avatar_url?: string };
      const license = (data.license ?? {}) as { key?: string; name?: string };
      const fullName = String(data.path_with_namespace ?? projectPath);
      const segments = fullName.split('/');
      const summary: OnlineRepoSummary = {
        id: `gl-${String(data.id ?? fullName)}`,
        source: 'gitlab',
        fullName,
        owner: String(namespace.full_path ?? segments.slice(0, -1).join('/')),
        repo: String(data.path ?? segments[segments.length - 1] ?? ''),
        description: String(data.description ?? 'Public repository on GitLab.'),
        stars: Number(data.star_count ?? 0),
        forks: Number(data.forks_count ?? 0),
        language: 'GitLab',
        license: String(license.key ?? license.name ?? 'Open Source'),
        updatedAt: String(data.last_activity_at ?? data.created_at ?? '').slice(0, 10),
        htmlUrl: String(data.web_url ?? `https://gitlab.com/${projectPath}`),
        homepage: String(data.web_url ?? ''),
        topics: Array.isArray(data.topics) ? data.topics.slice(0, 6).map((t) => String(t)) : [],
        avatarUrl: String(data.avatar_url ?? namespace.avatar_url ?? ''),
      };
      const payload = { repo: summary };
      setCached(cacheKey, payload, 20 * 60 * 1000);
      res.json(payload);
    } catch (err) {
      const stale = getStaleCached<{ repo: OnlineRepoSummary }>(cacheKey);
      if (stale) {
        res.json({ ...stale, stale: true });
        return;
      }
      console.error('GitLab project lookup error:', err);
      res.status(502).json({ error: 'Unable to fetch public GitLab project metadata.' });
    }
  });

  // Unified Windows installer artifact resolver for GitHub, GitLab, and official mirror apps
  app.post('/api/app/resolve-artifact', async (req: Request, res: Response) => {
    const repoUrl = String(req.body?.repoUrl ?? '').trim();
    const installerUrl = String(req.body?.installerUrl ?? '').trim();
    const installerFileName = String(req.body?.installerFileName ?? '').trim();
    const fallbackVersion = String(req.body?.version ?? '').trim();
    const appName = String(req.body?.name ?? 'app').trim();

    try {
      // 1. Try GitHub releases
      const ghParsed = repoUrl ? parseRepoFromUrl(repoUrl) : null;
      if (ghParsed) {
        try {
          const release = await fetchLatestRelease(ghParsed.owner, ghParsed.repo);
          if (release && release.recommendedAsset) {
            res.json({
              source: 'github',
              version: release.version,
              publishedAt: release.publishedAt,
              releaseUrl: release.htmlUrl,
              release,
              asset: release.recommendedAsset,
            });
            return;
          }
          if (release && !installerUrl) {
            const sourceArchive = await resolveGitHubSourceArchive(ghParsed.owner, ghParsed.repo);
            res.json({
              source: 'github',
              version: release.version,
              publishedAt: release.publishedAt,
              releaseUrl: release.htmlUrl,
              release,
              asset: null,
              sourceArchive,
            });
            return;
          }
        } catch {
          // Fall through to official mirror URL if available
        }
      }

      // 2. Try GitLab releases
      const glPath = repoUrl ? parseGitLabProjectPath(repoUrl) : null;
      if (glPath) {
        try {
          const release = await fetchGitLabRelease(glPath);
          if (release && release.recommendedAsset) {
            res.json({
              source: 'gitlab',
              version: release.version,
              publishedAt: release.publishedAt,
              releaseUrl: release.htmlUrl,
              release,
              asset: release.recommendedAsset,
            });
            return;
          }
          if (release && !installerUrl) {
            res.json({
              source: 'gitlab',
              version: release.version,
              publishedAt: release.publishedAt,
              releaseUrl: release.htmlUrl,
              release,
              asset: null,
            });
            return;
          }
        } catch {
          // Fall through to official mirror URL if available
        }
      }

      // 3. Fallback to verified official mirror installerUrl
      if (installerUrl && isAllowedDownloadUrl(installerUrl)) {
        const derivedName = sanitizeFilename(
          installerFileName ||
            (() => {
              try {
                const seg = new URL(installerUrl).pathname.split('/').pop();
                return seg && /\.(exe|msi|msix|appx|msixbundle|appxbundle|zip|7z)$/i.test(seg)
                  ? seg
                  : `${appName}-${fallbackVersion || 'setup'}-x64.exe`;
              } catch {
                return `${appName}-${fallbackVersion || 'setup'}-x64.exe`;
              }
            })()
        );
        const lower = derivedName.toLowerCase();
        const kind = lower.endsWith('.msi')
          ? 'msi'
          : lower.endsWith('.msix')
            ? 'msix'
            : lower.endsWith('.zip')
              ? 'zip'
              : lower.endsWith('.7z')
                ? '7z'
                : 'exe';

        res.json({
          source: 'official',
          version: fallbackVersion || 'latest',
          publishedAt: null,
          releaseUrl: repoUrl || installerUrl,
          release: null,
          asset: {
            id: 0,
            name: derivedName,
            size: 0,
            downloadCount: 0,
            browserDownloadUrl: installerUrl,
            contentType: 'application/octet-stream',
            kind,
            arch: 'x64',
            portable: /portable/i.test(lower),
            priority: 100,
          },
        });
        return;
      }

      const sourceArchive = ghParsed
        ? await resolveGitHubSourceArchive(ghParsed.owner, ghParsed.repo)
        : null;

      res.json({
        source: ghParsed ? 'github' : null,
        version: fallbackVersion || null,
        publishedAt: null,
        releaseUrl: repoUrl || null,
        release: null,
        asset: null,
        sourceArchive,
      });
    } catch (err) {
      console.error('Resolve artifact error:', err);
      res.status(502).json({ error: 'Unable to resolve Windows installer artifact.' });
    }
  });

  // Live GitHub release & Windows artifact inspector
  app.get('/api/github/release/:owner/:repo', async (req: Request, res: Response) => {
    const owner = String(req.params.owner ?? '');
    const repo = String(req.params.repo ?? '');
    if (!SAFE_SEGMENT.test(owner) || !SAFE_SEGMENT.test(repo) || owner === '..' || repo === '..') {
      res.status(400).json({ error: 'Invalid repository identifier.' });
      return;
    }

    try {
      const release = await fetchLatestRelease(owner, repo);
      if (!release) {
        res.json({ release: null });
        return;
      }
      res.json({ release });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Release lookup failed.';
      if (msg.includes('403') || msg.includes('429')) {
        res.status(429).json({
          error: 'GitHub rate limit reached. Wait a moment or set GITHUB_TOKEN.',
        });
        return;
      }
      res.status(502).json({ error: msg });
    }
  });

  // Batch auto-update checker for installed or catalog repositories
  app.post('/api/updates/check', async (req: Request, res: Response) => {
    const rawApps = Array.isArray(req.body?.apps) ? req.body.apps : null;
    if (!rawApps) {
      res.status(400).json({ error: 'Expected apps array.' });
      return;
    }

    interface UpdateTarget {
      id: string;
      owner: string;
      repo: string;
      repoUrl?: string;
      currentVersion: string;
    }

    const targets: UpdateTarget[] = rawApps
      .slice(0, 80)
      .map((item: unknown): UpdateTarget => {
        const entry = item as Partial<UpdateTarget>;
        return {
          id: String(entry.id ?? ''),
          owner: String(entry.owner ?? ''),
          repo: String(entry.repo ?? ''),
          repoUrl: entry.repoUrl ? String(entry.repoUrl) : undefined,
          currentVersion: String(entry.currentVersion ?? ''),
        };
      })
      .filter((t: UpdateTarget) => {
        if (!t.id) return false;
        if (t.repoUrl && parseGitLabProjectPath(t.repoUrl)) return true;
        return (
          SAFE_SEGMENT.test(t.owner) &&
          SAFE_SEGMENT.test(t.repo) &&
          t.owner !== '..' &&
          t.repo !== '..'
        );
      });

    const results: Array<{
      id: string;
      latestVersion: string | null;
      hasUpdate: boolean;
      publishedAt: string | null;
      releaseUrl: string | null;
      recommendedAsset: GitHubReleaseInfo['recommendedAsset'];
      error?: string;
    }> = [];

    // Bounded concurrency (4 at a time)
    for (let i = 0; i < targets.length; i += 4) {
      const chunk = targets.slice(i, i + 4);
      const settled = await Promise.all(
        chunk.map(async (target: UpdateTarget) => {
          try {
            const glPath = target.repoUrl ? parseGitLabProjectPath(target.repoUrl) : null;
            const release = glPath
              ? await fetchGitLabRelease(glPath)
              : await fetchLatestRelease(target.owner, target.repo);
            if (!release) {
              return {
                id: target.id,
                latestVersion: null,
                hasUpdate: false,
                publishedAt: null,
                releaseUrl: null,
                recommendedAsset: null,
              };
            }
            const cmp = compareVersions(release.version, target.currentVersion);
            return {
              id: target.id,
              latestVersion: release.version,
              hasUpdate: cmp > 0,
              publishedAt: release.publishedAt,
              releaseUrl: release.htmlUrl,
              recommendedAsset: release.recommendedAsset,
            };
          } catch (err) {
            return {
              id: target.id,
              latestVersion: null,
              hasUpdate: false,
              publishedAt: null,
              releaseUrl: null,
              recommendedAsset: null,
              error: err instanceof Error ? err.message : 'Check failed',
            };
          }
        })
      );
      results.push(...settled);
    }

    res.json({ checkedAt: new Date().toISOString(), results });
  });

  // Streaming artifact proxy with Range (Pause/Resume) and Abort (Cancel) support
  app.get('/api/github/download', async (req: Request, res: Response) => {
    const rawUrl = String(req.query.url ?? '').trim();
    const rawName = String(req.query.name ?? '').trim();

    if (!rawUrl || !isAllowedDownloadUrl(rawUrl)) {
      res.status(400).json({ error: 'Only verified HTTPS open-source release URLs are permitted.' });
      return;
    }

    const filename = sanitizeFilename(
      rawName || new URL(rawUrl).pathname.split('/').pop() || 'artifact.exe'
    );
    const abortController = new AbortController();

    res.on('close', () => {
      if (!res.writableEnded) {
        abortController.abort();
      }
    });

    try {
      const rangeHeader = req.headers.range;
      const upstream = await fetchAllowedDownload(rawUrl, rangeHeader, abortController.signal);

      if (!upstream.ok && upstream.status !== 206) {
        res.status(upstream.status === 404 ? 404 : 502).json({
          error: `Upstream download returned HTTP ${upstream.status}.`,
        });
        return;
      }

      res.status(upstream.status);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-Accel-Buffering', 'no');
      const asciiFilename = filename.replace(/[^\x20-\x7E]/g, '_').replace(/["\\]/g, '_');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${asciiFilename}"; filename*=UTF-8''${encodeURIComponent(filename)}`
      );
      res.setHeader('Content-Type', upstream.headers.get('content-type') || 'application/octet-stream');
      res.setHeader('Accept-Ranges', 'bytes');

      const contentLength = upstream.headers.get('content-length');
      if (contentLength) {
        res.setHeader('Content-Length', contentLength);
      }
      const contentRange = upstream.headers.get('content-range');
      if (contentRange) {
        res.setHeader('Content-Range', contentRange);
      }

      if (!upstream.body) {
        res.end();
        return;
      }

      const nodeStream = Readable.fromWeb(upstream.body as unknown as Parameters<typeof Readable.fromWeb>[0]);
      nodeStream.on('error', () => {
        if (!res.headersSent) {
          res.status(502).end();
        } else {
          res.destroy();
        }
      });
      nodeStream.pipe(res);
    } catch (err) {
      if (abortController.signal.aborted) {
        return;
      }
      console.error('Download proxy error:', err);
      const rawMsg = err instanceof Error ? err.message : '';
      const reason =
        rawMsg.startsWith('Blocked ') || rawMsg === 'Too many redirects' || rawMsg === 'Redirect without location header'
          ? rawMsg
          : 'Unable to stream installer artifact from upstream host.';
      if (!res.headersSent) {
        res.status(502).json({ error: reason });
      }
    }
  });

  return app;
}

export async function startServer(options: { port?: number; host?: string; staticDir?: string } = {}) {
  const app = createApp();
  const port = options.port ?? PORT;
  if (options.staticDir || isProduction) {
    const distPath = options.staticDir ?? path.resolve(__dirname, 'dist');
    const indexPath = path.join(distPath, 'index.html');
    if (fs.existsSync(indexPath)) {
      app.use(express.static(distPath, { fallthrough: true, index: false }));
      app.get('*', (req, res, next) => {
        // Only serve the SPA shell for browser navigations, never for missing JS/CSS/images.
        if (!req.accepts('html') || path.extname(req.path)) {
          res.status(404).type('text/plain').send('Not found');
          return;
        }
        res.sendFile(indexPath, (error) => {
          if (error) next(error);
        });
      });
    }
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({ server: { middlewareMode: true }, appType: 'spa' });
    app.use(vite.middlewares);
  }
  const host = options.host ?? '0.0.0.0';
  const server = app.listen(port, host);
  await new Promise<void>((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  const address = server.address();
  const actualPort = address && typeof address === 'object' ? address.port : port;
  console.log(`N-Droid server running on http://${host}:${actualPort}`);
  return server;
}

const invokedPath = process.argv[1] ? path.resolve(process.argv[1]) : '';
if (invokedPath === __filename && !process.env.VERCEL) {
  void startServer().catch((err) => {
    console.error('Fatal server startup error:', err);
    process.exit(1);
  });
}
