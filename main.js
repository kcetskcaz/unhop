const { app, BrowserWindow, Tray, Menu, Notification, nativeImage, ipcMain, nativeTheme, protocol, net, screen, shell, safeStorage, dialog } = require('electron');
const fs = require('node:fs'), path = require('node:path'), { pathToFileURL } = require('node:url');
const steam = require('./lib/steam'), { fresh, tick, importHistory, addDemos, reconcile, isSlot } = require('./lib/sessions'), store = require('./lib/store'), lengths = require('./lib/lengths'), milestones = require('./lib/milestones'), week = require('./ui/week'), backups = require('./lib/backup'), updates = require('./lib/update');
const { version } = require('./package.json'); // the only place the version number is kept; build.js copies it into the built app

if (process.env.UNHOP_DATA) app.setPath('userData', process.env.UNHOP_DATA); // separate data for testing
if (!app.requestSingleInstanceLock()) app.quit();
app.setAppUserModelId(process.execPath);
protocol.registerSchemesAsPrivileged([{ scheme: 'art', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } }]);

const FILE = path.join(app.getPath('userData'), 'unhop.json');
let win, tray, panel = null, panelHid = 0, panelWanted = false, quitting = false, dir = null, games = [], art = new Map(), family = 0, syncedAt = 0, problem = '';
let themed = 'system'; // the theme the windows are using now
let S = load(); applyTheme();
S.picks ||= S.main || S.cozy ? [{ at: Date.now(), main: S.main, cozy: S.cozy }] : []; // history of your two games, for the focus score

/* Completion times: kept apart from your notes, with the IGDB codes encrypted by Windows for this account only */
const LEN = path.join(app.getPath('userData'), 'lengths.json'), KEYS = path.join(app.getPath('userData'), 'igdb.key');
let L = { at: 0, asked: [], times: {} }; try { L = { ...L, ...JSON.parse(fs.readFileSync(LEN, 'utf8')) }; } catch { /* none yet */ }
const keys = () => { try { return JSON.parse(safeStorage.decryptString(fs.readFileSync(KEYS))); } catch { return null; } };
let fetching = false;
async function refreshLengths(k = keys(), force) {
  if (!k || fetching) return; fetching = true;
  try {
    const stale = force || Date.now() - L.at > 14 * 864e5, had = new Set(L.asked), ids = games.filter(g => !g.demo).map(g => g.id).filter(i => stale || !had.has(i));
    if (!ids.length) return;
    const t = await lengths.lookup(k, ids);
    L = { at: stale ? Date.now() : L.at, asked: [...(stale ? [] : L.asked), ...ids], times: { ...L.times, ...t } };
    fs.writeFileSync(LEN, JSON.stringify(L)); push();
  } finally { fetching = false; }
}

/* Story progress: worked out from Steam achievements. Only the counts go to the page, so nothing can spoil the story. */
const MIL = path.join(app.getPath('userData'), 'milestones.json');
let shares = {}, story = {}, earned = {}, asking = false; try { shares = JSON.parse(fs.readFileSync(MIL, 'utf8')) || {}; } catch { /* none yet */ }
function readStory() { // returns the games whose percentages are missing or over a month old
  const need = [], now = {}, account = steam.accountOf(dir); earned = {};
  for (const g of games) {
    // Finished games need no progress bar, but ones played lately still show what each session earned.
    const st = S.meta[g.id]?.st, over = st === 'finished'; if (!g.min || st === 'done' || (over && Date.now() - g.last * 1000 > 60 * 864e5)) continue;
    const list = milestones.readList(dir, account, g.id); if (!list?.some(milestones.isEnd)) continue;
    const s = shares[g.id]; if (!s || Date.now() - s.at > 30 * 864e5) need.push(g.id);
    const x = s && milestones.storyOf(list, s.p); if (!x) continue;
    const { times, ...counts } = x; earned[g.id] = times; if (!over) now[g.id] = counts;
  }
  story = now; return need;
}
async function refreshStory() {
  let need = []; try { need = readStory(); } catch (e) { story = {}; console.error('milestones:', e.message); }
  if (!need.length || asking) return; asking = true;
  try {
    let got = 0; await Promise.all([1, 2, 3, 4].map(async () => { while (need.length) { const id = need.shift(); try { shares[id] = { at: Date.now(), p: await milestones.shares(id) }; got++; } catch { /* offline or no answer; hours are used until the next sync */ } } }));
    if (got) { fs.writeFileSync(MIL, JSON.stringify(shares)); readStory(); push(); }
  } catch (e) { console.error('milestones:', e.message); } finally { asking = false; }
}

