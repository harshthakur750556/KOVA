const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('kovaDesktop', {
  platform: process.platform,
  runtime: 'electron',
  exclusiveAudioReady: true,
  startGoogleAuth: (webOrigin) => ipcRenderer.invoke('kova:start-google-auth', { webOrigin }),
  openExternal: (url) => ipcRenderer.invoke('kova:open-external', url),
  setBackgroundState: (payload) => ipcRenderer.invoke('kova:set-background-state', payload),
});
