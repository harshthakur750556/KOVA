const { app, BrowserWindow, shell, Tray, Menu, globalShortcut, nativeImage, dialog } = require('electron');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const net = require('node:net');
const path = require('node:path');

const APP_ID = 'com.xeno.kova';
const FALLBACK_WEB_URL = 'https://xeno-kova.vercel.app';

app.setName('KOVA');
if (process.platform === 'win32') {
  app.setAppUserModelId(APP_ID);
}

// Ensure single instance for authentic native desktop behavior
const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
}

let mainWindow = null;
let tray = null;
let isQuitting = false;
let localServerProcess = null;
let activeAppUrl = null;

function resolveIconPath(preferIco = false) {
  const candidates = preferIco && process.platform === 'win32'
    ? [
        path.join(process.resourcesPath || '', 'icons', 'icon.ico'),
        path.join(__dirname, '..', 'build', 'icons', 'icon.ico'),
        path.join(__dirname, '..', 'public', 'pwa-512x512.png'),
      ]
    : [
        path.join(process.resourcesPath || '', 'icons', 'icon.png'),
        path.join(__dirname, '..', 'build', 'icons', 'icon.png'),
        path.join(__dirname, '..', 'public', 'pwa-512x512.png'),
        path.join(__dirname, '..', 'public', 'pwa-192x192.png'),
      ];
  return candidates.find((p) => p && fs.existsSync(p)) || null;
}

function findFreePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      const port = typeof addr === 'object' && addr ? addr.port : 3000;
      server.close(() => resolve(port));
    });
  });
}

function waitForLocalServer(url, timeoutMs = 25000) {
  const deadline = Date.now() + timeoutMs;
  return new Promise((resolve, reject) => {
    const probe = () => {
      if (Date.now() > deadline) {
        reject(new Error(`Timed out waiting for embedded KOVA server at ${url}`));
        return;
      }
      const req = http.get(url, (res) => {
        res.resume();
        if (res.statusCode && res.statusCode < 500) {
          resolve(url);
        } else {
          setTimeout(probe, 160);
        }
      });
      req.on('error', () => setTimeout(probe, 160));
      req.setTimeout(1500, () => {
        req.destroy();
        setTimeout(probe, 160);
      });
    };
    probe();
  });
}

function locateStandaloneServer() {
  const candidates = [
    path.join(process.resourcesPath || '', 'standalone', 'server.js'),
    path.join(__dirname, '..', 'dist-standalone', 'server.js'),
    path.join(__dirname, '..', '.next', 'standalone', 'server.js'),
  ];
  for (const candidate of candidates) {
    if (candidate && fs.existsSync(candidate)) {
      return { serverEntry: candidate, cwd: path.dirname(candidate) };
    }
  }
  return null;
}

async function startStandaloneBackend() {
  if (process.env.KOVA_DESKTOP_URL) {
    return process.env.KOVA_DESKTOP_URL;
  }

  if (!app.isPackaged) {
    return 'http://127.0.0.1:3000';
  }

  const standalone = locateStandaloneServer();
  if (!standalone) {
    return FALLBACK_WEB_URL;
  }

  const port = await findFreePort();
  const localUrl = `http://127.0.0.1:${port}`;
  const dataDir = path.join(app.getPath('userData'), 'kova-runtime');
  fs.mkdirSync(dataDir, { recursive: true });

  localServerProcess = spawn(process.execPath, [standalone.serverEntry], {
    cwd: standalone.cwd,
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: '1',
      NODE_ENV: 'production',
      HOSTNAME: '127.0.0.1',
      PORT: String(port),
      KOVA_DATA_DIR: dataDir,
      NEXT_TELEMETRY_DISABLED: '1',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });

  localServerProcess.on('exit', () => {
    localServerProcess = null;
  });

  await waitForLocalServer(localUrl, 28000);
  return localUrl;
}

function stopStandaloneBackend() {
  if (localServerProcess && !localServerProcess.killed) {
    try {
      localServerProcess.kill();
    } catch {
      /* ignore */
    }
    localServerProcess = null;
  }
}

