// Adds games to the backlog in the real app with throwaway save data. Run like smoke.js; takes about 10 seconds.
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
    await js(`const g=[...games].sort((a,b)=>b.last-a.last);window.a=g[0].id;window.b=g[1].id;window.f=g[2].id;await change('',()=>{setSlot(a,'main');meta(f,{st:'finished'})});location.hash='library';await w(300);q('[data-a=filter][data-id=picks]').click();q('[data-a=addnext]').click()`);
    check('Not started is no longer a tab', await js(`return !q('[data-a=filter][data-id=new]')`)); check('adding starts with every unplayed game', await js(`const l=[...document.querySelectorAll('#nexts [data-a=queue]')];return l.length>10&&l.length===games.filter(g=>status(g)==='new').length&&l.every(x=>!G(+x.dataset.id).min)`)); await shot('new'); await js(`q('#nextf [data-id=all]').click()`);
    check('the main game is not offered', await js(`return !q('#nexts [data-id="'+a+'"]')&&!!q('#nexts [data-id="'+b+'"]')`)); await shot('add');
    await js(`type(G(b).t);q('#nexts [data-id="'+b+'"]').click();await w(400)`); check('a library game is added from search', await js(`return S.queue.join()===String(b)&&q('.later h3').textContent===G(b).t`));
    await js(`q('[data-a=addnext]').click();type(G(b).t)`); check('a game already in the library can’t be added twice', await js(`return !q('#nexts [data-a=addown]')&&!q('#nexts [data-id="'+b+'"]')`));
    await js(`type('Zz <b>Switch</b> game')`); await shot('hand'); await js(`q('[data-a=addown]').click();await w(400)`);
    check('a game outside Steam is added by hand, as plain text', await js(`return S.queue.length===2&&S.queue[1]===-1&&G(-1).t==='Zz <b>Switch</b> game'&&!q('#shelf h3 b')`));
    await js(`q('[data-a=addnext]').click();q('#nextf [data-id=all]').click();q('#nexts [data-id="'+f+'"]').click();await w(400)`); check('a finished game can go in the backlog', await js(`return S.queue.length===3&&status(G(f))==='queue'`)); await shot('three');
    await js(`q('[data-a=addnext]').click();q('#nexts [data-a=queue]').click();await w(400)`); check('there is room for a fourth', await js(`return S.queue.length===4&&document.querySelectorAll('.later li').length===4`)); await shot('four');
    await js(`[...document.querySelectorAll('.later [data-a=unqueue]')].at(-1).click();await w(400)`); check('and it can be taken out', await js(`return S.queue.length===3&&document.querySelectorAll('.later li').length===3`));
    await js(`A.open(f);q('#dlg [data-a=unqueue]').click();await w(400)`); check('removing makes room', await js(`return S.queue.length===2&&status(G(f))==='finished'`));
    await js(`A.open(-1);await w(100)`); check('its page offers logging, not Steam', await js(`return !!q('#dlg [data-a=add]')||!!q('#dlg [data-a=delown]')`));
    await js(`A.delown(-1);await w(300);window.gone=!S.own.length&&S.queue.length===1;q('#toast button').click();await w(300)`); check('deleting works and can be undone', await js(`return gone&&S.own.length===1&&S.queue.length===2`));
    await js(`await change('',()=>setSlot(-1,'cozy'));location.hash='now';await w(300);q('.slot:last-child [data-a=add]').click();q('#f-m').value=90;q('dialog form').requestSubmit();await w(400)`); check('a hand-added game can be your cozy game and log time', await js(`return G(-1).min===90&&S.log.some(l=>l.g===-1&&l.m===90)&&/1h 30m/.test(q('.slot:last-child').textContent)`));
    await js(`await unhop.sync();await w(500)`); check('it survives a Steam sync', await js(`return S.cozy===-1&&G(-1).min===90`)); await shot('cozy');
    check('saved to disk', JSON.parse(fs.readFileSync(path.join(out, 'unhop.json'), 'utf8')).own.length === 1);
  } catch (e) { check(String(e), false); }
  app.exit(bad ? 1 : 0);
});