/* Saved data: written to a temporary file first, with one backup kept */
function whole(s) { return { ...fresh(), ...s, settings: { ...fresh().settings, setup: false, tips: [], ...s.settings } }; } // fills in anything added since it was saved. Setup and tips are only for new users
function load() {
  let lost = false;
  for (const f of [FILE, FILE + '.bak']) {
    let s; try { s = JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { if (e.code !== 'ENOENT') lost = true; continue; }
    if (s?.v === 1) { s = whole(s); if (s.live) s.live.away = true; return s; } lost = true; // Unhop closed while a game was open: Steam's log fills in the rest
  }
  // Unreadable files are set aside before starting empty, never saved over.
  if (lost) for (const f of [FILE, FILE + '.bak']) if (fs.existsSync(f)) fs.copyFileSync(f, f + '.unreadable-' + Date.now());
  return fresh();
}
// Your theme choice colors both windows and their title bars. Only set when it changes.
function applyTheme() { const t = ['light', 'dark'].includes(S.settings.theme) ? S.settings.theme : 'system'; if (t !== themed) nativeTheme.themeSource = themed = t; }
const paper = () => nativeTheme.shouldUseDarkColors ? '#181a1f' : '#ffffff'; // what a window shows before its page is drawn
nativeTheme.on('updated', () => { for (const w of [win, panel]) if (w && !w.isDestroyed()) w.setBackgroundColor(paper()); });
function save() {
  applyTheme();
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  fs.writeFileSync(FILE + '.tmp', JSON.stringify(S, null, 1));
  if (fs.existsSync(FILE)) fs.copyFileSync(FILE, FILE + '.bak');
  fs.renameSync(FILE + '.tmp', FILE);
}
const TAGS = path.join(app.getPath('userData'), 'tags.json');
let tags = { at: 0, names: {} }; try { tags = { ...tags, ...JSON.parse(fs.readFileSync(TAGS, 'utf8')) }; } catch { /* none yet */ }
async function refreshTags() { if (Date.now() - tags.at < 30 * 864e5) return; try { tags = { at: Date.now(), names: await store.tags() }; fs.writeFileSync(TAGS, JSON.stringify(tags)); push(); } catch { /* offline; try again next time */ } }
const view = () => ({ story, earned, tags: tags.names, times: L.times, igdb: fs.existsSync(KEYS), S, games, family, syncedAt, problem, login: app.getLoginItemSettings({ args: ['--hidden'] }).openAtLogin, version, update: up, home: app.getPath('userData') });
const push = extra => { if (win && !win.isDestroyed()) win.webContents.send('state', { ...view(), ...extra }); if (panel?.isVisible()) panel.webContents.send('state'); };
const changed = extra => { S.rev++; save(); push(extra); };
const name = id => [...games, ...(S.own || [])].find(g => g.id === id)?.t || 'this game';
const nextOf = id => [...S.log].sort((a, b) => b.at - a.at).find(l => l.g === id && l.next && l.at >= (S.meta[id]?.over?.at || 0))?.next || S.meta[id]?.back || '';

function sync() {
  try {
    if (!dir) throw new Error('Steam was not found on this PC');
    ({ games, art, family } = steam.readLibrary(dir)); syncedAt = Date.now(); problem = '';
    const log = steam.readLog(dir); addDemos(S, log.done, id => games.some(g => g.id === id && g.demo)); importHistory(S, log.done, id => games.some(g => g.id === id));
    reconcile(S, games, Date.now(), log.open); refreshStory(); changed();
    refreshLengths().catch(e => console.error('lengths:', e.message));
  } catch (e) { problem = e.message; push(); }
}

function show(extra) {
  if (!win) createWindow(); if (win.isMinimized()) win.restore();
  // Windows may refuse to bring a background app forward, so go on top for a moment.
  win.setAlwaysOnTop(true); win.show(); win.moveTop(); app.focus({ steal: true }); win.focus(); win.setAlwaysOnTop(false);
  if (!win.isFocused()) { win.flashFrame(true); win.once('focus', () => win.flashFrame(false)); }
  if (extra) push(extra);
}
function notify(title, body, onClick) {
  if (!Notification.isSupported() || process.env.UNHOP_DATA) return; // test copies stay quiet
  const n = new Notification({ title, body, silent: true }); n.on('click', onClick || (() => show())); n.show();
}

const hm = m => m < 60 ? m + ' min' : Math.floor(m / 60) + 'h' + (m % 60 ? ' ' + (m % 60) + 'm' : '');
// The Sunday check-in, once a week, never while a game is open. A week with nothing played gets none.
function checkIn(now = Date.now()) {
  const w = week.recapWeek(now); if (!S.settings.week || S.live || !w || S.weekTold === w) return;
  const { by, tot } = week.weekMinutes(S.log, w, week.weekEnd(w)); S.weekTold = w; changed(); if (!tot) return;
  notify('Your week in Unhop', `${hm(tot)} played since Monday${S.main && by[S.main] ? `, ${hm(by[S.main])} of it on ${name(S.main)}` : ''}. Open Unhop to see how it went.`, () => show({ open: 'week' }));
}

let strange = 0; // a running game the library doesn't know yet, already looked for once
let busy = false, beats = 0, owed = []; // sessions still to ask about
async function watch() {
  if (busy) return; busy = true;
  try {
    const now = await steam.runningApp();
    if (now && now !== strange && !games.some(g => g.id === now)) { strange = now; sync(); } // installed since the last sync, as demos often are
    const was = !!S.live, r = tick(S, now, Date.now(), id => games.some(g => g.id === id), id => dir && steam.readLog(dir).open.get(id) || 0);
    if (r.started && S.settings.remind) {
      const nx = nextOf(r.started);
      if (isSlot(S, r.started)) { if (nx) notify('Next in ' + name(r.started), nx); }
      else if (S.main) notify(name(r.started) + ' isn’t one of your two games', nextOf(S.main) ? `In ${name(S.main)} you were about to: ${nextOf(S.main)}` : `${name(S.main)} is your main game.`);
    }
    if (r.started || r.stopped) changed(r.stopped && !r.ended ? { say: name(r.stopped) + ' was open for under 2 minutes, so it wasn’t logged' } : undefined);
    else if (S.live && win && !win.isDestroyed()) win.webContents.send('live', S.live);
    if (r.started || r.stopped) beats = 0;
    else if (was && ++beats % 10 === 0) save(); // keep the timer safe if the PC loses power
    if (r.ended && S.settings.popup && (S.settings.popupAll || isSlot(S, r.ended.g))) owed.push(r.ended.id);
    if (owed.length && !S.live) { const ids = owed; owed = []; for (const ask of ids) show({ ask }); } // never cover a game that was opened straight after
    if (r.stopped) setTimeout(sync, 15e3);
    checkIn();
  } catch (e) { console.error(e); } finally { busy = false; }
}

const ICON = path.join(__dirname, 'ui', 'unhop.ico'); // every size from 16 to 256; drawn by tools/icons.js
function createWindow() {
  win = new BrowserWindow({ width: 1320, height: 880, minWidth: 420, minHeight: 560, show: false, title: 'Unhop', icon: ICON, backgroundColor: paper(), autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false } });
  win.removeMenu();
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', e => e.preventDefault());
  win.loadFile(path.join(__dirname, 'ui', 'index.html'));
  win.on('close', e => { if (quitting) return; e.preventDefault(); win.hide(); if (!S.settings.trayTold) { S.settings.trayTold = true; changed(); notify('Unhop is still watching for games', 'Find it in the tray by the clock. Right-click it to quit.'); } });
}

