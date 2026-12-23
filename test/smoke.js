// Runs the real app against the real Steam library with throwaway save data, clicks through it, and takes pictures.
//   $env:UNHOP_DATA = <a folder holding only unhop.json, with {"v":1} in it to skip setup>; npx electron test/smoke.js
const { app, BrowserWindow, nativeTheme } = require('electron'), fs = require('node:fs'), path = require('node:path');
const out = process.env.UNHOP_DATA; if (!out) { console.error('Set UNHOP_DATA first'); process.exit(1); }
const steam = require('../lib/steam'); let fake = 0, speed = 1; const real = Date.now, t0 = real(); Date.now = () => t0 + (real() - t0) * speed; steam.runningApp = async () => fake; // pretend games open and close
const realFetch = globalThis.fetch, json = (o, status = 200) => new Response(JSON.stringify(o), { status }); let asked = 0; // stand in for Twitch and IGDB
globalThis.fetch = async (u, o) => {
  u = String(u); if (u.includes('id.twitch.tv')) return String(o.body).includes('client_id=good') ? json({ access_token: 't', expires_in: 9999 }) : json({ message: 'invalid client' }, 400);
  if (!u.includes('api.igdb.com')) return realFetch(u, o); asked++;
  if (u.endsWith('external_games')) return json([...o.body.matchAll(/"(\d+)"/g)].map(m => ({ uid: m[1], game: Number(m[1]) + 1 })));
  const ids = [...o.body.split('where')[1].matchAll(/\d{2,}/g)].map(m => Number(m[0]));
  if (u.endsWith('/games')) return json(ids.map(id => ({ id, version_parent: 9e8 + id })));
  return json(ids.filter(i => i >= 9e8 || i % 2).slice(0, 500).map(i => ({ game_id: i, hastily: 40 * 3600, normally: 52 * 3600, completely: 66 * 3600 })));
};
require('../main.js');
const part = process.env.UNHOP_PART; // 'clicks' or 'timer' runs half; leave unset for everything
const wait = ms => new Promise(r => setTimeout(r, ms));
setTimeout(() => { console.log('TIMED OUT'); app.exit(2); }, 150e3);
app.whenReady().then(async () => {
  try {
    await wait(1500); const win = BrowserWindow.getAllWindows()[0]; win.setPosition(-5000, 0); win.setSize(1320, 880); nativeTheme.themeSource = 'dark';
    win.webContents.on('console-message', e => { if (/error/i.test(String(e.level)) || e.level === 3) console.log('PAGE', e.message); });
    const js = c => win.webContents.executeJavaScript(`(async()=>{const q=s=>document.querySelector(s),w=ms=>new Promise(r=>setTimeout(r,ms));${c}})()`, true);
    const shot = async n => { await wait(700); win.webContents.invalidate(); await win.webContents.capturePage(); await wait(250); fs.writeFileSync(path.join(out, n + '.png'), (await win.webContents.capturePage()).toPNG()); };
    const check = (n, ok) => console.log(ok ? 'ok  ' : 'FAIL', n);
    await shot('1-empty');
    console.log('imported sessions', await js(`return S.log.length`)); await js(`location.hash='journal'`); await shot('1-journal'); await js(`location.hash='now';await w(300);scrollTo(0,9999)`); await shot('1-recent'); await js(`scrollTo(0,0);await change('',()=>{S.log=[]})`);
    const [main, cozy, other] = await js(`const g=[...games].filter(g=>g.inst&&g.hero).sort((a,b)=>b.last-a.last);return g.slice(0,3).map(x=>x.id)`);
    await js(`q('[data-a=choose]').click();q('#pickq').value=G(${main}).t;q('#pickq').dispatchEvent(new Event('input',{bubbles:true}));q('#picks button').click();await w(300)`);
    check('main game chosen', await js(`return S.main===${main}`));
    if (part !== 'timer') {
    await js(`A.pick(${cozy},{dataset:{k:'cozy'}});await w(300);A.note(${cozy});q('#f-next').value='Plant the mint bed and visit the neighbor';q('dialog form').requestSubmit();await w(300)`);
    check('plain note is the headline', await js(`return q('.slot:last-child h2').textContent.startsWith('Plant')`));
    fake = main; await wait(6000); check('game opening is noticed', await js(`return !!q('.slot .clock')&&/Playing now/.test(q('.log').textContent)`));
    await js(`S.live.ms=47*6e4`); // page copy only; the next line winds the app's own timer forward
    await js(`A.jot();q('#f-did').value='Reached the second camp <b>x</b>';q('#f-next').value='Cross the river and find the old forge';q('dialog form').requestSubmit();await w(300)`);
    await shot('2-playing');
    fake = 0; await wait(6000); check('a few seconds of the main game still asks, with the jotted note', await js(`return q('#dlg').open&&S.log.length===1&&S.log[0].m===1&&q('#f-next').value.startsWith('Cross')`)); await js(`q('#dlg [data-a=dellog]').click();await w(400)`); check('and can be thrown away', await js(`return S.log.length===0&&!q('#dlg').open`));
    await js(`A.add();q('#f-m').value=95;q('#f-did').value='Reached the second camp <b>x</b>';q('#f-next').value='Cross the river and find the old forge';q('dialog form').requestSubmit();await w(300);await change('',()=>{const a=Date.now();S.log.push({id:50,g:${main},at:a-2*864e5,m:120,did:'Learned the parry.',next:'Reach camp.'},{id:51,g:${cozy},at:a-3*864e5,m:45,did:'',next:''},{id:52,g:${other},at:a-864e5,m:40,did:'',next:'',est:true});S.nudge=52})`);
    check('text is shown, never run as markup', await js(`return !q('.log p b')`)); await shot('3-now');
    await js(`filter='all';location.hash='library';await w(800)`); await shot('4-library'); console.log('covers shown', await js(`return document.querySelectorAll('.game').length+' broken '+[...document.images].filter(i=>i.complete&&!i.naturalWidth).length`));
    await js(`A.open(${other});await w(200)`); await shot('5-game'); await js(`A.pick(${other},{dataset:{k:'main'}});await w(200)`); await shot('6-swap');
    await js(`q('dialog form').requestSubmit();await w(400)`); check('swap works', await js(`return S.main===${other}`));
    await js(`q('#toast button').click();await w(400)`); check('undo works', await js(`return S.main===${main}`));
    await js(`location.hash='releases';await w(200);A.igdb();q('#i-id').value='bad';q('#i-secret').value='x';q('dialog form').requestSubmit();await w(1500);window.bad=q('#i-bad').textContent;q('#i-id').value='good';q('dialog form').requestSubmit();await w(6000);window.found=games.filter(g=>kind(g.id)).length;window.auto1=len(${main});window.head=q('.run h1').textContent;await w(1);A.newrel();q('#r-t').value='hollow knight';await A.find();q('#hits button')?.click();await w(3000)`); await shot('7-track');
    check('wrong codes are explained', await js(`return /didn’t accept/.test(bad)`)); check('times found for ' + await js('return found') + ' games', await js(`return found>300&&auto1===3120`)); console.log('headline:', await js('return head'), '| requests', asked);
    check('codes are not stored in plain text', !fs.readFileSync(path.join(out, 'igdb.key')).includes('good'));
    console.log('store date', await js(`return q('#r-d').value+' / '+q('#r-s').textContent`));
    await js(`const d=plus(30);q('#r-d').value=iso(d);q('dialog form').requestSubmit();await w(800);A.mon(1)`); await shot('8-releases');
    }
    if (part !== 'clicks') {
    speed = 10; fake = main; await js(`location.hash='now'`); await wait(15e3); await js(`scrollTo(0,500)`); await shot('9-live'); const c = await js(`return q('.log .clock').textContent`); check('timer keeps going past a minute: ' + c, parseInt(c) >= 1); await js(`A.newrel()`); win.hide(); fake = 0; await wait(6500); check('window comes back when the game closes', win.isVisible()); check('waits for the open dialog', await js(`return q('#dt').textContent==='Track a release'`)); await js(`q('#dlg').close();await w(1500)`); console.log('saw', await js(`return [q('#dlg').open,q('#dt')?.textContent,S.log.at(-1).m].join(' | ')`));
    check('and asks about that session', await js(`return q('#dlg').open&&/^You played/.test(q('#dt').textContent)&&S.log.at(-1).m>=2`));
    win.setPosition(-5000, 0); await shot('10-ask'); console.log('prompt:', await js(`return q('#dt').textContent`)); await js(`q('#dlg').close()`);
    }
    nativeTheme.themeSource = 'light'; await js(`location.hash='now'`); win.setSize(760, 900); await shot('9-light-narrow');
    console.log('sideways scroll', await js(`return document.documentElement.scrollWidth-innerWidth`));
    check('saved to disk', JSON.parse(fs.readFileSync(path.join(out, 'unhop.json'), 'utf8')).main === main);
  } catch (e) { console.log('FAIL', e); }
  app.exit(0);
});
