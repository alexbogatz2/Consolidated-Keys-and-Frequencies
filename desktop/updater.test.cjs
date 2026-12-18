'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { EventEmitter } = require('node:events');
const core = require('./updater-core.cjs');
const helper = require('./update-install.cjs');
const { create } = require('./updater.cjs');

test('versions compare by number', () => {
  assert.ok(core.newer('1.1.0', '1.0.0'));
  assert.ok(core.newer('v1.10.0', '1.9.9'));
  assert.ok(!core.newer('1.0.0', '1.0.0'));
  assert.ok(!core.newer('1.0.0', '1.1.0'));
  assert.ok(!core.newer('1.1', '1.0.0'));
  assert.ok(!core.newer('1.1.0-beta', '1.0.0'));
});

test('downloads stay on GitHub hosts over https', () => {
  assert.ok(core.hostAllowed('https://api.github.com/repos/a/b/releases/latest'));
  assert.ok(core.hostAllowed('https://release-assets.githubusercontent.com/x?sig=1'));
  assert.ok(core.hostAllowed('https://objects.githubusercontent.com/x'));
  assert.ok(!core.hostAllowed('http://api.github.com/x'));
  assert.ok(!core.hostAllowed('https://github.com.evil.example/x'));
  assert.ok(!core.hostAllowed('https://user:pw@api.github.com/x'));
  assert.ok(!core.hostAllowed('https://api.github.com:8443/x'));
  assert.ok(!core.hostAllowed('https://example.com/x.msi'));
});

test('the token goes to api.github.com only', () => {
  assert.strictEqual(core.headersFor('https://api.github.com/x', 'tok').Authorization, 'Bearer tok');
  assert.strictEqual(core.headersFor('https://release-assets.githubusercontent.com/x', 'tok').Authorization, undefined);
  assert.strictEqual(core.headersFor('https://api.github.com/x', '').Authorization, undefined);
});

const REL = { tag_name: 'v1.2.0', assets: [{ id: 11, name: 'manifest.json', size: 120 }, { id: 22, name: 'Consolidated-Keys-and-Frequencies-1.2.0-x64.msi', size: 5 }] };
test('release and manifest are checked', () => {
  const r = core.parseRelease(REL);
  assert.deepStrictEqual(r, { version: '1.2.0', manifest: { id: 11, size: 120 }, msi: { id: 22, name: 'Consolidated-Keys-and-Frequencies-1.2.0-x64.msi', size: 5 } });
  assert.ok(core.parseRelease({ tag_name: 'v1.2.0', assets: [] }).error);
  assert.ok(core.parseRelease(Object.assign({}, REL, { draft: true })).error);
  const good = { version: '1.2.0', file: 'Consolidated-Keys-and-Frequencies-1.2.0-x64.msi', sha256: 'a'.repeat(64), size: 5 };
  assert.strictEqual(core.checkManifest(good, r), null);
  assert.ok(core.checkManifest(Object.assign({}, good, { size: 6 }), r));
  assert.ok(core.checkManifest(Object.assign({}, good, { sha256: 'xyz' }), r));
  assert.ok(core.checkManifest(Object.assign({}, good, { version: '1.3.0' }), r));
  assert.ok(core.checkManifest(Object.assign({}, good, { file: '../evil.msi' }), r));
});

// A pretend GitHub: the API answers, assets redirect to a signed download host.
function fakeNet(routes, seen) {
  return {
    request(opts) {
      const req = new EventEmitter(); const headers = {};
      req.setHeader = (k, v) => { headers[k] = v; };
      req.abort = () => {};
      req.end = () => setImmediate(() => {
        seen.push({ url: opts.url, headers, redirect: opts.redirect });
        const r = routes(opts.url);
        if (r.redirect) { req.emit('redirect', 302, 'GET', r.redirect, {}); return; }
        const res = new EventEmitter(); res.statusCode = r.status || 200; res.resume = () => {};
        req.emit('response', res);
        setImmediate(() => { if (r.body != null) res.emit('data', Buffer.from(r.body)); res.emit('end'); });
      });
      return req;
    },
  };
}
function fakeApp(dir, version) { return { getPath: () => dir, getVersion: () => version, isPackaged: false, quit() {} }; }
const plainStorage = { isEncryptionAvailable: () => true, encryptString: s => Buffer.from(s), decryptString: b => b.toString() };

