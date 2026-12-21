import type {
  AppCategory,
  ArchOption,
  CustomAppInput,
  InstallScope,
  LicenseFilter,
  PackageManager,
  ScriptFormat,
  SortOption,
  StoreApp,
} from '../types/store';

export interface FilterCriteria {
  query: string;
  category: AppCategory | 'All';
  license: LicenseFilter;
  arch: ArchOption;
  sort: SortOption;
}

export function formatSizeMB(sizeMB: number): string {
  if (!Number.isFinite(sizeMB) || sizeMB <= 0) return '—';
  if (sizeMB >= 1024) {
    return `${(sizeMB / 1024).toFixed(2)} GB`;
  }
  if (sizeMB < 1) {
    return `${Math.round(sizeMB * 1024)} KB`;
  }
  return `${Math.round(sizeMB)} MB`;
}

export function formatCount(count: number): string {
  if (count >= 1000) {
    return `${(count / 1000).toFixed(count >= 10000 ? 0 : 1)}k`;
  }
  return String(count);
}

export function filterAndSortApps(apps: StoreApp[], criteria: FilterCriteria): StoreApp[] {
  const normalizedQuery = criteria.query.trim().toLowerCase();

  const filtered = apps.filter((app) => {
    if (criteria.category !== 'All' && app.category !== criteria.category) {
      return false;
    }
    if (criteria.license !== 'all' && app.license !== criteria.license) {
      return false;
    }
    if (criteria.arch !== 'all' && !app.architectures.includes(criteria.arch)) {
      return false;
    }
    if (!normalizedQuery) return true;

    const haystack = [
      app.name,
      app.publisher,
      app.category,
      app.summary,
      app.wingetId,
      app.license,
      ...app.tags,
    ]
      .join(' ')
      .toLowerCase();

    return haystack.includes(normalizedQuery);
  });

  const sorted = [...filtered];
  switch (criteria.sort) {
    case 'rating':
      sorted.sort((a, b) => b.rating - a.rating || b.reviewsCount - a.reviewsCount);
      break;
    case 'updated':
      sorted.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      break;
    case 'name':
      sorted.sort((a, b) => a.name.localeCompare(b.name));
      break;
    case 'size':
      sorted.sort((a, b) => a.sizeMB - b.sizeMB);
      break;
    case 'featured':
    default:
      sorted.sort((a, b) => {
        const featDiff = Number(Boolean(b.featured)) - Number(Boolean(a.featured));
        if (featDiff !== 0) return featDiff;
        return b.reviewsCount - a.reviewsCount;
      });
      break;
  }

  return sorted;
}

export interface CommandOptions {
  manager: PackageManager;
  scope: InstallScope;
  silent: boolean;
  acceptAgreements: boolean;
}

const WINGET_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._+-]{0,255}$/;
const SCOOP_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._+-]{0,127}(?:\/[A-Za-z0-9][A-Za-z0-9._+-]{0,127})?$/;
const CHOCO_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;

export function isValidPackageManagerId(manager: PackageManager, value: string | undefined | null): boolean {
  const id = typeof value === 'string' ? value.trim() : '';
  if (!id || id.includes('..')) return false;
  if (manager === 'winget') return id.includes('.') && WINGET_ID_PATTERN.test(id) && !id.endsWith('.');
  if (manager === 'scoop') return SCOOP_ID_PATTERN.test(id) && !id.endsWith('/') && !id.endsWith('.');
  return CHOCO_ID_PATTERN.test(id) && !id.endsWith('.');
}

function safeScriptLabel(value: string): string {
  return value.replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/[^A-Za-z0-9 ._()\-]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 100) || 'Application';
}

function packageIdOrEmpty(value: string | undefined | null, valid: (id: string) => boolean): string {
  const id = typeof value === 'string' ? value.trim() : '';
  return id && valid(id) ? id : '';
}

