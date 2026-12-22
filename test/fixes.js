// Demos, restarting a game, releases that are out or lost their date, unsaved notes, main-game suggestions and quick backups. Run like smoke.js.
const { app, BrowserWindow, nativeTheme } = require('electron'), fs = require('node:fs'), path = require('node:path');
const out = process.env.UNHOP_DATA; if (!out) { console.error('Set UNHOP_DATA first'); process.exit(1); } process.env.UNHOP_SOON = '1500';
const steam = require('../lib/steam'), store = require('../lib/store'), DEMO = 999000001, LATE = 999000002, HOUR = 36e5; let fake = 0, late = false;
// A demo played this morning, in Steam's library and log, and a second one installed only once it's running
const lib = steam.readLibrary, log = steam.readLog, demo = (id, t) => ({ id, t, min: 69, last: (Date.now() - 3 * HOUR) / 1000, inst: true, cozy: false, tags: [], demo: true });
steam.readLibrary = d => { const L = lib(d); L.games = L.games.filter(g => !g.demo); L.games.push(demo(DEMO, 'Prologue Demo')); if (late) L.games.push({ ...demo(LATE, 'Late Demo'), min: 0, last: 0 }); return L; };
steam.readLog = d => { const L = log(d), end = Date.now() - 3 * HOUR; L.done = [...L.done, { g: DEMO, at: end - 69 * 6e4, end }]; return L; };
steam.runningApp = async () => fake; store.details = async id => id === 11 ? { app: 11, date: '', says: 'Q3 2027', soon: true } : null;
const day = n => { const d = new Date(); d.setDate(d.getDate() + n); return d; }, iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
fs.writeFileSync(path.join(out, 'unhop.json'), JSON.stringify({ v: 1, rev: 3, main: 0, cozy: 0, queue: [], meta: {}, log: [{ id: 1, g: 5, at: 1e12, m: 40, did: 'kept', next: '' }], histTo: Date.now() - HOUR, lastSync: Date.now() - HOUR, seen: {}, settings: { popup: true },
  rel: [{ id: 1, t: 'Slipped', d: '2027-02-04', says: 'Feb 4, 2027', app: 11 }, { id: 2, t: 'Long out', d: iso(day(-40)) }, { id: 3, t: 'Coming', d: iso(day(60)) }] }));
