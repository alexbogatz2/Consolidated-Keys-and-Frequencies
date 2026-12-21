'use strict';
// Writes release/manifest.json (version, file, sha256, size) for the MSI that electron-builder made.
// Runs the same on GitHub Actions and on a home PC: `npm run release:win` builds the MSI and this file.
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const dir = path.join(__dirname, '..', 'release');
const { version } = require('../package.json');
const file = `Consolidated-Keys-and-Frequencies-${version}-x64.msi`;
const full = path.join(dir, file);
if (!fs.existsSync(full)) { console.error('No ' + file + ' in release/. Run npm run dist:win first.'); process.exit(1); }
const buf = fs.readFileSync(full);
const m = { version, file, sha256: crypto.createHash('sha256').update(buf).digest('hex'), size: buf.length };
fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify(m));
console.log(JSON.stringify(m));
