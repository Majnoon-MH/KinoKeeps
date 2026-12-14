'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('frameNative', {
  loadArchive: () => ipcRenderer.invoke('frame:archive:load'),
  writeSnapshot: (compactJson) => ipcRenderer.invoke('frame:archive:snapshot', compactJson),
  appendEvent: (event) => ipcRenderer.invoke('frame:archive:append', event),
  getInfo: () => ipcRenderer.invoke('frame:archive:info'),
  openFolder: () => ipcRenderer.invoke('frame:archive:open-folder')
});
