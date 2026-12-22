// The backlog: order, start dates, the Hidden tab, the Started filter and the prompt after your main game, with throwaway save data. Run like smoke.js.
const { app, BrowserWindow, nativeTheme } = require('electron'), fs = require('node:fs'), path = require('node:path');
const out = process.env.UNHOP_DATA; if (!out) { console.error('Set UNHOP_DATA first'); process.exit(1); }
require('../lib/steam').runningApp = async () => 0; require('../main.js');
const wait = ms => new Promise(r => setTimeout(r, ms)); setTimeout(() => { console.log('FAIL timed out'); app.exit(2); }, 150e3);
app.whenReady().then(async () => {
  let bad = 0; const check = (n, ok) => { if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', n); };
  try {
    await wait(1500); const win = BrowserWindow.getAllWindows()[0]; win.setPosition(-5000, 0); win.setSize(1320, 940); nativeTheme.themeSource = 'dark';
    win.webContents.on('console-message', e => { if (String(e.level) === 'error') check('page error: ' + e.message, false); });
    const js = c => win.webContents.executeJavaScript(`(async()=>{const q=s=>document.querySelector(s),qa=s=>[...document.querySelectorAll(s)],w=ms=>new Promise(r=>setTimeout(r,ms)),seen=()=>qa('#shelf .game').map(x=>+x.dataset.id);${c}})()`, true);
    const shot = async n => { await wait(900); for (let i = 0; i < 2; i++) { win.webContents.invalidate(); await win.webContents.capturePage(); await wait(300); } fs.writeFileSync(path.join(out, n + '.png'), (await win.webContents.capturePage()).toPNG()); };
    // everything gets a length, so the dates can be worked out
    await js(`const T=Object.fromEntries(games.map(g=>[g.id,{h:Math.round(g.min*1.5)+600,n:g.min*2+1200,c:g.min*3+2400}])),keep=take;window.take=v=>{keep(v);info.times=T;info.story={}};info.times=T;info.story={};
      const g=[...games].filter(g=>g.hero&&g.min>120&&!noEnd(g)&&!versus(g)).sort((a,b)=>b.last-a.last);[window.a,window.b]=g.map(x=>x.id);window.Q=g.slice(2,8).map(x=>x.id);
      await change('',()=>{setSlot(a,'main');setSlot(b,'cozy');S.queue=[...Q]});location.hash='library';await w(300);A.filter('queue');await w(200)`);
    check('the tabs', await js(`return qa('.chips [data-a=filter]').map(x=>x.textContent).join()==='All,Playing,Backlog,Finished,Hidden'`));
    check('three up next, the rest after that', await js(`return qa('.soon li').length===3&&qa('.later li').length===3&&q('.later b').textContent==='4'`)); await shot('backlog');
    check('start dates run in order', await js(`const D=starts(Q.slice(0,3));return D.every(Boolean)&&+D[0]<+D[1]&&+D[1]<+D[2]&&qa('.soon li').every((x,i)=>x.textContent.includes(until(D[i])))`));
    check('and use the same time left as the label', await js(`return Q.slice(0,3).every((id,i)=>qa('.soon li')[i].textContent.toLowerCase().includes('about '+hrs(planLeft(id))))&&gap(starts(Q.slice(0,3))[1],starts(Q.slice(0,3))[0])===daysFor(planLeft(Q[0]),finish().wk)`));
    await js(`q('.later [data-a=top]').click();await w(300)`); check('a game can jump to the top', await js(`return S.queue.join()===[Q[3],Q[0],Q[1],Q[2],Q[4],Q[5]].join()`));
    await js(`q('.soon [data-a=down]').click();await w(300)`); check('and move down one', await js(`return S.queue[0]===Q[0]&&S.queue[1]===Q[3]`));
    await js(`qa('.soon [data-a=up]')[1].click();await w(300)`); check('and up one', await js(`return S.queue[0]===Q[3]`)); check('the ends can’t move further', await js(`return q('.soon [data-a=up]').disabled&&qa('.later [data-a=down]').at(-1).disabled`));
    await js(`q('.later [data-a=unqueue]').click();await w(300)`); check('a game can be taken out', await js(`return S.queue.length===5&&!S.queue.includes(Q[2])`));

    // dragging, and the first three
    await js(`window.pull=async(i,j)=>{const L=qa('[data-drag]'),dt=new DataTransfer(),ev=(t,x)=>x.dispatchEvent(new DragEvent(t,{bubbles:true,cancelable:true,dataTransfer:dt}));ev('dragstart',L[i]);const ok=!ev('dragover',L[j]),line=L[j].className;ev('drop',L[j]);ev('dragend',L[i]);await w(300);return ok&&line};window.was=[...S.queue]`);
    check('dragging down lands after the game it’s dropped on', await js(`const l=await pull(0,3);return l==='after'&&S.queue.join()===[was[1],was[2],was[3],was[0],was[4]].join()`));
    check('dragging up lands before it', await js(`const l=await pull(3,0);return l==='before'&&S.queue.join()===was.join()`));
    check('dropping a game on itself does nothing', await js(`const l=await pull(1,1);return !l&&S.queue.join()===was.join()&&!q('.held,.before,.after')`));
    await js(`qa('.soon [data-a=unqueue]')[1].click();await w(300)`); check('one of the first three can be taken out', await js(`return S.queue.length===4&&!S.queue.includes(was[1])`));

    // a game's details, and finished covers
    check('the rarely used buttons wait under More', await js(`A.open(S.queue[0]);await w(200);const v=x=>x.checkVisibility(),h=q('#dlg [data-a=hide]'),n=[...q('#dlg').querySelectorAll('.btn')].filter(v).length,was=v(h);qa('#dlg summary').at(-1).click();await w(100);return !was&&v(h)&&n<=6&&qa('#dlg [data-a=close]').length===1`)); await shot('details');
    await js(`q('#dlg').close();window.f=S.queue[0];await change('',()=>finished(f));A.filter('finished');await w(300)`); check('a finished cover is marked once', await js(`const c=q('.tick[data-id="'+f+'"]').closest('.card');return c.querySelector('.flag').textContent==='Finished'&&(c.matches(':hover')||getComputedStyle(c.querySelector('.tick')).opacity==='0')`));

    // the Started filter
    await js(`await change('',()=>{for(const g of games)if(!slotOf(g.id))meta(g.id,{st:''});S.queue=Q.slice(0,4)});A.filter('all');A.only('begun');shown=5000;q('#shelf').innerHTML=shelf();await w(200)`);
    check('Started lists every one, and only those', await js(`const L=seen(),want=games.filter(g=>g.min>0&&!slotOf(g.id)&&!M(g.id).skip&&!allFins(g.id).length).map(g=>g.id);return L.length===new Set(L).size&&L.length===want.length&&want.every(i=>L.includes(i))&&!L.includes(a)&&L.includes(Q[0])`)); await shot('begun');
    await js(`A.filter('hidden');await w(100)`); check('the filter only shows in All', await js(`return !q('.only [data-id=begun]')`)); await js(`A.filter('all');A.only('begun');await w(100)`);

    // hiding
    await js(`A.open(Q[5]);await w(100);q('#dlg [data-a=hide]').click();await w(300)`); check('one game can be hidden', await js(`return status(G(Q[5]))==='aside'&&!seen().includes(Q[5])`));
    await js(`A.filter('hidden');await w(100)`); check('and is in Hidden', await js(`return seen().join()===String(Q[5])`)); check('a hidden game isn’t suggested', await js(`return !makeSuggestions('main').some(x=>x.g.id===Q[5])`));
    await js(`A.open(Q[5]);await w(100);q('#dlg [data-a=unhide]').click();await w(300)`); check('and can come back', await js(`return M(Q[5]).st===''&&!seen().length`));
    await js(`A.filter('all');await w(100);window.P=piles();q('[data-a=tidy]').click();await w(100)`); check('no game is in two groups, and your picks are in none', await js(`const L=P.flatMap(p=>p.L.map(g=>g.id));return L.length>0&&new Set(L).size===L.length&&!L.some(i=>slotOf(i)||S.queue.includes(i))`)); await shot('groups');
    await js(`q('[data-a=pile]').click();await w(100)`); check('nothing starts ticked', await js(`return qa('.ticks input').length>0&&!q('.ticks input:checked')`)); await js(`q('[data-a=hidepile]').click();await w(100)`); check('and nothing is hidden until you tick it', await js(`return q('#dlg').open&&!games.some(g=>status(g)==='aside')`));
    await js(`window.t=+q('.ticks input').value;q('.ticks input').click()`); await shot('ticks'); await js(`q('[data-a=hidepile]').click();await w(300)`); check('only the ticked game is hidden', await js(`return games.filter(g=>status(g)==='aside').map(g=>g.id).join()===String(t)`));
    await js(`await change('',()=>meta(Q[4],{st:'done'}));A.filter('hidden');await w(100)`); check('Not for me games are there under their own heading', await js(`return qa('#shelf h2').map(x=>x.textContent).join()==='Hidden for now,Not for me'`)); await shot('hidden');
    await js(`A.queue(t);await w(300)`); check('putting a hidden game in the backlog brings it back', await js(`return status(G(t))==='queue'&&M(t).st===''`));

    // when your main game ends
    await js(`location.hash='now';await w(300);await change('Finished',()=>finished(a));await w(300)`); check('finishing your main game offers the first in your backlog', await js(`return q('#dlg').open&&q('#toast').hidden&&q('.nextup h3').textContent===G(Q[0]).t&&/You finished/.test(q('#dlg').textContent)`)); await shot('next');
    check('and it fits without scrolling', await js(`return q('#dlg').scrollHeight<=q('#dlg').clientHeight+1`));
    await js(`q('[data-a=undonext]').click();await w(300)`); check('it can be undone from there', await js(`return S.main===a&&status(G(a))==='playing'&&!q('#dlg').open`));
    await js(`await change('Finished',()=>finished(a));await w(300);q('.nextup [data-a=pick]').click();await w(300)`); check('one click makes it your main game', await js(`return S.main===Q[0]&&!S.queue.includes(Q[0])&&!q('#dlg').open`));
    await js(`await change('',()=>{S.queue=[]});await change('Finished',()=>finished(Q[0]));await w(300)`); check('with an empty backlog nothing pops up', await js(`return !S.main&&!q('#dlg').open`));
    await js(`window.kept=JSON.stringify(S);await change('',()=>{S.log=[];S.picks=[];for(const k in S.meta)S.meta[k]={}});location.hash='stats';await w(300)`); check('with nothing played, Stats says how it fills in', await js(`return q('#view h1').textContent==='Nothing to show yet'&&!q('.plot,.figs')`)); await shot('stats-empty');
    await js(`await change('',()=>{S={...JSON.parse(kept),rev:S.rev}})`);
    check('saved to disk', JSON.parse(fs.readFileSync(path.join(out, 'unhop.json'), 'utf8')).main === 0);
    await js(`await change('',()=>{setSlot(a,'main');S.queue=Q.slice(0,5)});location.hash='library';A.filter('queue')`); win.setSize(600, 900); await wait(500); check('no sideways scroll when narrow', await js('return document.documentElement.scrollWidth<=innerWidth')); await shot('narrow');
  } catch (e) { check(String(e), false); }
  app.exit(bad ? 1 : 0);
});
