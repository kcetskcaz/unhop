// Opens a built Unhop with throwaway data and checks that every page draws. Doesn't need Steam.
//   node test/built.js <path to Unhop.exe>
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { spawn } = require('node:child_process');
const [exe, ...args] = process.argv.slice(2); if (!exe) { console.error('Say which Unhop.exe to open'); process.exit(1); }
const data = fs.mkdtempSync(path.join(os.tmpdir(), 'unhop-built-')), portFile = path.join(data, 'DevToolsActivePort'), wait = ms => new Promise(r => setTimeout(r, ms));
const p = spawn(path.resolve(exe), [...args, '--remote-debugging-port=0', '--user-data-dir=' + data], { env: { ...process.env, UNHOP_DATA: data }, stdio: 'inherit' });
let ended = false; p.on('error', e => { ended = true; console.error(e.message); }); p.on('exit', () => { ended = true; });
const end = Date.now() + 60e3, until = async (what, f) => { while (Date.now() < end) { if (ended) throw new Error('Unhop closed before ' + what); try { const x = await f(); if (x) return x; } catch { /* not yet */ } await wait(500); } throw new Error('Gave up waiting for ' + what); };
(async () => {
  let bad = 0; const check = (n, ok) => { if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', n); };
  try {
    const port = await until('it started', () => fs.readFileSync(portFile, 'utf8').split('\n')[0]);
    const page = await until('its window', async () => (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page' && /ui\/index\.html/.test(t.url)));
    const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((yes, no) => { ws.onopen = yes; ws.onerror = no; });
    let n = 0; const asked = new Map(), errors = [];
    ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id) { asked.get(d.id)(d.result); asked.delete(d.id); } else if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text); };
    const send = (method, params = {}) => new Promise(r => { asked.set(++n, r); ws.send(JSON.stringify({ id: n, method, params })); }), js = async c => (await send('Runtime.evaluate', { expression: c })).result?.value;
    await send('Runtime.enable'); await until('the first page', () => js(`!!document.querySelector('#view').textContent.trim()`));
    for (const v of ['journal', 'library', 'releases', 'stats', 'now']) { await js(`location.hash='${v}'`); await wait(500); check(v + ' opens', await js(`view==='${v}'&&!!document.querySelector('#view').textContent.trim()`)); }
    check('no page errors' + errors.map(e => '\n     ' + e).join(''), !errors.length); ws.close();
  } catch (e) { check(e.message || 'could not talk to the page', false); }
  p.kill('SIGKILL'); await wait(1500); try { fs.rmSync(data, { recursive: true, force: true }); } catch { /* still in use; the system clears it later */ }
  process.exit(bad ? 1 : 0);
})();
