const { app, BrowserWindow, shell, Tray, Menu, globalShortcut, nativeImage, dialog, ipcMain, powerSaveBlocker, powerMonitor } = require('electron');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const net = require('node:net');
const path = require('node:path');

const APP_ID = 'com.xeno.kova';
const FALLBACK_WEB_URL = 'https://kova.harshthakur750556.workers.dev';

// Prevent Chromium from throttling timers, suspending AudioContext, or blocking next-track
// autoplay when the KOVA window is hidden/closed to the background tray!
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-background-timer-throttling');
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion,IntensiveWakeUpThrottling');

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
let widgetWindow = null;
let latestWidgetState = null;
let tray = null;
let isQuitting = false;
let backgroundRunningEnabled = true;
let isCurrentlyPlaying = false;
let powerSaveId = null;
let powerSaveStopTimer = null;
let wakeRecoveryTimers = [];
let localServerProcess = null;
let activeAppUrl = null;
let activeAuthServer = null;

function clearPowerSaveStopTimer() {
  if (powerSaveStopTimer) {
    clearTimeout(powerSaveStopTimer);
    powerSaveStopTimer = null;
  }
}

function clearWakeRecoveryTimers() {
  for (const t of wakeRecoveryTimers) {
    clearTimeout(t);
  }
  wakeRecoveryTimers = [];
}

function syncPowerSaveBlocker() {
  const shouldPreventSuspend = backgroundRunningEnabled && isCurrentlyPlaying;
  if (shouldPreventSuspend) {
    clearPowerSaveStopTimer();
    if (powerSaveId === null || !powerSaveBlocker.isStarted(powerSaveId)) {
      powerSaveId = powerSaveBlocker.start('prevent-app-suspension');
    }
  } else if (powerSaveId !== null && !powerSaveStopTimer) {
    powerSaveStopTimer = setTimeout(() => {
      powerSaveStopTimer = null;
      if (backgroundRunningEnabled && isCurrentlyPlaying) return;
      if (powerSaveId !== null && powerSaveBlocker.isStarted(powerSaveId)) {
        powerSaveBlocker.stop(powerSaveId);
      }
      powerSaveId = null;
    }, 8000);
  }
}

function keepRendererAliveInBackground() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  try {
    mainWindow.webContents.setBackgroundThrottling(false);
    mainWindow.webContents.setAudioMuted(false);
  } catch {
    /* ignore */
  }
  syncPowerSaveBlocker();
  clearWakeRecoveryTimers();
  for (const delayMs of [0, 500, 2000, 5000, 10000]) {
    const t = setTimeout(() => {
      if (!mainWindow || mainWindow.isDestroyed() || isQuitting) return;
      try {
        mainWindow.webContents.setBackgroundThrottling(false);
        mainWindow.webContents
          .executeJavaScript("window.dispatchEvent(new CustomEvent('kova-bg-recover'))")
          .catch(() => {});
      } catch {
        /* ignore */
      }
    }, delayMs);
    wakeRecoveryTimers.push(t);
  }
}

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

let serverRestartAttempts = 0;

