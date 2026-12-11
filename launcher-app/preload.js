const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('rx', {
  prepare: () => ipcRenderer.invoke('prepare'),
  play: uri => ipcRenderer.invoke('play', uri),
  openSite: () => ipcRenderer.invoke('open-site'),
  openUrl: url => ipcRenderer.invoke('open-url', url),
  gameInfo: () => ipcRenderer.invoke('game-info'),
  installUpdate: () => ipcRenderer.invoke('install-update'),
  onUpdateReady: callback => ipcRenderer.on('update-ready', (_event, version) => callback(version)),
  onStatus: callback => ipcRenderer.on('status', (_event, status) => callback(status)),
});
