// Reads the Steam client's own files on this PC. Never writes to them.
const fs = require('node:fs');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { isCozy } = require('./cozy'), { readFamily } = require('./family');

/* Text KeyValues (.vdf, .acf) */
function parseVdf(text) {
  const root = {}, stack = [root];
  let key = null;
  for (const m of text.matchAll(/"((?:\\.|[^"\\])*)"|([{}])|\/\/[^\n]*/g)) {
    const top = stack[stack.length - 1];
    if (m[2] === '{') { if (key === null) continue; const o = top[key] && typeof top[key] === 'object' ? top[key] : {}; top[key] = o; stack.push(o); key = null; }
    else if (m[2] === '}') { if (stack.length > 1) stack.pop(); key = null; }
    else if (m[1] !== undefined) {
      const s = m[1].replace(/\\(.)/g, (_, c) => c === 'n' ? '\n' : c === 't' ? '\t' : c);
      if (key === null) key = s; else { top[key] = s; key = null; }
    }
  }
  return root;
}
// Steam is inconsistent about letter case in key names.
function dig(o, ...keys) {
  for (const k of keys) {
    if (!o || typeof o !== 'object') return undefined;
    const hit = Object.keys(o).find(x => x.toLowerCase() === k.toLowerCase());
    o = hit === undefined ? undefined : o[hit];
  }
  return o;
}

/* Binary appinfo: names and types for every app the client knows. One appinfo.vdf up to v29, a folder of small files from v2a. */
function parseAppInfo(b) {
  const magic = b.readUInt32LE(0), v = magic & 0xff;
  if (magic >>> 8 !== 0x075644 || v < 0x28 || v > 0x2a) throw new Error('Unknown appinfo format 0x' + magic.toString(16));
  let p = 8, strings = null, stop = b.length;
  if (v === 0x2a) {
    // 44-byte header, index, key names, then the apps back to back. The index has records of different lengths, so read the apps in order instead.
    const names = 44 + b.readUInt32LE(20); p = names + b.readUInt32LE(28); stop = p + b.readUInt32LE(32);
    strings = b.toString('utf8', names, p).split('\0').slice(0, -1);
    if (stop !== b.length || strings.length !== b.readUInt32LE(24)) throw new Error('Incomplete appinfo file');
  }
  if (v === 0x29) {
    let q = Number(b.readBigInt64LE(8)); p = 16;
    const n = b.readUInt32LE(q); q += 4; strings = new Array(n);
    for (let i = 0; i < n; i++) { const e = b.indexOf(0, q); strings[i] = b.toString('utf8', q, e); q = e + 1; }
  }
  const str = () => { const e = b.indexOf(0, p), s = b.toString('utf8', p, e); p = e + 1; return s; };
  const obj = () => {
    const o = {};
    for (;;) {
      const t = b[p++];
      if (t === 8 || t === undefined) return o;
      let k; if (strings) { k = strings[b.readUInt32LE(p)]; p += 4; } else k = str();
      if (t === 0) o[k] = obj();
      else if (t === 1) o[k] = str();
      else if (t === 2) { o[k] = b.readInt32LE(p); p += 4; }
      else if (t === 3) { o[k] = b.readFloatLE(p); p += 4; }
      else if (t === 7 || t === 10) { o[k] = Number(b.readBigUInt64LE(p)); p += 8; }
      else throw new Error('Unknown value type ' + t);
    }
  };
  const apps = new Map(), keep = (id, o) => { const c = dig(o, 'appinfo', 'common'); if (c && c.name) apps.set(id, { name: String(c.name), type: String(c.type || '').toLowerCase(), tags: Object.values(dig(c, 'store_tags') || {}).map(Number) }); };
  if (v === 0x2a) {
    while (p < stop) { p += 20; const o = obj(); keep(Number(dig(o, 'appinfo', 'appid')), o); } // 20: a hash
    if (p !== stop) throw new Error('Incomplete appinfo file');
    return apps;
  }
  while (p + 8 <= b.length) {
    const id = b.readUInt32LE(p); if (!id) break;
    const end = p + 8 + b.readUInt32LE(p + 4);
    p += 8 + 60; // state, updated, token, two hashes, change number
    try { keep(id, obj()); } catch { /* skip one bad entry */ }
    p = end;
  }
  return apps;
}

