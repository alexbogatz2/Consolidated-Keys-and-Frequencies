'use strict';
// Consolidated Keys & Frequencies: a desktop shell around the Harmony Lens page.
// What the shell adds over the browser file:
//  1. "System audio" captures Windows playback directly (WASAPI loopback), with no screen-share picker.
//  2. Spotify sign-in happens in a small window and finishes by itself (no copy-paste of the address).
//  3. Spotify and the song databases answer the page even where their servers refuse browser pages (CORS).
//  4. Night learning: muted system-audio capture, keeping the PC awake during the learning hours, opening Spotify.
//  5. Updates from GitHub Releases, checked at launch and daily (see updater.cjs).
//  6. Song exports (JSON + MIDI per song) to My Drive/CKF Exports, else Documents/CKF Exports.
// It installs per user, needs no admin, adds no services, drivers or startup entries, and only reaches
// the sites listed in API_HOSTS plus Spotify's sign-in pages.
const path = require('node:path');
const os = require('node:os');
const fs = require('node:fs');
const { app, BrowserWindow, session, desktopCapturer, shell, Menu, ipcMain, powerSaveBlocker, net, safeStorage } = require('electron');
const policy = require('./policy.cjs');
const updaterLib = require('./updater.cjs');

const APP_NAME = 'Consolidated Keys & Frequencies';
const INDEX = path.join(__dirname, '..', 'app', 'index.html');
let win = null, captureMode = 'loopback', awakeId = null, updater = null;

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
      .then(sources => callback(sources.length ? { video: sources[0], audio: captureMode } : {}))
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
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false, backgroundThrottling: false, preload: path.join(__dirname, 'preload.cjs') }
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

  wireBridge();
  win.loadFile(INDEX);
  updater.start();
}

// 4 and 5: what the page may ask of the program through window.ckf (preload.cjs). Only the main window's page.
function exportDir() {
  const home = os.homedir();
  for (const d of ['My Drive', 'Google Drive/My Drive', 'Google Drive']) {
    try { if (fs.statSync(path.join(home, d)).isDirectory()) return path.join(home, d, 'CKF Exports'); } catch {}
  }
  return path.join(app.getPath('documents'), 'CKF Exports');
}
function fromApp(e) { return !!(win && e.sender === win.webContents && policy.isAppPage(e.senderFrame && e.senderFrame.url)); }
function wireBridge() {
  updater = updaterLib.create({ app, net, safeStorage, send: s => { if (win && !win.isDestroyed()) win.webContents.send('ckf:updateStatus', s); }, log: (...a) => console.warn(...a) });
  ipcMain.on('ckf:info', e => { e.returnValue = fromApp(e) ? { hostname: os.hostname(), version: app.getVersion() } : {}; });
  // Muted capture: the page starts system audio once with Windows playback muted ("loopbackWithMute"),
  // so learning songs at night makes no sound. Windows sound comes back when the capture stops.
  ipcMain.handle('ckf:learnCapture', async e => {
    if (!fromApp(e)) return { ok: false, error: 'refused' };
    captureMode = 'loopbackWithMute';
    try {
      return await win.webContents.executeJavaScript('HLX.lrnCapture().then(function(){return {ok:true};}).catch(function(e){return {ok:false,error:String(e&&e.message||e)};})', true);
    } catch (err) { return { ok: false, error: String(err && err.message || err) }; }
    finally { captureMode = 'loopback'; }
  });
  // Keeps the PC from sleeping only while a learning session runs.
  ipcMain.handle('ckf:keepAwake', (e, on) => {
    if (!fromApp(e)) return false;
    if (on && awakeId == null) awakeId = powerSaveBlocker.start('prevent-app-suspension');
    if (!on && awakeId != null) { powerSaveBlocker.stop(awakeId); awakeId = null; }
    return awakeId != null;
  });
  // 6. Song exports for Claude: JSON (+ MIDI) per song into a synced Google Drive folder when there is one.
  ipcMain.handle('ckf:exportInfo', e => fromApp(e) ? { dir: exportDir() } : null);
  ipcMain.handle('ckf:openExports', e => { if (fromApp(e)) { const d = exportDir(); fs.mkdirSync(d, { recursive: true }); shell.openPath(d).catch(() => {}); } return true; });
  ipcMain.handle('ckf:exportSong', async (e, doc) => {
    if (!fromApp(e) || !doc || typeof doc.base !== 'string' || typeof doc.json !== 'string') return { ok: false, error: 'refused' };
    if (doc.json.length > 8e6 || (doc.midi && doc.midi.length > 8e6)) return { ok: false, error: 'too large' };
    try {
      const dir = exportDir(), base = doc.base.replace(/[\\/:*?"<>|\x00-\x1f]+/g, ' ').replace(/^[. ]+|[. ]+$/g, '').slice(0, 120) || 'song';
      await fs.promises.mkdir(dir, { recursive: true });
      await fs.promises.writeFile(path.join(dir, base + '.json'), doc.json, 'utf8');
      if (doc.midi) await fs.promises.writeFile(path.join(dir, base + '.mid'), Buffer.from(doc.midi, 'base64'));
      return { ok: true, file: base };
    } catch (err) { return { ok: false, error: String(err && err.message || err) }; }
  });
  ipcMain.handle('ckf:openSpotify', e => { if (fromApp(e)) shell.openExternal('spotify:').catch(() => {}); return true; });
  ipcMain.handle('ckf:update', (e, what) => {
    if (!fromApp(e)) return null;
    if (what === 'check') return updater.check();
    if (what === 'install') return updater.install();
    return updater.status();
  });
  ipcMain.handle('ckf:updateToken', (e, t) => fromApp(e) ? updater.setToken(t) : { ok: false, error: 'refused' });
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
