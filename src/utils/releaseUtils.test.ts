import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyAsset,
  compareVersions,
  formatBytes,
  formatEta,
  formatSpeed,
  isAllowedDownloadUrl,
  isPublicIpAddress,
  parseGitHubExpandedAssetsHtml,
  parseGitLabProjectPath,
  parseRepoFromUrl,
  sanitizeFilename,
} from './releaseUtils';

test('parseRepoFromUrl extracts owner and repo safely and rejects non-GitHub URLs', () => {
  assert.deepEqual(parseRepoFromUrl('https://github.com/obsproject/obs-studio'), {
    owner: 'obsproject',
    repo: 'obs-studio',
  });
  assert.deepEqual(parseRepoFromUrl('https://github.com/VSCodium/vscodium.git'), {
    owner: 'VSCodium',
    repo: 'vscodium',
  });
  assert.equal(parseRepoFromUrl('http://github.com/a/b'), null);
  assert.equal(parseRepoFromUrl('https://evil.example.com/a/b'), null);
  assert.equal(parseRepoFromUrl('https://github.com/../etc'), null);
});

test('parseGitLabProjectPath extracts GitLab paths safely and rejects unsafe URLs', () => {
  assert.equal(parseGitLabProjectPath('https://gitlab.com/inkscape/inkscape'), 'inkscape/inkscape');
  assert.equal(parseGitLabProjectPath('https://gitlab.com/group/sub/project.git'), 'group/sub/project');
  assert.equal(parseGitLabProjectPath('http://gitlab.com/a/b'), null);
  assert.equal(parseGitLabProjectPath('https://evil.example.com/a/b'), null);
  assert.equal(parseGitLabProjectPath('https://gitlab.com/../secret'), null);
});

test('parseGitLabProjectPath keeps nested subgroup paths and ignores release pages', () => {
  assert.equal(
    parseGitLabProjectPath('https://gitlab.com/group/subgroup/team/project/-/releases'),
    'group/subgroup/team/project'
  );
  assert.equal(
    parseGitLabProjectPath('https://gitlab.com/group/subgroup/project.git'),
    'group/subgroup/project'
  );
});

test('compareVersions compares semantic and calendar versions accurately', () => {
  assert.equal(compareVersions('v31.0.2', '31.0.1'), 1);
  assert.equal(compareVersions('1.96.2', 'v1.96.2'), 0);
  assert.equal(compareVersions('24.08', '24.09'), -1);
  assert.equal(compareVersions('4.3', '4.3.0'), 0);
  assert.equal(compareVersions('2.10.0', '2.9.9'), 1);
});

test('classifyAsset prioritizes Windows x64 exe installers and filters out non-Windows builds', () => {
  const winExe = classifyAsset({
    id: 1,
    name: 'LocalSend-1.17.0-windows-x86-64.exe',
    size: 16_000_000,
    browser_download_url: 'https://github.com/localsend/localsend/releases/download/v1.17.0/LocalSend.exe',
  });
  const winZip = classifyAsset({
    id: 2,
    name: 'LocalSend-1.17.0-windows-x64-portable.zip',
    size: 14_000_000,
    browser_download_url: 'https://github.com/localsend/localsend/releases/download/v1.17.0/LocalSend.zip',
  });
  const macDmg = classifyAsset({
    id: 3,
    name: 'LocalSend-1.17.0-macos.dmg',
    size: 18_000_000,
    browser_download_url: 'https://github.com/localsend/localsend/releases/download/v1.17.0/LocalSend.dmg',
  });
  const linuxDeb = classifyAsset({
    id: 4,
    name: 'localsend_1.17.0_amd64.deb',
    size: 12_000_000,
    browser_download_url: 'https://github.com/localsend/localsend/releases/download/v1.17.0/localsend.deb',
  });
  const sha = classifyAsset({
    id: 5,
    name: 'LocalSend-1.17.0-windows-x64.exe.sha256',
    size: 64,
    browser_download_url: 'https://github.com/localsend/localsend/releases/download/v1.17.0/sha',
  });

  assert.ok(winExe);
  assert.equal(winExe.kind, 'exe');
  assert.ok(winZip);
  assert.equal(winZip.portable, true);
  assert.ok(winExe.priority > winZip.priority);
  assert.equal(macDmg, null);
  assert.equal(linuxDeb, null);
  assert.equal(sha, null);
});

