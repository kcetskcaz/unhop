// The note prompt for games outside your two, with throwaway save data and pretend games. Run like smoke.js.
const { app, BrowserWindow, nativeTheme } = require('electron'), fs = require('node:fs'), path = require('node:path');
const out = process.env.UNHOP_DATA; if (!out) { console.error('Set UNHOP_DATA first'); process.exit(1); }
const steam = require('../lib/steam'); let fake = 0; const real = Date.now, t0 = real(); Date.now = () => t0 + (real() - t0) * 15; steam.runningApp = async () => fake; require('../main.js');
const wait = ms => new Promise(r => setTimeout(r, ms)); setTimeout(() => { console.log('FAIL timed out'); app.exit(2); }, 150e3);
app.whenReady().then(async () => {
  let bad = 0; const check = (n, ok) => { if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', n); };
  try {
    await wait(1500); const win = BrowserWindow.getAllWindows()[0]; win.setPosition(-5000, 0); nativeTheme.themeSource = 'dark';
    win.webContents.on('console-message', e => { if (String(e.level) === 'error') check('page error: ' + e.message, false); });
    const js = c => win.webContents.executeJavaScript(`(async()=>{const q=s=>document.querySelector(s),w=ms=>new Promise(r=>setTimeout(r,ms));${c}})()`, true);
    const shot = async n => { await wait(500); win.webContents.invalidate(); await win.webContents.capturePage(); await wait(250); fs.writeFileSync(path.join(out, n + '.png'), (await win.webContents.capturePage()).resize({ width: 1100 }).toPNG()); };
    const until = async (c, s = 9) => { for (let i = 0; i < s * 5; i++) { if (await js('return !!(' + c + ')')) return true; await wait(200); } return false; };
    const play = async id => { fake = id; const ok = await until('S.live?.g===' + id); await wait(11e3); return ok; };
    const [main, a, b] = await js("const g=[...games].filter(g=>g.hero).sort((a,b)=>b.last-a.last);await change('',()=>{S.log=[];setSlot(g[0].id,'main')});return g.slice(0,3).map(x=>x.id)");
    await js("A.settings();await w(200)"); check('on for every game to begin with', await js("return q('#s-popupAll').checked&&!q('#s-popupAll').disabled")); await shot('settings');
    await js("q('#s-popup').click();await w(200)"); check('needs the main switch', await js("return q('#s-popupAll').disabled&&!S.settings.popup")); await js("q('#s-popup').click();await w(200);q('#dlg').close()");
    await play(a); check('nothing pops up while playing', await js("return !q('#dlg').open")); fake = b; await until('S.live?.g===' + b); await wait(1000);
    check('moving straight to another game does not interrupt it', await js("return !q('#dlg').open&&S.log.length===1")); await wait(10e3); fake = 0;
    check('both are asked about once you stop', await until("q('#dlg').open")); check('first game first', await js("return S.log.length===2&&q('dialog form').dataset.g==='" + a + "'")); await shot('ask');
    await js("q('#f-did').value='Tried the first level';q('dialog form').requestSubmit()"); check('then the second', await until("q('#dlg').open&&q('dialog form').dataset.g==='" + b + "'")); await js("q('#dlg [data-a=close]').click()");
    check('the note is saved', await js("return S.log.find(l=>l.g===" + a + ").did==='Tried the first level'"));
    await js("A.settings();q('#s-popupAll').click();await w(200);q('#dlg').close()"); await play(a); fake = 0; await until('S.log.length===3'); await wait(1200); check('switched off, other games are logged without asking', await js("return S.log.length===3&&!q('#dlg').open"));
    check('setting is saved', JSON.parse(fs.readFileSync(path.join(out, 'unhop.json'), 'utf8')).settings.popupAll === false);
  } catch (e) { check(String(e.stack || e), false); }
  app.exit(bad ? 1 : 0);
});
