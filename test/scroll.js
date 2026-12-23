// Checks the pinned bar and each tab's scroll position. Run like smoke.js; takes about 10 seconds.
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
    const at = () => js('return [scrollY,Math.round(q(".bar").getBoundingClientRect().top)]'), hit = () => js('const b=q(".tabs a").getBoundingClientRect();return !!document.elementFromPoint(b.x+b.width/2,b.y+b.height/2).closest(".tabs")');
    await js(`const g=[...games].filter(g=>g.hero).sort((a,b)=>b.last-a.last);await change('',()=>{setSlot(g[0].id,'main');setSlot(g[1].id,'cozy')});await w(200);scrollTo(0,350);await w(200)`);
    let p = await at(); check('bar stays on top while Now scrolls', p[0] === 350 && p[1] === 0 && await hit()); await shot('now');
    await js(`filter='all';q('.tabs a[href="#library"]').click();await w(400)`); p = await at(); check('a tab you haven’t scrolled opens at the top', p[0] === 0);
    await js(`scrollTo(0,1500);await w(200)`); p = await at(); check('bar stays on top while Library scrolls', p[0] === 1500 && p[1] === 0 && await hit()); await shot('library');
    await js(`q('.tabs a[href="#now"]').click();await w(400)`); check('Now is where you left it', (await at())[0] === 350);
    await js(`q('.tabs a[href="#library"]').click();await w(400)`); check('so is Library', (await at())[0] === 1500);
    await js(`q('.tabs a[href="#library"]').click();await w(1500)`); check('clicking the open tab goes to the top', (await at())[0] === 0);
    win.setSize(600, 800); await wait(500); await js(`scrollTo(0,600);await w(200)`); p = await at(); check('narrow window: bar on top, tabs at the bottom', p[1] === 0 && await js('return Math.abs(q(".tabs").getBoundingClientRect().bottom-innerHeight)<2')); await shot('narrow');
  } catch (e) { check(String(e), false); }
  app.exit(bad ? 1 : 0);
});
