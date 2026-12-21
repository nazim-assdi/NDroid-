export interface ParsedGitHubRepo {
  owner: string;
  repo: string;
}

export interface ReleaseAssetInfo {
  id: number;
  name: string;
  size: number;
  downloadCount: number;
  browserDownloadUrl: string;
  contentType: string;
  kind: 'exe' | 'msi' | 'msix' | 'zip' | '7z' | 'other';
  arch: 'x64' | 'ARM64' | 'x86' | 'Universal';
  portable: boolean;
  priority: number;
}

export interface GitHubReleaseInfo {
  tagName: string;
  version: string;
  name: string;
  body: string;
  publishedAt: string;
  htmlUrl: string;
  prerelease: boolean;
  assets: ReleaseAssetInfo[];
  recommendedAsset: ReleaseAssetInfo | null;
}

export interface OnlineRepoSummary {
  id: number | string;
  source?: 'github' | 'gitlab';
  fullName: string;
  owner: string;
  repo: string;
  description: string;
  stars: number;
  forks: number;
  language: string;
  license: string;
  updatedAt: string;
  htmlUrl: string;
  homepage: string;
  topics: string[];
  avatarUrl: string;
}

export const ALLOWED_DOWNLOAD_HOSTS = new Set([
  'github.com',
  'objects.githubusercontent.com',
  'release-assets.githubusercontent.com',
  'codeload.github.com',
  'gitlab.com',
  'codeberg.org',
  'sourceforge.net',
  'downloads.sourceforge.net',
  'www.7-zip.org',
  'get.videolan.org',
  'download.videolan.org',
  'download.blender.org',
  'download.mozilla.org',
  'download-installer.cdn.mozilla.net',
  'download.documentfoundation.org',
  'downloadarchive.documentfoundation.org',
  'download.gimp.org',
  'download.kde.org',
  'cdn.kde.org',
  'inkscape.org',
  'nodejs.org',
  'www.python.org',
  'www.sumatrapdfreader.org',
  'files.sumatrapdfreader.org',
  'download.zotero.org',
  'download.nextcloud.com',
  'download.wireguard.com',
  'mirrors.kodi.tv',
]);

// Official GeoIP mirror redirectors whose HTTPS redirects may point to regional public mirrors
export const ALLOWED_REDIRECTOR_HOSTS = new Set([
  'download.videolan.org',
  'get.videolan.org',
  'download.gimp.org',
  'download.documentfoundation.org',
  'download.kde.org',
  'sourceforge.net',
  'downloads.sourceforge.net',
  'download.mozilla.org',
  'www.sumatrapdfreader.org',
  'mirrors.kodi.tv',
]);

export function isTrustedDownloadHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (ALLOWED_DOWNLOAD_HOSTS.has(lower)) return true;
  if (lower.endsWith('.dl.sourceforge.net')) return true;
  if (lower.endsWith('.cdn.mozilla.net')) return true;
  if (
    lower === 'release-assets.githubusercontent.com' ||
    lower === 'objects.githubusercontent.com' ||
    /^github-production-release-asset-[a-z0-9-]+\.s3\.amazonaws\.com$/.test(lower)
  ) {
    return true;
  }
  return false;
}

export function isPublicIpAddress(ip: string): boolean {
  const raw = ip.trim().toLowerCase();
  if (!raw) return false;

  // Handle IPv4-mapped IPv6 addresses (e.g. ::ffff:127.0.0.1)
  if (raw.startsWith('::ffff:')) {
    const mapped = raw.slice(7);
    if (mapped.includes('.')) {
      return isPublicIpAddress(mapped);
    }
    return false;
  }

  // IPv4 checks
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(raw)) {
    const octets = raw.split('.').map((n) => Number.parseInt(n, 10));
    if (octets.some((o) => Number.isNaN(o) || o < 0 || o > 255)) return false;
    const [a, b] = octets;
    if (a === 0 || a === 10 || a === 127) return false; // unspecified, private, loopback
    if (a === 169 && b === 254) return false; // link-local / cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return false; // private
    if (a === 192 && b === 168) return false; // private
    if (a === 100 && b >= 64 && b <= 127) return false; // CGNAT
    if (a >= 224) return false; // multicast / reserved
    return true;
  }

  // IPv6 checks
  if (raw.includes(':')) {
    if (raw === '::' || raw === '::1') return false;
    if (raw.startsWith('fc') || raw.startsWith('fd')) return false; // unique local fc00::/7
    if (raw.startsWith('fe8') || raw.startsWith('fe9') || raw.startsWith('fea') || raw.startsWith('feb')) {
      return false; // link-local fe80::/10
    }
    if (raw.startsWith('ff')) return false; // multicast
    return true;
  }

  return false;
}

