// Settings: the groups, every switch, backups, IGDB and the version under About, with throwaway save data. Doesn't need Steam. Run like smoke.js.
const { app, BrowserWindow, nativeTheme } = require('electron'), fs = require('node:fs'), path = require('node:path');
const out = process.env.UNHOP_DATA; if (!out) { console.error('Set UNHOP_DATA first'); process.exit(1); }
let login = false; app.getLoginItemSettings = () => ({ openAtLogin: login }); app.setLoginItemSettings = o => { login = o.openAtLogin; }; // never the real startup setting
require('../lib/steam').runningApp = async () => 0; require('../main.js');
const wait = ms => new Promise(r => setTimeout(r, ms)); setTimeout(() => { console.log('FAIL timed out'); app.exit(2); }, 60e3);
app.whenReady().then(async () => {
  let bad = 0; const check = (n, ok) => { if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', n); };
  try {
    await wait(1500); const win = BrowserWindow.getAllWindows()[0]; win.setPosition(-5000, 0); nativeTheme.themeSource = 'dark';
    win.webContents.on('console-message', e => { if (String(e.level) === 'error') check('page error: ' + e.message, false); });
    const js = c => win.webContents.executeJavaScript(`(async()=>{const q=s=>document.querySelector(s),qa=s=>[...document.querySelectorAll(s)],w=ms=>new Promise(r=>setTimeout(r,ms));${c}})()`, true);
    const shot = async n => { await wait(500); win.webContents.invalidate(); await win.webContents.capturePage(); await wait(250); fs.writeFileSync(path.join(out, n + '.png'), (await win.webContents.capturePage()).toPNG()); };
    const saved = () => JSON.parse(fs.readFileSync(path.join(out, 'unhop.json'), 'utf8')).settings;
    // two games from a pretend Steam family, kept through every save
    await js(`await change('',()=>{S.log=[{id:1,g:5,at:Date.now()-36e5,m:40,did:'x',next:''}]});const keep=take;window.fam=2;window.take=v=>{keep(v);info.family=fam};info.family=fam;A.settings();await w(200)`);
    check('five groups, in order', await js(`return qa('.prefs h3').map(x=>x.textContent).join()==='Notes and reminders,Library,Startup and backups,Keyboard shortcuts,About'`));
    check('About has the version from package.json', await js(`return q('#about h4').textContent`) === 'Version ' + require('../package.json').version);
    check('and where your data is', (await js(`return q('#about p').textContent`)).endsWith(app.getPath('userData')));
    for (const k of ['popup', 'popupAll', 'remind', 'week', 'family']) {
      const was = await js(`return S.settings.${k}`); await js(`q('label[for=s-${k}]').click();await w(250)`); const flip = saved()[k];
      await js(`q('#s-${k}').click();await w(250)`); check(`the ${k} switch saves on and off`, flip === !was && saved()[k] === was);
    }
    await js(`A.settings();q('#s-popup').click();await w(200)`); check('asking about every game needs asking to be on', await js(`return q('#s-popupAll').disabled`));
    await js(`A.settings();await w(50)`); check('and still does when Settings is opened again', await js(`return q('#s-popupAll').disabled&&q('#s-popupAll').checked`)); await js(`q('#s-popup').click();await w(200)`); check('then comes back', await js(`return !q('#s-popupAll').disabled`));
    await js(`q('#s-login').click();await w(200)`); check('Start with Windows is passed on', login === true && await js(`return info.login`));
    await js(`info.family=null;A.settings()`); check('family games are locked on when Unhop can’t tell', await js(`return q('#s-family').disabled&&q('#s-family').checked`)); await js(`info.family=0;A.settings()`); check('and hidden when there are none', await js(`return !q('#s-family')`));
    await js(`info.igdb=false;A.settings();q('[data-a=igdb]').click();await w(100)`); check('IGDB can be connected from here', await js(`return q('#dt').textContent==='Connect IGDB'`)); await js(`info.igdb=true;A.settings()`); check('or disconnected', await js(`return !!q('[data-a=unigdb]')`)); await js(`info.igdb=false`);
    const dir = path.join(out, 'a long folder name for backups'); fs.mkdirSync(dir); process.env.UNHOP_PICK = dir; await js(`A.settings();q('[data-a=backupdir]').click();await w(500)`);
    check('backups start, and offer the other actions', await js(`return /Last saved today/.test(q('#backups').textContent)&&['backupnow','backupdir','backupoff','restore'].every(a=>q('#backups + .row [data-a='+a+']'))`));
    for (const [W, H] of [[1320, 880], [800, 700], [420, 700]]) {
      win.setSize(W, H); await wait(400); await js(`info.family=fam;A.settings();await w(200)`); await shot('settings-' + W);
      check('nothing sticks out sideways at ' + W, await js(`const d=q('#dlg');return d.scrollWidth<=d.clientWidth&&qa('.prefs .btn').every(b=>b.getBoundingClientRect().right<=b.closest('.panel').getBoundingClientRect().right)`));
      check('the close button is clear at ' + W, await js(`const b=q('.shut button').getBoundingClientRect();return qa('.prefs h2,.prefs h3,.prefs label').every(e=>{const r=document.createRange();r.selectNodeContents(e);return ![...r.getClientRects()].some(c=>c.right>b.left&&c.left<b.right&&c.bottom>b.top&&c.top<b.bottom)})`));
    }
    await js(`q('[data-a=backupoff]').click();await w(300)`); check('backups can be stopped', !saved().backupDir);
    await js(`q('.shut button').click()`); check('the X closes it', await js(`return !q('#dlg').open`));
  } catch (e) { check(String(e.stack || e), false); }
  app.exit(bad ? 1 : 0);
});
