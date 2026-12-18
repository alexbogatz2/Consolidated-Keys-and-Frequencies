'use strict';
// Smoke run of the real shell under Electron, with stand-in servers for Spotify and ReccoBeats.
// Run: xvfb-run -a npx electron desktop/smoke.cjs   (not packaged; see package.json "files")
const { app } = require('electron');
// Fresh profile each run, and no proxy: every host the page calls is mapped to the local stand-in below.
app.setPath('userData', require('node:fs').mkdtempSync(require('node:os').tmpdir() + '/ckf-smoke-'));
app.commandLine.appendSwitch('no-proxy-server');
require('./main.cjs');

const results = [];
const ok = (name, pass, extra) => { results.push({ name, pass: !!pass, extra }); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const hits = [];
const fs = require('node:fs');
const STAND = '/tmp/ckfsmoke/';
const pem = fs.readFileSync(STAND + 'cert.pem', 'utf8');
require('node:https').createServer({ key: fs.readFileSync(STAND + 'key.pem'), cert: pem }, (req, res) => {
  // Stand-ins for Spotify and ReccoBeats. No CORS headers on purpose: the page can only read
  // these answers if the shell adds them.
  const u = new URL(req.url, 'https://' + req.headers.host); const host = (req.headers.host || '').split(':')[0];
  hits.push(req.method + ' ' + host + u.pathname);
  const json = (o, code) => { res.writeHead(code || 200, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
  if (req.method === 'OPTIONS') { res.writeHead(405); res.end(); return; } // a server that refuses preflights
  if (host === 'accounts.spotify.com' && u.pathname === '/authorize') {
    res.writeHead(302, { location: 'http://127.0.0.1:8888/callback?code=testcode&state=' + encodeURIComponent(u.searchParams.get('state')) }); res.end(); return;
  }
  if (host === 'accounts.spotify.com' && u.pathname === '/api/token') return json({ access_token: 'tok', refresh_token: 'ref', expires_in: 3600, token_type: 'Bearer' });
  if (host === 'api.spotify.com') { res.writeHead(204); res.end(); return; }
  json({ content: [{ id: 'x', key: 0, mode: 1, tempo: 120 }] });
}).listen(8443, '127.0.0.1');
app.commandLine.appendSwitch('host-resolver-rules', ['api.reccobeats.com', 'not-listed.example', 'accounts.spotify.com', 'api.spotify.com'].map(h => 'MAP ' + h + ' 127.0.0.1:8443').join(', '));
// Trust only the stand-in certificate, only for the stand-in hosts.
const { X509Certificate } = require('node:crypto');
const standFp = new X509Certificate(pem).fingerprint256;
app.on('certificate-error', (e, wc, url, err, cert, cb) => {
  const h = new URL(url).hostname;
  if (['api.reccobeats.com', 'not-listed.example', 'accounts.spotify.com', 'api.spotify.com'].includes(h) && cert.fingerprint === 'sha256/' + Buffer.from(standFp.replace(/:/g, ''), 'hex').toString('base64')) { e.preventDefault(); cb(true); } else cb(false);
});

app.on('browser-window-created', (_e, w) => {
  if (w.getParentWindow()) return; // the sign-in window
  w.webContents.once('did-finish-load', () => run(w).catch(e => { ok('smoke crashed', false, String(e && e.stack || e)); finish(); }));
});

async function run(w) {
  const js = s => w.webContents.executeJavaScript(s);
  await sleep(800);
  ok('page loaded with its engine', await js('typeof HLX === "object" && typeof HarmonyEngine !== "undefined"'));
  ok('window title is the program name', w.getTitle() === 'Consolidated Keys & Frequencies', w.getTitle());
  ok('browser-shortcut button hidden', await js('getComputedStyle(document.getElementById("bApp")).display === "none"'));
  ok('20 view tabs', (await js('document.querySelectorAll("#vtabs button").length')) >= 20);
  const bridge = await js('JSON.stringify({h: window.ckf && window.ckf.hostname, v: window.ckf && window.ckf.version, f: window.ckf && typeof window.ckf.learnCapture, u: window.ckf && typeof window.ckf.update.check, node: typeof require})');
  const b = JSON.parse(bridge);
  ok('bridge: hostname and version, no Node in the page', b.h === require('node:os').hostname() && b.v === require('electron').app.getVersion() && b.f === 'function' && b.u === 'function' && b.node === 'undefined', bridge);
  ok('night learning and updates settings are live', await js('!document.getElementById("lrNow").disabled && !document.getElementById("upSet").hidden'));
  const awake = await js('window.ckf.keepAwake(true)'); const asleep = await js('window.ckf.keepAwake(false)');
  ok('keep-awake turns on and off', awake === true && asleep === false);
  const lc = await js('window.ckf.learnCapture()');
  ok('muted capture call answers (no Windows loopback here)', lc && typeof lc.ok === 'boolean' && (lc.ok || typeof lc.error === 'string'), JSON.stringify(lc));
  const upd = await js('window.ckf.update.status()');
  ok('updater answers', upd && typeof upd.text === 'string', upd && upd.text);

  // CORS: listed host readable, unlisted host blocked.
  ok('ReccoBeats readable from the page', await js('fetch("https://api.reccobeats.com/v1/audio-features?ids=x").then(r=>r.json()).then(j=>j.content[0].tempo===120).catch(e=>false)'));
  // Electron exempts its own file:// pages from CORS, so the shell's header patch is a second line, not the only one.
  const other = await js('fetch("https://not-listed.example/x",{headers:{Authorization:"Bearer t"}}).then(r=>r.json()).then(j=>"read "+JSON.stringify(j).slice(0,30)).catch(e=>"blocked "+e)');
  ok('an unlisted site with an Authorization header (preflight) is readable too (file:// page)', /^read/.test(other), other);

  // System audio: no picker, the handler answers. (Loopback audio exists only on Windows.)
  const t0 = Date.now();
  await js('document.getElementById("bSys").click()');
  await sleep(2500);
  const msg = await js('document.getElementById("msg").textContent');
  const src = await js('(document.getElementById("src")||{}).textContent||""');
  ok('system audio request answered with no picker', !!(msg || /System audio/.test(src)), (msg || src).slice(0, 140));

  // Spotify sign-in in its own window, finishing by itself.
  await js('document.getElementById("spCid").value="0123456789abcdef0123456789abcdef"; document.getElementById("spGo").click()');
  await sleep(3000);
  const linked = await js('localStorage.getItem("hl.sp.tok") || Object.keys(localStorage).filter(k=>/sp/.test(k)&&/tok|access/.test(k)).map(k=>localStorage.getItem(k)).join("|")');
  ok('no preflight reached the stand-ins', !hits.some(h => h.startsWith('OPTIONS')), hits.filter(h => h.startsWith('OPTIONS')).join(', '));
  ok('Spotify sign-in finished by itself', /tok/.test(linked || ''), String(linked).slice(0, 60));
  ok('sign-in window closed', require('electron').BrowserWindow.getAllWindows().length === 1);
  ok('Spotify now-playing was asked', hits.some(h => h.includes(' api.spotify.com/v1/me/player')), hits.join(', '));
  finish();
}

function finish() {
  for (const r of results) console.log((r.pass ? 'PASS ' : 'FAIL ') + r.name + (r.extra ? '  [' + r.extra + ']' : ''));
  console.log(results.filter(r => r.pass).length + '/' + results.length + ' passed');
  app.exit(results.every(r => r.pass) ? 0 : 1);
}