function buildSplashDataUrl() {
  const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>KOVA</title>
<style>
  html,body{margin:0;height:100%;background:#000;color:#fff;font-family:system-ui,-apple-system,sans-serif;display:flex;align-items:center;justify-content:center;overflow:hidden}
  .wrap{display:flex;flex-direction:column;align-items:center;gap:18px;text-align:center}
  .mark{width:76px;height:132px;display:block;animation:pulse 1.6s ease-in-out infinite}
  .title{font-size:15px;letter-spacing:0.28em;font-weight:700;color:#fff}
  .sub{font-size:12px;color:#94a3b8}
  @keyframes pulse{0%,100%{transform:scale(1);opacity:.95}50%{transform:scale(1.04);opacity:1}}
</style>
</head>
<body>
  <div class="wrap">
    <svg class="mark" viewBox="0 0 512 512" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="208" y="56" width="44" height="44" rx="10" fill="#FFF"/>
      <rect x="260" y="56" width="44" height="44" rx="10" fill="#FFF"/>
      <rect x="156" y="108" width="44" height="44" rx="10" fill="#FFF"/>
      <rect x="312" y="108" width="44" height="44" rx="10" fill="#FFF"/>
      <rect x="156" y="160" width="44" height="44" rx="10" fill="#FFF"/>
      <rect x="312" y="160" width="44" height="44" rx="10" fill="#FFF"/>
      <rect x="208" y="212" width="44" height="44" rx="10" fill="#FFF"/>
      <rect x="260" y="212" width="44" height="44" rx="10" fill="#FF6200"/>
      <rect x="208" y="264" width="44" height="44" rx="10" fill="#FF6200"/>
      <rect x="260" y="264" width="44" height="44" rx="10" fill="#FFF"/>
      <rect x="156" y="316" width="44" height="44" rx="10" fill="#FF6200"/>
      <rect x="312" y="316" width="44" height="44" rx="10" fill="#FF6200"/>
      <rect x="156" y="368" width="44" height="44" rx="10" fill="#FF6200"/>
      <rect x="312" y="368" width="44" height="44" rx="10" fill="#FF6200"/>
      <rect x="208" y="420" width="44" height="44" rx="10" fill="#FF6200"/>
      <rect x="260" y="420" width="44" height="44" rx="10" fill="#FF6200"/>
    </svg>
    <div class="title">KOVA</div>
    <div class="sub">Starting standalone studio engine...</div>
  </div>
</body>
</html>`;
  return `data:text/html;charset=utf-8,${encodeURIComponent(html)}`;
}

function createAppMenu() {
  const template = [
    {
      label: 'KOVA',
      submenu: [
        {
          label: 'Reload',
          accelerator: 'CmdOrCtrl+R',
          click: () => mainWindow?.reload(),
        },
        {
          label: 'Toggle Developer Tools',
          accelerator: 'CmdOrCtrl+Shift+I',
          click: () => mainWindow?.webContents.toggleDevTools(),
        },
        { type: 'separator' },
        {
          label: 'Quit KOVA',
          accelerator: 'CmdOrCtrl+Q',
          click: () => {
            isQuitting = true;
            app.quit();
          },
        },
      ],
    },
    { role: 'editMenu' },
    { role: 'windowMenu' },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function createTray() {
  try {
    const iconPath = resolveIconPath(false);
    if (!iconPath) return;
    const trayIcon = nativeImage.createFromPath(iconPath).resize({ width: 18, height: 18 });
    tray = new Tray(trayIcon);
    tray.setToolTip('KOVA — Studio Music Player');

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
    /* Graceful fallback on restricted desktop environments */
  }
}

function createMainWindow() {
  const iconPath = resolveIconPath(true);
  mainWindow = new BrowserWindow({
    width: 1380,
    height: 880,
    minWidth: 960,
    minHeight: 680,
    backgroundColor: '#000000',
    icon: iconPath || undefined,
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    title: 'KOVA — Studio Music Player',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
    },
  });

  mainWindow.loadURL(buildSplashDataUrl());

  mainWindow.on('close', (event) => {
    if (!isQuitting && tray) {
      event.preventDefault();
      mainWindow.hide();
    }
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (
      url.startsWith('https://accounts.spotify.com') ||
      url.startsWith('https://accounts.google.com') ||
      url.startsWith('https://apis.google.com')
    ) {
      return { action: 'allow' };
    }
    shell.openExternal(url);
    return { action: 'deny' };
  });
}

app.on('second-instance', () => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  }
});

app.whenReady().then(async () => {
  createAppMenu();
  createMainWindow();
  createTray();

  try {
    activeAppUrl = await startStandaloneBackend();
    if (mainWindow && !mainWindow.isDestroyed()) {
      await mainWindow.loadURL(activeAppUrl);
    }
  } catch (err) {
    dialog.showErrorBox(
      'KOVA Startup Error',
      `Could not start the embedded KOVA engine: ${err instanceof Error ? err.message : String(err)}`,
    );
  }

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
    if (mainWindow) {
      mainWindow.show();
    } else {
      createMainWindow();
      if (activeAppUrl && mainWindow) {
        mainWindow.loadURL(activeAppUrl);
      }
    }
  });
});

app.on('before-quit', () => {
  isQuitting = true;
  stopStandaloneBackend();
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
  stopStandaloneBackend();
});
