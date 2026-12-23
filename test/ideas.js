// The finish planner, parked games, pausing before a swap, welcome back, the stalled check-in, journal milestones,
// library progress and the tray panel, with throwaway save data. Run like smoke.js.
const electron = require('electron'), { app, BrowserWindow, Tray, shell, screen, nativeTheme } = electron, fs = require('node:fs'), path = require('node:path');
const out = process.env.UNHOP_DATA; if (!out) { console.error('Set UNHOP_DATA first'); process.exit(1); }
let icon, opened = [], placed = []; const on = Tray.prototype.on; Tray.prototype.on = function (e, f) { icon = this; return on.call(this, e, f); };
shell.openExternal = async u => { opened.push(u); };
// The panel is kept off your screen and never takes focus while it's tested
const sb = BrowserWindow.prototype.setBounds, foc = BrowserWindow.prototype.focus, sh = BrowserWindow.prototype.show, small = w => !w.isDestroyed() && w.webContents.getURL().endsWith('tray.html');
BrowserWindow.prototype.setBounds = function (b) { if (!small(this)) return sb.call(this, b); placed.push(b); return sb.call(this, { ...b, x: -6000 }); };
BrowserWindow.prototype.show = function () { return small(this) ? this.showInactive() : sh.call(this); }; BrowserWindow.prototype.focus = function () { if (!small(this)) foc.call(this); };
require('../lib/steam').runningApp = async () => 0; require('../main.js');
const wait = ms => new Promise(r => setTimeout(r, ms)); setTimeout(() => { console.log('FAIL timed out'); app.exit(2); }, 150e3);
app.whenReady().then(async () => {
  let bad = 0; const check = (n, ok) => { if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', n); };
  try {
    await wait(1500); const win = BrowserWindow.getAllWindows()[0]; win.setPosition(-5000, 0); nativeTheme.themeSource = 'dark';
    win.webContents.on('console-message', e => { if (String(e.level) === 'error') check('page error: ' + e.message, false); });
    const js = c => win.webContents.executeJavaScript(`(async()=>{const q=s=>document.querySelector(s),qa=s=>[...document.querySelectorAll(s)],w=ms=>new Promise(r=>setTimeout(r,ms));${c}})()`, true);
    const shot = async (n, x = win) => { await wait(700); x.webContents.invalidate(); await x.webContents.capturePage(); await wait(250); fs.writeFileSync(path.join(out, n + '.png'), (await x.webContents.capturePage()).toPNG()); };
    // Five installed games with fixed lengths and dates, laid over the real library each time the page gets data
    await js(`const g=games.filter(g=>g.hero&&g.inst&&g.min>120&&!noEnd(g)&&!info.story?.[g.id]).sort((x,y)=>y.last-x.last);[window.a,window.b,window.c,window.d]=g.map(x=>x.id);window.ages={[a]:0,[b]:0,[c]:0,[d]:0};window.pk=null;
      const keep=take;window.fix=()=>{info.times={...info.times,...Object.fromEntries([a,b,c,d].map(i=>[i,{h:1200,n:3000,c:6000}]))};info.story={};for(const i of [a,b,c,d]){G(i).min=600;G(i).last=Date.now()/1000-ages[i]*86400}if(pk)S.picks=pk};window.take=v=>{keep(v);fix()};
      await change('',()=>{S.log=[{id:1,g:a,at:Date.now()-3*DAY,m:480,did:'Cleared the keep',next:'Talk to the smith'}];setSlot(a,'main');setSlot(b,'cozy');S.rel=[{id:1,t:'Soon',d:iso(plus(5))},{id:2,t:'Later',d:iso(plus(30))},{id:3,t:'Much later',d:iso(plus(200))},{id:4,t:'Someday',d:'',says:'2028'}];S.nudge=0;S.settings.week=false});await w(200)`); // whatever day it is, no weekly check-in in the way

    // planner: 10 hours of story left
    await js(`location.hash='releases';await w(300)`);
    check('the planner starts from the story at your recent hours', await js(`const f=finish();return f.k==='h'&&f.left===600&&f.wk===8&&gap(f.date,day0())===9&&/finish the story by/.test(q('#planhead h1').textContent)&&q('#wkout').textContent==='8 hours a week'`));
    check('it says how that lands against the next release', await js(`return q('#planhead p').textContent.startsWith('That’s 4 days after Soon comes out.')`));
    check('each release says before or after, and what it would take', await js(`const L=qa('#rels li').map(x=>x.textContent);return L.length===4&&/4 days after/.test(L[0])&&/Finishing first takes 14 hours a week, or 56 with extras/.test(L[0])&&/21 days before/.test(L[1])&&/There’s time for the extras too/.test(L[2])&&!/finish/i.test(L[3])`));
    await js(`const r=q('#wk');r.focus();r.value=20;r.dispatchEvent(new Event('input',{bubbles:true}))`); check('dragging the slider moves everything at once, without replacing it', await js(`return document.activeElement===q('#wk')&&q('#wkout').textContent==='20 hours a week'&&/1 day before/.test(q('#rels').textContent)&&/That’s 1 day before Soon/.test(q('#planhead p').textContent)&&!M(a).wk`));
    await js(`q('#wk').dispatchEvent(new Event('change',{bubbles:true}));await w(400)`); check('letting go saves it, and the slider keeps focus', await js(`return M(a).wk===20&&planWk===0&&finish().wk===20&&document.activeElement===q('#wk')`)); await shot('plan');
    await js(`q('[data-a=aim][data-id=n]').click();await w(400)`); check('With extras re-plans for the longer game', await js(`return finish().k==='n'&&finish().left===2400&&/extras included/.test(q('#planhead h1').textContent)&&q('[data-a=aim][data-id=n]').getAttribute('aria-pressed')==='true'`));
    check('release pictures touch their own date and never overlap', await js(`const P=qa('.track .pin').map(x=>x.getBoundingClientRect()),C=qa('.track .m').map(x=>x.getBoundingClientRect());return P.length===3&&C.length>=2&&C.every((c,i)=>!i||c.left>=C[i-1].right)&&C.every(c=>P.some(p=>p.left>=c.left-2&&p.left<=c.right+2))`));
    await js(`await change('',()=>meta(a,{len:15}));await w(200)`); check('your own length wins', await js(`return finish().k==='own'&&finish().left===300&&/finish it by/.test(q('#planhead h1').textContent)`)); await js(`await change('',()=>meta(a,{len:0,kind:undefined,wk:undefined}))`);

    // pausing before a swap
    await js(`location.hash='now';await w(200);A.pick(c,{dataset:{k:'main'}});await w(200)`);
    check('swapping your main game asks what’s going on first', await js(`return q('#dlg').open&&/looks more fun/.test(q('#dlg .chips').textContent)&&/^Hold it until/.test(q('#dlg .btn.go').textContent)&&q('#f-back').value==='Talk to the smith'&&S.main===a`));
    await js(`q('#f-back').value='My note';q('[data-a=why][data-k=stuck]').click();await w(100)`); check('another reason gives other advice, and keeps the note you typed', await js(`return q('#dlg .btn.go').textContent==='Find a guide'&&q('#f-back').value==='My note'&&document.activeElement.dataset.k==='stuck'`));
    await js(`q('#dlg .btn.go').click();await w(100)`); check('Find a guide searches for the game you’re stuck in', opened.length === 1 && opened[0].startsWith('https://www.google.com/search?q=') && decodeURIComponent(opened[0]).includes((await js('return G(a).t.split(" ")[0]')).replace(/[™®©]/g, '')));
    await js(`q('[data-a=why][data-k=much]').click();await w(50)`); check('too much suggests your cozy game', await js(`return q('#dlg .quote').textContent.includes(G(b).t)`)); await js(`q('[data-a=why][data-k=meh]').click();await w(50);q('[data-a=why][data-k=fun]').click();await w(50)`); check('the note survives reasons that have no note box', await js(`return q('#f-back').value==='My note'`)); await shot('pause');
    await js(`q('[data-a=hold]').click();await w(400)`); check('holding keeps your main game, and Up next shows it', await js(`return S.main===a&&S.hold.g===c&&S.hold.until===+plus(3)&&/On hold until/.test(q('.upn').textContent)&&!q('.nudge')`));
    await js(`await change('',()=>{S.hold.until=Date.now()-1});await w(200)`); check('when the hold is up it asks, once', await js(`return /Still want to play/.test(q('.nudge h3').textContent)`)); await shot('hold');
    await js(`q('[data-a=holdgo]').click();await w(400)`); check('one click swaps and parks the old one, with its notes', await js(`return S.main===c&&!S.hold&&M(a).parked>0&&q('#parked li h3').textContent===G(a).t&&/About 10 hours left. Next: Talk to the smith|Next: Talk to the smith/.test(q('#parked li').textContent)`)); await shot('parked');
    await js(`A.open(a);await w(150);q('[data-a=unpark]').click();await w(300)`); check('a game can be taken off the parked list', await js(`return !parked().some(x=>x.g.id===a)`)); await js(`await change('',()=>meta(a,{parked:Date.now()}))`);
    await js(`q('#parked [data-a=pick]').click();await w(200)`); check('Return goes through the same pause', await js(`return q('#dlg').open&&S.main===c`)); await js(`q('[data-a=why][data-k=fin]').click();await w(100);q('[name=why][value=finished]').click();await w(400)`); check('I finished it marks it finished, swaps, and leaves its notes alone', await js(`return S.main===a&&M(c).st==='finished'&&M(c).parked===undefined&&M(a).parked===undefined&&!parked().some(x=>[a,c].includes(x.g.id))&&nextOf(a)==='Talk to the smith'`));
    await js(`A.pick(d,{dataset:{k:'main'}});await w(100);q('[data-a=why][data-k=meh]').click();await w(50);q('[name=why][value=""]').click();await w(400)`); check('swapping without a note box doesn’t erase the last note', await js(`return S.main===d&&nextOf(a)==='Talk to the smith'&&M(a).parked>0`));

    // welcome back
    await js(`ages[d]=700;await change('',()=>{});await w(500);featsHad.set(d,{at:info.syncedAt,L:[{n:'First <b>gate</b>',d:'Open it.',at:Date.now()-701*DAY,story:true},{n:'Old',d:'',at:Date.now()-702*DAY},{n:'Older',d:'',at:Date.now()-703*DAY}]});draw();await w(100)`);
    check('a main game untouched for a month gets a welcome back', await js(`const s=q('.slot');return s.classList.contains('back')&&/almost two years/.test(s.textContent)&&s.querySelector('h1').textContent==='Welcome back'&&s.querySelectorAll('.beats li').length===2&&s.textContent.includes('First <b>gate</b>')&&/20\\d\\d/.test(s.querySelector('.last').textContent)`)); await shot('back');
    await js(`q('[data-a=recap]').click();await w(100)`); check('Find a story recap searches the web', opened.length === 2 && /story%20recap/.test(opened[1]));
    await js(`q('[data-a=startover]').click();await w(400)`); check('starting over counts from zero but keeps the hours', await js(`return runMin(d)===0&&played(d)===600&&!q('.slot').classList.contains('back')&&/Starting over/.test(q('.slot h1').textContent)&&finish().left===1200`));
    await js(`G(d).min=660;ages[d]=0;G(d).last=Date.now()/1000;draw()`); check('and counts only what you play from here', await js(`return runMin(d)===60&&q('.slot h1').textContent==='Where did you leave off?'`)); await js(`fix();A.open(d);await w(100);q('[data-a=overno]').click();await w(300)`); check('which can be undone later', await js(`return runMin(d)===600`));

    // stalled
    await js(`ages[d]=12;pk=[{at:Date.now()-20*DAY,main:d,cozy:b}];await change('',()=>{});await w(200)`); check('ten days without your main game asks about it', await js(`return /You haven’t played .* in 12 days/.test(q('.nudge h3').textContent)&&q('.nudge').querySelectorAll('.btn').length===3`)); await shot('stalled');
    await js(`q('[data-a=keepmain]').click();await w(300)`); check('Keep it asks only once', await js(`return !q('.nudge')&&S.main===d`));
    await js(`await change('',()=>meta(d,{kept:Date.now()-13*DAY}));await w(200)`); check('playing it and stopping again asks again', await js(`return !!q('[data-a=park]')`)); await js(`q('[data-a=park]').click();await w(300)`); check('Park it empties the slot and parks the game', await js(`return S.main===0&&M(d).parked>0&&parked()[0]&&parked().some(x=>x.g.id===d)&&!!q('.slot.empty')`));
    await js(`pk=[{at:Date.now()-5*DAY,main:d,cozy:b}];ages[d]=100;await change('',()=>setSlot(d,'main'));await w(200)`); check('a game you only just chose isn’t nagged about', await js(`return !q('.nudge')`));

    // family library
    await js(`window.F=every.filter(g=>g.fam&&!g.min&&!g.demo);window.all=every.filter(g=>!g.demo).length;filter='all';location.hash='library';await w(200)`);
    if (await js('return F.length>1')) {
      check('family games are left out to begin with', await js(`return !S.settings.family&&!games.some(g=>F.includes(g))&&games.length===all-F.length`));
      const n = await js(`return games.length`); await js(`A.settings();await w(100);q('#s-family').click();await w(500)`); check('Settings can include them', await js(`return S.settings.family&&q('#dlg').open&&q('#s-family').checked&&document.activeElement.id==='s-family'&&games.length===all&&games.length>${n}`)); await js(`q('#s-family').scrollIntoView({block:'center'})`); await shot('family');
      await js(`q('#s-family').click();await w(500)`); check('and leave them out again', await js(`return !S.settings.family&&games.length===${n}`)); await js(`q('#dlg').close();A.addnext();await w(100);q('#nextq').value=F[0].t;q('#nextq').dispatchEvent(new Event('input',{bubbles:true}))`);
      check('searching by name still finds one, and says whose it is', await js(`return /in your family library/.test(q('#nexts').textContent)&&!/Not in your Steam library/.test(q('#nexts').textContent)`));
      await js(`A.queue(F[0].id);await w(400)`); check('one you pick shows up everywhere', await js(`return games.some(g=>g.id===F[0].id)&&!games.some(g=>g.id===F[1].id)`)); await js(`await change('',()=>{S.queue=[]})`); check('and goes again if you drop it', await js(`return !games.some(g=>g.id===F[0].id)`));
      await js(`const f=info.family;info.family=null;A.settings();await w(50);window.dis=q('#s-family').disabled&&q('#s-family').checked;info.family=0;A.settings();await w(50);window.gone=!q('#s-family');info.family=f;q('#dlg').close()`); check('the setting is off limits when unsure, and absent without family games', await js('return dis&&gone'));
    } else console.log('note: no unplayed family games here, so the setting was not checked');

    // library and journal
    await js(`filter='all';location.hash='library';await w(300)`); check('library rows are even: one-line names, hours and progress', await js(`const C=qa('.card'),h=C.map(x=>x.querySelector('.t').getBoundingClientRect().height),A=C.find(x=>+x.querySelector('.game').dataset.id===a),F=C.find(x=>+x.querySelector('.game').dataset.id===c);return Math.max(...h)-Math.min(...h)<1&&C.every(x=>x.querySelector('small').scrollWidth<=x.querySelector('small').clientWidth+1)&&/10h played20%/.test(A.textContent)&&A.querySelector('.meter b').style.width==='20%'&&!F.querySelector('.meter')`)); await shot('library');
    await js(`await change('',()=>{for(let i=0;i<30;i++)S.log.push({id:100+i,g:a,at:Date.now()-(i*7+4)*DAY,m:30+i,did:'',next:''})});featsHad.set(a,{at:info.syncedAt,L:[...Array(11)].map((_,i)=>({n:'Beat '+i,d:'Did it.',at:Date.now()-i*DAY,story:i!==3,end:i===0}))});A.book(a);await w(300)`);
    check('a game’s page shows your run and its story milestones', await js(`const s=q('.gp aside');return /31 sessions over \\d+ months/.test(s.textContent)&&qa('.runbars li').length>=7&&s.querySelectorAll('.beats2')[0].children.length===8&&/Show 2 earlier/.test(s.textContent)&&!/Beat 3/.test(s.textContent)&&s.querySelectorAll('li.end').length===1`)); await shot('journal');
    check('dates more than ten months back carry their year', await js(`return /, 20\\d\\d$/.test(when(Date.now()-500*DAY))&&!/20\\d\\d/.test(when(Date.now()-20*DAY))`));
    for (const W of [1320, 900, 480]) { win.setSize(W, 900); for (const p of ['now', 'journal', 'library', 'releases', 'stats']) { await js(`location.hash='${p}';await w(150)`); if (await js(`return document.documentElement.scrollWidth>innerWidth`)) check(`${p} spills sideways at ${W}`, false); } } check('nothing spills sideways at any width', true); win.setSize(1320, 900);

    // tray panel
    check('no panel exists until you ask for it', BrowserWindow.getAllWindows().length === 1); icon.emit('click'); await wait(1800);
    const p = BrowserWindow.getAllWindows().find(w => w !== win), pj = c => p.webContents.executeJavaScript(c, true), area = screen.getDisplayNearestPoint(icon.getBounds()).workArea, b = placed.at(-1);
    check('clicking the tray icon opens a panel that fits its contents', !!p?.isVisible() && Math.abs(p.getContentSize()[1] - await pj(`Math.ceil(document.querySelector('#tray').getBoundingClientRect().height)`)) <= 2); check('it stays on screen beside the clock', b.x >= area.x && b.y >= area.y && b.x + b.width <= area.x + area.width && b.y + b.height <= area.y + area.height);
    const [dt, bt] = await js('return [G(d).t,G(b).t]'); check('it shows both games', await pj(`document.body.textContent.includes(${JSON.stringify(dt)})&&document.body.textContent.includes(${JSON.stringify(bt)})`)); check('it loads nothing from the web', await pj(`performance.getEntriesByType('resource').every(r=>/^(file|art):/.test(r.name))`)); await shot('tray', p);
    await js(`await change('',()=>{meta(d,{back:'Cross the <i>bridge</i>'})})`); await pj('paint()'); check('your next step shows as plain text', await pj(`document.querySelector('.step').textContent==='Cross the <i>bridge</i>'`)); await shot('tray-next', p);
    await pj(`document.querySelector('[data-play]').click()`); await wait(300); check('Start playing opens Steam and puts the panel away', /^steam:\/\/rungameid\/\d+$/.test(opened.at(-1)) && !p.isVisible());
    await wait(400); icon.emit('click'); await wait(700); check('it comes back on the next click', p.isVisible()); icon.emit('click'); await wait(100); check('and a click while it’s open closes it', !p.isVisible());
    await wait(400); icon.emit('click'); await wait(700); await pj(`document.querySelector('[data-do=note]').click()`); await wait(500); win.setPosition(-5000, 0); check('Write a note opens Unhop on the note', await js(`return q('#dlg').open&&!!q('#f-next')`) && !p.isVisible());
  } catch (e) { check(String(e.stack || e), false); }
  app.exit(bad ? 1 : 0);
});
