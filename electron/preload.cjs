const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('ndroidNative', Object.freeze({
  openDownloadedInstaller(fileName) {
    return ipcRenderer.invoke('ndroid:open-installer', String(fileName));
  },
  queueAutoInstall(fileName) {
    return ipcRenderer.invoke('ndroid:queue-auto-install', String(fileName));
  },
  uninstallApp(input) {
    return ipcRenderer.invoke('ndroid:uninstall-app', input);
  },
}));
