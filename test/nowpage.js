// Checks the Now page: milestone blocks, the cozy game's progress, the two-line recap, sessions by day and Up next.
// Run like smoke.js, with throwaway save data; takes about 15 seconds.
const { app, BrowserWindow, nativeTheme } = require('electron'), fs = require('node:fs'), path = require('node:path');
const out = process.env.UNHOP_DATA; if (!out) { console.error('Set UNHOP_DATA first'); process.exit(1); }
require('../lib/steam').runningApp = async () => 0; require('../main.js');
const wait = ms => new Promise(r => setTimeout(r, ms)); setTimeout(() => { console.log('FAIL timed out'); app.exit(2); }, 150e3);
app.whenReady().then(async () => {
  let bad = 0; const check = (n, ok) => { if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', n); };
  try {
    await wait(1500); const win = BrowserWindow.getAllWindows()[0]; win.setPosition(-5000, 0); win.setSize(1320, 900); nativeTheme.themeSource = 'dark';
    win.webContents.on('console-message', e => { if (String(e.level) === 'error') check('page error: ' + e.message, false); });
    const js = c => win.webContents.executeJavaScript(`(async()=>{const q=s=>document.querySelector(s),qa=s=>[...document.querySelectorAll(s)],w=ms=>new Promise(r=>setTimeout(r,ms));${c}})()`, true);
    const shot = async n => { await wait(900); for (let i = 0; i < 2; i++) { win.webContents.invalidate(); await win.webContents.capturePage(); await wait(300); } fs.writeFileSync(path.join(out, n + '.png'), (await win.webContents.capturePage()).resize({ width: 1100 }).toPNG()); };
    const REAL = process.env.APPDATA + '/Unhop/lengths.json', times = fs.existsSync(REAL) ? JSON.parse(fs.readFileSync(REAL)).times : {}; // read only, for realistic numbers
    // fake story milestones are laid over whatever Steam has, each time the page gets new data
    await js(`const T=${JSON.stringify(times)};const keep=take;info.times=T;window.take=v=>{keep(v);info.times=T;for(const i of [window.a,window.b,window.c,window.d])if(byId.has(i))G(i).last=Date.now()/1000;if(window.fake)info.story={...info.story,...fake}};window.fake=null;
      const g=[...games].filter(g=>g.hero&&g.min>600&&!info.story?.[g.id]).sort((x,y)=>y.last-x.last);[window.a,window.b]=g.map(x=>x.id);
      window.c=g.find(x=>![a,b].includes(x.id)&&prog(x.id).how==='hours')?.id;window.d=[...games].find(x=>![a,b,c].includes(x.id)&&x.hero&&x.min>60&&!info.story?.[x.id]&&prog(x.id).how==='none')?.id;
      window.story=async s=>{window.fake=s;await change('',()=>{});await w(150)};await change('',()=>{setSlot(a,'main');setSlot(b,'cozy')});location.hash='now';await w(300)`);
    console.log('games:', await js(`return [a,b,c,d].map(i=>i?G(i).t:'none').join(' | ')`)); const [c, d] = await js('return [window.c||0,window.d||0]');

    // 1. blocks
    await js(`await story({[a]:{have:5,of:10,end:false}})`);
    check('10 milestones: 10 blocks, 5 filled, in one row', await js(`const s=q('.slot:first-child .segs'),r=s?[...s.children].map(b=>b.getBoundingClientRect()):[];return !!s&&r.length===10&&s.querySelectorAll('.y').length===5&&r.every(x=>Math.abs(x.top-r[0].top)<1&&Math.abs(x.width-r[0].width)<1&&x.width>15)&&!q('.slot:first-child .done i')&&s.getAttribute('aria-label')==='5 of 10 story milestones'`));
    await shot('blocks');
    await js(`await story({[a]:{have:9,of:19,end:false}})`); check('19 milestones: still blocks', await js(`return q('.slot:first-child .segs')?.children.length===19`));
    await js(`await story({[a]:{have:9,of:20,end:false}})`); check('20 milestones: the smooth bar', await js(`return !q('.segs')&&!!q('.slot:first-child .done i')&&/9 of 20 story milestones/.test(q('.slot:first-child .done p').textContent)`));
    await js(`await story({[a]:{have:8,of:10,end:true}})`); check('story finished: every block filled', await js(`const s=q('.slot:first-child .segs');return s?.querySelectorAll('.y').length===10&&s.getAttribute('aria-label')==='Story finished'`));

    // 2. cozy progress
    await js(`await story({[b]:{have:3,of:7,end:false}})`);
    check('cozy game with milestones: yellow blocks, hours not repeated', await js(`const s=q('.slot:last-child .done.cozy .segs'),y=s?.querySelector('.y');return s?.children.length===7&&s.querySelectorAll('.y').length===3&&getComputedStyle(y).backgroundColor==='rgb(243, 205, 124)'&&/3 of 7 story milestones/.test(q('.slot:last-child .done p').textContent)&&!/played/.test(q('.slot:last-child .done p').textContent)`));
    if (c) {
      await js(`await story(null);await change('',()=>setSlot(c,'cozy'));await w(200)`);
      check('cozy game with a length: a range, in yellow', await js(`const i=q('.slot:last-child .done.cozy i');return !!i&&getComputedStyle(i,'::before').backgroundColor==='rgb(243, 205, 124)'&&/Roughly|At least|About|Past|Just getting/.test(q('.slot:last-child .done b').textContent)&&/usually|of about/.test(q('.slot:last-child .done p').textContent)`));
      console.log('cozy shows:', await js(`return q('.slot:last-child .done p').textContent`)); await shot('cozy-hours');
    } else check('found a game with a length for the cozy check', false);
    if (d) {
      await js(`await change('',()=>setSlot(d,'cozy'));await w(200)`);
      check('cozy game with no length says so', await js(`return q('.slot:last-child .done b')?.textContent==='Length not known yet'`));
      await js(`q('.slot:last-child .done button').click();await w(200)`); check('and Set length opens its details', await js(`return q('#dlg').open&&q('#dlg').textContent.includes(G(d).t)`)); await js(`q('#dlg').close()`);
    } else console.log('note: every game has a length, so the no-length case was not checked');
    await js(`await change('',()=>setSlot(b,'cozy'));await w(200)`);
    check('the cozy buttons still line up with the main game’s', await js(`const m=qa('.slot:first-child .row .btn').at(-1).getBoundingClientRect(),z=qa('.slot:last-child .row .btn').at(-1).getBoundingClientRect();return Math.abs(m.bottom-z.bottom)<1.5`));

    // 3. sessions by day
    await js(`const t=+day0();await change('',()=>{S.nudge=0;S.log=[{id:9301,g:a,at:t+2*6e4,m:50,did:'Second today',next:''},{id:9302,g:a,at:t+6e4,m:30,did:'First today',next:'Go on'},{id:9303,g:a,at:t-5*36e5,m:20,did:'',next:''},{id:9304,g:b,at:t-8*36e5,m:40,did:'',next:'',est:1},{id:9305,g:b,at:t-9*36e5,m:15,did:'Not shown',next:''}]});await w(200)`);
    check('a heading for each day, with the whole day’s total', await js(`return qa('.log .daytop').map(x=>x.firstChild.textContent+'|'+x.querySelector('span').textContent).join()==='Today|1h 20m played,Yesterday|1h 15m played'`));
    check('back-to-back sessions of one game share its cover and name', await js(`const L=qa('.log>li:not(.daytop)');return L.length===4&&L[1].classList.contains('same')&&!L[1].querySelector('h3,.pic')&&!L[0].classList.contains('same')&&!L[2].classList.contains('same')&&!L[3].classList.contains('same')&&L[0].querySelector('time').textContent==='50 min'`));
    check('the next day starts with its cover again, even for the same game', await js(`const L=qa('.log>li:not(.daytop)');return L[2].querySelector('h3')?.textContent===G(a).t&&!!L[2].querySelector('.pic')&&L[3].querySelector('h3')?.textContent===G(b).t`));
    check('no “No note yet” filler, but the Add note button stays', await js(`const L=qa('.log>li:not(.daytop)');return !/No note yet/.test(q('.log').textContent)&&L[2].querySelector('.ed').textContent==='Add note'&&/Found in your Steam playtime\\.$/.test(L[3].textContent)`));
    check('the merged session still says which game it is to screen readers', await js(`return /^Edit note for /.test(qa('.log>li.same .ed')[0].getAttribute('aria-label'))&&qa('.log>li.same .ed')[0].getAttribute('aria-label').includes(G(a).t)`));
    await shot('days');

    // 4. two-line recap
    await js(`await change('',()=>S.log.push({id:9306,g:a,at:+day0()+3*6e4,m:5,did:'${'Walked the long road past the river and the old mill again, talking to everyone on the way. '.repeat(5)}',next:'Find the mill keeper'}));await w(200)`);
    check('the recap under the headline stops at two lines', await js(`const l=q('.slot:first-child .last'),h=parseFloat(getComputedStyle(l).lineHeight);return getComputedStyle(l).webkitLineClamp==='2'&&l.scrollHeight>l.clientHeight+4&&Math.round(l.clientHeight/h)===2&&l.textContent.length>300`));

    // 5. next in line
    await js(`window.Q=[...games].filter(g=>!slotOf(g.id)&&g.hero).slice(0,3).map(g=>g.id);await change('',()=>{S.queue=Q.slice(0,2)});await w(200)`);
    check('Up next is listed in order', await js(`return qa('.upn li strong').map(x=>x.textContent).join('|')===Q.slice(0,2).map(i=>G(i).t).join('|')&&/once you finish one of your two/.test(q('.upn').textContent)&&q('.upn [data-a=addnext]').textContent==='Add a game'`));
    await shot('next');
    await js(`q('.upn li button').click();await w(200)`); check('a game opens its details', await js(`return q('#dlg').open&&q('#dlg').textContent.includes(G(Q[0]).t)`)); await js(`q('#dlg').close();q('.upn [data-a=addnext]').click();await w(200)`);
    check('Add a game opens the up next search', await js(`return q('#dlg').open&&!!q('#nextq')`)); await js(`q('#dlg').close()`);
    await js(`await change('',()=>{S.queue=[...Q,games.find(g=>!slotOf(g.id)&&!Q.includes(g.id)).id]});await w(200)`); check('only the first three show, with a link to the rest', await js(`return qa('.upn li').length===3&&/See all 4/.test(q('.upn [data-a=seebacklog]').textContent)`)); await js(`await change('',()=>{S.queue=Q});await w(200)`);
    await js(`await change('',()=>{S.cozy=0});await w(200)`); check('with a slot free it says these come first', await js(`return /These show up first/.test(q('.upn').textContent)`));
    await js(`await change('',()=>{S.queue=[];S.cozy=b});await w(200)`); check('an empty list invites you to add one', await js(`return /Nothing lined up yet/.test(q('.upn').textContent)&&q('.upn [data-a=addnext]').textContent==='Add a game'&&!q('.upn ul')`));

    // 6. the short fade at the bottom of each panel
    await js(`document.documentElement.style.colorScheme='dark';await w(150)`);
    check('dark mode: each panel fades into the page over only its bottom 48px', await js(`const p=document.createElement('i');p.style.color='var(--bg)';document.body.append(p);const bg=getComputedStyle(p).color;p.remove();const P=qa('.slot:not(.empty)');return P.length===2&&P.every(s=>{const f=getComputedStyle(s,'::after'),r=s.getBoundingClientRect();return f.height==='48px'&&f.bottom==='0px'&&f.pointerEvents==='none'&&48/r.height<.12&&f.backgroundImage.endsWith(bg+')')})`));
    check('the fade sits under the buttons, which still take clicks', await js(`return qa('.slot:not(.empty) .row .btn').every(b=>{b.scrollIntoView({block:'center'});const r=b.getBoundingClientRect();return b.contains(document.elementFromPoint(r.left+r.width/2,r.bottom-3))})`));
    await js(`scrollTo(0,0);A.open(a);await w(300)`);
    check('the popup art fades out at its bottom edge', await js(`const t=q('#dlg .top-art'),m=t&&getComputedStyle(t);return q('#dlg').open&&!!t&&/linear-gradient/.test(m.maskImage||m.webkitMaskImage)`)); await js(`q('#dlg').close()`);
    await js(`document.documentElement.style.colorScheme='light';await w(150)`);
    check('light mode: the same fade, to white', await js(`return qa('.slot:not(.empty)').every(s=>{const f=getComputedStyle(s,'::after');return f.height==='48px'&&f.backgroundImage.endsWith('rgb(255, 255, 255))')})`)); check('and it stays below the buttons, so their white text is readable', await js(`return qa('.slot:not(.empty) .btn').every(b=>b.getBoundingClientRect().bottom<=b.closest('.slot').getBoundingClientRect().bottom-48)`));
    await js(`document.documentElement.style.colorScheme=''`);

    // narrow window
    await js(`await story({[a]:{have:5,of:10,end:false}});await change('',()=>{S.queue=Q.slice(0,2)})`); win.setSize(600, 900); await wait(500);
    check('narrow window: nothing spills sideways and the blocks stay in one row', await js(`const r=qa('.slot:first-child .segs b').map(b=>b.getBoundingClientRect());return document.documentElement.scrollWidth<=innerWidth&&r.length===10&&r.every(x=>Math.abs(x.top-r[0].top)<1)`));
    await shot('narrow');
  } catch (e) { check(String(e), false); }
  app.exit(bad ? 1 : 0);
});