/* The panel by the clock: made the first time you click the tray icon, and put away when you click elsewhere. */
function togglePanel() {
  if (panel?.isVisible() || Date.now() - panelHid < 300) return hidePanel(); // the click that closes it reaches the icon just after the panel loses focus
  panelWanted = true; if (panel) return panel.webContents.send('state');
  panel = new BrowserWindow({ width: 400, height: 420, show: false, frame: false, resizable: false, maximizable: false, minimizable: false, fullscreenable: false, skipTaskbar: true, alwaysOnTop: true, title: 'Unhop', icon: ICON, backgroundColor: paper(),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false } });
  panel.webContents.setWindowOpenHandler(() => ({ action: 'deny' })); panel.webContents.on('will-navigate', e => e.preventDefault());
  panel.on('blur', () => { if (panel?.isVisible()) hidePanel(); }); panel.on('closed', () => { panel = null; });
  panel.loadFile(path.join(__dirname, 'ui', 'tray.html'));
}
function hidePanel() { panelWanted = false; panelHid = Date.now(); panel?.hide(); }
// Above the tray icon, and always fully on that screen, wherever the taskbar is
function placePanel(h) {
  const t = tray.getBounds(), a = screen.getDisplayNearestPoint({ x: t.x, y: t.y }).workArea, w = 400, H = Math.min(h, a.height - 24), into = (v, lo, hi) => Math.round(Math.max(lo, Math.min(hi, v)));
  panel.setBounds({ x: into(t.x + t.width / 2 - w / 2, a.x + 12, a.x + a.width - w - 12), y: into(t.y > a.y + a.height / 2 ? a.y + a.height - H - 12 : a.y + 12, a.y + 12, a.y + a.height - H - 12), width: w, height: H });
}
const slotFor = id => { const g = id && [...games, ...(S.own || [])].find(g => g.id === id); return g ? { id, t: g.t, next: nextOf(id), min: g.min || S.log.some(l => l.g === id) ? 1 : 0, own: id < 0, inst: !!g.inst, art: g.hero ? 'hero' : g.head ? 'head' : '', pic: g.cover ? 'cover' : g.head ? 'head' : '', live: S.live?.g === id ? Math.floor(S.live.ms / 6e4) : null } : null; };
ipcMain.handle('panel', () => ({ main: slotFor(S.main), cozy: slotFor(S.cozy) }));
ipcMain.handle('panelFit', (_, h) => { if (!panel || !(h > 60)) return; placePanel(Math.round(h)); if (panelWanted && !panel.isVisible()) { panelWanted = false; panel.show(); panel.focus(); } });
ipcMain.handle('panelDo', (_, what) => { hidePanel(); if (what === 'open') show(); else if (what === 'note' || what === 'choose') show({ open: what }); });

