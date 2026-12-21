'use strict';
// The small bridge the page sees as window.ckf. Only these calls cross into the program.
const { contextBridge, ipcRenderer } = require('electron');
const info = ipcRenderer.sendSync('ckf:info') || {};
contextBridge.exposeInMainWorld('ckf', {
  hostname: String(info.hostname || ''),
  version: String(info.version || ''),
  learnCapture: () => ipcRenderer.invoke('ckf:learnCapture'),
  keepAwake: on => ipcRenderer.invoke('ckf:keepAwake', !!on),
  openSpotify: () => ipcRenderer.invoke('ckf:openSpotify'),
  exportSong: doc => ipcRenderer.invoke('ckf:exportSong', doc),
  exportInfo: () => ipcRenderer.invoke('ckf:exportInfo'),
  openExports: () => ipcRenderer.invoke('ckf:openExports'),
  update: {
    check: () => ipcRenderer.invoke('ckf:update', 'check'),
    install: () => ipcRenderer.invoke('ckf:update', 'install'),
    status: () => ipcRenderer.invoke('ckf:update', 'status'),
    setToken: t => ipcRenderer.invoke('ckf:updateToken', String(t || '')),
    onStatus: fn => { ipcRenderer.on('ckf:updateStatus', (_e, s) => { try { fn(s); } catch {} }); },
  },
});
