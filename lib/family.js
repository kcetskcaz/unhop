// Which games your Steam account owns itself, and which come from other people in your Steam family. Steam's own licence list says who owns each
// package. It is kept on this PC, lightly scrambled with the account number. Only package numbers and owners are read from it. Nothing is written or sent.
const fs = require('node:fs'), path = require('node:path');

// Valve's standard number generator, which Steam scrambles the file with
function numbers(seed) {
  let s = -Math.abs(seed) || -1, y = 0; const T = new Array(32).fill(0);
  const step = () => { const k = Math.trunc(s / 127773); s = 16807 * (s - k * 127773) - 2836 * k; if (s < 0) s += 2147483647; };
  const next = () => {
    if (s <= 0 || !y) { s = Math.max(1, -s); for (let j = 39; j >= 0; j--) { step(); if (j < 32) T[j] = s; } y = T[0]; }
    step(); const j = Math.trunc(y / 67108864) & 31; y = T[j]; T[j] = s; return y;
  };
  const top = 2147483647 - 2147483648 % 95;
  return () => { let n; do n = next(); while (n > top); return 32 + n % 95; };
}
const scramble = (b, account) => { const r = numbers(account), o = Buffer.alloc(b.length); for (let i = 0; i < b.length; i++) o[i] = b[i] ^ r(); return o; };

// Reads one level of a protobuf message, calling f(field, value). Parts with a length come back as Buffers.
function fields(b, f) {
  let p = 0; const num = () => { let v = 0, k = 1, c; do { if (p >= b.length) throw new Error('Licence list ends early'); c = b[p++]; v += (c & 127) * k; k *= 128; } while (c & 128); return v; };
  while (p < b.length) {
    const t = num(), w = t % 8; let v = 0;
    if (w === 0) v = num(); else if (w === 1) p += 8; else if (w === 5) p += 4;
    else if (w === 2) { const n = num(); if (p + n > b.length) throw new Error('Licence list ends early'); v = b.subarray(p, p + n); p += n; } else throw new Error('Unknown licence format');
    f(Math.floor(t / 8), v);
  }
}
// Map of package number to the set of accounts that own it
function parseLicences(raw, account) {
  const b = scramble(raw, account), out = new Map(); if (b[0] !== 8 || b[1] !== 1) throw new Error('Unknown licence format');
  fields(b.subarray(0, -4), (n, v) => { // the last four bytes are a checksum
    if (n !== 2) return; let pack = -1, owner = 0; fields(v, (k, x) => { if (k === 1) pack = x; else if (k === 12) owner = x; });
    if (pack >= 0 && owner) out.set(pack, (out.get(pack) || new Set()).add(owner));
  });
  return out;
}

// Binary packageinfo.vdf: which games each package holds
function parsePackages(b) {
  const magic = b.readUInt32LE(0), v = magic & 0xff; if (magic >>> 8 !== 0x065655 || v < 0x27 || v > 0x28) throw new Error('Unknown packageinfo format 0x' + magic.toString(16));
  let p = 8; const str = () => { const e = b.indexOf(0, p), s = b.toString('utf8', p, e); p = e + 1; return s; };
  const obj = () => { const o = {}; for (;;) { const t = b[p++]; if (t === 8 || t === undefined) return o; const k = str(); if (t === 0) o[k] = obj(); else if (t === 1) o[k] = str(); else if (t === 2 || t === 3) { o[k] = b.readInt32LE(p); p += 4; } else if (t === 7 || t === 10) { o[k] = 0; p += 8; } else throw new Error('Unknown value type ' + t); } };
  const out = new Map();
  while (p + 4 <= b.length) { const id = b.readUInt32LE(p); if (id === 0xffffffff) break; p += 28 + (v >= 0x28 ? 8 : 0); out.set(id, Object.values(Object.values(obj())[0]?.appids || {})); }
  return out;
}

// Games that only someone else in the family owns. Anything no licence mentions counts as yours, so a game is never hidden by mistake.
function familyOnly(licences, packages, account) {
  const mine = new Set(), theirs = new Set();
  for (const [id, owners] of licences) for (const a of packages.get(id) || []) (owners.has(account) ? mine : theirs).add(a);
  return new Set([...theirs].filter(a => !mine.has(a)));
}
let had = { key: '', set: null };
// null means it could not be told, for example after Steam changes its files
function readFamily(steam, acct) {
  const files = [path.join(acct, 'config', 'licensecache'), path.join(steam, 'appcache', 'packageinfo.vdf')], account = Number(path.basename(acct));
  try {
    const key = files.map(f => f + fs.statSync(f).mtimeMs).join(); if (key === had.key) return had.set;
    const set = familyOnly(parseLicences(fs.readFileSync(files[0]), account), parsePackages(fs.readFileSync(files[1])), account); had = { key, set }; return set;
  } catch (e) { console.error('family:', e.message); return null; }
}
module.exports = { scramble, parseLicences, parsePackages, familyOnly, readFamily };