test('a newer release is downloaded, checked and offered', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ckfup-'));
  const msi = 'MSI!!', sha = crypto.createHash('sha256').update(msi).digest('hex');
  const manifest = JSON.stringify({ version: '1.2.0', file: REL.assets[1].name, sha256: sha, size: 5 });
  const seen = [], states = [];
  const routes = u => {
    if (/releases\/latest$/.test(u)) return { body: JSON.stringify(REL) };
    if (/assets\/11$/.test(u)) return { redirect: 'https://release-assets.githubusercontent.com/m?sig=1' };
    if (/assets\/22$/.test(u)) return { redirect: 'https://release-assets.githubusercontent.com/i?sig=2' };
    if (/\/m\?sig/.test(u)) return { body: manifest };
    if (/\/i\?sig/.test(u)) return { body: msi };
    return { status: 404 };
  };
  const up = create({ app: fakeApp(dir, '1.1.0'), net: fakeNet(routes, seen), safeStorage: plainStorage, send: s => states.push(s) });
  await up.setToken('ghp_' + 'x'.repeat(36));
  const s = await up.check();
  assert.strictEqual(s.ready, true, s.text);
  assert.strictEqual(fs.readFileSync(path.join(dir, 'updates', REL.assets[1].name), 'utf8'), msi);
  assert.ok(seen.every(r => r.redirect === 'manual'));
  assert.ok(seen.filter(r => /githubusercontent/.test(r.url)).every(r => !r.headers.Authorization), 'token not sent to the download host');
  assert.ok(seen.filter(r => /api\.github\.com/.test(r.url)).every(r => /^Bearer ghp_/.test(r.headers.Authorization)));
  // Same version: up to date.
  const up2 = create({ app: fakeApp(dir, '1.2.0'), net: fakeNet(routes, []), safeStorage: plainStorage, send: () => {} });
  assert.match((await up2.check()).text, /Up to date/);
});

test('a download that does not match the manifest is thrown away', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ckfup-'));
  const manifest = JSON.stringify({ version: '1.2.0', file: REL.assets[1].name, sha256: 'b'.repeat(64), size: 5 });
  const routes = u => /latest$/.test(u) ? { body: JSON.stringify(REL) } : /assets\/11$/.test(u) ? { body: manifest } : /assets\/22$/.test(u) ? { body: 'EVIL!' } : { status: 404 };
  const up = create({ app: fakeApp(dir, '1.1.0'), net: fakeNet(routes, []), safeStorage: plainStorage, send: () => {} });
  const s = await up.check();
  assert.strictEqual(s.ready, false);
  assert.match(s.text, /checksum/);
  assert.deepStrictEqual(fs.readdirSync(path.join(dir, 'updates')), []);
});

test('redirects off GitHub are refused', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ckfup-'));
  const routes = u => /latest$/.test(u) ? { redirect: 'https://example.com/latest' } : { status: 404 };
  const up = create({ app: fakeApp(dir, '1.1.0'), net: fakeNet(routes, []), safeStorage: plainStorage, send: () => {} });
  assert.match((await up.check()).text, /refused a download from example\.com/);
});

test('a private list without a token says what is needed', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ckfup-'));
  const up = create({ app: fakeApp(dir, '1.1.0'), net: fakeNet(() => ({ status: 404 }), []), safeStorage: plainStorage, send: () => {} });
  const s = await up.check();
  assert.ok(s.needsToken); assert.match(s.text, /public, or an access token/);
  assert.deepStrictEqual(await up.setToken('not a token!'), { ok: false, error: 'that does not look like a GitHub token' });
});

test('install helper: waits, checks again, installs quietly, reopens', async () => {
  const calls = [];
  const base = { waitForExit: async () => true, check: async () => true, runInstaller: async () => { calls.push('msi'); return 0; }, relaunch: async () => calls.push('open'), writeResult: async v => calls.push(v.status) };
  await helper.completeInstall(base); assert.deepStrictEqual(calls, ['msi', 'installed', 'open']);
  calls.length = 0; await helper.completeInstall(Object.assign({}, base, { check: async () => false })); assert.deepStrictEqual(calls, ['failed', 'open']);
  calls.length = 0; await helper.completeInstall(Object.assign({}, base, { waitForExit: async () => false })); assert.deepStrictEqual(calls, ['failed']);
  assert.deepStrictEqual(helper.installerArguments('C:\\u\\x.msi'), ['/i', 'C:\\u\\x.msi', '/norestart', '/passive']);
  assert.strictEqual(helper.relaunchOptions().env.ELECTRON_RUN_AS_NODE, undefined);
  assert.strictEqual(helper.statusFor(1602), 'cancelled');
});

test('install helper re-checks the file it installs', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ckfup-'));
  const f = path.join(dir, 'a.msi'); fs.writeFileSync(f, 'MSI!!');
  const sha = crypto.createHash('sha256').update('MSI!!').digest('hex');
  assert.ok(await helper.verify(f, sha, 5));
  assert.ok(!await helper.verify(f, sha, 6));
  assert.ok(!await helper.verify(f, 'c'.repeat(64), 5));
  assert.ok(!await helper.verify('a.msi', sha, 5));
});
