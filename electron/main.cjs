const { app, BrowserWindow, shell, Tray, Menu, globalShortcut, nativeImage } = require('electron');
const path = require('node:path');

const KOVA_URL =
  process.env.KOVA_DESKTOP_URL ||
  (app.isPackaged ? 'https://kova.vercel.app' : 'http://127.0.0.1:3000');

let mainWindow = null;
let tray = null;
let isQuitting = false;

function createTray() {
  const iconPath = path.join(__dirname, '..', 'public', 'pwa-192x192.png');
  const trayIcon = nativeImage.createFromPath(iconPath).resize({ width: 18, height: 18 });
  tray = new Tray(trayIcon);
  tray.setToolTip('KOVA — Background Lossless Engine (by xeno)');

  const contextMenu = Menu.buildFromTemplate([
    {
      label: 'Open KOVA Vault',
      click: () => {
        if (mainWindow) {
          mainWindow.show();
          mainWindow.focus();
        }
      },
    },
    { type: 'separator' },
    {
      label: 'Play / Pause',
      click: () => mainWindow?.webContents.executeJavaScript("document.querySelector('[data-testid=\"play-pause-btn\"]')?.click()"),
    },
    {
      label: 'Next Track',
      click: () => mainWindow?.webContents.executeJavaScript("window.dispatchEvent(new CustomEvent('kova-media-next'))"),
    },
    {
      label: 'Previous Track',
      click: () => mainWindow?.webContents.executeJavaScript("window.dispatchEvent(new CustomEvent('kova-media-prev'))"),
    },
    { type: 'separator' },
    {
      label: 'Quit KOVA Completely',
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);

  tray.setContextMenu(contextMenu);
  tray.on('double-click', () => {
    if (mainWindow) {
      mainWindow.show();
      mainWindow.focus();
    }
  });
}

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1380,
    height: 880,
    minWidth: 960,
    minHeight: 680,
    backgroundColor: '#050505',
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    title: 'KOVA — Lossless Music Vault',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
    },
  });

  mainWindow.loadURL(KOVA_URL);

  // Run in system tray background like Spotify when the user closes the window
  mainWindow.on('close', (event) => {
    if (!isQuitting) {
      event.preventDefault();
      mainWindow.hide();
    }
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://accounts.spotify.com') || url.startsWith('https://accounts.google.com')) {
      return { action: 'allow' };
    }
    shell.openExternal(url);
    return { action: 'deny' };
  });
}

app.whenReady().then(() => {
  createMainWindow();
  createTray();

  // Global hardware media keys even while minimized in tray
  globalShortcut.register('MediaPlayPause', () => {
    mainWindow?.webContents.executeJavaScript("document.querySelector('[data-testid=\"play-pause-btn\"]')?.click()");
  });
  globalShortcut.register('MediaNextTrack', () => {
    mainWindow?.webContents.executeJavaScript("window.dispatchEvent(new CustomEvent('kova-media-next'))");
  });
  globalShortcut.register('MediaPreviousTrack', () => {
    mainWindow?.webContents.executeJavaScript("window.dispatchEvent(new CustomEvent('kova-media-prev'))");
  });

  app.on('activate', () => {
    if (mainWindow) mainWindow.show();
    else createMainWindow();
  });
});

app.on('before-quit', () => {
  isQuitting = true;
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
});
