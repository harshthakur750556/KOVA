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
  html,body{margin:0;width:100%;height:100%;background:#FFD3B4;overflow:hidden}
  canvas{display:block;width:100%;height:100%}
</style>
</head>
<body>
<canvas id="c" aria-label="Starting KOVA"></canvas>
<script>
(function(){
  var W=300,H=420,SPEED=0.23,START=2000,GAP=90,CALM_MS=700;
  var PLUM='#3B2440',ORANGE='#F26B2C',TILE_O='#FF9A66',TILE_O_S='#FFB995',TILE_W='#FFFBF8',TILE_W_S='#FFFFFF';
  var SLOTS=[[1,0],[2,0],[3,1],[3,2],[2,3],[1,4],[0,5],[0,6],[1,7],[2,7],[3,6],[3,5],[2,4],[1,3],[0,2],[0,1]];
  function unit(v){return v<0?0:v>1?1:v}
  function easeBack(p){var q=p-1;return 1+2.4*q*q*q+1.4*q*q}
  function line(a){var p=[];for(var i=0;i<a.length;i+=2)p.push({x:a[i],y:a[i+1]});return p}
  function arc(l,t,r,b,sd,sw,n){var cx=(l+r)/2,cy=(t+b)/2,rx=(r-l)/2,ry=(b-t)/2,p=[];for(var i=0;i<=n;i++){var rad=(sd+sw*i/n)*Math.PI/180;p.push({x:cx+rx*Math.cos(rad),y:cy+ry*Math.sin(rad)})}return p}
  function buildInk(){
    var defs=[line([59,318,59,362]),line([87,318,61,341,87,362]),arc(103,318,141,362,-90,-359.9,240),line([157,318,174,362,191,318]),line([207,362,224,318,241,362]),line([214,347,234,347])];
    var at=START;
    return defs.map(function(pts){
      var cum=[0],len=0;
      for(var i=1;i<pts.length;i++){len+=Math.hypot(pts[i].x-pts[i-1].x,pts[i].y-pts[i-1].y);cum.push(len)}
      var dur=len/SPEED,s={pts:pts,cum:cum,len:len,start:at,dur:dur};at+=dur+GAP;return s;
    });
  }
  function seg(s,d){
    var c=Math.max(0,Math.min(s.len,d)),out=[s.pts[0]],tip=s.pts[0];
    if(c<=0)return{seg:out,tip:tip};
    if(c>=s.len)return{seg:s.pts.slice(),tip:s.pts[s.pts.length-1]};
    for(var i=1;i<s.pts.length;i++){
      if(s.cum[i]<c)out.push(s.pts[i]);
      else{var f=(c-s.cum[i-1])/(s.cum[i]-s.cum[i-1]||1);tip={x:s.pts[i-1].x+(s.pts[i].x-s.pts[i-1].x)*f,y:s.pts[i-1].y+(s.pts[i].y-s.pts[i-1].y)*f};out.push(tip);break}
    }
    return{seg:out,tip:tip};
  }
  function rrect(ctx,x,y,w,h,r){ctx.beginPath();ctx.moveTo(x+r,y);ctx.lineTo(x+w-r,y);ctx.quadraticCurveTo(x+w,y,x+w,y+r);ctx.lineTo(x+w,y+h-r);ctx.quadraticCurveTo(x+w,y+h,x+w-r,y+h);ctx.lineTo(x+r,y+h);ctx.quadraticCurveTo(x,y+h,x,y+h-r);ctx.lineTo(x,y+r);ctx.quadraticCurveTo(x,y,x+r,y);ctx.closePath()}
  function poly(ctx,pts){if(!pts.length)return;ctx.beginPath();ctx.moveTo(pts[0].x,pts[0].y);for(var i=1;i<pts.length;i++)ctx.lineTo(pts[i].x,pts[i].y);ctx.stroke()}
  var ink=buildInk(),last=ink[ink.length-1],writeEnd=last.start+last.dur+GAP,end=writeEnd+CALM_MS;
  var cv=document.getElementById('c'),ctx=cv.getContext('2d'),off=document.createElement('canvas'),octx=off.getContext('2d');
  var w=1,h=1,dpr=1;
  function resize(){w=Math.max(1,window.innerWidth);h=Math.max(1,window.innerHeight);dpr=Math.min(window.devicePixelRatio||1,3);cv.width=Math.round(w*dpr);cv.height=Math.round(h*dpr)}
  function draw(t){
    var s=Math.min(w/W,h/H),ox=(w-W*s)/2,oy=(h-H*s)/2;
    ctx.setTransform(dpr,0,0,dpr,0,0);
    var g=ctx.createLinearGradient(0,oy,0,oy+H*s);g.addColorStop(0,'#FFD3B4');g.addColorStop(1,'#9CCBEF');
    ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
    ctx.save();ctx.translate(ox,oy);ctx.scale(s,s);
    var l=-ox/s,r=(w-ox)/s,b=(h-oy)/s,amp=8+26*Math.exp(-t/1400);
    ctx.fillStyle='rgba(255,255,255,0.22)';
    for(var i=0;i<=3;i++){ctx.beginPath();ctx.moveTo(l,b);var x=l;while(x<r+10){ctx.lineTo(x,250+i*36+amp*Math.sin(x/42+i*1.7+t/420));x+=10}ctx.lineTo(x,b);ctx.closePath();ctx.fill()}
    for(var ti=0;ti<SLOTS.length;ti++){
      var col=SLOTS[ti][0],row=SLOTS[ti][1],j=0;
      for(var k=0;k<SLOTS.length;k++)if(SLOTS[k][0]===col&&SLOTS[k][1]>row)j++;
      var bn=0.3+0.7*Math.abs(Math.sin(t/170+col*1.9)),sy=282-j*30*bn,ty=44+row*34,p=unit((t-1100-col*90-j*40)/700);
      var tx=150+(col-1.5)*34,tyy=sy+(ty-sy)*easeBack(p),sc=Math.max(0,easeBack(unit((t-j*60)/300))),isO=ti>=4&&ti<=11;
      if(sc>0.001){ctx.save();ctx.translate(tx,tyy);ctx.scale(sc,sc);rrect(ctx,-14,-10.5,28,28,8);ctx.fillStyle='rgba(107,74,58,0.15)';ctx.fill();rrect(ctx,-14,-14,28,28,8);ctx.fillStyle=isO?TILE_O:TILE_W;ctx.fill();ctx.strokeStyle=isO?TILE_O_S:TILE_W_S;ctx.lineWidth=1.5;ctx.stroke();ctx.restore()}
    }
    var pen=null,vis=[];
    for(var si=0;si<ink.length;si++){var st=ink[si],q=unit((t-st.start)/st.dur);if(q<=0)continue;var d=st.len*(0.5-0.5*Math.cos(Math.PI*q)),sm=seg(st,d);vis.push(sm.seg);if(q<1)pen=sm.tip}
    if(vis.length){
      var cs=Math.min(4,Math.max(1,dpr*s)),ow=Math.round(W*cs),oh=Math.round(H*cs);
      if(off.width!==ow||off.height!==oh){off.width=ow;off.height=oh}
      octx.save();octx.setTransform(1,0,0,1,0,0);octx.clearRect(0,0,ow,oh);octx.scale(ow/W,oh/H);octx.lineCap='round';octx.lineJoin='round';octx.strokeStyle=PLUM;
      function pass(lw,m){octx.globalCompositeOperation=m;octx.lineWidth=lw;for(var vi=0;vi<vis.length;vi++)poly(octx,vis[vi])}
      pass(10,'source-over');pass(6,'destination-out');pass(2,'source-over');octx.restore();
      ctx.drawImage(off,0,0,W,H);
    }
    var grow=unit((t-1500)/900);
    if(grow>0){
      var calm=unit((t-writeEnd)/CALM_MS),ph=(Math.min(t,writeEnd)+CALM_MS*(calm-calm*calm/2))/170;
      ctx.save();ctx.globalAlpha=grow;ctx.lineCap='round';ctx.lineJoin='round';
      function strand(col,lw,a,sh){var pts=[];for(var n=0;n<=120;n++){var u=n/120,sx=150+(u-0.5)*240*grow,env=Math.pow(Math.max(0,Math.sin(Math.PI*u)),1.5),hit=pen?Math.exp(-Math.pow(sx-pen.x,2)/900):0,sa=(6+3*(1-calm)+11*hit)*env*a;pts.push({x:sx,y:392+sa*Math.sin(sx/11-ph+sh)})}ctx.strokeStyle=col;ctx.lineWidth=lw;poly(ctx,pts)}
      strand(ORANGE,3,1,0);strand('#FFFFFF',3,-1,0);strand(PLUM,1.2,0.55,Math.PI/2);ctx.restore();
    }
    if(pen){ctx.beginPath();ctx.arc(pen.x,pen.y,4.5,0,Math.PI*2);ctx.fillStyle=ORANGE;ctx.fill();ctx.strokeStyle='#FFFFFF';ctx.lineWidth=2;ctx.stroke()}
    ctx.restore();
  }
  resize();window.addEventListener('resize',resize);
  var reduce=window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if(reduce){draw(end);return}
  var t0=null;function tick(now){if(t0===null)t0=now;var t=Math.min(end,Math.max(0,now-t0));draw(t);if(t<end)requestAnimationFrame(tick)}
  requestAnimationFrame(tick);
})();
</script>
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
    backgroundColor: '#FFD3B4',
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
