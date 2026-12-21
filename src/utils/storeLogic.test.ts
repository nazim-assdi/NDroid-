import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildBatchScript,
  buildInstallCommand,
  computeTotalSizeMB,
  filterAndSortApps,
  formatSizeMB,
  getRelatedApps,
  isValidPackageManagerId,
  validateCustomApp,
} from './storeLogic';
import { INITIAL_APPS } from '../data/apps';
import type { StoreApp } from '../types/store';

const sampleApps: StoreApp[] = [
  {
    id: 'obs-studio',
    name: 'OBS Studio',
    publisher: 'OBS Project',
    category: 'Media & Audio',
    summary: 'Open-source video recording and live streaming studio.',
    description: 'Full studio compositor.',
    version: '31.0.1',
    updatedAt: '2026-11-12',
    sizeMB: 142,
    license: 'GPL-3.0',
    rating: 4.9,
    reviewsCount: 18400,
    wingetId: 'OBSProject.OBSStudio',
    scoopPkg: 'obs-studio',
    chocoId: 'obs-studio',
    repoUrl: 'https://github.com/obsproject/obs-studio',
    homepageUrl: 'https://obsproject.com',
    architectures: ['x64', 'Portable'],
    windowsMin: 'Windows 10 (20H2+)',
    tags: ['streaming', 'recording', 'video'],
    accentColor: '#302E38',
    featured: true,
    highlights: [],
    privacyNotes: [],
    releases: [],
  },
  {
    id: 'vscodium',
    name: 'VSCodium',
    publisher: 'VSCodium Contributors',
    category: 'Development',
    summary: 'Telemetry-free community build of VS Code.',
    description: 'Clean editor.',
    version: '1.96.2',
    updatedAt: '2026-12-08',
    sizeMB: 98,
    license: 'MIT',
    rating: 4.8,
    reviewsCount: 9200,
    wingetId: 'VSCodium.VSCodium',
    scoopPkg: 'vscodium',
    chocoId: 'vscodium',
    repoUrl: 'https://github.com/VSCodium/vscodium',
    homepageUrl: 'https://vscodium.com',
    architectures: ['x64', 'ARM64', 'Portable'],
    windowsMin: 'Windows 10',
    tags: ['editor', 'code', 'development'],
    accentColor: '#216093',
    featured: false,
    highlights: [],
    privacyNotes: [],
    releases: [],
  },
  {
    id: 'blender',
    name: 'Blender',
    publisher: 'Blender Foundation',
    category: 'Graphics & 3D',
    summary: 'Complete 3D modeling, sculpting, rendering, and video suite.',
    description: '3D creation.',
    version: '4.3.2',
    updatedAt: '2026-12-02',
    sizeMB: 368,
    license: 'GPL-3.0',
    rating: 4.9,
    reviewsCount: 24100,
    wingetId: 'BlenderFoundation.Blender',
    scoopPkg: 'blender',
    chocoId: 'blender',
    repoUrl: 'https://projects.blender.org/blender/blender',
    homepageUrl: 'https://blender.org',
    architectures: ['x64', 'ARM64', 'Portable'],
    windowsMin: 'Windows 10',
    tags: ['3d', 'video', 'rendering'],
    accentColor: '#EA7600',
    featured: true,
    highlights: [],
    privacyNotes: [],
    releases: [],
  },
];

test('formatSizeMB formats KB, MB, and GB accurately', () => {
  assert.equal(formatSizeMB(0.5), '512 KB');
  assert.equal(formatSizeMB(142), '142 MB');
  assert.equal(formatSizeMB(1536), '1.50 GB');
  assert.equal(formatSizeMB(0), '—');
});

test('filterAndSortApps filters by query, category, license, and arch', () => {
  const byQuery = filterAndSortApps(sampleApps, {
    query: 'obs',
    category: 'All',
    license: 'all',
    arch: 'all',
    sort: 'featured',
  });
  assert.deepEqual(byQuery.map((a) => a.id), ['obs-studio']);

  const byLicense = filterAndSortApps(sampleApps, {
    query: '',
    category: 'All',
    license: 'MIT',
    arch: 'all',
    sort: 'name',
  });
  assert.deepEqual(byLicense.map((a) => a.id), ['vscodium']);

  const bySize = filterAndSortApps(sampleApps, {
    query: '',
    category: 'All',
    license: 'all',
    arch: 'all',
    sort: 'size',
  });
  assert.deepEqual(bySize.map((a) => a.id), ['vscodium', 'obs-studio', 'blender']);

  const byArm = filterAndSortApps(sampleApps, {
    query: '',
    category: 'All',
    license: 'all',
    arch: 'ARM64',
    sort: 'name',
  });
  assert.deepEqual(byArm.map((a) => a.id), ['blender', 'vscodium']);
});

test('buildInstallCommand generates exact commands per package manager', () => {
  const wingetCmd = buildInstallCommand(sampleApps[0], {
    manager: 'winget',
    scope: 'user',
    silent: true,
    acceptAgreements: true,
  });
  assert.equal(
    wingetCmd,
    'winget install --id OBSProject.OBSStudio -e --scope user --silent --accept-package-agreements --accept-source-agreements'
  );

  const scoopCmd = buildInstallCommand(sampleApps[1], {
    manager: 'scoop',
    scope: 'machine',
    silent: false,
    acceptAgreements: false,
  });
  assert.equal(scoopCmd, 'scoop install vscodium --global');

  const chocoCmd = buildInstallCommand(sampleApps[2], {
    manager: 'choco',
    scope: 'machine',
    silent: true,
    acceptAgreements: true,
  });
  assert.equal(chocoCmd, 'choco install blender -y --limit-output');
});