test('isAllowedDownloadUrl enforces official HTTPS open-source release hosts', () => {
  assert.equal(isAllowedDownloadUrl('https://github.com/a/b/releases/download/v1/app.exe'), true);
  assert.equal(isAllowedDownloadUrl('https://objects.githubusercontent.com/some/blob'), true);
  assert.equal(isAllowedDownloadUrl('https://release-assets.githubusercontent.com/file.exe'), true);
  assert.equal(isAllowedDownloadUrl('https://gitlab.com/org/repo/-/releases/v1/app.exe'), true);
  assert.equal(isAllowedDownloadUrl('https://www.7-zip.org/a/7z2409-x64.exe'), true);
  assert.equal(isAllowedDownloadUrl('https://download.mozilla.org/?product=firefox-latest-ssl&os=win64'), true);
  assert.equal(isAllowedDownloadUrl('https://download-installer.cdn.mozilla.net/pub/firefox/app.exe'), true);
  assert.equal(isAllowedDownloadUrl('https://files.sumatrapdfreader.org/rel/SumatraPDF.exe'), true);
  assert.equal(isAllowedDownloadUrl('https://download.kde.org/stable/krita/6.0.5/krita-x64-6.0.5-setup.exe'), true);
  assert.equal(isAllowedDownloadUrl('https://gigenet.dl.sourceforge.net/project/foo/bar.exe'), true);
  assert.equal(isAllowedDownloadUrl('https://user:pass@github.com/a/b/releases/download/v1/app.exe'), false);
  assert.equal(isAllowedDownloadUrl('https://github.com:8443/a/b/releases/download/v1/app.exe'), false);
  assert.equal(isAllowedDownloadUrl('http://github.com/a/b/releases/download/v1/app.exe'), false);
  assert.equal(isAllowedDownloadUrl('http://127.0.0.1:3000/secret'), false);
  assert.equal(isAllowedDownloadUrl('http://169.254.169.254/latest/meta-data/'), false);
  assert.equal(isAllowedDownloadUrl('https://evil.example.org/app.exe'), false);
});

test('isPublicIpAddress rejects private, loopback, metadata, CGNAT, and IPv6 local addresses', () => {
  assert.equal(isPublicIpAddress('132.147.107.5'), true);
  assert.equal(isPublicIpAddress('151.101.131.19'), true);
  assert.equal(isPublicIpAddress('2001:d98:b3b0:300::10'), true);
  assert.equal(isPublicIpAddress('127.0.0.1'), false);
  assert.equal(isPublicIpAddress('10.0.0.5'), false);
  assert.equal(isPublicIpAddress('172.16.0.1'), false);
  assert.equal(isPublicIpAddress('192.168.1.10'), false);
  assert.equal(isPublicIpAddress('169.254.169.254'), false);
  assert.equal(isPublicIpAddress('100.64.0.1'), false);
  assert.equal(isPublicIpAddress('0.0.0.0'), false);
  assert.equal(isPublicIpAddress('::1'), false);
  assert.equal(isPublicIpAddress('fe80::1'), false);
  assert.equal(isPublicIpAddress('fc00::1'), false);
  assert.equal(isPublicIpAddress('::ffff:127.0.0.1'), false);
  assert.equal(isPublicIpAddress('::ffff:169.254.169.254'), false);
});

test('parseGitHubExpandedAssetsHtml extracts Windows installers and ignores foreign repos or non-Windows files', () => {
  const html = `
    <a href="/moonlight-stream/moonlight-qt/releases/download/v6.2.0/Moonlight-6.2.0.dmg">mac</a>
    <a href="/moonlight-stream/moonlight-qt/releases/download/v6.2.0/MoonlightPortable-x64-6.2.0.zip">zip</a>
    <a href="/moonlight-stream/moonlight-qt/releases/download/v6.2.0/MoonlightSetup-6.2.0.exe">exe</a>
    <a href="/other-org/other-repo/releases/download/v1.0/Fake.exe">fake</a>
    <a href="/moonlight-stream/moonlight-qt/releases/download/v6.2.0/MoonlightSetup-6.2.0.exe">dup</a>
  `;
  const parsed = parseGitHubExpandedAssetsHtml(html, 'moonlight-stream', 'moonlight-qt', 'v6.2.0');
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].name, 'MoonlightSetup-6.2.0.exe');
  assert.equal(parsed[0].kind, 'exe');
  assert.equal(parsed[1].name, 'MoonlightPortable-x64-6.2.0.zip');
});

test('sanitizeFilename and formatters work safely', () => {
  assert.equal(sanitizeFilename('../../evil:name?.exe\r\n'), '.._.._evil_name_.exe');
  assert.equal(formatBytes(0), '0 B');
  assert.equal(formatBytes(1536), '1.5 KB');
  assert.equal(formatBytes(10 * 1024 * 1024), '10.0 MB');
  assert.equal(formatSpeed(2.5 * 1024 * 1024), '2.5 MB/s');
  assert.equal(formatEta(10 * 1024 * 1024, 2 * 1024 * 1024), '5s');
  assert.equal(formatEta(130 * 1024 * 1024, 1 * 1024 * 1024), '2m 10s');
});