require('../main.js');
const wait = ms => new Promise(r => setTimeout(r, ms)); setTimeout(() => { console.log('FAIL timed out'); app.exit(2); }, 150e3);
app.whenReady().then(async () => {
  let bad = 0; const check = (n, ok) => { if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', n); };
  try {
    await wait(2500); const win = BrowserWindow.getAllWindows()[0]; win.setPosition(-5000, 0); win.setSize(1320, 1000); nativeTheme.themeSource = 'dark';
    win.webContents.on('console-message', e => { if (String(e.level) === 'error') check('page error: ' + e.message, false); });
    const js = c => win.webContents.executeJavaScript(`(async()=>{const q=s=>document.querySelector(s),qa=s=>[...document.querySelectorAll(s)],w=ms=>new Promise(r=>setTimeout(r,ms));${c}})()`, true);
    const shot = async n => { await wait(700); win.webContents.invalidate(); await win.webContents.capturePage(); await wait(250); fs.writeFileSync(path.join(out, n + '.png'), (await win.webContents.capturePage()).toPNG()); };
    const until = async c => { for (let i = 0; i < 60; i++) { if (await js('return ' + c)) return true; await wait(250); } return false; };

    // 1. demos
    check('a demo played earlier is added to your sessions, once', await js(`const L=S.log.filter(l=>l.g===${DEMO});return L.length===1&&L[0].m===69&&S.nudge!==L[0].id`));
    await js(`await unhop.sync();await w(300)`); check('and not again at the next sync', await js(`return S.log.filter(l=>l.g===${DEMO}).length===1`));
    check('it has its name in Recent sessions, but isn’t in the library', await js(`return G(${DEMO}).t==='Prologue Demo'&&!games.some(g=>g.demo)`));
    await js(`const g=[...games].filter(g=>g.hero&&g.min>600&&!noEnd(g)).sort((a,b)=>b.last-a.last);[window.a,window.b]=g.map(x=>x.id);await change('',()=>{setSlot(a,'main');setSlot(b,'cozy');S.nudge=0})`);
    fake = LATE; late = true; check('a demo installed since the last sync is still timed', await until(`S.live?.g===${LATE}&&/You’re playing Late Demo/.test(q('.nudge')?.textContent||'')`)); await shot('demo');
    fake = 0; await until('!S.live'); await js(`q('#dlg').close();await change('',()=>{S.queue=[${DEMO}]})`); check('a demo joins the library while it’s up next', await js(`return games.some(g=>g.id===${DEMO})`)); await js(`await change('',()=>{S.queue=[]})`);

    // 2. restarting a game
    await js(`const t=Date.now();await change('',()=>{S.log=[{id:1,g:a,at:t-400*DAY,m:200,did:'old run',next:'Old step'},{id:2,g:a,at:t-3*DAY,m:60,did:'new run',next:'New step'},{id:3,g:a,at:t-DAY,m:90,did:'',next:''}]});A.open(a);await w(200);q('#dlg [data-a=again]').click();await w(200)`);
    check('it suggests the day your latest run began, and says what that means', await js(`return q('#f-since').value===iso(plus(-3))&&/^2h 30m since then will count/.test(q('#since-say').textContent)`)); await shot('again');
    await js(`const i=q('#f-since');i.value=iso(plus(-1));i.dispatchEvent(new Event('input',{bubbles:true}))`); check('another day changes the sum', await js(`return /^1h 30m since then will count/.test(q('#since-say').textContent)`));
    await js(`q('#f-since').value=iso(plus(-3));q('#dlg form').requestSubmit();await w(400)`); check('progress counts from that day, and hours and notes stay', await js(`return runMin(a)===150&&played(a)===G(a).min+(S.counted[a]||0)&&nextOf(a)==='New step'&&S.log.length===3`));
    await js(`A.open(a);await w(100);q('[data-a=overno]').click();await w(300)`); check('and it can be put back', await js(`return runMin(a)>=600`));

    // 3. releases
    await js(`location.hash='releases';await w(300)`);
    check('a date Steam withdrew is cleared, saying what it was', await js(`const r=S.rel.find(r=>r.id===1),t=qa('#rels li').find(x=>/Slipped/.test(x.textContent)).textContent;return r.d===''&&/Q3 2027/.test(t)&&/Was due Feb 4/.test(t)`));
    check('a release that’s out stays listed, under its own heading, until you remove it', await js(`const L=qa('#rels li').map(x=>x.querySelector('h3').textContent);return L.join()==='Coming,Slipped,Long out'&&/Already out/.test(q('#rels').textContent)&&/out 6 weeks ago/.test(q('#rels').textContent)`)); await shot('releases');
    await js(`qa('#rels [data-a=delrel]').at(-1).click();await w(300)`); check('and then it goes, heading and all', await js(`return !/Already out/.test(q('#rels').textContent)`));

    // 4. notes
    await js(`location.hash='now';await w(200);A.edit(3);await w(100);q('#f-did').value='Half a thought';q('.shut button').click();await w(200)`);
    check('closing a note says it isn’t saved, and doesn’t save it', await js(`return !q('#dlg').open&&/note not saved/i.test(q('#toast').textContent)&&!S.log.find(l=>l.id===3).did`)); await js(`A.edit(3);await w(100)`); check('opening it again brings the words back', await js(`return q('#f-did').value==='Half a thought'`));
    await js(`q('#f-did').value+=' more'`); win.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Escape' }); win.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'Escape' }); check('Esc closes it', await until(`!q('#dlg').open`)); await js(`A.edit(3)`); check('Esc keeps them too', await js(`return q('#f-did').value==='Half a thought more'`));
    await js(`A.settings();await w(200);A.edit(3);await w(100)`); check('so does another popup opening over it', await js(`return q('#f-did').value==='Half a thought more'`));
    win.webContents.send('state', { ...await js('return JSON.parse(JSON.stringify(info))'), open: 'week' }); await wait(600); check('your week waits for the note', await js(`return !/^Your week/.test(q('#dt').textContent)&&q('#f-did').value==='Half a thought more'`));
    await js(`q('#dlg form').requestSubmit()`); check('then opens', await until(`q('#dlg').open&&/^Your week/.test(q('#dt').textContent)`)); await js(`A.edit(3);await w(100)`); check('once saved, nothing is left over', await js(`return S.log.find(l=>l.id===3).did==='Half a thought more'&&!localStorage.getItem('note:s3')`));
    await js(`q('#dlg').close();A.add();q('#f-did').value='never mind';qa('#dlg .btn.text').find(b=>b.textContent==='Cancel').click();await w(100);A.add();await w(50)`); check('Cancel really discards', await js(`return q('#f-did').value===''`)); await js(`q('#dlg').close()`);
    await js(`A.edit(2);await w(100);q('.shut button').click();await w(100)`); check('closing a note you didn’t change says nothing', await js(`return !localStorage.getItem('note:s2')`));

    // 5. suggestions
    const S1 = await js(`const m=makeSuggestions('main');return {n:m.length,odd:m.filter(x=>noEnd(x.g)).map(x=>x.g.t),top:m.slice(0,6).map(x=>x.g.t)}`); console.log('suggested:', S1.top.join(', ')); check('main game suggestions all have an ending', S1.n > 5 && !S1.odd.length);
    check('a game played against others is left out, a story with some multiplayer is not', await js(`return versus({tags:[19,3859,1775]})&&versus({tags:[19,3859,1,2,3,4,5,6,1775,4182]})&&!versus({tags:[4182,3859,1775]})&&!versus({tags:[19,3859]})&&!makeSuggestions('main').some(x=>versus(x.g))`));
    check('one you put up next yourself is still offered', await js(`const g=games.find(g=>noEnd(g)&&!slotOf(g.id)&&g.min<120&&!M(g.id).st&&len(g.id)<12000&&!/beta|demo|playtest|experimental|server/i.test(g.t));S.queue=[g.id];const ok=makeSuggestions('main').some(x=>x.g.id===g.id);S.queue=[];return ok`));

    // 7. backups
    const dir = path.join(out, 'cloud'); fs.mkdirSync(dir); process.env.UNHOP_PICK = dir; await js(`await unhop.backupDir()`); const f = path.join(dir, 'Unhop backups', fs.readdirSync(path.join(dir, 'Unhop backups'))[0]), copy = () => JSON.parse(fs.readFileSync(f, 'utf8'));
    await js(`await w(200);A.edit(2);q('#f-did').value='Typed tonight';q('#dlg form').requestSubmit();await w(300)`); const rev = await js('return S.rev'), had = copy().log.some(l => l.did === 'Typed tonight'); await wait(2500);
    check('a note reaches today’s backup within seconds, not tomorrow', !had && copy().log.some(l => l.did === 'Typed tonight') && fs.readdirSync(path.dirname(f)).length === 1); check('without disturbing Undo', await js(`return S.rev===${rev}&&!q('#toast').hidden`));
  } catch (e) { check(String(e), false); }
  app.exit(bad ? 1 : 0);
});