async function startStandaloneBackend() {
  if (process.env.KOVA_DESKTOP_URL) {
    return process.env.KOVA_DESKTOP_URL;
  }

  if (!app.isPackaged) {
    return 'http://localhost:3000';
  }

  const standalone = locateStandaloneServer();
  if (!standalone) {
    return FALLBACK_WEB_URL;
  }

  const port = await findFreePort();
  const localUrl = `http://localhost:${port}`;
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
    if (!isQuitting && serverRestartAttempts < 3) {
      serverRestartAttempts += 1;
      setTimeout(() => {
        if (isQuitting) return;
        startStandaloneBackend()
          .then((newUrl) => {
            activeAppUrl = newUrl;
            if (mainWindow && !mainWindow.isDestroyed()) {
              mainWindow.loadURL(newUrl).catch(() => {});
            }
          })
          .catch(() => {});
      }, 1500 * serverRestartAttempts);
    }
  });

  await waitForLocalServer(`http://127.0.0.1:${port}`, 28000);
  serverRestartAttempts = 0;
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
      {
        label: 'Toggle Floating Widget',
        click: () => toggleWidgetWindow(false),
      },
      { type: 'separator' },
      {
        label: 'Play / Pause',
        click: () =>
          mainWindow?.webContents.executeJavaScript(
            "window.dispatchEvent(new CustomEvent('kova-media-play-pause'))",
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
    const restoreWindow = () => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.show();
        mainWindow.focus();
      }
    };
    tray.on('click', restoreWindow);
    tray.on('double-click', restoreWindow);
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

  mainWindow.webContents.setBackgroundThrottling(false);
  mainWindow.webContents.on('did-finish-load', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.setBackgroundThrottling(false);
    }
  });
  mainWindow.loadURL(buildSplashDataUrl());

  mainWindow.on('close', (event) => {
    if (!isQuitting && backgroundRunningEnabled) {
      event.preventDefault();
      if (!tray) createTray();
      if (tray) {
        mainWindow.hide();
      } else {
        mainWindow.minimize();
      }
      keepRendererAliveInBackground();
    }
  });

  mainWindow.webContents.on('render-process-gone', (_event, details) => {
    if (isQuitting || details.reason === 'clean-exit') return;
    if (mainWindow && !mainWindow.isDestroyed() && activeAppUrl) {
      setTimeout(() => {
        if (!isQuitting && mainWindow && !mainWindow.isDestroyed() && activeAppUrl) {
          mainWindow.loadURL(activeAppUrl).catch(() => {});
        }
      }, 1200);
    }
  });

  mainWindow.on('hide', () => {
    if (!isQuitting && backgroundRunningEnabled) {
      keepRendererAliveInBackground();
    }
  });

  mainWindow.on('minimize', () => {
    if (!isQuitting && backgroundRunningEnabled) {
      keepRendererAliveInBackground();
    }
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    try {
      const parsed = new URL(url);
      if (
        parsed.hostname === 'accounts.spotify.com' ||
        parsed.hostname === 'accounts.google.com' ||
        parsed.hostname === 'apis.google.com' ||
        parsed.hostname === 'accounts.youtube.com' ||
        parsed.hostname.endsWith('.firebaseapp.com') ||
        parsed.hostname.endsWith('.web.app')
      ) {
        return {
          action: 'allow',
          overrideBrowserWindowOptions: {
            parent: mainWindow || undefined,
            width: 520,
            height: 680,
            autoHideMenuBar: true,
            title: 'Sign In — KOVA',
            webPreferences: {
              contextIsolation: true,
              nodeIntegration: false,
              sandbox: true,
            },
          },
        };
      }
    } catch {
      /* ignore malformed URL */
    }
    shell.openExternal(url);
    return { action: 'deny' };
  });

  // Google blocks OAuth inside User-Agents containing "Electron" -> strip Electron/KOVA tokens in child popup windows
  mainWindow.webContents.on('did-create-window', (childWindow) => {
    try {
      const currentUa = childWindow.webContents.getUserAgent() || '';
      const cleanUa = currentUa
        .replace(/\s*Electron\/[^\s]+/gi, '')
        .replace(/\s*KOVA\/[^\s]+/gi, '');
      if (cleanUa && cleanUa !== currentUa) {
        childWindow.webContents.setUserAgent(cleanUa);
      }
    } catch {
      /* ignore */
    }
  });
}

function openWidgetWindow(expanded = false) {
  if (!activeAppUrl) return false;
  const width = expanded ? 408 : 396;
  const height = expanded ? 592 : 288;

  if (widgetWindow && !widgetWindow.isDestroyed()) {
    widgetWindow.setSize(width, height, true);
    widgetWindow.show();
    widgetWindow.focus();
    if (latestWidgetState) {
      widgetWindow.webContents.send('kova:widget-state', latestWidgetState);
    }
    return true;
  }

  const { screen } = require('electron');
  const display = screen.getPrimaryDisplay();
  const workArea = display.workArea;
  const x = Math.max(workArea.x + 12, workArea.x + workArea.width - width - 20);
  const y = Math.max(workArea.y + 12, workArea.y + workArea.height - height - 20);

  widgetWindow = new BrowserWindow({
    width,
    height,
    x,
    y,
    frame: false,
    transparent: true,
    resizable: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    hasShadow: false,
    roundedCorners: true,
    backgroundColor: '#00000000',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
    },
  });

  widgetWindow.setAlwaysOnTop(true, 'floating');
  widgetWindow.loadURL(`${activeAppUrl}/widget${expanded ? '?expand=playlist' : ''}`);
  widgetWindow.webContents.on('did-finish-load', () => {
    if (widgetWindow && !widgetWindow.isDestroyed() && latestWidgetState) {
      widgetWindow.webContents.send('kova:widget-state', latestWidgetState);
    }
  });
  widgetWindow.on('closed', () => {
    widgetWindow = null;
  });
  return true;
}

