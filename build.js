// npm run build: makes dist/Unhop/Unhop.exe from the Electron already in node_modules. Downloads nothing.
const fs = require('node:fs'), path = require('node:path');
const out = path.join(__dirname, 'dist', 'Unhop'), res = path.join(out, 'resources', 'app');
fs.rmSync(out, { recursive: true, force: true });
fs.cpSync(path.join(__dirname, 'node_modules', 'electron', 'dist'), out, { recursive: true });
fs.renameSync(path.join(out, 'electron.exe'), path.join(out, 'Unhop.exe'));
fs.rmSync(path.join(out, 'resources', 'default_app.asar'), { force: true });
for (const f of ['main.js', 'preload.js', 'lib', 'ui']) fs.cpSync(path.join(__dirname, f), path.join(res, f), { recursive: true });
const { name, productName, version, main } = require('./package.json');
fs.writeFileSync(path.join(res, 'package.json'), JSON.stringify({ name, productName, version, main }));
console.log(require('node:child_process').execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(__dirname, 'tools', 'set-icon.ps1'), '-Exe', path.join(out, 'Unhop.exe'), '-Ico', path.join(__dirname, 'ui', 'unhop.ico')], { encoding: 'utf8' }).trim());
console.log('Built ' + path.join(out, 'Unhop.exe'));
