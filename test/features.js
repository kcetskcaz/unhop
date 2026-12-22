// Ratings, replays, suggestions, games close to finishing and the focus score, with throwaway save data. Run like smoke.js.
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
    const REAL = process.env.APPDATA + '/Unhop/lengths.json', times = fs.existsSync(REAL) ? JSON.parse(fs.readFileSync(REAL)).times : {};
    await js(`const T=${JSON.stringify(times)};const keep=take;window.setT=()=>{info.times=T};setT();window.take=v=>{keep(v);setT()};const g=[...games].filter(g=>g.hero).sort((a,b)=>b.last-a.last);[window.a,window.b]=g.map(x=>x.id);await change('',()=>{setSlot(a,'main');setSlot(b,'cozy')});await w(200)`);
    check('the app remembers when you chose your games', await js('return S.picks.at(-1).main===a&&S.picks.at(-1).cozy===b'));
    await js(`q('.slot:first-child [data-a=finish]').click();q('[name=stars][value="4"]').click();q('#f-say').value='Great <b>ending</b>';q('#f-again').click()`); await shot('finish'); await js(`q('dialog form').requestSubmit();await w(400)`);
    check('finish is saved with stars, thought and replay', await js('const f=M(a).fin.at(-1);return f.stars===4&&f.say.startsWith("Great")&&f.min===G(a).min&&M(a).replay&&S.main===0'));
    await js(`q('.slot:first-child [data-a=suggest]').click();await w(200)`); check('three suggestions, none finished, passed on or in use', await js(`const l=[...document.querySelectorAll('.sug [data-a=pick]')].map(x=>+x.dataset.id);window.s1=l;return l.length===3&&l.every(i=>!slotOf(i)&&(M(i).st!=='finished'||M(i).replay))`)); await shot('suggest');
    console.log('suggested:', await js(`return sg.all.slice(0,9).map(x=>x.g.t+' (like '+x.like?.t+')').join(' | ')`));
    await js(`q('[data-a=sgmore]').click();await w(100)`); check('three others are different', await js(`const l=[...document.querySelectorAll('.sug [data-a=pick]')].map(x=>+x.dataset.id);return l.length===3&&!l.some(i=>s1.includes(i))`));
    await js(`q('[data-a=sgtime][data-id=short]').click();await w(100)`); check('length choice is respected', await js(`const l=[...document.querySelectorAll('.sug [data-a=pick]')].map(x=>+x.dataset.id);return l.every(i=>len(i)>0&&len(i)<720)`));
    await js(`await change('',()=>S.rel.push({id:1,t:'Some <i>Sequel</i>',d:iso(plus(40))}));A.suggest('main');q('[data-a=sgtime][data-id=rel]').click();await w(100)`); check('can fit a game in before a release', await js(`return q('[data-a=sgtime][data-id=rel]').ariaPressed==='true'&&!q('#dlg i')`));
    await js(`A.suggest('cozy');await w(100)`); check('cozy suggestions are cozy', await js('return sg.all.length>0&&sg.all.every(x=>cozy(x.g))')); await js(`q('#dlg').close();location.hash='library';await w(300);q('[data-a=filter][data-id=finished]').click();await w(200)`);
    await js(`const L=[...games].filter(g=>g.min>600&&!slotOf(g.id)).slice(0,9);await change('',()=>L.forEach((g,i)=>finished(g.id,{stars:i%6})));await w(200)`);
    check('finished shelf is grouped by year', await js(`return document.querySelectorAll('.year').length>=1&&document.querySelectorAll('.year .game').length>=9&&!q('.say b')`)); await shot('finished');
    await js(`q('.only [data-id=replay]').click();await w(200)`); check('replays can be listed', await js(`return document.querySelectorAll('#shelf .game').length===1`)); await js(`q('.only [data-id=replay]').click();A.open(a);await w(200)`); await shot('page');
    await js(`q('[data-a=editfin]').click();q('[name=stars][value="5"]').click();q('#f-when').value='2025-03-04';q('dialog form').requestSubmit();await w(400)`); check('a finish can be edited', await js(`return M(a).fin.length===1&&M(a).fin[0].stars===5&&new Date(M(a).fin[0].at).getFullYear()===2025&&M(a).fin[0].min===G(a).min`));
    await js(`await change('',()=>setSlot(a,'main'))`); check('a replay starts from zero and keeps the first finish', await js('return runMin(a)===0&&fins(a).length===1&&!M(a).replay&&status(G(a))==="playing"'));
    await js(`A.finish(a);q('dialog form').requestSubmit();await w(300)`); check('finishing again adds a second entry', await js('return fins(a).length===2&&fins(a)[0].stars===5'));
    await js(`A.mark(a,{dataset:{k:''}});await w(300)`); check('clearing removes only the latest', await js('return fins(a).length===1&&M(a).st===""'));
    await js(`q('[data-a=filter][data-id=all]').click();q('.only [data-id=begun]').click();await w(200)`); const nc = await js('return games.filter(near).length'); console.log('close:', await js('return games.filter(near).map(g=>g.t+" "+leftOf(g.id)).join(" | ")')); check('Started begins with games close to finishing: ' + nc, nc ? await js(`return /Close to finishing/.test(q('#shelf h2').textContent)&&new Set([...document.querySelectorAll('#shelf .game')].map(x=>x.dataset.id)).size===document.querySelectorAll('#shelf .game').length`) : Object.keys(times).length === 0); await shot('started');
    await js(`location.hash='stats';await w(300)`); check('focus page has a bar for each week', await js(`return document.querySelectorAll('#focus .bars:not(.pair) li').length===12&&!isNaN(parseInt(q('.run h1').textContent))`)); await js(`q('#focus .bars:not(.pair) li:nth-child(10)').focus()`); await shot('stats');
    const at = await js(`scrollTo(0,0);const b=q('#focus .bars:not(.pair) li:nth-child(10)').getBoundingClientRect();return [Math.round(b.x+b.width/2),Math.round(b.y+b.height/2)]`); win.webContents.sendInputEvent({ type: 'mouseMove', x: at[0], y: at[1] }); await wait(300);
    check('pointing at a week shows its details', await js(`const on=()=>getComputedStyle(q('#focus .bars:not(.pair) li:nth-child(10) .tip')).display==='block';for(let i=0;i<30&&!on();i++)await w(100);return on()`)); await shot('hover');
    check('the score matches the sessions', await js(`const fw=focusWeeks(1)[0],L=S.log.filter(l=>l.at>=+plus(-6)),t=L.reduce((x,l)=>x+l.m,0);return fw.tot===t&&parseInt(q('.run h1').textContent)===fw.score`));
    check('main and cozy add up to the time in your two games', await js(`return focusWeeks(12).every(w=>!w.real||w.split.main+w.split.cozy===w.focus)`));
    await js(`q('[data-a=weeks][data-id="52"]').click();await w(200)`); check('a year of weeks', await js(`return document.querySelectorAll('#focus .bars:not(.pair) li').length===52`)); await shot('year');
    win.setSize(600, 800); await wait(400); check('no sideways scroll when narrow', await js('return document.documentElement.scrollWidth<=innerWidth')); await shot('narrow'); nativeTheme.themeSource = 'light'; win.setSize(1320, 880); await js(`q('[data-a=weeks][data-id="12"]').click()`); await shot('light');
    check('saved to disk', JSON.parse(fs.readFileSync(path.join(out, 'unhop.json'), 'utf8')).picks.length >= 2);
  } catch (e) { check(String(e), false); }
  app.exit(bad ? 1 : 0);
});