export function parseRepoFromUrl(urlStr: string): ParsedGitHubRepo | null {
  try {
    const parsed = new URL(urlStr.trim());
    if (parsed.protocol !== 'https:') return null;
    if (parsed.hostname !== 'github.com' && parsed.hostname !== 'www.github.com') {
      return null;
    }
    const parts = parsed.pathname.split('/').filter(Boolean);
    if (parts.length < 2) return null;
    const owner = parts[0];
    const repo = parts[1].replace(/\.git$/i, '');
    const safeSegment = /^[A-Za-z0-9._-]+$/;
    if (!safeSegment.test(owner) || !safeSegment.test(repo)) return null;
    if (owner === '.' || owner === '..' || repo === '.' || repo === '..') return null;
    return { owner, repo };
  } catch {
    return null;
  }
}

export function parseGitLabProjectPath(urlStr: string): string | null {
  try {
    const parsed = new URL(urlStr.trim());
    if (parsed.protocol !== 'https:') return null;
    if (parsed.hostname !== 'gitlab.com' && parsed.hostname !== 'www.gitlab.com') {
      return null;
    }
    const allParts = parsed.pathname.split('/').filter(Boolean);
    const markerIndex = allParts.indexOf('-');
    const parts = markerIndex >= 0 ? allParts.slice(0, markerIndex) : allParts;
    if (parts.length < 2 || parts.length > 12) return null;
    const safeSegment = /^[A-Za-z0-9._-]+$/;
    const cleanParts = parts.map((p, index) =>
      index === parts.length - 1 ? p.replace(/\.git$/i, '') : p
    );
    if (cleanParts.some((p) => !safeSegment.test(p) || p === '.' || p === '..')) {
      return null;
    }
    return cleanParts.join('/');
  } catch {
    return null;
  }
}

export function normalizeVersion(raw: string): string {
  const trimmed = raw.trim();
  const stripped = trimmed.replace(/^(release|ver|version|v)[._-\s]*/i, '');
  const underscoreMatch = stripped.match(/(\d+)[._](\d+)(?:[._](\d+))?(?:[._](\d+))?/);
  if (underscoreMatch && /^[A-Za-z]+[._-]\d/.test(stripped)) {
    return underscoreMatch.slice(1).filter(Boolean).join('.');
  }
  return stripped.split(/[^0-9A-Za-z.+-]/)[0] || '';
}

export function compareVersions(a: string, b: string): number {
  const cleanA = normalizeVersion(a).split('-')[0];
  const cleanB = normalizeVersion(b).split('-')[0];

  const partsA = cleanA.split('.').map((p) => Number.parseInt(p, 10));
  const partsB = cleanB.split('.').map((p) => Number.parseInt(p, 10));

  if (partsA.some(Number.isNaN) || partsB.some(Number.isNaN)) {
    return cleanA.localeCompare(cleanB, undefined, { numeric: true });
  }

  const maxLen = Math.max(partsA.length, partsB.length);
  for (let i = 0; i < maxLen; i += 1) {
    const numA = partsA[i] ?? 0;
    const numB = partsB[i] ?? 0;
    if (numA !== numB) {
      return numA > numB ? 1 : -1;
    }
  }
  return 0;
}

export function classifyAsset(raw: {
  id: number;
  name: string;
  size: number;
  download_count?: number;
  browser_download_url: string;
  content_type?: string;
}): ReleaseAssetInfo | null {
  const lower = raw.name.toLowerCase();

  // Exclude clearly non-Windows artifacts
  const nonWinPatterns = [
    '.dmg',
    '.pkg',
    '.appimage',
    '.deb',
    '.rpm',
    '.tar.gz',
    '.tar.xz',
    '.tar.bz2',
    '.apk',
    '.ipa',
    'macos',
    'darwin',
    'osx',
    'linux',
    'ubuntu',
    'fedora',
    'android',
    'freebsd',
    '.sha256',
    '.sha512',
    '.md5',
    '.sig',
    '.asc',
    '.blockmap',
    '.pdb',
  ];
  if (nonWinPatterns.some((pat) => lower.includes(pat))) {
    return null;
  }

  let kind: ReleaseAssetInfo['kind'] = 'other';
  if (lower.endsWith('.exe')) kind = 'exe';
  else if (lower.endsWith('.msi')) kind = 'msi';
  else if (lower.endsWith('.msix') || lower.endsWith('.appx') || lower.endsWith('.msixbundle') || lower.endsWith('.appxbundle')) {
    kind = 'msix';
  } else if (lower.endsWith('.zip')) kind = 'zip';
  else if (lower.endsWith('.7z')) kind = '7z';
  else return null;

  let arch: ReleaseAssetInfo['arch'] = 'Universal';
  if (/(arm64|aarch64)/i.test(lower)) arch = 'ARM64';
  else if (/(x86_64|amd64|win64|x64|-64\b|_64\b)/i.test(lower)) arch = 'x64';
  else if (/(win32|ia32|i386|x86|-32\b|_32\b)/i.test(lower)) arch = 'x86';

  const isWinExplicit = /(win|windows|msvc|mingw|setup|installer)/i.test(lower);
  const portable = /portable/i.test(lower);

  // Only include .zip/.7z if they look Windows-related or generic
  if ((kind === 'zip' || kind === '7z') && !isWinExplicit && arch === 'Universal' && !portable) {
    return null;
  }

  let priority = 0;
  if (kind === 'exe') priority += 50;
  else if (kind === 'msi') priority += 45;
  else if (kind === 'msix') priority += 38;
  else if (kind === 'zip') priority += 22;
  else if (kind === '7z') priority += 18;

  if (arch === 'x64') priority += 25;
  else if (arch === 'Universal') priority += 12;
  else if (arch === 'ARM64') priority += 10;
  else priority += 4;

  if (/(setup|installer|install)/i.test(lower)) priority += 15;
  if (isWinExplicit) priority += 10;
  if (portable) priority += 4;

  return {
    id: raw.id,
    name: raw.name,
    size: raw.size,
    downloadCount: raw.download_count ?? 0,
    browserDownloadUrl: raw.browser_download_url,
    contentType: raw.content_type || 'application/octet-stream',
    kind,
    arch,
    portable,
    priority,
  };
}

