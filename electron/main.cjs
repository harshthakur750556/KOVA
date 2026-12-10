const { app, BrowserWindow, shell, Tray, Menu, globalShortcut, nativeImage } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

function resolveDesktopUrl() {
  if (process.env.KOVA_DESKTOP_URL) return process.env.KOVA_DESKTOP_URL;
  try {
    const runtimeCfgPath = path.join(__dirname, 'runtime-config.json');
    if (fs.existsSync(runtimeCfgPath)) {
      const cfg = JSON.parse(fs.readFileSync(runtimeCfgPath, 'utf8'));
      if (cfg && typeof cfg.appUrl === 'string' && /^https?:\/\//i.test(cfg.appUrl)) {
        return cfg.appUrl;
      }
    }
  } catch {
    /* fallback below */
  }
  return app.isPackaged ? 'https://kova.vercel.app' : 'http://127.0.0.1:3000';
}

const KOVA_URL = resolveDesktopUrl();

let mainWindow = null;
let tray = null;
let isQuitting = false;

function createTray() {
  try {
    const iconPath = path.join(__dirname, '..', 'public', 'pwa-192x192.png');
    if (!fs.existsSync(iconPath)) return;
    const trayIcon = nativeImage.createFromPath(iconPath).resize({ width: 18, height: 18 });
    tray = new Tray(trayIcon);
    tray.setToolTip('KOVA — Studio Music Player (by xeno)');

    const contextMenu = Menu.buildFromTemplate([
      {
        label: 'Open KOVA',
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
        click: () =>
          mainWindow?.webContents.executeJavaScript(
            "document.querySelector('[data-testid=\"play-pause-btn\"]')?.click()",
          ),
      },
      {
        label: 'Next Track',
        click: () =>
          mainWindow?.webContents.executeJavaScript(
            "window.dispatchEvent(new CustomEvent('kova-media-next'))",
          ),
      },
      {
        label: 'Previous Track',
        click: () =>
          mainWindow?.webContents.executeJavaScript(
            "window.dispatchEvent(new CustomEvent('kova-media-prev'))",
          ),
      },
      { type: 'separator' },
      {
        label: 'Quit KOVA',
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
  } catch {
    /* Graceful fallback on headless or restricted Linux tray environments */
  }
}

function createMainWindow() {
  const iconPath = path.join(__dirname, '..', 'public', 'pwa-512x512.png');
  mainWindow = new BrowserWindow({
    width: 1380,
    height: 880,
    minWidth: 960,
    minHeight: 680,
    backgroundColor: '#f6f7fb',
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    title: 'KOVA — Studio Music Player',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
    },
  });

  mainWindow.loadURL(KOVA_URL);

  mainWindow.on('close', (event) => {
    if (!isQuitting && tray) {
      event.preventDefault();
      mainWindow.hide();
    }
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (
      url.startsWith('https://accounts.spotify.com') ||
      url.startsWith('https://accounts.google.com')
    ) {
      return { action: 'allow' };
    }
    shell.openExternal(url);
    return { action: 'deny' };
  });
}

app.whenReady().then(() => {
  createMainWindow();
  createTray();

  try {
    globalShortcut.register('MediaPlayPause', () => {
      mainWindow?.webContents.executeJavaScript(
        "document.querySelector('[data-testid=\"play-pause-btn\"]')?.click()",
      );
    });
    globalShortcut.register('MediaNextTrack', () => {
      mainWindow?.webContents.executeJavaScript(
        "window.dispatchEvent(new CustomEvent('kova-media-next'))",
      );
    });
    globalShortcut.register('MediaPreviousTrack', () => {
      mainWindow?.webContents.executeJavaScript(
        "window.dispatchEvent(new CustomEvent('kova-media-prev'))",
      );
    });
  } catch {
    /* ignore media shortcut registration failure on restricted window managers */
  }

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
