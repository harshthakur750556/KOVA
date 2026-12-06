const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('kovaDesktop', {
  platform: process.platform,
  runtime: 'electron',
  exclusiveAudioReady: true,
});
