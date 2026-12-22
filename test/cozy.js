// Checks the cozy and installed filters with throwaway save data. Run like smoke.js; takes about 10 seconds.
const { app, BrowserWindow, nativeTheme } = require('electron'), fs = require('node:fs'), path = require('node:path');
const out = process.env.UNHOP_DATA; if (!out) { console.error('Set UNHOP_DATA first'); process.exit(1); }
require('../lib/steam').runningApp = async () => 0; require('../main.js');
const wait = ms => new Promise(r => setTimeout(r, ms)); setTimeout(() => { console.log('FAIL timed out'); app.exit(2); }, 150e3);
app.whenReady().then(async () => {
  let bad = 0; const check = (n, ok) => { if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', n); };
  try {
    await wait(1500); const win = BrowserWindow.getAllWindows()[0]; win.setPosition(-5000, 0); nativeTheme.themeSource = 'dark';
    win.webContents.on('console-message', e => { if (String(e.level) === 'error') check('page error: ' + e.message, false); });
    const js = c => win.webContents.executeJavaScript(`(async()=>{const q=s=>document.querySelector(s),w=ms=>new Promise(r=>setTimeout(r,ms)),type=t=>{q('#nextq').value=t;q('#nextq').dispatchEvent(new Event('input',{bubbles:true}))};${c}})()`, true);
    const shot = async n => { await wait(900); for (let i = 0; i < 2; i++) { win.webContents.invalidate(); await win.webContents.capturePage(); await wait(300); } fs.writeFileSync(path.join(out, n + '.png'), (await win.webContents.capturePage()).resize({ width: 1100 }).toPNG()); };
    const n = () => js('return document.querySelectorAll("#shelf .game").length'); console.log('cozy:', await js('return games.filter(cozy).sort((a,b)=>b.last-a.last).map(g=>g.t).join(" | ")'));
    await js(`location.hash='library';await w(300)`); check('Installed is no longer a tab', await js(`return !q('[data-a=filter][data-id=inst]')&&document.querySelectorAll('.only button').length===2`)); await shot('off');
    await js(`q('.only [data-id=cozy]').click();await w(200)`); const c = await n(); check('Cozy shows only cozy games: ' + c, c > 5 && c === await js('return games.filter(cozy).length')); await shot('on');
    await js(`q('.only [data-id=inst]').click();await w(200)`); check('filters combine', await n() === await js('return games.filter(g=>cozy(g)&&g.inst).length'));
    await js(`q('.only [data-id=inst]').click();q('[data-a=filter][data-id=started]').click();await w(200)`); check('and work inside a tab', await n() === await js('return games.filter(g=>cozy(g)&&status(g)==="started").length'));
    await js(`q('[data-a=filter][data-id=all]').click();await w(100);window.x=+q('#shelf .game').dataset.id;A.open(x);await w(100)`); await shot('page'); await js(`q('#dlg [data-a=cozy]').click();await w(400)`); check('a wrong guess can be removed', await n() === c - 1);
    await js(`await unhop.sync();await w(400)`); check('and stays removed after a sync', await n() === c - 1); await js(`q('#toast button')?.click();await w(400)`);
    await js(`window.y=games.find(g=>!cozy(g)&&g.min).id;A.open(y);q('#dlg [data-a=cozy]').click();await w(400)`); check('any game can be added', await js('return cozy(G(y))'));
    await js(`location.hash='now';await w(300);q('[data-a=choose][data-id=cozy]').click()`); check('the cozy chooser lists cozy games', await js(`const l=[...document.querySelectorAll('#picks button')];return l.length>3&&l.every(b=>cozy(G(+b.dataset.id)))`)); await shot('choose');
    await js(`window.z=games.find(g=>!cozy(g)&&g.min);q('#pickq').value=z.t;q('#pickq').dispatchEvent(new Event('input',{bubbles:true}))`); check('searching it finds any game', await js(`return !!q('#picks [data-id="'+z.id+'"]')`));
    await js(`q('#picks [data-id="'+z.id+'"]').click();await w(400)`); check('a game you choose as cozy joins the list', await js('return S.cozy===z.id&&cozy(G(z.id))'));
    win.setSize(600, 800); await js(`location.hash='library'`); await shot('narrow'); check('no sideways scroll when narrow', await js('return document.documentElement.scrollWidth<=innerWidth'));
  } catch (e) { check(String(e), false); }
  app.exit(bad ? 1 : 0);
});