export function parseGitHubExpandedAssetsHtml(
  html: string,
  owner: string,
  repo: string,
  tagName: string
): ReleaseAssetInfo[] {
  const safeOwner = owner.toLowerCase();
  const safeRepo = repo.toLowerCase();
  const seen = new Set<string>();
  const assets: ReleaseAssetInfo[] = [];
  const hrefRegex = /href="(\/[^"]+\/releases\/download\/[^"]+)"/gi;
  let match: RegExpExecArray | null;
  let idx = 1;

  while ((match = hrefRegex.exec(html)) !== null) {
    const rawHref = match[1].replace(/&amp;/g, '&');
    const parts = rawHref.split('/').filter(Boolean);
    if (parts.length < 5) continue;
    if (parts[0].toLowerCase() !== safeOwner || parts[1].toLowerCase() !== safeRepo) continue;
    if (parts[2] !== 'releases' || parts[3] !== 'download') continue;

    const fullUrl = `https://github.com${rawHref}`;
    if (seen.has(fullUrl) || !isAllowedDownloadUrl(fullUrl)) continue;
    seen.add(fullUrl);

    const rawFile = parts[parts.length - 1].split('?')[0];
    let decodedName = rawFile;
    try {
      decodedName = decodeURIComponent(rawFile);
    } catch {
      decodedName = rawFile;
    }

    const classified = classifyAsset({
      id: idx++,
      name: decodedName,
      size: 0,
      download_count: 0,
      browser_download_url: fullUrl,
      content_type: 'application/octet-stream',
    });
    if (classified) {
      assets.push(classified);
    }
  }

  void tagName;
  return assets.sort((a, b) => b.priority - a.priority || a.name.localeCompare(b.name));
}

export function isAllowedDownloadUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password) return false;
    if (parsed.port && parsed.port !== '443') return false;
    return isTrustedDownloadHost(parsed.hostname);
  } catch {
    return false;
  }
}

export function sanitizeFilename(name: string): string {
  const cleaned = name
    .replace(/[/\\?%*:|"<>]/g, '_')
    .replace(/[\r\n\0]/g, '')
    .trim();
  return cleaned.slice(0, 140) || 'artifact.bin';
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  let idx = 0;
  let value = bytes;
  while (value >= 1024 && idx < units.length - 1) {
    value /= 1024;
    idx += 1;
  }
  return `${idx === 0 ? Math.round(value) : value.toFixed(value >= 100 ? 0 : 1)} ${units[idx]}`;
}

export function formatSpeed(bytesPerSec: number): string {
  if (!Number.isFinite(bytesPerSec) || bytesPerSec <= 0) return '0 KB/s';
  if (bytesPerSec >= 1024 * 1024) {
    return `${(bytesPerSec / (1024 * 1024)).toFixed(1)} MB/s`;
  }
  return `${Math.round(bytesPerSec / 1024)} KB/s`;
}

export function formatEta(remainingBytes: number, bytesPerSec: number): string {
  if (!Number.isFinite(remainingBytes) || !Number.isFinite(bytesPerSec) || bytesPerSec <= 0 || remainingBytes <= 0) {
    return '—';
  }
  const seconds = Math.ceil(remainingBytes / bytesPerSec);
  if (seconds < 60) return `${seconds}s`;
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  if (mins < 60) return `${mins}m ${String(secs).padStart(2, '0')}s`;
  const hours = Math.floor(mins / 60);
  return `${hours}h ${mins % 60}m`;
}
