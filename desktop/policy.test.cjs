'use strict';
const test = require('node:test');
const assert = require('node:assert');
const P = require('./policy.cjs');

test('app page is only the bundled index.html', () => {
  assert.ok(P.isAppPage('file:///C:/Users/a/AppData/Local/Programs/consolidated-keys-and-frequencies/resources/app.asar/app/index.html'));
  assert.ok(P.isAppPage('file:///C:/Program%20Files/x/app/index.html#top'));
  assert.ok(!P.isAppPage('https://evil.example/app/index.html'));
  assert.ok(!P.isAppPage('file:///C:/Users/a/Downloads/other.html'));
  assert.ok(!P.isAppPage(undefined));
});

test('spotify sign-in urls', () => {
  assert.ok(P.isSpotifyAuthorize('https://accounts.spotify.com/authorize?client_id=x'));
  assert.ok(!P.isSpotifyAuthorize('https://accounts.spotify.com.evil.io/authorize'));
  assert.ok(!P.isSpotifyAuthorize('http://accounts.spotify.com/authorize'));
  assert.ok(P.isSpotifyCallback('http://127.0.0.1:8888/callback?code=abc&state=s'));
  assert.ok(P.isSpotifyCallback('http://127.0.0.1:8888/callback?error=access_denied'));
  assert.ok(!P.isSpotifyCallback('http://127.0.0.1:8888/callback'));
  assert.ok(!P.isSpotifyCallback('http://127.0.0.1:9999/callback?code=a'));
  assert.ok(!P.isSpotifyCallback('https://accounts.spotify.com/login?continue=http://127.0.0.1:8888/callback?code=a'));
});

test('cors patch only for song-data hosts', () => {
  assert.deepStrictEqual(P.corsPatch({ url: 'https://example.com/x', responseHeaders: {} }), {});
  const r = P.corsPatch({ url: 'https://api.spotify.com/v1/me/player', method: 'GET', statusCode: 200,
    responseHeaders: { 'access-control-allow-origin': ['https://open.spotify.com'], 'content-type': ['application/json'] } });
  assert.deepStrictEqual(r.responseHeaders['Access-Control-Allow-Origin'], ['*']);
  assert.ok(!('access-control-allow-origin' in r.responseHeaders));
  assert.deepStrictEqual(r.responseHeaders['content-type'], ['application/json']);
  assert.strictEqual(r.statusLine, undefined);
  const pre = P.corsPatch({ url: 'https://api.reccobeats.com/v1/audio-features?ids=1', method: 'OPTIONS', statusCode: 405, responseHeaders: {} });
  assert.strictEqual(pre.statusLine, 'HTTP/1.1 204 No Content');
});

test('only https opens outside', () => {
  assert.ok(P.isHttps('https://developer.spotify.com/dashboard'));
  assert.ok(!P.isHttps('file:///C:/Windows/system32/calc.exe'));
  assert.ok(!P.isHttps('javascript:alert(1)'));
});
