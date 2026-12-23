// Marks games finished in the real app with throwaway save data. Run like smoke.js; takes about 10 seconds.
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
    await js(`const g=[...games].filter(g=>g.hero).sort((a,b)=>b.last-a.last);[window.a,window.b,window.c,window.d]=g.map(x=>x.id);await change('',()=>{setSlot(a,'main');setSlot(b,'cozy');S.queue=[c]});await w(300)`); await shot('now');
    await js(`window.e=games.filter(g=>!slotOf(g.id)&&g.id!==c).sort((a,b)=>a.min-b.min)[0].id;await change('',()=>{S.queue=[e,c]});filter='all';location.hash='library';await w(400)`);
    for (const s of ['recent', 'name', 'most']) check('All starts with main, cozy, then up next, sorted by ' + s, await js(`q('#sort').value='${s}';q('#sort').dispatchEvent(new Event('change',{bubbles:true}));const l=[...document.querySelectorAll('#shelf .game')].map(x=>+x.dataset.id),rest=l.slice(4).map(G);return l.slice(0,4).join()===[a,b,e,c].join()&&new Set(l).size===l.length&&rest.every((g,i)=>!i||ORDER['${s}'](rest[i-1],g)<=0)`));
    await shot('order'); await js(`q('#sort').value='recent';q('#sort').dispatchEvent(new Event('change',{bubbles:true}));await change('',()=>{S.queue=[c]});location.hash='now';await w(400)`);
    await js(`q('.slot:first-child [data-a=finish]').click();q('dialog form').requestSubmit();await w(400)`); check('finishing the main game frees its place', await js(`return S.main===0&&status(G(a))==='finished'&&S.cozy===b`));
    check('and offers up next first, not the finished game', await js(`const f=[...document.querySelectorAll('.slot:first-child .fan button')].map(x=>+x.dataset.id);return f[0]===c&&!f.includes(a)`)); await shot('after');
    await js(`q('#toast button').click();await w(400)`); check('undo puts it back', await js(`return S.main===a&&status(G(a))==='playing'`));
    await js(`q('.slot:last-child [data-a=finish]').click();q('dialog form').requestSubmit();await w(400)`); check('the cozy game can be finished', await js(`return S.cozy===0&&status(G(b))==='finished'&&S.main===a`));
    await js(`filter='all';location.hash='library';await w(400);scrollTo(0,300);await w(100);window.y=scrollY;q('.tick[data-id="'+d+'"]').click();await w(400)`); check('a library game is finished from its cover', await js(`return status(G(d))==='finished'&&!q('#dlg').open&&q('.tick[data-id="'+d+'"]').ariaPressed==='true'`)); check('the page stays where it was', await js(`return y>0&&scrollY===y`));
    await js(`scrollTo(0,0)`); await shot('library');
    await js(`q('.tick[data-id="'+d+'"]').click();await w(400)`); check('a second click clears it', await js(`return status(G(d))!=='finished'`));
    await js(`q('.game[data-id="'+c+'"]').click();await w(200)`); await shot('page'); await js(`q('#dlg [data-a=finish]').click();q('dialog form').requestSubmit();await w(400)`); check('finished from its page, and out of up next', await js(`return status(G(c))==='finished'&&!S.queue.length`));
    await js(`q('[data-a=filter][data-id=finished]').click();await w(200)`); check('the Finished view lists them', await js(`return document.querySelectorAll('#shelf .game').length===2`));
    check('saved to disk', JSON.parse(fs.readFileSync(path.join(out, 'unhop.json'), 'utf8')).meta[await js('return c')].st === 'finished');
  } catch (e) { check(String(e), false); }
  app.exit(bad ? 1 : 0);
});
