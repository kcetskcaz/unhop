// npm run test:all: the rules, then the real app through every page with throwaway data. Four at a time, so a busy PC doesn't cause false timeouts.
// Results and pictures go to a temporary folder, which is removed when everything passes.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { spawn } = require('node:child_process');
const root = path.join(__dirname, '..'), electron = require('electron'), base = fs.mkdtempSync(path.join(os.tmpdir(), 'unhop-test-')), want = process.argv.slice(2);
const jobs = [['clicks', 'smoke', { UNHOP_PART: 'clicks' }], ['timer', 'smoke', { UNHOP_PART: 'timer' }], ...['ideas', 'anygame', 'percent', 'journal', 'extras', 'fixes', 'finish', 'features', 'stats', 'cozy', 'nowpage', 'upnext', 'backlog', 'scroll', 'settings', 'welcome'].map(n => [n, n, {}]), ['offline', 'offline', { UNHOP_BREAK: 'offline' }], ['format', 'offline', { UNHOP_BREAK: 'format' }]].filter(j => !want.length || want.includes(j[0]));
let failed = 0;
const run = (name, cmd, args, env) => new Promise(done => {
  const t = Date.now(), p = spawn(cmd, args, { cwd: root, timeout: 180e3, env: { ...process.env, ...env } }); let o = ''; p.stdout.on('data', x => { o += x; }); p.stderr.on('data', x => { o += x; });
  p.on('close', code => { const bad = o.split('\n').filter(l => /^(FAIL|TIMED|PAGE|not ok|✖)/.test(l)); if (code || bad.length) failed++; console.log(`${code || bad.length ? 'FAIL' : 'ok  '} ${name.padEnd(9)} ${String((o.match(/^(ok|✔)/gm) || []).length).padStart(3)} checks, ${((Date.now() - t) / 1e3).toFixed(0)}s${bad.length ? '\n     ' + bad.join('\n     ') : code ? '\n     ended with code ' + code : ''}`); done(); });
});
const next = async () => { while (jobs.length) { const [name, file, env] = jobs.shift(), d = path.join(base, name); fs.mkdirSync(d); fs.copyFileSync(path.join(__dirname, 'seed.json'), path.join(d, 'milestones.json')); if (name !== 'welcome') fs.writeFileSync(path.join(d, 'unhop.json'), '{"v":1}'); /* skips first-run setup */ await run(name, electron, ['--user-data-dir=' + path.join(d, 'profile'), `test/${file}.js`], { UNHOP_DATA: d, ...env }); } };
(async () => {
  await run('rules', process.execPath, ['--test', 'test/core.test.js']); await Promise.all([next(), next(), next(), next()]);
  if (failed) console.log(`${failed} failed. Pictures are in ${base}`); else { console.log('Everything passed'); try { fs.rmSync(base, { recursive: true, force: true }); } catch { /* still in use; Windows clears it later */ } }
  process.exit(failed ? 1 : 0);
})();
