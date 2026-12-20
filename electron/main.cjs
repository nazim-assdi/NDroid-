const { app, BrowserWindow, ipcMain, session, shell } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

let backendServer = null;
let mainWindow = null;

function cleanFileName(input) {
  const name = path.basename(String(input || ''));
  return name.replace(/[\\\\/:*?"<>|\u0000-\u001f]/g, '_').trim().slice(0, 180);
}

ipcMain.handle('ndroid:open-installer', async (event, rawName) => {
  if (!mainWindow || event.sender !== mainWindow.webContents) return { ok: false, error: 'Request did not come from the N-Droid window.' };
  const fileName = cleanFileName(rawName);
  if (!fileName || fileName !== rawName || !/\.(exe|msi|msix|appx)$/i.test(fileName)) return { ok: false, error: 'Only downloaded Windows installer files can be opened.' };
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
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, preload: path.join(__dirname, 'preload.cjs') },
  });

  session.defaultSession.on('will-download', (_event, downloadItem) => {
    const fileName = cleanFileName(downloadItem.getFilename()) || 'N-Droid-download.bin';
    downloadItem.setSavePath(path.join(app.getPath('downloads'), fileName));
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
