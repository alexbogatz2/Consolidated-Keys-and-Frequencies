'use strict';
// Consolidated Keys & Frequencies: a desktop shell around the Harmony Lens page.
// What the shell adds over the browser file:
//  1. "System audio" captures Windows playback directly (WASAPI loopback), with no screen-share picker.
//  2. Spotify sign-in happens in a small window and finishes by itself (no copy-paste of the address).
//  3. Spotify and the song databases answer the page even where their servers refuse browser pages (CORS).
// It installs per user, needs no admin, adds no services, drivers or startup entries, and only reaches
// the sites listed in API_HOSTS plus Spotify's sign-in pages.
const path = require('node:path');
const { app, BrowserWindow, session, desktopCapturer, shell, Menu } = require('electron');
const policy = require('./policy.cjs');

const APP_NAME = 'Consolidated Keys & Frequencies';
const INDEX = path.join(__dirname, '..', 'app', 'index.html');
let win = null;

app.setName(APP_NAME);
if (process.platform === 'win32') app.setAppUserModelId('com.ckf.keysandfrequencies');

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!win) return;
    if (win.isMinimized()) win.restore();
    win.focus();
  });
  app.whenReady().then(start);
  app.on('window-all-closed', () => app.quit());
}

function start() {
  Menu.setApplicationMenu(null);
  const ses = session.defaultSession;

  // 1. Direct system audio. The page asks for display media; we answer with the main screen plus
  // Windows loopback audio, so no picker shows. The 1 fps 320 px video is what the page asks for and stops at once.
  ses.setDisplayMediaRequestHandler((request, callback) => {
    if (!policy.isAppPage(request.frame && request.frame.url)) { callback({}); return; }
    desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 0, height: 0 } })
      .then(sources => callback(sources.length ? { video: sources[0], audio: 'loopback' } : {}))
      .catch(() => callback({}));
  });

  // Only what the page needs: microphone/line-in, system audio, fullscreen, clipboard copy.
  const allowed = new Set(['media', 'display-capture', 'fullscreen', 'clipboard-sanitized-write']);
  ses.setPermissionRequestHandler((wc, permission, cb, details) => {
    cb(allowed.has(permission) && policy.isAppPage(details && details.requestingUrl));
  });
  ses.setPermissionCheckHandler((wc, permission, origin) => allowed.has(permission) && policy.isAppOrigin(origin));

  // 3. CORS for the song-data hosts only.
  ses.webRequest.onHeadersReceived({ urls: policy.API_HOSTS.map(h => 'https://' + h + '/*') }, (details, cb) => {
    cb(policy.corsPatch(details));
  });

  win = new BrowserWindow({
    width: 1400, height: 900, minWidth: 720, minHeight: 480,
    title: APP_NAME, backgroundColor: '#0b0d12', autoHideMenuBar: true, show: false,
    icon: path.join(__dirname, 'app-icon.png'),
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false, backgroundThrottling: false }
  });
  win.on('page-title-updated', e => e.preventDefault());
  win.once('ready-to-show', () => win.show());

  const wc = win.webContents;
  wc.on('did-finish-load', () => {
    // The "Open as an app" button makes a browser shortcut; this already is the app.
    wc.insertCSS('#bApp, #appPanel { display: none !important; }').catch(() => {});
  });
  wc.on('will-navigate', (e, url) => { if (!policy.isAppPage(url)) { e.preventDefault(); openOutside(url); } });
  wc.setWindowOpenHandler(({ url }) => {
    if (policy.isSpotifyAuthorize(url)) return { action: 'allow', overrideBrowserWindowOptions: authWindowOptions() };
    openOutside(url);
    return { action: 'deny' };
  });
  // 2. Spotify sign-in window: catch the redirect back to 127.0.0.1:8888 and hand it to the page.
  wc.on('did-create-window', child => watchAuthWindow(child));

  win.loadFile(INDEX);
}

function authWindowOptions() {
  return {
    width: 520, height: 760, parent: win, modal: false, autoHideMenuBar: true, title: 'Sign in to Spotify',
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false }
  };
}

function watchAuthWindow(child) {
  let done = false;
  const grab = (e, url) => {
    if (done || !policy.isSpotifyCallback(url)) return;
    done = true;
    if (e && e.preventDefault) e.preventDefault();
    const js = '(function(u){var b=document.getElementById("spBack");if(!b)return false;b.value=u;' +
      'var f=document.getElementById("spFinish");if(f)f.click();return true;})(' + JSON.stringify(url) + ')';
    win.webContents.executeJavaScript(js).catch(() => {});
    setImmediate(() => { if (!child.isDestroyed()) child.close(); });
  };
  const cwc = child.webContents;
  cwc.on('will-redirect', grab);
  cwc.on('will-navigate', grab);
  cwc.on('did-start-navigation', d => grab(null, d && d.url));
  cwc.on('page-title-updated', e => e.preventDefault());
  // Spotify's sign-in may open a Google/Apple/Facebook pop-up; let those open as their own small windows.
  cwc.setWindowOpenHandler(({ url }) => policy.isHttps(url)
    ? { action: 'allow', overrideBrowserWindowOptions: { width: 520, height: 700, parent: child, autoHideMenuBar: true, webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false } } }
    : { action: 'deny' });
}

function openOutside(url) {
  if (policy.isHttps(url)) shell.openExternal(url).catch(() => {});
}
