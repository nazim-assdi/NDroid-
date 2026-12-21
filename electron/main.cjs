const { app, BrowserWindow, ipcMain, session, shell } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { execFile } = require('node:child_process');

const pendingAutoInstall = new Set();

let backendServer = null;
let mainWindow = null;

function cleanFileName(input) {
  const name = path.basename(String(input || ''));
  return name.replace(/[\\\\/:*?"<>|\u0000-\u001f]/g, '_').trim().slice(0, 180);
}

function isSafePackageId(manager, value) {
  const packageId = String(value || '').trim();
  if (!packageId || packageId.includes('..')) return false;
  if (manager === 'winget') return /^[A-Za-z0-9][A-Za-z0-9._+-]{0,255}$/.test(packageId) && !packageId.endsWith('.');
  if (manager === 'scoop') return /^[A-Za-z0-9][A-Za-z0-9._+-]{0,127}(?:\/[A-Za-z0-9][A-Za-z0-9._+-]{0,127})?$/.test(packageId) && !packageId.endsWith('/') && !packageId.endsWith('.') && !packageId.includes('\\');
  if (manager === 'choco') return /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(packageId) && !packageId.endsWith('.');
  return false;
}
ipcMain.handle('ndroid:queue-auto-install', (event, rawName) => {
  if (!mainWindow || event.sender !== mainWindow.webContents) {
    return { ok: false, error: 'Request did not come from the N-Droid window.' };
  }
  const fileName = cleanFileName(rawName);
  if (!fileName || fileName !== rawName || !/\.(exe|msi|msix|appx|msixbundle|appxbundle)$/i.test(fileName)) {
    return { ok: false, error: 'Only Windows installer files can be auto-started.' };
  }
  pendingAutoInstall.add(fileName.toLowerCase());
  return { ok: true };
});

ipcMain.handle('ndroid:install-app', async (event, input) => {
  if (!mainWindow || event.sender !== mainWindow.webContents) {
    return { ok: false, error: 'Request did not come from the N-Droid window.' };
  }
  if (process.platform !== 'win32') {
    return { ok: false, error: 'Native package installation is available in the Windows desktop app only.' };
  }

  const manager = input && input.manager;
  const packageId = String(input && input.packageId || '').trim();
  if (!['winget', 'scoop', 'choco'].includes(manager)) {
    return { ok: false, error: 'Unsupported package manager.' };
  }
  if (!isSafePackageId(manager, packageId)) {
    return { ok: false, error: 'The ' + manager + ' package ID is missing or invalid. N-Droid will use a published Windows installer when available.' };
  }

  const scope = input && input.scope === 'machine' ? 'machine' : 'user';
  const silent = Boolean(input && input.silent);
  const acceptAgreements = input && input.acceptAgreements !== false;
  let args;

  if (manager === 'winget') {
    args = ['install', '--id', packageId, '--exact', '--accept-source-agreements', '--disable-interactivity'];
    if (acceptAgreements) args.push('--accept-package-agreements');
    args.push('--scope', scope);
    if (silent) args.push('--silent');
  } else if (manager === 'scoop') {
    args = ['install', packageId];
    if (scope === 'machine') args.push('--global');
  } else {
    args = ['install', packageId, '--yes', '--no-progress'];
    if (silent) args.push('--limit-output');
  }

  return new Promise((resolve) => {
    execFile(manager, args, {
      windowsHide: true,
      timeout: 15 * 60 * 1000,
      maxBuffer: 8 * 1024 * 1024,
      encoding: 'utf8',
    }, (error, stdout, stderr) => {
      const output = [stdout, stderr].filter(Boolean).join('\n').trim();
      if (error) {
        const message = error.code === 'ENOENT'
          ? manager + ' is not installed or is not available in PATH.'
          : output || error.message || manager + ' could not install ' + packageId + '.';
        resolve({ ok: false, error: message, output });
        return;
      }
      resolve({ ok: true, output: output || packageId + ' installed successfully.' });
    });
  });
});
ipcMain.handle('ndroid:uninstall-app', async (event, input) => {
  if (!mainWindow || event.sender !== mainWindow.webContents) {
    return { ok: false, error: 'Request did not come from the N-Droid window.' };
  }
  if (process.platform !== 'win32') {
    return { ok: false, error: 'Uninstall is available in the Windows desktop app only.' };
  }
  const manager = input && input.manager;
  const packageId = String(input && input.packageId || '').trim();
  if (!['winget', 'scoop', 'choco'].includes(manager)) {
    return { ok: false, error: 'Unsupported package manager.' };
  }
  if (!isSafePackageId(manager, packageId)) {
    return { ok: false, error: 'The app does not have a valid package ID for this package manager.' };
  }

  const args = manager === 'winget'
    ? ['uninstall', '--id', packageId, '--exact', '--accept-source-agreements', '--disable-interactivity']
    : manager === 'scoop'
      ? ['uninstall', packageId]
      : ['uninstall', packageId, '-y', '--no-progress'];

  return new Promise((resolve) => {
    execFile(manager, args, {
      windowsHide: true,
      timeout: 300000,
      maxBuffer: 4 * 1024 * 1024,
      encoding: 'utf8',
    }, (error, stdout, stderr) => {
      const output = [stdout, stderr].filter(Boolean).join('\n').trim();
      if (error) {
        const message = error.code === 'ENOENT'
          ? `${manager} is not installed or is not available in PATH.`
          : output || error.message || `${manager} could not uninstall ${packageId}.`;
        resolve({ ok: false, error: message, output });
        return;
      }
      resolve({ ok: true, output });
    });
  });
});

ipcMain.handle('ndroid:open-installer', async (event, rawName) => {
  if (!mainWindow || event.sender !== mainWindow.webContents) return { ok: false, error: 'Request did not come from the N-Droid window.' };
  const fileName = cleanFileName(rawName);
  if (!fileName || fileName !== rawName || !/\.(exe|msi|msix|appx|msixbundle|appxbundle)$/i.test(fileName)) return { ok: false, error: 'Only downloaded Windows installer files can be opened.' };
  const filePath = path.join(app.getPath('downloads'), fileName);
  if (!fs.existsSync(filePath)) return { ok: false, error: 'Installer file not found in Downloads. Save it again first.' };
  const error = await shell.openPath(filePath);
  return error ? { ok: false, error } : { ok: true };
});

async function createMainWindow() {
  if (!backendServer) {
    const bundlePath = path.join(app.getAppPath(), 'electron', 'server.bundle.mjs');
    const { startServer } = await import(pathToFileURL(bundlePath).href);
    backendServer = await startServer({ port: 0, host: '127.0.0.1', staticDir: path.join(app.getAppPath(), 'dist') });
  }
  const address = backendServer.address();
  if (!address || typeof address !== 'object') throw new Error('Could not start the local N-Droid service.');

  mainWindow = new BrowserWindow({
    width: 1440, height: 920, minWidth: 920, minHeight: 620,
    show: false, autoHideMenuBar: true, backgroundColor: '#1C1E22',
    icon: path.join(app.getAppPath(), 'dist', 'ndroid-icon.png'),
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, preload: path.join(__dirname, 'preload.cjs') },
  });

  session.defaultSession.on('will-download', (_event, downloadItem, webContents) => {
    if (webContents !== mainWindow?.webContents) return;
    const fileName = cleanFileName(downloadItem.getFilename()) || 'N-Droid-download.bin';
    const savePath = path.join(app.getPath('downloads'), fileName);
    const shouldAutoInstall =
      pendingAutoInstall.delete(fileName.toLowerCase()) &&
      /\.(exe|msi|msix|appx|msixbundle|appxbundle)$/i.test(fileName);

    downloadItem.setSavePath(savePath);
    if (shouldAutoInstall) {
      downloadItem.once('done', (_doneEvent, state) => {
        if (state !== 'completed') return;
        const completedPath = downloadItem.getSavePath();
        if (!completedPath || path.dirname(completedPath) !== app.getPath('downloads')) return;
        setTimeout(() => {
          void shell.openPath(completedPath).then((error) => {
            if (error) console.error('N-Droid could not open the downloaded installer:', error);
          });
        }, 350);
      });
    }
  });
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) void shell.openExternal(url);
    return { action: 'deny' };
  });
  mainWindow.once('ready-to-show', () => mainWindow && mainWindow.show());
  mainWindow.on('closed', () => { mainWindow = null; });
  await mainWindow.loadURL(`http://127.0.0.1:${address.port}`);
}

app.whenReady().then(createMainWindow).catch((error) => { console.error('N-Droid startup failed:', error); app.quit(); });
app.on('before-quit', () => { if (backendServer) backendServer.close(); });
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) void createMainWindow(); });
