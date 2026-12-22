// npm run build: makes Unhop.exe from the Electron in node_modules, fetching that first if npm hasn't yet.
// It goes in the Apps folder of your user folder, outside OneDrive (UNHOP_APPS picks another place). The version it replaces is kept in "Unhop previous".
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const apps = process.env.UNHOP_APPS || path.join(os.homedir(), 'Apps'), done = path.join(apps, 'Unhop'), old = path.join(apps, 'Unhop previous'), out = path.join(apps, 'Unhop building'), res = path.join(out, 'resources', 'app');
require('node:child_process').execFileSync(process.execPath, [require.resolve('electron/install.js')], { stdio: 'inherit' }); // does nothing if it's already there
fs.rmSync(out, { recursive: true, force: true });
fs.cpSync(path.join(__dirname, 'node_modules', 'electron', 'dist'), out, { recursive: true });
fs.renameSync(path.join(out, 'electron.exe'), path.join(out, 'Unhop.exe'));
fs.rmSync(path.join(out, 'resources', 'default_app.asar'), { force: true });
for (const f of ['main.js', 'preload.js', 'lib', 'ui', 'LICENSE']) fs.cpSync(path.join(__dirname, f), path.join(res, f), { recursive: true });
const { name, productName, version, main } = require('./package.json');
fs.writeFileSync(path.join(res, 'package.json'), JSON.stringify({ name, productName, version, main }));
console.log(require('node:child_process').execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(__dirname, 'tools', 'set-icon.ps1'), '-Exe', path.join(out, 'Unhop.exe'), '-Ico', path.join(__dirname, 'ui', 'unhop.ico')], { encoding: 'utf8' }).trim());
if (fs.existsSync(done)) {
  const aside = path.join(apps, 'Unhop replaced'); // the last version is only let go once this one has really moved
  try { fs.renameSync(done, aside); } catch { console.error('Unhop is running, so the new version is waiting in ' + out + '. Quit Unhop from the tray and build again.'); process.exit(1); }
  fs.rmSync(old, { recursive: true, force: true }); fs.renameSync(aside, old);
}
fs.renameSync(out, done);
if (fs.existsSync(old)) for (const f of fs.readdirSync(old)) if (/^unins\d+\./.test(f)) fs.copyFileSync(path.join(old, f), path.join(done, f)); // if setup installed Unhop here, Windows can still uninstall it
console.log('Built ' + path.join(done, 'Unhop.exe'));