// Achievements you've earned in one game. Asked for only when a page shows them.
ipcMain.handle('feats', (_, id) => { try { const list = games.some(g => g.id === id) && milestones.readList(dir, steam.accountOf(dir), id); return list ? milestones.earnedOf(list, shares[id]?.p) : []; } catch { return []; } });
// A web search in your own browser, only when you press the button for it
const LOOKS = { recap: 'story recap so far', guide: 'walkthrough guide' };
ipcMain.handle('look', (_, x) => { const g = [...games, ...(S.own || [])].find(g => g.id === x?.id); if (g && Object.hasOwn(LOOKS, x.what)) shell.openExternal('https://www.google.com/search?q=' + encodeURIComponent(g.t.replace(/[™®©]/g, '').trim() + ' ' + LOOKS[x.what])); });

ipcMain.handle('get', view);
// The page sends back the whole saved state; a stale copy is refused so it can't undo a session logged meanwhile.
ipcMain.handle('save', (_, next) => {
  if (!next || next.v !== 1 || next.rev !== S.rev) return view();
  S = { ...next, live: S.live, seen: S.seen, counted: S.counted, histTo: S.histTo, lastSync: S.lastSync, demos: S.demos, picks: S.picks, weekTold: S.weekTold, backupAt: S.backupAt, backupErr: S.backupErr, settings: { ...next.settings, backupDir: S.settings.backupDir }, rev: S.rev + 1 };
  const p = S.picks.at(-1), q = S.picks.at(-2), same = x => x && x.main === S.main && x.cozy === S.cozy;
  if (S.settings.setup && S.picks.length === 1 && !same(p) && Date.now() - p.at < 36e5) Object.assign(p, { at: Date.now(), main: S.main, cozy: S.cozy }); // still choosing in setup, so changing your mind isn't a hop
  else if (same(q) && !same(p) && Date.now() - p.at < 30e3) S.picks.pop(); // put straight back, as with Undo
  else if (p ? !same(p) : S.main || S.cozy) S.picks.push({ at: Date.now(), main: S.main, cozy: S.cozy, ...(p?.main && p.main !== S.main && S.meta[p.main]?.st === 'finished' ? { done: true } : {}) });
  save(); clearTimeout(soon); soon = setTimeout(keepCopy, Number(process.env.UNHOP_SOON) || 10e3); return view();
});
ipcMain.handle('sync', async () => { dir ||= await steam.findSteam(); sync(); return view(); }); // Steam may have been installed since Unhop opened
ipcMain.handle('play', (_, id) => games.some(g => g.id === id) && shell.openExternal('steam://rungameid/' + Number(id)));
ipcMain.handle('login', (_, on) => { app.setLoginItemSettings({ openAtLogin: !!on, args: app.isPackaged ? ['--hidden'] : [app.getAppPath(), '--hidden'] }); return view(); });
ipcMain.handle('connect', async (_, k) => {
  k = { id: String(k?.id || '').trim(), secret: String(k?.secret || '').trim() };
  try {
    if (!safeStorage.isEncryptionAvailable()) throw new Error('Windows can’t encrypt the codes on this account, so they weren’t saved.');
    await refreshLengths(k, true); fs.writeFileSync(KEYS, safeStorage.encryptString(JSON.stringify(k))); return view();
  } catch (e) { return { error: e.name === 'TimeoutError' || e.name === 'TypeError' ? 'Couldn’t connect. Check your internet connection and try again.' : e.message }; }
});
ipcMain.handle('disconnect', () => { fs.rmSync(KEYS, { force: true }); return view(); });
ipcMain.handle('hltb', (_, id) => { const g = [...games, ...(S.own || [])].find(g => g.id === id); if (g) shell.openExternal('https://howlongtobeat.com/?q=' + encodeURIComponent(g.t.replace(/[™®©]/g, '').trim())); });
ipcMain.handle('twitch', () => shell.openExternal('https://dev.twitch.tv/console/apps/create'));
ipcMain.handle('search', (_, q) => store.search(String(q).slice(0, 80)));
ipcMain.handle('details', (_, id) => store.details(Number(id)));

