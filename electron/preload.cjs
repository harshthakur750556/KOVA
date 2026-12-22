const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('kovaDesktop', {
  platform: process.platform,
  runtime: 'electron',
  exclusiveAudioReady: true,
  startGoogleAuth: (webOrigin) => ipcRenderer.invoke('kova:start-google-auth', { webOrigin }),
  openExternal: (url) => ipcRenderer.invoke('kova:open-external', url),
  setBackgroundState: (payload) => ipcRenderer.invoke('kova:set-background-state', payload),
  syncWidgetState: (snapshot) => ipcRenderer.invoke('kova:widget-sync-state', snapshot),
  openWidgetWindow: (expanded) => ipcRenderer.invoke('kova:open-widget-window', Boolean(expanded)),
  closeWidgetWindow: () => ipcRenderer.invoke('kova:close-widget-window'),
  resizeWidgetWindow: (expanded) => ipcRenderer.invoke('kova:resize-widget-window', Boolean(expanded)),
  sendWidgetCommand: (cmd) => ipcRenderer.invoke('kova:widget-command', cmd),
  onWidgetState: (cb) => {
    const handler = (_event, snapshot) => cb(snapshot);
    ipcRenderer.on('kova:widget-state', handler);
    return () => ipcRenderer.removeListener('kova:widget-state', handler);
  },
  onWidgetCommand: (cb) => {
    const handler = (_event, cmd) => cb(cmd);
    ipcRenderer.on('kova:widget-command', handler);
    return () => ipcRenderer.removeListener('kova:widget-command', handler);
  },
});