const reg = (key, value) => new Promise(res => execFile('reg.exe', ['query', key, '/v', value], { windowsHide: true, timeout: 4000 },
  (e, out) => res(e ? null : (out.match(/REG_\w+\s+(.*)/) || [])[1]?.trim() ?? null)));
const STEAM = 'HKCU\\Software\\Valve\\Steam';
async function findSteam() { const p = await reg(STEAM, 'SteamPath'); return p && fs.existsSync(p) ? path.normalize(p) : null; }
// null means "could not tell", which is different from 0, "nothing running"
async function runningApp() { const v = await reg(STEAM, 'RunningAppID'); return v === null ? null : Number(v) || 0; }

const read = f => { try { return fs.readFileSync(f, 'utf8'); } catch { return null; } };
function accountDir(steam) {
  const base = path.join(steam, 'userdata'), users = parseVdf(read(path.join(steam, 'config', 'loginusers.vdf')) || '');
  const recent = Object.entries(dig(users, 'users') || {}).find(([, u]) => dig(u, 'MostRecent') === '1');
  if (recent) { const d = path.join(base, String(BigInt(recent[0]) - 76561197960265728n)); if (fs.existsSync(d)) return d; }
  let dirs = []; try { dirs = fs.readdirSync(base).filter(d => /^[1-9]\d*$/.test(d)); } catch { /* none */ }
  const at = d => { try { return fs.statSync(path.join(base, d, 'config', 'localconfig.vdf')).mtimeMs; } catch { return 0; } };
  dirs.sort((a, b) => at(b) - at(a));
  return dirs[0] ? path.join(base, dirs[0]) : null;
}
function installed(steam) {
  const libs = Object.values(dig(parseVdf(read(path.join(steam, 'steamapps', 'libraryfolders.vdf')) || ''), 'libraryfolders') || {}).map(l => dig(l, 'path')).filter(Boolean);
  const out = new Map();
  for (const l of new Set([steam, ...libs])) {
    let files = []; try { files = fs.readdirSync(path.join(l, 'steamapps')); } catch { continue; }
    for (const f of files) if (/^appmanifest_\d+\.acf$/.test(f)) { const a = dig(parseVdf(read(path.join(l, 'steamapps', f)) || ''), 'AppState'); const id = Number(dig(a, 'appid')); if (id) out.set(id, dig(a, 'name')); }
  }
  return out;
}

/* Artwork the client has already downloaded */
const WANT = { cover: ['library_600x900.jpg', 'library_capsule.jpg'], hero: ['library_hero.jpg'], head: ['header.jpg', 'library_header.jpg'] };
function artIndex(steam) {
  const base = path.join(steam, 'appcache', 'librarycache'), out = new Map();
  let files = []; try { files = fs.readdirSync(base, { recursive: true }); } catch { return out; }
  for (const f of files) {
    const id = Number(f.split(path.sep)[0]), n = path.basename(f); if (!id) continue;
    for (const k in WANT) { const r = WANT[k].indexOf(n); if (r < 0) continue; const a = out.get(id) || {}; if (!a[k] || r < a[k].r) { a[k] = { r, file: path.join(base, f) }; out.set(id, a); } }
  }
  return out;
}

// Software that Steam files as a game: mod loaders, music lessons, art and video tools. Steam's tags say so near the top of the list.
// Software, Utilities, Game Development, Design & Illustration, Animation & Modeling, Audio Production, Video Production, Photo Editing, Software Training, Web Publishing
const SOFT = new Set([8013, 87, 13906, 84, 872, 1027, 784, 809, 1445, 1038]);
const SPACEWAR = 480; // Valve's test app, which other games borrow
const isSoftware = (id, tags = []) => id === SPACEWAR || tags.slice(0, 6).some(t => SOFT.has(t));