/* Backups: once a day to the folder you chose. A failed one is tried again every ten minutes. */
function backUp(now) {
  const dir = S.settings.backupDir; if (!dir || (!now && !S.backupErr && S.backupAt && backups.dayOf(S.backupAt) === backups.dayOf(Date.now()))) return;
  if (!S.log.length && !now) return; // nothing worth keeping, and never a reason to replace a fuller copy
  const was = S.backupErr;
  try { backups.write(dir, S); S.backupAt = Date.now(); S.backupErr = ''; changed(); } catch (e) { S.backupErr = e.code === 'ENOSPC' ? 'The drive is full.' : 'Unhop couldn’t write to that folder.'; console.error('backup:', e.message); if (was !== S.backupErr || now) changed(); }
}
// Ten seconds after your last change (UNHOP_SOON in tests), today's copy is brought up to date, so a note never waits for tomorrow. It's quiet unless it fails.
let soon = 0;
function keepCopy() {
  clearTimeout(soon); soon = 0; const dir = S.settings.backupDir; if (!dir || !S.log.length) return; const was = S.backupErr;
  try { backups.write(dir, S); S.backupAt = Date.now(); S.backupErr = ''; if (was) changed(); else { save(); if (win && !win.isDestroyed()) win.webContents.send('kept', S.backupAt); } } catch (e) { S.backupErr = e.code === 'ENOSPC' ? 'The drive is full.' : 'Unhop couldn’t write to that folder.'; console.error('backup:', e.message); if (was !== S.backupErr) changed(); }
}
// Only a folder or file picked in Windows' own window is used; the page can't name one.
const pick = async o => process.env.UNHOP_DATA ? process.env.UNHOP_PICK : (await dialog.showOpenDialog(win, o)).filePaths[0];
ipcMain.handle('backupDir', async () => {
  const d = await pick({ title: 'Choose where to keep Unhop backups', buttonLabel: 'Use this folder', defaultPath: S.settings.backupDir || process.env.OneDrive || app.getPath('documents'), properties: ['openDirectory', 'createDirectory'] });
  if (d) { S.settings.backupDir = backups.homeIn(d); backUp(true); } return view();
});
ipcMain.handle('backupNow', () => { backUp(true); return view(); });
ipcMain.handle('backupOff', () => { S.settings.backupDir = ''; S.backupErr = ''; changed(); return view(); });
let waiting = null; // a backup you picked, until you confirm it
ipcMain.handle('restorePick', async () => {
  const f = await pick({ title: 'Choose a backup', buttonLabel: 'Choose', defaultPath: S.settings.backupDir || app.getPath('documents'), properties: ['openFile'], filters: [{ name: 'Unhop backups', extensions: ['json'] }] });
  waiting = null; if (!f) return null; waiting = backups.read(f); if (!waiting) return { error: 'That file isn’t an Unhop backup.' };
  return { name: path.basename(f), sessions: waiting.log.length, notes: waiting.log.filter(l => l.did || l.next).length };
});
ipcMain.handle('restoreYes', () => {
  if (!waiting) return view();
  fs.writeFileSync(path.join(app.getPath('userData'), `before restore ${Date.now()}.json`), JSON.stringify(S, null, 1)); // what you have now is kept
  const { backupDir } = S.settings, { live, rev, backupAt, backupErr } = S; S = whole(waiting); waiting = null;
  Object.assign(S, { live, rev, backupAt, backupErr, picks: S.picks || [] }); S.settings.backupDir = backupDir; changed(); sync(); return view();
});

