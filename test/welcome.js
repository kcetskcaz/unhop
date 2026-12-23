// First-run setup and the tips after it, with made-up games and throwaway save data. Doesn't need Steam. Give it an empty UNHOP_DATA folder.
const { app, BrowserWindow, nativeTheme } = require('electron'), fs = require('node:fs'), path = require('node:path');
const out = process.env.UNHOP_DATA; if (!out) { console.error('Set UNHOP_DATA first'); process.exit(1); }
let login = false; app.getLoginItemSettings = () => ({ openAtLogin: login }); app.setLoginItemSettings = o => { login = o.openAtLogin; }; // never the real startup setting
const game = (id, t, min, days, o) => ({ id, t, min, last: min ? Math.floor(Date.now() / 1000 - days * 86400) : 0, inst: true, cozy: false, tags: [4182, 122], ...o });
const LIB = [game(1, 'Hollow Tides', 600, 4), game(2, 'Emberfall', 500, 9), game(3, 'Mossy Hollow', 900, 2, { cozy: true }), game(4, 'Tea & <i>Lanterns</i>', 0, 0, { cozy: true }), game(5, 'Endless Arena', 9000, 1, { tags: [3859, 1775] }), ...[...Array(12)].map((_, i) => game(20 + i, 'Made-up Game ' + i, 0, 0))];
let found = false; Object.assign(require('../lib/steam'), { findSteam: async () => found ? out : null, runningApp: async () => 0, readLibrary: () => ({ games: LIB.map(g => ({ ...g })), art: new Map(), family: null }), readLog: () => ({ done: [], open: new Map() }), accountOf: () => '' });
require('../lib/milestones').readList = () => null; require('../lib/store').tags = async () => ({}); require('../main.js');
const wait = ms => new Promise(r => setTimeout(r, ms)); setTimeout(() => { console.log('FAIL timed out'); app.exit(2); }, 80e3);
app.whenReady().then(async () => {
  let bad = 0; const check = (n, ok) => { if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', n); };
  try {
    await wait(1500); const win = BrowserWindow.getAllWindows()[0]; win.setPosition(-5000, 0); nativeTheme.themeSource = 'dark';
    win.webContents.on('console-message', e => { if (String(e.level) === 'error') check('page error: ' + e.message, false); });
    const js = c => win.webContents.executeJavaScript(`(async()=>{const q=s=>document.querySelector(s),qa=s=>[...document.querySelectorAll(s)],w=ms=>new Promise(r=>setTimeout(r,ms)),press=async a=>{q('#dlg [data-a='+a+']').click();await w(250)},title=()=>q('#dlg').open?q('#dt').textContent:'';${c}})()`, true);
    const shot = async n => { await wait(500); win.webContents.invalidate(); await win.webContents.capturePage(); await wait(250); fs.writeFileSync(path.join(out, n + '.png'), (await win.webContents.capturePage()).toPNG()); };
    const saved = () => JSON.parse(fs.readFileSync(path.join(out, 'unhop.json'), 'utf8')), title = () => js('return title()');

    check('without Steam, setup says so', /can’t see any Steam games/.test(await title()) && await js(`return /not found on this PC/.test(q('#dlg').textContent)`)); await shot('no-steam');
    await js(`await press('close')`); check('closing it then leaves setup for next time', await js(`return S.settings.setup&&!q('#dlg').open`));
    await js(`A.setup();q('#dlg [data-a=suretry]').click();await w(700)`); check('trying again without Steam stays put', /can’t see/.test(await title()));
    found = true; await js(`q('#dlg [data-a=suretry]').click();await w(700)`); check('and carries on once Steam is there', /want to finish/.test(await title()));

    check('nothing is picked for you', await js(`return q('[data-a=sunext]').disabled&&!q('#supicks [aria-pressed=true]')`));
    check('games to finish come first, up to ten', await js(`const n=qa('#supicks button').map(b=>+b.dataset.id);return n.length===10&&n[0]===1&&n[1]===2&&!n.includes(3)&&!n.includes(5)`));
    const type = t => js(`q('#suq').value=${JSON.stringify(t)};q('#suq').dispatchEvent(new Event('input',{bubbles:true}))`);
    await type('arena'); check('search covers the rest', await js(`return qa('#supicks button').length===1&&q('#supicks button').dataset.id==='5'`)); await type('zzz'); check('and says when nothing matches', await js(`return /No games match/.test(q('#supicks').textContent)`)); await type('');
    await js(`q('#dlg').dispatchEvent(new MouseEvent('click',{bubbles:true}))`); check('a click beside the popup doesn’t close it', /want to finish/.test(await title()));
    await js(`q('#supicks [data-id="1"]').click()`); await shot('step1'); await js(`await press('sunext')`);
    check('Next saves your main game and asks for a cozy one', saved().main === 1 && /cozy game/.test(await title()) && await js(`return q('#dlg').textContent.includes('too tired for Hollow Tides')`));
    check('only cozy games are offered', await js(`return qa('#supicks button').map(b=>b.dataset.id).join()==='3,4'`)); check('names are shown as text', await js(`return !q('#supicks i')`));
    await js(`await press('suback')`); check('Back keeps your pick', await js(`return q('#supicks [aria-pressed=true]').dataset.id==='1'`));
    await js(`q('#supicks [data-id="2"]').click();await press('sunext')`); check('changing your mind doesn’t park anything or count as a hop', await js(`return S.main===2&&!M(1).parked&&hops(S.picks,[],0,BRIEF).count===0`));
    await js(`await press('susuggest')`); await shot('suggest'); check('suggestions open from setup', /Cozy games to try/.test(await title())); await js(`await press('close')`); check('and closing them comes back', /Pick a cozy/.test(await title()));
    await js(`await press('susuggest');q('#dlg [data-a=pick]').click();await w(300)`); check('picking a suggestion moves on', /Now go play/.test(await title()) && saved().cozy > 0);
    await js(`await press('suback');q('#supicks [data-id="3"]').click()`); await shot('step2'); await js(`await press('sunext')`); await shot('step3');
    check('Start with Windows is offered, already on', await js(`return q('#su-login').checked`) && !login);
    await js(`S.log.push({id:77,g:2,at:Date.now()-9e5,m:15,did:'',next:''});askFor(77);await w(400)`); check('a game closing doesn’t interrupt setup', /Now go play/.test(await title()));
    await js(`await press('sudone')`); check('Done turns it on and setup is over', login && saved().settings.setup === false && saved().cozy === 3); await wait(600); check('then the note for that game is asked for', /^You played Emberfall/.test(await title())); await js(`q('#dlg').close()`);

    await js(`filter='all';location.hash='library';await w(300)`); check('Library has a tip', await js(`return q('.tipbar').textContent.includes('backlog')`)); await shot('tip-library'); await js(`q('.tipbar button').click();await w(300)`); check('Got it puts it away for good', await js(`return !q('.tipbar')`) && saved().settings.tips.join() === 'stats');
    await js(`location.hash='stats';await w(300)`); check('Stats has one too', await js(`return /A hop is/.test(q('.tipbar').textContent)`)); await shot('tip-stats');
    await js(`q('.tipbar button').click();await w(300);location.hash='now';A.settings();await press('setupagain')`); check('Settings opens it again, with your picks and the tips', await js(`return /want to finish/.test(title())&&q('#supicks button').getAttribute('aria-pressed')==='true'&&S.settings.tips.length===2`));
    login = false; await js(`info.login=false;q('#supicks [data-id="1"]').click();await press('sunext')`); check('swapping a game you had parks it', await js(`return S.main===1&&M(2).parked>0`)); await js(`await press('suskip')`); check('Start with Windows shows how it is now', await js(`return !q('#su-login').checked`));
    for (const [W, H] of [[1320, 880], [800, 700], [420, 700]]) { win.setSize(W, H); await wait(300); for (const n of [1, 2, 3]) { await js(`setupPage(${n});await w(100)`); check(`step ${n} fits at ${W}`, await js(`const d=q('#dlg');return d.scrollWidth<=d.clientWidth&&qa('#dlg .btn').every(b=>b.getBoundingClientRect().right<=d.getBoundingClientRect().right)`)); if (W === 420) await shot(`narrow-${n}`); } }
    win.setSize(1320, 880); await js(`q('#dlg').close();await w(300)`); check('closing it early ends setup', await js(`return !q('#dlg').open&&!su`));
    nativeTheme.themeSource = 'light'; await js(`A.setup();q('#supicks button').click()`); await shot('light'); await js(`q('#dlg').close();await w(200)`);

    const old = path.join(out, 'old.json'); fs.writeFileSync(old, JSON.stringify({ v: 1, rev: 3, main: 1, cozy: 0, queue: [], meta: {}, log: [], rel: [], settings: { popup: true } })); process.env.UNHOP_PICK = old;
    await js(`await A.restore();await press('restoreyes')`); check('data from before setup existed gets neither setup nor tips', await js(`return S.main===1&&S.settings.setup===false&&S.settings.tips.length===0`));
  } catch (e) { check(String(e.stack || e), false); }
  app.exit(bad ? 1 : 0);
});