let infoCache = new Map(); // file: when it changed, and the apps in it
function readInfo(steam) {
  const one = path.join(steam, 'appcache', 'appinfo.vdf'), many = path.join(steam, 'appcache', 'appinfo'), when = f => { try { const s = fs.statSync(f); return s.size && s.mtimeMs; } catch { return 0; } };
  let parts = []; try { parts = fs.readdirSync(many).filter(f => /^appinfo_[\da-f]+\.vdf$/i.test(f)).map(f => path.join(many, f)); } catch { /* an older Steam */ }
  // Whichever one Steam wrote last, in case the other was left behind. An empty one doesn't count.
  const files = parts.length && Math.max(...parts.map(when)) >= when(one) ? parts : [one], next = new Map(); let failed = null;
  for (const f of files) {
    const old = infoCache.get(f);
    try { const at = fs.statSync(f).mtimeMs; next.set(f, old?.at === at ? old : { at, apps: parseAppInfo(fs.readFileSync(f)) }); }
    catch (e) { failed ||= e; if (old) next.set(f, old); } // Steam may be writing it: keep the last good read and try again next sync
  }
  if (!next.size) throw failed;
  infoCache = next; return new Map([...next.values()].flatMap(x => [...x.apps]));
}
function readLibrary(steam) {
  const info = readInfo(steam), acct = accountDir(steam), inst = installed(steam), art = artIndex(steam);
  const cfg = acct && read(path.join(acct, 'config', 'localconfig.vdf'));
  if (!cfg) throw new Error('No signed-in Steam account was found on this PC');
  const mine = dig(parseVdf(cfg), 'UserLocalConfigStore', 'Software', 'Valve', 'Steam', 'apps') || {};
  const ids = new Set([...Object.keys(mine).map(Number).filter(n => n > 0), ...inst.keys()]);
  // Unplayed games leave no playtime record, but the client keeps library covers for them.
  for (const [id, a] of art) if (a.cover && info.get(id)?.type === 'game') ids.add(id);
  const games = [], fam = readFamily(steam, acct);
  for (const id of ids) {
    const i = info.get(id), name = i?.name || inst.get(id); if (!name || (i && i.type !== 'game' && i.type !== 'demo') || isSoftware(id, i?.tags)) continue;
    const m = mine[id] || {}, a = art.get(id) || {};
    games.push({ id, t: name, min: Number(dig(m, 'Playtime')) || 0, last: Number(dig(m, 'LastPlayed')) || 0, inst: inst.has(id), cozy: isCozy(i?.tags || []), tags: i?.tags || [], cover: !!a.cover, hero: !!a.hero, head: !!a.head, ...(i?.type === 'demo' ? { demo: true } : {}), ...(fam?.has(id) ? { fam: true } : {}) });
  }
  return { games, art, family: fam && games.filter(g => g.fam && !g.demo).length };
}

/* Steam's own log of games opening and closing: exact start and end times */
function parseLog(text) {
  const open = new Map(), out = [];
  for (const line of text.split('\n')) {
    const m = line.match(/^\[(\d+)-(\d+)-(\d+) (\d+):(\d+):(\d+)\] (?:AppID (\d+) adding PID|Remove (\d+) from running list|Client version)/);
    if (!m) continue;
    if (!m[7] && !m[8]) { open.clear(); continue; } // Steam restarted: an unfinished game has no known end
    const at = +new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6]);
    if (m[7]) { if (!open.has(+m[7])) open.set(+m[7], at); }
    else if (open.has(+m[8])) { out.push({ g: +m[8], at: open.get(+m[8]), end: at }); open.delete(+m[8]); }
  }
  return { done: out, open }; // open: when each game that's still running was started
}
const readLog = steam => parseLog(['gameprocess_log.previous.txt', 'gameprocess_log.txt'].map(f => read(path.join(steam, 'logs', f)) || '').join('\n'));
const parseHistory = text => parseLog(text).done, readHistory = steam => readLog(steam).done;

// The number Steam uses for this account in its own file names
const accountOf = steam => path.basename(accountDir(steam) || '');
module.exports = { accountOf, parseLog, readLog, parseHistory, readHistory, parseVdf, parseAppInfo, readInfo, dig, findSteam, runningApp, readLibrary, isSoftware };
