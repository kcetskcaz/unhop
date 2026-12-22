// Installs, updates and removes Unhop with the real setup. Only for GitHub's machines, because it uses the real install and data folders.
//   node test/setup.js <path to Unhop-Setup.exe> <path to a built Unhop folder>
if (!process.env.CI) { console.error('This would replace the Unhop on this PC, so it only runs on GitHub'); process.exit(1); }
const fs = require('node:fs'), path = require('node:path'), { spawn, spawnSync } = require('node:child_process');
const [setup, built] = process.argv.slice(2).map(p => path.resolve(p)), { APPDATA, LOCALAPPDATA, USERPROFILE } = process.env;
const usual = path.join(LOCALAPPDATA, 'Programs', 'Unhop'), local = path.join(USERPROFILE, 'Apps', 'Unhop'), data = path.join(APPDATA, 'Unhop'), notes = path.join(data, 'unhop.json'), link = path.join(APPDATA, 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Unhop.lnk'), RUN = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run';
process.exitCode = 1; // unless it gets to the end
let bad = 0; const check = (n, ok) => { if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', n); }, wait = ms => new Promise(r => setTimeout(r, ms)), exe = d => path.join(d, 'Unhop.exe');
const until = async f => { for (let i = 0; i < 60; i++) { try { const x = await f(); if (x) return x; } catch { /* not yet */ } await wait(500); } return false; };
const quiet = ['/VERYSILENT', '/SUPPRESSMSGBOXES', '/NORESTART'], install = () => { const r = spawnSync(setup, quiet, { timeout: 180e3 }); return r.status === 0; };
const remove = async d => { spawnSync(path.join(d, 'unins000.exe'), quiet, { timeout: 60e3 }); return until(() => !fs.existsSync(path.join(d, 'unins000.exe'))); }; // it carries on from a temporary copy
const running = () => spawnSync('tasklist', ['/FI', 'IMAGENAME eq Unhop.exe'], { encoding: 'utf8' }).stdout.includes('Unhop.exe'), startup = () => spawnSync('reg', ['query', RUN], { encoding: 'utf8' }).stdout.includes('Unhop.exe');
// Runs one line in the open app's page
async function ask(port, expression) {
  const page = await until(async () => (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => /ui\/index\.html/.test(t.url))), ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise(r => { ws.onopen = r; });
  const answer = new Promise(r => { ws.onmessage = m => r(JSON.parse(m.data).result); }); ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } })); const x = await answer; ws.close(); return x.result?.value;
}
(async () => {
  try {
    check('installs on a PC without Unhop', install() && fs.existsSync(exe(usual))); check('adds a Start menu shortcut', fs.existsSync(link));
    check('the installed app opens', spawnSync(process.execPath, [path.join(__dirname, 'built.js'), exe(usual)], { stdio: 'inherit' }).status === 0);

    spawn(exe(usual), ['--remote-debugging-port=9333'], { detached: true, stdio: 'ignore' }).unref(); check('it runs with its real data folder', await until(() => fs.existsSync(data) && running()));
    check('Start with Windows turns on', await ask(9333, 'unhop.login(true).then(v=>v.login)') === true && startup());
    fs.writeFileSync(notes, '{"v":1,"mark":"kept"}'); const old = path.join(usual, 'resources', 'app', 'ui', 'old.js'); fs.writeFileSync(old, '');
    check('updates while Unhop is open', install()); check('and closes it to do that', !running()); check('files from the version before are gone', !fs.existsSync(old));
    check('Start with Windows stays on', startup()); check('notes are untouched', fs.readFileSync(notes, 'utf8').includes('kept'));

    // The same call the app makes when you press Update and restart
    const { install: update } = require('../lib/update'); spawn(exe(usual), [], { detached: true, stdio: 'ignore' }).unref(); await until(running); await wait(3000); fs.writeFileSync(old, '');
    const p = await update(setup, usual); p.ref(); const ended = new Promise(r => p.on('exit', r)); check('an update from inside the app finishes', await ended === 0 && !fs.existsSync(old)); check('and opens Unhop again', await until(running)); await wait(3000); check('with your notes', running() && fs.readFileSync(notes, 'utf8').includes('kept'));

    check('uninstalls', await remove(usual)); check('the app is gone', await until(() => !fs.existsSync(exe(usual)))); check('so are the shortcut and Start with Windows', await until(() => !fs.existsSync(link) && !startup())); check('notes are still there', fs.readFileSync(notes, 'utf8').includes('kept'));

    fs.cpSync(built, local, { recursive: true }); check('updates a copy made with npm run build where it is', install() && fs.existsSync(path.join(local, 'unins000.exe')) && !fs.existsSync(exe(usual))); check('and that one uninstalls too', await remove(local));
  } catch (e) { check(e.stack, false); }
  process.exit(bad ? 1 : 0);
})();