/* Updates: checked for when Unhop opens and every six hours, and downloaded in the background. Nothing is installed until you press the button. */
const UPD = path.join(app.getPath('userData'), 'update.json'), DOWN = path.join(app.getPath('userData'), 'updates');
let up = { can: updates.able(app), state: '' }, rel = null, file = ''; // state is '', checking, getting, ready, installing, latest, none or failed
let U = {}; try { U = JSON.parse(fs.readFileSync(UPD, 'utf8')) || {}; } catch { /* no updates yet */ } // told: the version you've had a notification about, to: the one being installed
const keepU = () => { try { fs.writeFileSync(UPD, JSON.stringify(U)); } catch (e) { console.error('update:', e.message); } };
const sayUp = x => { up = { can: up.can, ...x }; if (win && !win.isDestroyed()) win.webContents.send('update', up); };
async function checkUpdate(asked) {
  if (!up.can || ['checking', 'getting', 'installing'].includes(up.state) || (!asked && (!S.settings.updates || S.live))) return; // no big downloads while you play
  const was = up; sayUp({ state: 'checking' });
  try {
    const r = await updates.latest(); if (!r || !updates.newer(r.version, version)) { rel = null; file = ''; fs.rm(DOWN, { recursive: true, force: true }, () => {}); return sayUp({ state: !asked ? '' : r ? 'latest' : 'none' }); }
    if (was.state !== 'ready' || r.version !== rel?.version) {
      let shown = 0; sayUp({ state: 'getting', version: r.version, part: 0 });
      file = await updates.download(r, DOWN, p => { const n = Math.floor(p * 100); if (n > shown) sayUp({ state: 'getting', version: r.version, part: shown = n }); }); rel = r;
    }
    sayUp({ state: 'ready', version: r.version });
    if (U.told !== r.version) { U.told = r.version; keepU(); if (!asked) notify(`Unhop ${r.version} is ready`, 'Open Settings to install it.', () => show({ open: 'update' })); }
  } catch (e) { console.error('update:', e.message); sayUp(was.state === 'ready' ? was : asked ? { state: 'failed', say: 'Couldn’t get the update. Check your internet connection and try again.' } : { state: '' }); }
}
ipcMain.handle('updateCheck', () => { checkUpdate(true); });
ipcMain.handle('updateNotes', () => { shell.openExternal(updates.PAGE); });
ipcMain.handle('releaseNotes', () => updates.notes().catch(e => { console.error('notes:', e.message); return { failed: true }; }));
ipcMain.handle('updateNow', async () => {
  if (up.state !== 'ready' || S.live) return; const r = rel; sayUp({ state: 'installing', version: r.version });
  try {
    if (!await updates.good(file, r)) throw new Error('the download has changed');
    if (S.live) return sayUp({ state: 'ready', version: r.version }); // a game opened in the meantime
    U.to = r.version; keepU(); await updates.install(file, path.dirname(process.execPath)); app.quit();
  } catch (e) { console.error('update:', e.message); delete U.to; keepU(); rel = null; sayUp({ state: 'failed', say: 'The update didn’t start. Try again.' }); }
});
// After an update, says how it went
function updated() {
  if (!U.to) return; const ok = !updates.newer(U.to, version); delete U.to; keepU(); push({ say: ok ? `Unhop is now version ${version}` : 'The update didn’t install. You can try again in Settings.' });
}