function toggleWidgetWindow(expanded = false) {
  if (widgetWindow && !widgetWindow.isDestroyed() && widgetWindow.isVisible()) {
    widgetWindow.close();
    return false;
  }
  return openWidgetWindow(expanded);
}

function closeActiveAuthServer() {
  if (activeAuthServer) {
    try {
      activeAuthServer.close();
    } catch {
      /* ignore */
    }
    activeAuthServer = null;
  }
}

function startExternalGoogleAuth(webOriginOverride) {
  closeActiveAuthServer();
  const baseWebOrigin =
    (typeof webOriginOverride === 'string' && /^https?:\/\//i.test(webOriginOverride.trim())
      ? webOriginOverride.trim().replace(/\/+$/, '')
      : '') || FALLBACK_WEB_URL;

  return new Promise((resolve, reject) => {
    let settled = false;
    let timeoutId = null;

    const finish = (fn, value) => {
      if (settled) return;
      settled = true;
      if (timeoutId) clearTimeout(timeoutId);
      closeActiveAuthServer();
      if (mainWindow && !mainWindow.isDestroyed()) {
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.show();
        mainWindow.focus();
      }
      fn(value);
    };

    const server = http.createServer((req, res) => {
      try {
        const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
        if (reqUrl.pathname === '/auth-callback') {
          const idToken = reqUrl.searchParams.get('idToken') || '';
          const accessToken = reqUrl.searchParams.get('accessToken') || '';
          const error = reqUrl.searchParams.get('error') || '';

          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end(`<!doctype html>
<html>
<head><meta charset="utf-8"><title>KOVA Sign-In Complete</title></head>
<body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#090b10;color:#fff;font-family:system-ui,-apple-system,sans-serif;text-align:center;padding:24px;">
  <div style="max-width:420px;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.04);border-radius:20px;padding:28px;">
    <h1 style="margin:0 0 10px;font-size:20px;">${error ? 'Sign-In Cancelled' : 'Signed In to KOVA'}</h1>
    <p style="margin:0;font-size:14px;color:#94a3b8;line-height:1.5;">${
      error ? error : 'Your Google account is connected. You can close this browser tab and return to the KOVA Desktop app.'
    }</p>
  </div>
  <script>setTimeout(function(){ window.close(); }, 900);</script>
</body>
</html>`);

          if (error) {
            finish(reject, new Error(error));
          } else if (idToken || accessToken) {
            finish(resolve, { idToken, accessToken });
          } else {
            finish(reject, new Error('No Google authentication token returned.'));
          }
          return;
        }
        res.writeHead(404);
        res.end('Not found');
      } catch (err) {
        finish(reject, err);
      }
    });

    activeAuthServer = server;
    server.on('error', (err) => finish(reject, err));
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      const callbackUrl = `http://127.0.0.1:${port}/auth-callback`;
      const loginUrl = `${baseWebOrigin}/auth/app-login?mode=desktop&callback=${encodeURIComponent(callbackUrl)}`;
      shell.openExternal(loginUrl).catch((err) => finish(reject, err));
    });

    timeoutId = setTimeout(() => {
      finish(reject, new Error('Google sign-in timed out after 3 minutes.'));
    }, 180_000);
  });
}

ipcMain.handle('kova:start-google-auth', async (_event, payload) => {
  return startExternalGoogleAuth(payload?.webOrigin);
});

ipcMain.handle('kova:open-external', async (_event, rawUrl) => {
  if (typeof rawUrl === 'string' && /^https?:\/\//i.test(rawUrl)) {
    await shell.openExternal(rawUrl);
    return true;
  }
  return false;
});

