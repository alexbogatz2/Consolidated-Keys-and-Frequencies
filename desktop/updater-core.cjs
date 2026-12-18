'use strict';
// Pure rules for the updater, kept apart so they can be tested without Electron.
// Feed: GitHub Releases on alexbogatz2/Consolidated-Keys-and-Frequencies (the build publishes them on a v* tag). Each release has the
// MSI and a manifest.json { version, file, sha256, size }. Nothing is installed unless the MSI's size and
// SHA-256 match the manifest, and every download stays on GitHub's own hosts.
const FEED = { owner: 'alexbogatz2', repo: 'Consolidated-Keys-and-Frequencies' };
const HOSTS = ['api.github.com', 'github.com', 'objects.githubusercontent.com', 'release-assets.githubusercontent.com'];
const MAX_MSI = 400 * 1024 * 1024;

function parseVersion(v) {
  const m = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(String(v || '').trim());
  return m ? [+m[1], +m[2], +m[3]] : null;
}
// True when a is newer than b.
function newer(a, b) {
  const x = parseVersion(a), y = parseVersion(b);
  if (!x || !y) return false;
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i];
  return false;
}
function hostAllowed(u) {
  try { const p = new URL(String(u)); return p.protocol === 'https:' && !p.username && !p.password && !p.port && HOSTS.includes(p.hostname); }
  catch { return false; }
}
function latestUrl(feed = FEED) { return 'https://api.github.com/repos/' + feed.owner + '/' + feed.repo + '/releases/latest'; }
function assetApiUrl(feed, id) { return 'https://api.github.com/repos/' + feed.owner + '/' + feed.repo + '/releases/assets/' + Number(id); }

// From the GitHub release JSON: the version and the two assets, or why not.
function parseRelease(rel) {
  if (!rel || typeof rel !== 'object') return { error: 'No release found.' };
  if (rel.draft || rel.prerelease) return { error: 'The newest release is not final.' };
  const version = parseVersion(rel.tag_name) ? String(rel.tag_name).replace(/^v/, '') : null;
  if (!version) return { error: 'The newest release has no version number.' };
  const assets = Array.isArray(rel.assets) ? rel.assets : [];
  const manifest = assets.find(a => a && a.name === 'manifest.json');
  const msi = assets.find(a => a && /^Consolidated-Keys-and-Frequencies-[\d.]+-x64\.msi$/.test(a.name || ''));
  if (!manifest || !msi) return { error: 'The newest release is missing its installer or manifest.' };
  return { version, manifest: { id: manifest.id, size: manifest.size }, msi: { id: msi.id, name: msi.name, size: msi.size } };
}
// The manifest has to agree with the release and the MSI asset.
function checkManifest(m, rel) {
  if (!m || typeof m !== 'object') return 'The manifest could not be read.';
  if (String(m.version) !== rel.version) return 'The manifest is for another version.';
  if (m.file !== rel.msi.name) return 'The manifest names another file.';
  if (!/^[a-f0-9]{64}$/.test(String(m.sha256))) return 'The manifest has no valid SHA-256.';
  if (!Number.isSafeInteger(m.size) || m.size <= 0 || m.size > MAX_MSI || m.size !== rel.msi.size) return 'The manifest size does not match the installer.';
  return null;
}
// Headers for a request: the token goes only to api.github.com, never to the download hosts.
function headersFor(u, token, accept) {
  const h = { 'User-Agent': 'Consolidated-Keys-and-Frequencies-updater', Accept: accept || 'application/vnd.github+json' };
  let host = ''; try { host = new URL(u).hostname; } catch {}
  if (token && host === 'api.github.com') h.Authorization = 'Bearer ' + token;
  return h;
}
module.exports = { FEED, HOSTS, MAX_MSI, parseVersion, newer, hostAllowed, latestUrl, assetApiUrl, parseRelease, checkManifest, headersFor };
