'use strict';
// Pure rules for the desktop shell, kept apart so they can be tested without Electron.

// Song-data hosts the page calls. Only these get CORS headers added.
const API_HOSTS = ['api.spotify.com', 'accounts.spotify.com', 'api.reccobeats.com', 'api.getsong.co'];
const CALLBACK = 'http://127.0.0.1:8888/callback';

function parse(u) { try { return new URL(String(u)); } catch { return null; } }

function isAppPage(u) {
  const p = parse(u);
  return !!p && p.protocol === 'file:' && /\/app\/index\.html$/i.test(decodeURIComponent(p.pathname));
}
function isAppOrigin(origin) {
  return origin === 'file://' || origin === 'file:///' || origin === 'null' || isAppPage(origin);
}
function isHttps(u) { const p = parse(u); return !!p && p.protocol === 'https:'; }
function isSpotifyAuthorize(u) {
  const p = parse(u);
  return !!p && p.protocol === 'https:' && p.hostname === 'accounts.spotify.com' && p.pathname === '/authorize';
}
function isSpotifyCallback(u) {
  const p = parse(u);
  return !!p && p.protocol === 'http:' && p.host === '127.0.0.1:8888' && p.pathname === '/callback' && /[?&](code|error)=/.test(p.search);
}

// Adds permissive CORS response headers, and turns a refused preflight (OPTIONS 4xx/5xx) into 204,
// so the page's fetch can read the answer. Returns the object Electron's onHeadersReceived callback takes.
function corsPatch(details) {
  const p = parse(details.url);
  if (!p || p.protocol !== 'https:' || !API_HOSTS.includes(p.hostname)) return {};
  const h = {};
  for (const [k, v] of Object.entries(details.responseHeaders || {})) {
    if (!/^access-control-allow-(origin|headers|methods|credentials)$/i.test(k)) h[k] = v;
  }
  h['Access-Control-Allow-Origin'] = ['*'];
  h['Access-Control-Allow-Headers'] = ['Authorization, Content-Type'];
  h['Access-Control-Allow-Methods'] = ['GET, POST, PUT, OPTIONS'];
  const out = { responseHeaders: h };
  if (details.method === 'OPTIONS' && details.statusCode >= 400) out.statusLine = 'HTTP/1.1 204 No Content';
  return out;
}

module.exports = { API_HOSTS, CALLBACK, isAppPage, isAppOrigin, isHttps, isSpotifyAuthorize, isSpotifyCallback, corsPatch };