test('WinGet accepts valid package IDs containing plus signs', () => {
  const notepadPlusPlus = { ...sampleApps[0], wingetId: 'Notepad++.Notepad++' };
  assert.equal(
    buildInstallCommand(notepadPlusPlus, {
      manager: 'winget',
      scope: 'user',
      silent: true,
      acceptAgreements: true,
    }),
    'winget install --id Notepad++.Notepad++ -e --scope user --silent --accept-package-agreements --accept-source-agreements'
  );

  const custom = validateCustomApp({
    name: 'Notepad++',
    publisher: 'Notepad++ Team',
    category: 'Development',
    summary: 'Open-source source code editor for Windows.',
    wingetId: 'Notepad++.Notepad++',
    license: 'GPL-3.0',
    version: '8.7.5',
    sizeMB: '6',
    repoUrl: 'https://github.com/notepad-plus-plus/notepad-plus-plus',
    portable: true,
  });
  assert.equal(custom.valid, true);
  assert.deepEqual(custom.errors, {});
});

test('invalid package IDs are safely unavailable instead of throwing during render', () => {
  const unsafe = { ...sampleApps[0], wingetId: 'Publisher.App & whoami' };
  assert.equal(buildInstallCommand(unsafe, {
    manager: 'winget', scope: 'user', silent: true, acceptAgreements: true,
  }), '');
  assert.equal(isValidPackageManagerId('winget', 'Notepad++.Notepad++'), true);
  assert.equal(isValidPackageManagerId('winget', 'Python.Python.3.12'), true);
  assert.equal(isValidPackageManagerId('winget', 'Publisher.App & whoami'), false);
  assert.equal(isValidPackageManagerId('winget', ''), false);

  const partialScript = buildBatchScript([
    sampleApps[0],
    { ...sampleApps[1], wingetId: 'Publisher.App & whoami' },
  ], 'ps1', {
    manager: 'winget', scope: 'user', silent: true, acceptAgreements: true,
  });
  assert.ok(partialScript.includes('OBSProject.OBSStudio'));
  assert.ok(partialScript.includes('Skipped VSCodium'));
  assert.ok(!partialScript.includes('whoami'));

  const badScoop = validateCustomApp({
    name: 'Tool', publisher: 'Publisher', category: 'Utilities',
    summary: 'A useful utility for Windows users.',
    wingetId: 'Publisher.Tool', scoopPkg: 'tool; Remove-Item *', chocoId: 'tool',
    license: 'MIT', version: '1.0.0', sizeMB: '1',
    repoUrl: 'https://github.com/publisher/tool', portable: true,
  });
  assert.equal(badScoop.valid, false);
  assert.ok(badScoop.errors.scoopPkg);
});

test('buildBatchScript outputs ps1, cmd, and oneliner formats', () => {
  const ps1 = buildBatchScript(sampleApps.slice(0, 2), 'ps1', {
    manager: 'winget',
    scope: 'user',
    silent: true,
    acceptAgreements: true,
  });
  assert.ok(ps1.includes('# N-Droid Open-Source Windows Batch Installer'));
  assert.ok(ps1.includes('OBSProject.OBSStudio'));
  assert.ok(ps1.includes('VSCodium.VSCodium'));

  const cmd = buildBatchScript([sampleApps[0]], 'cmd', {
    manager: 'choco',
    scope: 'machine',
    silent: false,
    acceptAgreements: true,
  });
  assert.ok(cmd.startsWith('@echo off'));
  assert.ok(cmd.includes('choco install obs-studio -y'));

  const oneliner = buildBatchScript(sampleApps.slice(0, 2), 'oneliner', {
    manager: 'scoop',
    scope: 'user',
    silent: false,
    acceptAgreements: false,
  });
  assert.equal(oneliner, 'scoop install obs-studio; scoop install vscodium');
});

test('all curated catalog apps expose a safe WinGet package identifier', () => {
  const invalid = INITIAL_APPS
    .filter((app) => !isValidPackageManagerId('winget', app.wingetId))
    .map((app) => ({ name: app.name, id: app.wingetId }));
  assert.deepEqual(invalid, []);
});

test('computeTotalSizeMB sums app sizes and getRelatedApps ranks shared tags/license', () => {
  assert.equal(computeTotalSizeMB(sampleApps), 608);
  const related = getRelatedApps(sampleApps[0], sampleApps, 2);
  assert.equal(related[0].id, 'blender');
});

test('validateCustomApp catches invalid entries and passes valid input', () => {
  const bad = validateCustomApp({
    name: 'A',
    publisher: '',
    category: 'Utilities',
    summary: 'Short',
    wingetId: 'InvalidNoDot',
    license: 'MIT',
    version: 'v1..2',
    sizeMB: '-5',
    repoUrl: 'http://insecure.example.com',
    portable: true,
  });
  assert.equal(bad.valid, false);
  assert.ok(bad.errors.name);
  assert.ok(bad.errors.publisher);
  assert.ok(bad.errors.summary);
  assert.ok(bad.errors.wingetId);
  assert.ok(bad.errors.version);
  assert.ok(bad.errors.sizeMB);
  assert.ok(bad.errors.repoUrl);

  const good = validateCustomApp({
    name: 'Kdenlive',
    publisher: 'KDE',
    category: 'Media & Audio',
    summary: 'Free and open-source non-linear video editor for Windows.',
    wingetId: 'KDE.Kdenlive',
    license: 'GPL-3.0',
    version: '24.12.0',
    sizeMB: '115',
    repoUrl: 'https://invent.kde.org/multimedia/kdenlive',
    portable: true,
  });
  assert.equal(good.valid, true);
  assert.deepEqual(good.errors, {});
});
