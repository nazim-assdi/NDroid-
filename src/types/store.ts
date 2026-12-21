export type AppCategory =
  | 'Productivity'
  | 'Development'
  | 'Media & Audio'
  | 'Graphics & 3D'
  | 'Utilities'
  | 'Privacy & Network';

export type PackageManager = 'winget' | 'scoop' | 'choco';

export type InstallScope = 'user' | 'machine';

export type ScriptFormat = 'ps1' | 'cmd' | 'oneliner';

export type ThemeMode = 'light' | 'dark' | 'system';

export type SortOption = 'featured' | 'rating' | 'updated' | 'name' | 'size';

export type LicenseFilter = 'all' | 'MIT' | 'GPL-3.0' | 'GPL-2.0' | 'Apache-2.0' | 'MPL-2.0' | 'LGPL-2.1' | 'BSD-3-Clause';

export type ArchOption = 'all' | 'x64' | 'ARM64' | 'Portable';

export type RouteName =
  | 'home'
  | 'catalog'
  | 'explore'
  | 'detail'
  | 'downloads'
  | 'queue'
  | 'library'
  | 'settings';

export interface RouteEntry {
  name: RouteName;
  appId?: string;
  category?: AppCategory | 'All';
  owner?: string;
  repo?: string;
}

export interface PrivacyNote {
  label: string;
  detail: string;
  positive: boolean;
}

export interface AppRelease {
  version: string;
  date: string;
  notes: string[];
}

export interface StoreApp {
  id: string;
  name: string;
  publisher: string;
  category: AppCategory;
  summary: string;
  description: string;
  version: string;
  updatedAt: string;
  sizeMB: number;
  license: Exclude<LicenseFilter, 'all'> | 'Unlicense' | 'BSL-1.0' | string;
  rating: number;
  reviewsCount: number;
  wingetId: string;
  scoopPkg?: string;
  chocoId?: string;
  repoUrl: string;
  homepageUrl: string;
  installerUrl?: string;
  installerFileName?: string;
  sourceType?: 'github' | 'gitlab' | 'codeberg' | 'sourceforge' | 'official';
  architectures: Array<'x64' | 'ARM64' | 'Portable'>;
  windowsMin: string;
  tags: string[];
  accentColor: string;
  featured?: boolean;
  isCustom?: boolean;
  isOnlineRepo?: boolean;
  highlights: string[];
  privacyNotes: PrivacyNote[];
  releases: AppRelease[];
}

export interface PresetBundle {
  id: string;
  name: string;
  tagline: string;
  description: string;
  appIds: string[];
}

export interface StorePreferences {
  theme: ThemeMode;
  packageManager: PackageManager;
  installScope: InstallScope;
  silentInstall: boolean;
  acceptAgreements: boolean;
  catalogView: 'grid' | 'list';
  autoCheckUpdates: boolean;
  autoInstallAfterDownload: boolean;
}

export type DownloadStatus =
  | 'resolving'
  | 'downloading'
  | 'paused'
  | 'installing'
  | 'completed'
  | 'canceled'
  | 'error';

export interface DownloadItem {
  id: string;
  appId: string;
  appName: string;
  appAccent: string;
  fileName: string;
  version: string;
  url: string;
  proxyUrl: string;
  status: DownloadStatus;
  receivedBytes: number;
  totalBytes: number;
  speedBps: number;
  etaText: string;
  errorMessage?: string;
  startedAt: number;
  completedAt?: number;
  supportsResume: boolean;
  objectUrl?: string;
  isUpdate?: boolean;
  isSourceArchive?: boolean;
  fallbackDownloadUrl?: string;
  fallbackFileName?: string;
  autoInstall?: boolean;
}

export interface UpdateInfo {
  id: string;
  latestVersion: string | null;
  hasUpdate: boolean;
  publishedAt: string | null;
  releaseUrl: string | null;
  recommendedAssetName?: string | null;
  recommendedAssetUrl?: string | null;
  recommendedAssetSize?: number | null;
  checkedAt: string;
  error?: string;
}

export interface CustomAppInput {
  name: string;
  publisher: string;
  category: AppCategory;
  summary: string;
  wingetId: string;
  scoopPkg?: string;
  chocoId?: string;
  license: StoreApp['license'];
  version: string;
  sizeMB: string;
  repoUrl: string;
  portable: boolean;
}

export interface HeroSlide {
  id: string;
  appId?: string;
  bundleId?: string;
  kicker: string;
  title: string;
  subtitle: string;
  primaryLabel: string;
  secondaryLabel: string;
  imageSrc: string;
  imageAlt: string;
}