async function refreshReleases() { // release dates slip, so check the tracked ones again
  let moved = false;
  for (const r of [...S.rel]) if (r.app) try { const d = await store.details(r.app); const cur = S.rel.find(x => x.id === r.id); if (cur && store.refresh(cur, d)) moved = true; } catch { /* offline; try tomorrow */ }
  if (moved) changed();
}

app.on('second-instance', () => show());
app.on('before-quit', () => { quitting = true; if (soon) keepCopy(); });
app.on('window-all-closed', () => {});
app.whenReady().then(async () => {
  protocol.handle('art', req => {
    const u = new URL(req.url), a = art.get(Number(u.pathname.slice(1)))?.[u.hostname]; // only files found in Steam's art folder
    return a ? net.fetch(pathToFileURL(a.file).href).then(r => new Response(r.body, { headers: { 'content-type': 'image/jpeg', 'access-control-allow-origin': '*', 'cache-control': 'max-age=3600' } })) : new Response('', { status: 404 });
  });
  dir = await steam.findSteam(); sync(); createWindow();
  win.once('ready-to-show', () => { if (!process.argv.includes('--hidden')) win.show(); }); win.webContents.once('did-finish-load', () => setTimeout(updated, 1000));
  tray = new Tray(ICON); tray.setToolTip('Unhop'); tray.on('click', togglePanel); tray.on('double-click', () => { hidePanel(); show(); });
  tray.setContextMenu(Menu.buildFromTemplate([{ label: 'Open Unhop', click: () => show() }, { type: 'separator' }, { label: 'Quit', click: () => app.quit() }]));
  backUp(); setInterval(backUp, 10 * 60e3); watch(); setInterval(watch, 3000); setInterval(sync, 10 * 60e3);
  refreshTags(); refreshReleases(); setInterval(refreshReleases, 24 * 36e5);
  if (!process.env.UNHOP_DATA) { setTimeout(checkUpdate, 20e3); setInterval(checkUpdate, 6 * 36e5); } // test copies stay offline
});
