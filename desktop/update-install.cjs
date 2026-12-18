'use strict';
// Detached helper, run by plain Node (ELECTRON_RUN_AS_NODE) after the program asks to update.
// Waits for the program to close, checks the downloaded MSI again, runs it with Windows' own progress
// bar, writes what happened, and opens the program again. No shell strings, no policy changes.
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');

async function verify(file, sha, size) {
  try {
    if (!/^[a-f0-9]{64}$/.test(sha) || !Number.isSafeInteger(size) || !path.isAbsolute(file) || !/\.msi$/i.test(file)) return false;
    if ((await fs.stat(file)).size !== size) return false;
    const h = crypto.createHash('sha256');
    for await (const c of require('node:fs').createReadStream(file)) h.update(c);
    return h.digest('hex') === sha;
  } catch { return false; }
}
function installerArguments(file) { return ['/i', file, '/norestart', '/passive']; }
function relaunchOptions() { const env = Object.assign({}, process.env); delete env.ELECTRON_RUN_AS_NODE; return { detached: true, stdio: 'ignore', env }; }
function statusFor(code) { return code === 0 ? 'installed' : code === 3010 ? 'installed' : code === 1602 ? 'cancelled' : 'failed'; }

async function completeInstall({ waitForExit, check, runInstaller, relaunch, writeResult }) {
  if (!await waitForExit()) { await writeResult({ status: 'failed', message: 'the program did not close, so nothing was installed' }); return; }
  if (!await check()) { await writeResult({ status: 'failed', message: 'the download changed or went missing, so nothing was installed' }); await relaunch(); return; }
  const code = await runInstaller();
  await writeResult({ status: statusFor(code), exitCode: code });
  await relaunch();
}

if (require.main === module) {
  const [file, pid, exe, sha, size, result] = process.argv.slice(2);
  completeInstall({
    waitForExit: async () => { for (let n = 0; n < 300; n++) { try { process.kill(Number(pid), 0); } catch { return true; } await new Promise(r => setTimeout(r, 100)); } return false; },
    check: async () => verify(await fs.realpath(file).catch(() => file), sha, Number(size)),
    runInstaller: () => new Promise(resolve => { const p = spawn('msiexec.exe', installerArguments(file), { shell: false, stdio: 'ignore', windowsHide: false }); p.on('error', () => resolve(-1)); p.on('exit', c => resolve(c == null ? -1 : c)); }),
    relaunch: async () => { spawn(exe, [], relaunchOptions()).unref(); },
    writeResult: async v => fs.writeFile(result, JSON.stringify(Object.assign({}, v, { time: new Date().toISOString() })), { mode: 0o600 }),
  }).catch(() => fs.writeFile(result, JSON.stringify({ status: 'failed', message: 'the installer could not be started' })).catch(() => {}));
}
module.exports = { verify, installerArguments, relaunchOptions, statusFor, completeInstall };