ipcMain.handle('kova:set-background-state', async (_event, payload) => {
  if (payload && typeof payload === 'object') {
    if (typeof payload.enabled === 'boolean') backgroundRunningEnabled = payload.enabled;
    if (typeof payload.isPlaying === 'boolean') isCurrentlyPlaying = payload.isPlaying;
    syncPowerSaveBlocker();
    if (tray && typeof payload.trackTitle === 'string' && payload.trackTitle && isCurrentlyPlaying) {
      tray.setToolTip(`KOVA ▶ ${payload.trackTitle}${payload.trackArtist ? ` — ${payload.trackArtist}` : ''}`);
    } else if (tray) {
      tray.setToolTip('KOVA — Studio Music Player');
    }
  }
  return true;
});

ipcMain.handle('kova:widget-sync-state', async (_event, snapshot) => {
  if (!snapshot || typeof snapshot !== 'object') return false;
  latestWidgetState = snapshot;
  if (widgetWindow && !widgetWindow.isDestroyed()) {
    widgetWindow.webContents.send('kova:widget-state', snapshot);
  }
  return true;
});

ipcMain.handle('kova:open-widget-window', async (_event, expanded) => {
  return openWidgetWindow(Boolean(expanded));
});

ipcMain.handle('kova:close-widget-window', async () => {
  if (widgetWindow && !widgetWindow.isDestroyed()) {
    widgetWindow.close();
  }
  return true;
});

ipcMain.handle('kova:resize-widget-window', async (_event, expanded) => {
  if (widgetWindow && !widgetWindow.isDestroyed()) {
    const isExpanded = Boolean(expanded);
    const width = isExpanded ? 408 : 396;
    const height = isExpanded ? 592 : 288;
    const bounds = widgetWindow.getBounds();
    const bottomY = bounds.y + bounds.height;
    widgetWindow.setBounds(
      { x: bounds.x, y: Math.max(12, bottomY - height), width, height },
      true,
    );
    return true;
  }
  return false;
});

ipcMain.handle('kova:widget-command', async (_event, cmd) => {
  if (!cmd || typeof cmd !== 'object' || typeof cmd.type !== 'string') return false;
  if (cmd.type === 'open-app') {
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
      mainWindow.webContents.send('kova:widget-command', cmd);
    }
    return true;
  }
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('kova:widget-command', cmd);
    return true;
  }
  return false;
});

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
        "window.dispatchEvent(new CustomEvent('kova-media-play-pause'))",
      );
    });
    globalShortcut.register('MediaNextTrack', () => {
      mainWindow?.webContents
        .executeJavaScript("window.dispatchEvent(new CustomEvent('kova-media-next'))")
        .catch(() => {});
    });
    globalShortcut.register('MediaPreviousTrack', () => {
      mainWindow?.webContents
        .executeJavaScript("window.dispatchEvent(new CustomEvent('kova-media-prev'))")
        .catch(() => {});
    });
    globalShortcut.register('CommandOrControl+Shift+W', () => {
      toggleWidgetWindow(false);
    });
  } catch {
    /* ignore media shortcut registration failure on restricted window managers */
  }

  try {
    powerMonitor.on('lock-screen', () => {
      keepRendererAliveInBackground();
    });
    powerMonitor.on('unlock-screen', () => {
      keepRendererAliveInBackground();
    });
    powerMonitor.on('resume', () => {
      keepRendererAliveInBackground();
    });
  } catch {
    /* ignore unsupported powerMonitor events */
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

app.on('window-all-closed', (event) => {
  if (backgroundRunningEnabled && !isQuitting) {
    event.preventDefault();
    return;
  }
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('before-quit', () => {
  isQuitting = true;
  isCurrentlyPlaying = false;
  clearPowerSaveStopTimer();
  clearWakeRecoveryTimers();
  if (widgetWindow && !widgetWindow.isDestroyed()) {
    widgetWindow.destroy();
    widgetWindow = null;
  }
  if (powerSaveId !== null && powerSaveBlocker.isStarted(powerSaveId)) {
    powerSaveBlocker.stop(powerSaveId);
    powerSaveId = null;
  }
  closeActiveAuthServer();
  stopStandaloneBackend();
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
  clearPowerSaveStopTimer();
  clearWakeRecoveryTimers();
  if (powerSaveId !== null && powerSaveBlocker.isStarted(powerSaveId)) {
    powerSaveBlocker.stop(powerSaveId);
    powerSaveId = null;
  }
  closeActiveAuthServer();
  stopStandaloneBackend();
});
