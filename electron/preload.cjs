const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('ndroidNative', Object.freeze({
  openDownloadedInstaller(fileName) {
    return ipcRenderer.invoke('ndroid:open-installer', String(fileName));
  },
}));
