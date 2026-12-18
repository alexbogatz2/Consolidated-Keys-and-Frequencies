'use strict';
// Auto-update for the Windows program. Checks GitHub Releases at launch and once a day, downloads a
// newer MSI to the profile folder, checks its size and SHA-256 against the release manifest, and tells
// the page. Installing is started by the page (right away when nobody is listening, otherwise when the
// user presses Install): the program closes, a small helper waits for it, runs the per-user MSI with
// Windows' own progress bar (no admin rights needed), and opens the program again.
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const core = require('./updater-core.cjs');

function create({ app, net, safeStorage, send, feed = core.FEED, log = () => {} }) {
  const dir = path.join(app.getPath('userData'), 'updates');
  const tokenFile = path.join(app.getPath('userData'), 'update-token.bin');
  const resultFile = path.join(dir, 'install-result.json');
  let state = { text: 'Not checked yet.', ready: false };
  let busy = false, staged = null, timer = null;
  const set = s => { state = Object.assign({ ready: false }, s); try { send(state); } catch {} };

  function token() {
    try { if (!fs.existsSync(tokenFile) || !safeStorage.isEncryptionAvailable()) return ''; return safeStorage.decryptString(fs.readFileSync(tokenFile)); }
    catch { return ''; }
  }
  async function setToken(t) {
    try {
      t = String(t || '').trim();
      if (!t) { await fsp.rm(tokenFile, { force: true }); return { ok: true }; }
      if (!/^[A-Za-z0-9_]{20,255}$/.test(t)) return { ok: false, error: 'that does not look like a GitHub token' };
      if (!safeStorage.isEncryptionAvailable()) return { ok: false, error: 'Windows could not protect it' };
      await fsp.mkdir(path.dirname(tokenFile), { recursive: true });
      await fsp.writeFile(tokenFile, safeStorage.encryptString(t), { mode: 0o600 });
      return { ok: true };
    } catch (e) { return { ok: false, error: e.message }; }
  }

  // One GET, following redirects by hand so every hop is checked and the token never leaves api.github.com.
  function get(url, { accept, toFile, maxBytes = 1024 * 1024 } = {}, hops = 0) {
    return new Promise((resolve, reject) => {
      if (!core.hostAllowed(url)) return reject(new Error('refused a download from ' + url.split('/')[2]));
      if (hops > 5) return reject(new Error('too many redirects'));
      const req = net.request({ method: 'GET', url, redirect: 'manual', useSessionCookies: false, credentials: 'omit' });
      for (const [k, v] of Object.entries(core.headersFor(url, token(), accept))) req.setHeader(k, v);
      let done = false;
      const t = setTimeout(() => { if (!done) { done = true; req.abort(); reject(new Error('timed out')); } }, toFile ? 15 * 60000 : 30000);
      req.on('redirect', (status, method, to) => {
        done = true; clearTimeout(t); req.abort();
        get(to, { accept, toFile, maxBytes }, hops + 1).then(resolve, reject);
      });
      req.on('response', res => {
        if (res.statusCode !== 200) { done = true; clearTimeout(t); res.resume && res.resume(); const e = new Error('GitHub answered ' + res.statusCode); e.status = res.statusCode; reject(e); return; }
        let n = 0; const chunks = []; const out = toFile ? fs.createWriteStream(toFile, { mode: 0o600 }) : null;
        res.on('data', c => { n += c.length; if (n > maxBytes) { done = true; clearTimeout(t); req.abort(); if (out) out.destroy(); reject(new Error('download larger than expected')); return; } if (out) out.write(c); else chunks.push(c); });
        res.on('end', () => { if (done) return; done = true; clearTimeout(t); if (out) out.end(() => resolve(n)); else resolve(Buffer.concat(chunks)); });
        res.on('error', e => { if (!done) { done = true; clearTimeout(t); reject(e); } });
      });
      req.on('error', e => { if (!done) { done = true; clearTimeout(t); reject(e); } });
      req.end();
    });
  }
  async function sha256(file) {
    const h = crypto.createHash('sha256');
    for await (const c of fs.createReadStream(file)) h.update(c);
    return h.digest('hex');
  }

  async function check() {
    if (busy) return state; busy = true;
    try {
      set({ text: 'Checking for updates…' });
      let rel;
      try { rel = JSON.parse((await get(core.latestUrl(feed))).toString('utf8')); }
      catch (e) {
        if (e.status === 404) { set({ text: token() ? 'The update list could not be found with the saved access token.' : 'Updates need the release list to be public, or an access token below.', needsToken: !token() }); return state; }
        throw e;
      }
      const r = core.parseRelease(rel);
      if (r.error) { set({ text: r.error }); return state; }
      if (!core.newer(r.version, app.getVersion())) { set({ text: 'Up to date (version ' + app.getVersion() + ').', checked: Date.now() }); return state; }
      const m = JSON.parse((await get(core.assetApiUrl(feed, r.manifest.id), { accept: 'application/octet-stream', maxBytes: 64 * 1024 })).toString('utf8'));
      const bad = core.checkManifest(m, r);
      if (bad) { set({ text: 'Version ' + r.version + ' was not downloaded: ' + bad }); return state; }
      await fsp.mkdir(dir, { recursive: true });
      const file = path.join(dir, m.file);
      if (!(fs.existsSync(file) && fs.statSync(file).size === m.size && await sha256(file) === m.sha256)) {
        set({ text: 'Downloading version ' + r.version + '…' });
        const part = file + '.part';
        await fsp.rm(part, { force: true });
        await get(core.assetApiUrl(feed, r.msi.id), { accept: 'application/octet-stream', toFile: part, maxBytes: core.MAX_MSI });
        if (fs.statSync(part).size !== m.size || await sha256(part) !== m.sha256) { await fsp.rm(part, { force: true }); set({ text: 'Version ' + r.version + ' did not download correctly (checksum did not match). It will try again later.' }); return state; }
        await fsp.rename(part, file);
      }
      // Older downloads are not needed.
      for (const f of await fsp.readdir(dir)) if (f !== m.file && /\.msi(\.part)?$/.test(f)) await fsp.rm(path.join(dir, f), { force: true }).catch(() => {});
      staged = { file, sha256: m.sha256, size: m.size, version: r.version };
      set({ text: 'Version ' + r.version + ' is downloaded and checked.', ready: true, version: r.version });
      return state;
    } catch (e) {
      log('update check failed', e);
      set({ text: 'Could not check for updates: ' + (e.message || e) + '. It will try again later.' });
      return state;
    } finally { busy = false; }
  }

  function helperPath() {
    // electron-builder unpacks the helper (asarUnpack) so plain Node can run it.
    const p = path.join(process.resourcesPath || '', 'app.asar.unpacked', 'desktop', 'update-install.cjs');
    return fs.existsSync(p) ? p : path.join(__dirname, 'update-install.cjs');
  }
  function install() {
    if (!staged) return { ok: false, error: 'No update is ready.' };
    if (!app.isPackaged || process.platform !== 'win32') return { ok: false, error: 'Updates install only in the installed Windows program.' };
    const env = Object.assign({}, process.env, { ELECTRON_RUN_AS_NODE: '1' });
    const child = spawn(process.execPath, [helperPath(), staged.file, String(process.pid), process.execPath, staged.sha256, String(staged.size), resultFile], { detached: true, stdio: 'ignore', env, windowsHide: true });
    child.unref();
    set({ text: 'Installing version ' + staged.version + '. The program opens again in a moment.', installing: true });
    setTimeout(() => app.quit(), 400);
    return { ok: true };
  }

  // What happened at the last install, shown once.
  async function lastResult() {
    try {
      const r = JSON.parse(await fsp.readFile(resultFile, 'utf8')); await fsp.rm(resultFile, { force: true });
      if (r.status === 'installed') return 'Updated to version ' + app.getVersion() + '.';
      if (r.status === 'cancelled') return 'The update was cancelled in the Windows installer.';
      return 'The last update did not install' + (r.message ? ': ' + r.message : r.exitCode != null ? ' (installer code ' + r.exitCode + ')' : '') + '.';
    } catch { return ''; }
  }

  function start() {
    lastResult().then(t => { if (t) set({ text: t }); });
    setTimeout(check, 20000);
    timer = setInterval(check, 24 * 3600 * 1000);
  }
  return { check, install, setToken, status: () => state, start, stop: () => clearInterval(timer), _get: get };
}
module.exports = { create };
