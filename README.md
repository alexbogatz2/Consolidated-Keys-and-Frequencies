# Consolidated Keys & Frequencies

Windows desktop program around the Harmony Lens page (app/index.html, built by prepare-app.py from the v5 page).

- System audio: direct Windows loopback capture, no share picker.
- Spotify sign-in: opens in a small window and finishes by itself.
- Steadier chords: chord changes are decided once per heard beat, with a key prior and hysteresis (Settings, Display: steadiness and note hold).
- Analyzers: oscilloscope, goniometer, spectrum, spectrogram, loudness (LUFS), tuner, phase, sub/mains split.
- Night learning (Settings, Night learning): between the set hours (default 6 PM to 3 AM) the program plays songs from the Spotify history on this PC's Spotify app, with Windows playback muted ("loopbackWithMute"), listens to each whole song and stores a chord chart by Spotify track ID. Charts show ahead of the music and steady the live chords. It yields when Spotify plays on another device, keeps the PC awake only during a session, pauses Spotify and puts the volume back at the end. Needs the Spotify scopes user-read-recently-played, user-top-read, user-library-read (sign in again once).
- Updates (Settings, Updates): checks this repo's GitHub Releases at launch and daily, downloads the MSI, checks size and SHA-256 against manifest.json, and installs with a small helper (desktop/update-install.cjs) when nobody is listening or when the user presses Install. A private release list needs a read-only access token, saved with Windows DPAPI (safeStorage).
- Per-user install (MSI, perMachine false), unsigned, same packaging as CKF Label Studio. No admin, services, drivers or startup entries.

Build on any Windows PC with Node 22 (for example Tim): `npm ci && npm run release:win` makes release/Consolidated-Keys-and-Frequencies-<version>-x64.msi and release/manifest.json. GitHub Actions runs the same command on every push to main. `npm run dist:zip` makes the portable zip on Linux.
No tests run before a build or publish (Alex's rule, Dec 20). `npm test` and the smoke test are there to run by hand when wanted.
Smoke test (Linux, needs xvfb and /tmp/ckfsmoke cert): `xvfb-run -a npx electron --no-sandbox desktop/smoke.cjs`.

Publishing an update: bump "version" in package.json and push to main. The workflow builds the MSI and manifest.json and, the first time it sees a new version, publishes them as release `v<version>`.
