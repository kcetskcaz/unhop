// The completion estimate when Steam can't be reached and the saved file is damaged.
// With UNHOP_BREAK=format, Steam's achievement files can't be read either. Run like smoke.js.
const { app, BrowserWindow } = require('electron'), fs = require('node:fs'), path = require('node:path');
const out = process.env.UNHOP_DATA; if (!out) { console.error('Set UNHOP_DATA first'); process.exit(1); }
fs.writeFileSync(path.join(out, 'milestones.json'), '{broken'); let asked = 0, garbled = 0; globalThis.fetch = async () => { asked++; throw new Error('offline'); };
if (process.env.UNHOP_BREAK === 'format') { const read = fs.readFileSync; fs.readFileSync = (f, ...x) => { if (!/UserGameStats/.test(String(f))) return read(f, ...x); garbled++; return Buffer.from([0, 65, 0, 99, 66, 0, 1]); }; }
require('../lib/steam').runningApp = async () => 0; require('../main.js');
const wait = ms => new Promise(r => setTimeout(r, ms)); setTimeout(() => { console.log('FAIL timed out'); app.exit(2); }, 150e3);
app.whenReady().then(async () => {
  let bad = 0; const check = (n, ok) => { if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', n); };
  try {
    await wait(1500); const win = BrowserWindow.getAllWindows()[0]; win.setPosition(-5000, 0);
    win.webContents.on('console-message', e => { if (String(e.level) === 'error') check('page error: ' + e.message, false); });
    const js = c => win.webContents.executeJavaScript(`(async()=>{const q=s=>document.querySelector(s),w=ms=>new Promise(r=>setTimeout(r,ms));${c}})()`, true);
    const REAL = process.env.APPDATA + '/Unhop/lengths.json', times = fs.existsSync(REAL) ? JSON.parse(fs.readFileSync(REAL, 'utf8')).times : {}; // read only
    await js(`const T=${JSON.stringify(times)};const keep=take;info.times=T;window.take=v=>{keep(v);info.times=T};await w(1500);const g=[...games].filter(g=>g.hero&&g.min>600&&prog(g.id).how==='hours').sort((a,b)=>b.last-a.last)[0];await change('',()=>setSlot(g.id,'main'));await w(300)`);
    check('the library still loads', await js('return games.length>100&&!info.problem')); check('no story progress is claimed', await js('return Object.keys(info.story).length===0'));
    check('the estimate goes by hours', await js(`return /Roughly|At least|Just getting/.test(q('.done b').textContent)`)); console.log('shows:', await js(`return G(S.main).t+': '+q('.done b').textContent`));
    check('the failure really happened: ' + (garbled ? garbled + ' unreadable files' : asked + ' failed requests'), process.env.UNHOP_BREAK === 'format' ? garbled > 0 : asked > 1);
  } catch (e) { check(String(e), false); }
  app.exit(bad ? 1 : 0);
});