export function buildInstallCommand(app: StoreApp, options: CommandOptions): string {
  const { manager, scope, silent, acceptAgreements } = options;

  if (manager === 'scoop') {
    const pkg = packageIdOrEmpty(app.scoopPkg || app.id, (id) => isValidPackageManagerId('scoop', id));
    if (!pkg) return '';
    const globalFlag = scope === 'machine' ? ' --global' : '';
    return `scoop install ${pkg}${globalFlag}`;
  }

  if (manager === 'choco') {
    const pkg = packageIdOrEmpty(app.chocoId || app.id, (id) => isValidPackageManagerId('choco', id));
    if (!pkg) return '';
    const yesFlag = acceptAgreements ? ' -y' : '';
    const silentFlag = silent ? ' --limit-output' : '';
    return `choco install ${pkg}${yesFlag}${silentFlag}`;
  }

  const wingetId = packageIdOrEmpty(app.wingetId, (id) => isValidPackageManagerId('winget', id));
  if (!wingetId) return '';
  const parts = ['winget', 'install', '--id', wingetId, '-e'];
  if (scope === 'user' || scope === 'machine') {
    parts.push('--scope', scope);
  }
  if (silent) {
    parts.push('--silent');
  }
  if (acceptAgreements) {
    parts.push('--accept-package-agreements', '--accept-source-agreements');
  }
  return parts.join(' ');
}

export function buildBatchScript(
  apps: StoreApp[],
  format: ScriptFormat,
  options: CommandOptions
): string {
  if (apps.length === 0) {
    return '# Select at least one application to generate an install script.';
  }

  const generated = apps.map((app) => ({
    name: app.name,
    version: app.version,
    cmd: buildInstallCommand(app, options),
  }));
  const commands = generated.filter((entry) => Boolean(entry.cmd));
  const skipped = generated.filter((entry) => !entry.cmd);

  if (format === 'oneliner') {
    const sep = options.manager === 'winget' ? ' && ' : '; ';
    const runnable = commands.map((entry) => entry.cmd).join(sep);
    if (!runnable) return '# No selected app has a valid package ID for this package manager.';
    return skipped.length
      ? `# Skipped ${skipped.length} app(s) without a valid ${options.manager} package ID.\n${runnable}`
      : runnable;
  }

  if (format === 'cmd') {
    const lines = [
      '@echo off',
      'setlocal',
      `title N-Droid Batch Installer (${options.manager})`,
      `echo Installing ${commands.length} open-source app${commands.length === 1 ? '' : 's'} via ${options.manager}...`,
      'echo.',
      ...skipped.map((entry) => `echo Skipped ${safeScriptLabel(entry.name)}: no valid ${options.manager} package ID.`),
    ];
    for (const [index, entry] of commands.entries()) {
      lines.push(`echo [${index + 1}/${commands.length}] ${safeScriptLabel(entry.name)} (${safeScriptLabel(entry.version)})`);
      lines.push(entry.cmd);
      lines.push('');
    }
    lines.push('echo All queued packages processed.');
    lines.push('pause');
    return lines.join('\r\n');
  }

  const lines = [
    '# N-Droid Open-Source Windows Batch Installer',
    `# Package manager: ${options.manager} | Scope: ${options.scope} | Packages: ${commands.length}`,
    '$ErrorActionPreference = "Continue"',
    ...skipped.map((entry) => `# Skipped ${safeScriptLabel(entry.name)}: no valid ${options.manager} package ID.`),
    '',
  ];

  if (options.manager === 'scoop') {
    lines.push('# Ensure Scoop extras bucket is available');
    lines.push('if (Get-Command scoop -ErrorAction SilentlyContinue) {');
    lines.push('  scoop bucket add extras | Out-Null');
    lines.push('}');
    lines.push('');
  }

  lines.push('$failed = @()');
  lines.push('');

  for (const [index, entry] of commands.entries()) {
    lines.push(
      `Write-Host "[${index + 1}/${commands.length}] Installing ${safeScriptLabel(entry.name)} ${safeScriptLabel(entry.version)}..." -ForegroundColor Cyan`
    );
    lines.push(entry.cmd);
    lines.push(`if ($LASTEXITCODE -ne 0) { $failed += "${safeScriptLabel(entry.name)}" }`);
    lines.push('');
  }

  if (skipped.length > 0) {
    lines.push(`Write-Host "Skipped ${skipped.length} app(s) without valid ${options.manager} package IDs." -ForegroundColor Yellow`);
    lines.push('');
  }

  lines.push('if ($failed.Count -eq 0) {');
  lines.push('  Write-Host "All packages installed successfully." -ForegroundColor Green');
  lines.push('} else {');
  lines.push('  Write-Host ("Completed with issues: " + ($failed -join ", ")) -ForegroundColor Yellow');
  lines.push('}');

  return lines.join('\n');
}

