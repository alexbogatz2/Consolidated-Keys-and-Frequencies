# Consolidated Keys & Frequencies

Windows desktop program around the Harmony Lens page (app/index.html, built from Harmony-Lens-v4.html by prepare-app.py).

- System audio: direct Windows loopback capture, no share picker.
- Spotify sign-in: opens in a small window and finishes by itself.
- Per-user install (MSI, perMachine false), unsigned, same packaging as CKF Label Studio. No admin, services, drivers or startup entries.

Build: `npm ci && npm test && npm run dist:win` on Windows (GitHub Actions workflow included), or `npm run dist:zip` for the portable zip on Linux.
Smoke test (Linux, needs xvfb and /tmp/ckfsmoke cert): `xvfb-run -a npx electron --no-sandbox desktop/smoke.cjs`.
