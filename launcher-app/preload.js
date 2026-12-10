const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('rx', {
  prepare: () => ipcRenderer.invoke('prepare'),
  play: uri => ipcRenderer.invoke('play', uri),
  openSite: () => ipcRenderer.invoke('open-site'),
  gameInfo: () => ipcRenderer.invoke('game-info'),
  onStatus: callback => ipcRenderer.on('status', (_event, status) => callback(status)),
});
