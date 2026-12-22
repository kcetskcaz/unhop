// Quick Not for me, progress per session, the Sunday check-in, backups and keyboard shortcuts, with throwaway save data. Run like smoke.js.
const { app, BrowserWindow, nativeTheme } = require('electron'), fs = require('node:fs'), path = require('node:path');
const out = process.env.UNHOP_DATA; if (!out) { console.error('Set UNHOP_DATA first'); process.exit(1); }
// Saved data from an older version, without the newer settings
fs.writeFileSync(path.join(out, 'unhop.json'), JSON.stringify({ v: 1, rev: 7, main: 0, cozy: 0, queue: [], meta: { 5: { st: 'done' } }, log: [{ id: 77, g: 5, at: 1e12, m: 40, did: 'kept', next: '' }], rel: [], settings: { popup: false } }));
require('../lib/steam').runningApp = async () => 0; require('../main.js');
const wait = ms => new Promise(r => setTimeout(r, ms)); setTimeout(() => { console.log('FAIL timed out'); app.exit(2); }, 150e3);
app.whenReady().then(async () => {
  let bad = 0; const check = (n, ok) => { if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', n); };
  try {
    await wait(1500); const win = BrowserWindow.getAllWindows()[0]; win.setPosition(-5000, 0); nativeTheme.themeSource = 'dark';
    win.webContents.on('console-message', e => { if (String(e.level) === 'error') check('page error: ' + e.message, false); });
    const js = c => win.webContents.executeJavaScript(`(async()=>{const q=s=>document.querySelector(s),qa=s=>[...document.querySelectorAll(s)],w=ms=>new Promise(r=>setTimeout(r,ms)),key=(k,o={})=>(document.activeElement||document.body).dispatchEvent(new KeyboardEvent('keydown',{key:k,bubbles:true,...o}));${c}})()`, true);
    const shot = async n => { await wait(900); for (let i = 0; i < 2; i++) { win.webContents.invalidate(); await win.webContents.capturePage(); await wait(300); } fs.writeFileSync(path.join(out, n + '.png'), (await win.webContents.capturePage()).toPNG()); };
    await js(`const g=[...games].filter(g=>g.hero&&g.min>600).sort((a,b)=>b.last-a.last);[window.a,window.b,window.c,window.d,window.e]=g.map(x=>x.id);await change('',()=>{setSlot(a,'main');setSlot(b,'cozy');S.nudge=0;for(const i of [c,d])meta(i,{st:''})});await w(200)`);

    check('saved data from before is still there, with new settings filled in', await js(`return S.log.some(l=>l.id===77&&l.did==='kept')&&S.meta[5].st==='done'&&S.settings.popup===false&&S.settings.week===true`));
    // 1. Not for me, from the card
    await js(`location.hash='library';await w(300)`);
    const card = i => `qa('.card').find(x=>x.querySelector('.game').dataset.id==${i})`;
    check('your two games have no Not for me button', await js(`return !!${card('a')}&&!${card('a')}.querySelector('.nope')&&!${card('b')}.querySelector('.nope')`));
    await js(`${card('c')}.querySelector('.nope').click();await w(300)`);
    check('one click marks a game not for me, and it leaves All', await js(`return M(c).st==='done'&&!${card('c')}&&!q('#dlg').open`));
    await js(`const f=q('#find');f.value=G(c).t;f.dispatchEvent(new Event('input',{bubbles:true}));await w(100)`); check('searching still finds it', await js(`return !!${card('c')}`));
    await js(`const f=q('#find');f.value='';f.dispatchEvent(new Event('input',{bubbles:true}));q('[data-a=filter][data-id=hidden]').click();await w(200)`);
    check('it’s in Hidden under Not for me, with the button on', await js(`return ${card('c')}?.querySelector('.nope').getAttribute('aria-pressed')==='true'`));
    await js(`${card('c')}.querySelector('.nope').click();await w(300);q('[data-a=filter][data-id=all]').click();await w(200)`); check('a second click brings it back', await js(`return M(c).st===''&&!!${card('c')}`));
    await js(`${card('d')}.querySelector('.nope').click();await w(300);q('#toast button').click();await w(300)`); check('Undo works', await js(`return M(d).st!=='done'&&!!${card('d')}`));

    // 2. what each session moved
    await js(`const t=+day0(),keep=take;window.fix=()=>{info.earned={[a]:[t+36e5,t+38e5,t-DAY]};info.story={[a]:{have:5,of:10,end:false}}};window.take=v=>{keep(v);fix()};location.hash='now';
      await change('',()=>{meta(a,{len:0,hours:false,fin:[]});meta(b,{len:50,fin:[]});S.log=[{id:9101,g:a,at:t+35e5,m:60,did:'x',next:'y'},{id:9102,g:a,at:t+1e6,m:10,did:'',next:''},{id:9103,g:b,at:t+5e5,m:120,did:'',next:''}]});info.times={...info.times,[a]:{h:G(a).min/60*2*60,n:G(a).min*2,c:G(a).min*3}};draw();await w(200)`);
    check('a session shows the story milestones earned in it, and only those', await js(`const L=qa('.log>li:not(.daytop)');return L[0].querySelector('.gain')?.textContent==='+2 story milestones'&&!L[1].querySelector('.gain')`));
    check('a game measured by hours shows a share of its length', await js(`return qa('.log>li:not(.daytop)')[2].querySelector('.gain')?.textContent==='+4%'`));
    await js(`await change('',()=>meta(a,{st:'finished'}));await w(200)`); check('sessions of a finished game keep their milestones', await js(`return q('.log .gain')?.textContent==='+2 story milestones'`)); await js(`await change('',()=>meta(a,{st:''}))`);
    await shot('sessions');

    // 3. the check-in, with the clock set to a Sunday evening
    await js(`window.real=Date.now;const s=new Date();s.setHours(19,0,0,0);s.setDate(s.getDate()+(7-s.getDay())%7);window.sun=+s;Date.now=()=>sun;const m=monday(sun);
      await change('',()=>{S.weekSeen=0;S.settings.week=true;S.live=null;S.nudge=0;S.log=[{id:9201,g:a,at:m+36e5,m:90,did:'x',next:'Find <b>it</b>'},{id:9202,g:c,at:m+72e5,m:30,did:'',next:''},{id:9203,g:a,at:m-36e5,m:500,did:'',next:''}];meta(d,{fin:[{at:m+5e6}]})});await w(200)`);
    check('the Now page offers it, counting only that week', await js(`return q('.nudge h3')?.textContent==='Your week: 2h played'`)); await shot('offer');
    await js(`q('[data-a=week]').click();await w(400)`);
    check('it shows time, notes, your two games, other games and what you finished', await js(`const t=q('#dlg').textContent;return q('#dt').textContent==='Your week'&&/2hplayed/.test(t)&&/1 of 2sessions with a note/.test(t)&&t.includes(G(a).t)&&t.includes(G(b).t)&&t.includes('Also played: '+G(c).t+' (30 min)')&&t.includes('Finished this week'+G(d).t)&&t.includes('Find <b>it</b>')`)); await shot('week');
    await js(`q('#dlg [data-a=tostats]').click();await w(300)`); check('it leads to Stats, which can open it again', await js(`return view==='stats'&&!q('#dlg').open&&!!q('#view [data-a=week]')`));
    await js(`location.hash='now';await w(300)`); check('once seen, the offer goes away', await js(`return !q('.nudge')`));
    await js(`await change('',()=>{S.weekSeen=0;S.settings.week=false});await w(200)`); check('turned off in Settings, it isn’t offered', await js(`return !q('.nudge')`)); await js(`Date.now=real;await change('',()=>{S.settings.week=true})`);

    // 3b. a new main game doesn't rewrite the week before it (the case: finished one game, picked another just after midnight)
    await js(`const m=monday(real()-7*DAY),z=weekEnd(m),keep=take;window.P=[{at:m+5*DAY,main:c,cozy:b},{at:m+5*DAY+6e4,main:a,cozy:b},{at:z+3e5,main:0,cozy:b,done:true},{at:z+9e5,main:d,cozy:b}];const fx=()=>{S.picks=P;fix()};window.take=v=>{keep(v);fx()};Date.now=()=>z+36e5;
      await change('',()=>{S.main=d;S.cozy=b;S.weekSeen=0;S.nudge=0;meta(a,{st:'finished',fin:[{at:z+432e5}]});meta(d,{st:'',fin:[]});S.log=[{id:9301,g:a,at:m+5*DAY-9e5,m:140,did:'x',next:''},{id:9302,g:a,at:m+6*DAY,m:160,did:'',next:''},{id:9303,g:b,at:m+4*DAY,m:60,did:'',next:''},{id:9304,g:c,at:m+4*DAY+36e5,m:40,did:'',next:''},{id:9305,g:e,at:m+3*DAY,m:40,did:'',next:''}]});draw();await w(200)`);
    check('the offer names and pictures the games you were playing, not the new one', await js(`const n=q('.nudge');return n.querySelector('p').textContent.startsWith('91% went to '+G(a).t+', '+G(b).t+', and '+G(c).t+'.')&&n.querySelector('img')?.src.includes(a)&&!n.textContent.includes(G(d).t)`));
    check('the chart keeps the old main game’s colour and name', await js(`const K=qa('.key li').map(x=>[x.textContent,x.querySelector('i').getAttribute('style')]);return K.length===3&&K[0][0]==='Main games'+brief(a)+', '+brief(c)+'5h 40m'&&K[0][1].includes('--main')&&K[1][0]===G(b).t+'1h'&&K[2][0]==='Other games40 min'`)); await shot('switched');
    await js(`q('.nudge [data-a=week]').click();await w(400)`); check('the popup says what each game was that week', await js(`const L=qa('#dlg .rel li').map(x=>x.textContent);return L.length===4&&L[0].startsWith(G(a).t+'Main game that week. 5h played')&&L[0].endsWith('Finished.')&&L[1].startsWith(G(c).t+'Main game until Saturday. 40 min')&&L[2].startsWith(G(b).t+'Cozy game. 1h')&&L[3].startsWith(G(d).t+'Your main game now.')&&q('#dlg').textContent.includes('Also played: '+G(e).t)`)); await shot('switched-week');
    await js(`q('#dlg').close();Date.now=real;P=[{at:real()-DAY,main:a,cozy:b}];await change('',()=>{S.main=a;meta(a,{st:'',fin:[]});S.log=[{id:9201,g:a,at:sun-864e5*9,m:90,did:'x',next:''},{id:9202,g:c,at:sun-864e5*9.1,m:30,did:'',next:''},{id:9203,g:a,at:sun-864e5*10,m:500,did:'',next:''}]})`);

    // 4. backups. The folder picker is answered by UNHOP_PICK in tests.
    const dir = path.join(out, 'cloud'); fs.mkdirSync(dir); process.env.UNHOP_PICK = dir;
    await js(`A.settings();await w(200);q('[data-a=backupdir]').click();await w(500)`); const home = path.join(dir, 'Unhop backups'), made = fs.existsSync(home) ? fs.readdirSync(home) : [];
    check('choosing a folder saves a first backup there', made.length === 1 && /^Unhop backup \d{4}-\d\d-\d\d\.json$/.test(made[0]) && JSON.parse(fs.readFileSync(path.join(home, made[0]))).log.length === 3);
    check('Settings says where and when', await js(`const t=q('#backups').textContent;return t.includes('Unhop backups')&&/Last saved today at \\d+:\\d\\d [AP]M\\./.test(t)&&q('#dlg').scrollWidth<=q('#dlg').clientWidth`)); await shot('settings');
    await js(`q('#dlg').close();await change('',()=>{S.log=[];S.main=0})`); process.env.UNHOP_PICK = path.join(home, made[0]);
    await js(`A.restore();await w(400)`); check('restoring asks first, with what’s in it', await js(`return S.log.length===0&&/has 3 sessions and 1 notes?/.test(q('#dlg').textContent)`)); await shot('restore');
    await js(`q('[data-a=restoreyes]').click();await w(600)`); check('restoring brings back sessions and games, and keeps the backup folder', await js(`return [9201,9202,9203].every(i=>S.log.some(l=>l.id===i))&&S.main===a&&S.settings.backupDir.endsWith('Unhop backups')`));
    check('what was there before is kept', fs.readdirSync(out).some(n => /^before restore \d+\.json$/.test(n)));
    process.env.UNHOP_PICK = path.join(out, 'nonsense.json'); fs.writeFileSync(process.env.UNHOP_PICK, '{"v":2}'); await js(`A.restore();await w(300)`); check('a file that isn’t a backup is refused', await js(`return /isn’t an Unhop backup/.test(q('#toast').textContent)&&S.log.length>=3`));
    fs.rmSync(home, { recursive: true }); fs.writeFileSync(home, 'in the way'); await js(`A.settings();await w(100);q('[data-a=backupnow]').click();await w(400)`); check('a backup that fails says so', await js(`return /last backup didn’t work/.test(q('#backups').textContent)`));
    await js(`q('[data-a=backupoff]').click();await w(300)`); check('backups can be stopped', await js(`return !S.settings.backupDir&&!!q('#backups + .row [data-a=backupdir]')`)); await js(`q('#dlg').close()`);

    // 4b. ignoring games with no real ending, and what the journal says about finished ones
    await js(`window.x1=games.find(g=>noEnd(g)&&g.min>60&&!slotOf(g.id)&&!M(g.id).st).id;await change('',()=>{meta(x1,{st:'finished',skip:false,fin:[{at:1.7e12,min:99,stars:4,say:'fun'}]});meta(c,{st:'finished',fin:[{at:1.7e12,min:50}]});S.log.push({id:9401,g:c,at:Date.now()-9e6,m:30,did:'end credits',next:''},{id:9402,g:d,at:Date.now()-8e6,m:30,did:'halfway',next:''});meta(d,{st:'',fin:[]})});location.hash='stats';await w(300)`);
    check('a finished game with no ending is offered for review', await js(`return doubtful().some(g=>g.id===x1)&&!!q('#follow [data-a=endings]')`)); const F0 = await js(`return followThrough(facts(),Date.now()).finished.length`);
    await js(`q('[data-a=endings]').click();await w(200);q('#dlg [data-k=skip][data-id="'+x1+'"]').click();await w(300)`); check('ignoring takes it out of the finished count, and lists it as ignored', await js(`return followThrough(facts(),Date.now()).finished.length===${F0 - 1}&&!!q('#dlg [data-k=count][data-id="'+x1+'"]')&&status(G(x1))==='ignored'&&!fins(x1).length`)); await shot('endings');
    await js(`q('#dlg').close();location.hash='library';await w(200);A.open(x1);await w(200)`); check('its details offer to count it, and say no percentage', await js(`const b=q('#dlg [data-a=skip]');return b.textContent==='Count in stats'&&!q('#dlg .far')`));
    await js(`q('#dlg [data-a=skip]').click();await w(300);if(q('#dlg').open)q('#dlg').close()`); check('counting it again brings back the mark, date and rating', await js(`return status(G(x1))==='finished'&&fins(x1)[0].stars===4&&fins(x1)[0].at===1.7e12&&followThrough(facts(),Date.now()).finished.length===${F0}`));
    await js(`await A.skip(x1);await w(100);await change('',()=>setSlot(x1,'cozy'));await w(100)`); check('making an ignored game cozy keeps its finish on file', await js(`return M(x1).fin.length===1&&M(x1).skip`)); await js(`await change('',()=>{setSlot(b,'cozy');meta(x1,{st:'finished',skip:false})});await A.ending(x1,{dataset:{k:'keep'}});q('#dlg').close();await w(100)`); check('Keep stops it being asked about', await js(`return !doubtful().some(g=>g.id===x1)&&status(G(x1))==='finished'`));
    await js(`location.hash='journal';J.book=0;J.how='games';draw();await w(200)`); check('the journal marks finished games, and only those', await js(`const t=i=>q('.book[data-id="'+i+'"]').textContent;return t(c).includes('Finished')&&!t(d).includes('Finished')`)); await js(`A.book(c);await w(200)`); check('so does the game’s own page', await js(`return q('.cover .tag.over')?.textContent==='Finished'`));
    await js(`J.book=0;location.hash='stats';await w(300)`); check('Stats opens with four figures, then focus, finishing and play time', await js(`return qa('.lead .figs b').length===4&&qa('#view .part').map(x=>x.textContent).join()==='Staying focused,Finishing games,Your play time'&&qa('.stat').map(x=>x.id).join()==='focus,hops,follow,backlog,taste,time,habits'&&!/NaN|undefined|Infinity/.test(q('#view').textContent)`));

    // 5. keys
    for (const [k, v] of [['2', 'journal'], ['3', 'library'], ['4', 'releases'], ['5', 'stats'], ['1', 'now']]) { await js(`document.activeElement?.blur();key('${k}');await w(200)`); check(`${k} opens ${v}`, await js(`return view==='${v}'`)); }
    await js(`key('n');await w(300)`); check('N opens a note for the main game', await js(`return q('#dlg').open&&q('#dlg').textContent.includes(G(a).t)&&!!q('#f-did')`));
    await js(`q('#f-did').focus();key('3');await w(200)`); check('keys do nothing while you’re writing', await js(`return view==='now'&&q('#dlg').open`)); await js(`q('#dlg').close();location.hash='library';await w(200);q('#find').focus();key('1');await w(200)`); check('or searching', await js(`return view==='library'`));
    await js(`q('#find').blur();key('1',{ctrlKey:true});await w(200)`); check('Ctrl+1 is left alone', await js(`return view==='library'`));
  } catch (e) { check(String(e), false); }
  app.exit(bad ? 1 : 0);
});