export function computeTotalSizeMB(apps: StoreApp[]): number {
  return Math.round(apps.reduce((sum, app) => sum + (Number.isFinite(app.sizeMB) ? app.sizeMB : 0), 0));
}

export function getRelatedApps(target: StoreApp, catalog: StoreApp[], limit = 4): StoreApp[] {
  const targetTags = new Set(target.tags.map((t) => t.toLowerCase()));

  return catalog
    .filter((app) => app.id !== target.id)
    .map((app) => {
      let score = 0;
      if (app.category === target.category) score += 4;
      for (const tag of app.tags) {
        if (targetTags.has(tag.toLowerCase())) score += 2;
      }
      if (app.license === target.license) score += 1;
      return { app, score };
    })
    .sort((a, b) => b.score - a.score || b.app.rating - a.app.rating)
    .slice(0, limit)
    .map((entry) => entry.app);
}

export interface ValidationResult {
  valid: boolean;
  errors: Partial<Record<keyof CustomAppInput, string>>;
}

export function validateCustomApp(input: CustomAppInput): ValidationResult {
  const errors: Partial<Record<keyof CustomAppInput, string>> = {};

  if (!input.name.trim() || input.name.trim().length < 2) {
    errors.name = 'Enter an app name (at least 2 characters).';
  }

  if (!input.publisher.trim() || input.publisher.trim().length < 2) {
    errors.publisher = 'Enter the publisher or maintainer name.';
  }

  if (!input.summary.trim() || input.summary.trim().length < 10) {
    errors.summary = 'Provide a short summary (at least 10 characters).';
  }

  if (!isValidPackageManagerId('winget', input.wingetId)) {
    errors.wingetId = 'Use a valid Winget ID format such as Publisher.AppName.';
    errors.wingetId = 'Use a valid Winget ID format such as Publisher.AppName.';
  }
  if (input.scoopPkg?.trim() && !isValidPackageManagerId('scoop', input.scoopPkg)) {
    errors.scoopPkg = 'Use a safe Scoop package ID (letters, numbers, dots, dashes, underscores, and at most one bucket slash).';
  }
  if (input.chocoId?.trim() && !isValidPackageManagerId('choco', input.chocoId)) {
    errors.chocoId = 'Use a safe Chocolatey package ID containing only letters, numbers, dots, dashes, and underscores.';
  }

  const versionPattern = /^\d+(\.\d+){0,3}([+-][A-Za-z0-9.-]+)?$/;
  if (!versionPattern.test(input.version.trim())) {
    errors.version = 'Enter a valid version such as 1.4.2.';
  }

  const parsedSize = Number(input.sizeMB);
  if (!input.sizeMB.trim() || !Number.isFinite(parsedSize) || parsedSize <= 0 || parsedSize > 25000) {
    errors.sizeMB = 'Enter an installer size in MB between 0.1 and 25000.';
  }

  try {
    const url = new URL(input.repoUrl.trim());
    if (url.protocol !== 'https:') {
      errors.repoUrl = 'Repository URL must start with https://.';
    }
  } catch {
    errors.repoUrl = 'Enter a valid https:// repository URL.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function slugifyAppId(name: string): string {
  return (
    'custom-' +
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
  );
}
