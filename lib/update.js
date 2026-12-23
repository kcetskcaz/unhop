// Updates: finds the newest published release on GitHub, downloads its setup exe and runs it. Drafts and pre-releases are never offered.
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto'), { spawn } = require('node:child_process');
const REPO = 'kcetskcaz/unhop'; // where releases are published. GitHub only shows them to everyone when this is public.
const PAGE = `https://github.com/${REPO}/releases`, API = `https://api.github.com/repos/${REPO}/releases`;
const parts = v => /^v?(\d+)\.(\d+)\.(\d+)$/.exec(v)?.slice(1).map(Number);
const newer = (a, b) => { const x = parts(a), y = parts(b); if (!x || !y) return false; const i = [0, 1, 2].find(i => x[i] !== y[i]); return i !== undefined && x[i] > y[i]; };
const able = app => app.isPackaged && process.platform === 'win32'; // npm start has nothing to replace
// null when nothing is published, or the setup exe or its checksum is missing
async function latest() {
  const r = await fetch(API + '/latest', { headers: { Accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(15e3) });
  if (r.status === 404) return null; if (!r.ok) throw new Error('GitHub answered ' + r.status);
  const d = await r.json(), version = parts(d.tag_name)?.join('.'), name = `Unhop-Setup-${version}.exe`, a = version && !d.draft && !d.prerelease && d.assets?.find(a => a.name === name), sha = /^sha256:([0-9a-f]{64})$/.exec(a?.digest)?.[1];
  return sha && a.browser_download_url.startsWith(PAGE + '/download/') ? { version, name, sha, size: a.size, url: a.browser_download_url } : null;
}
// What changed in each published version, newest first, without the install steps. Lines are plain text, and the page escapes them.
async function notes() {
  const r = await fetch(API + '?per_page=30', { headers: { Accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(15e3) }); if (!r.ok) throw new Error('GitHub answered ' + r.status);
  const plain = s => s.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\*\*|`/g, '').trim();
  return (await r.json()).filter(d => !d.draft && !d.prerelease && parts(d.tag_name)).map(d => ({
    version: parts(d.tag_name).join('.'), at: d.published_at,
    lines: String(d.body || '').split(/^#+\s*Installing\s*$/m)[0].split(/\r?\n/).filter(l => l.trim() && !/^#+\s*Changes\s*$/.test(l)).map(l => ({ item: /^\s*[-*]\s/.test(l), t: plain(l.replace(/^\s*(?:[-*]|#+)\s+/, '')) }))
  })).sort((a, b) => newer(a.version, b.version) ? -1 : 1);
}
// Whether a downloaded file is exactly the one GitHub has
async function good(file, rel) {
  try { if (fs.statSync(file).size !== rel.size) return false; const h = crypto.createHash('sha256'); for await (const c of fs.createReadStream(file)) h.update(c); return h.digest('hex') === rel.sha; } catch { return false; }
}
// Returns the finished file. One that's already there and still good is used again, and older ones are cleared out.
async function download(rel, dir, onPart = () => {}) {
  fs.mkdirSync(dir, { recursive: true }); const file = path.join(dir, rel.name), tmp = file + '.part';
  for (const n of fs.readdirSync(dir)) if (n !== rel.name) try { fs.rmSync(path.join(dir, n), { recursive: true, force: true }); } catch { /* setup may still be closing */ }
  if (await good(file, rel)) return file;
  const stop = new AbortController(); let stall = setTimeout(() => stop.abort(), 60e3), got = 0; // gives up after a minute with nothing arriving
  try {
    const r = await fetch(rel.url, { signal: stop.signal }); if (!r.ok) throw new Error('GitHub answered ' + r.status);
    const out = await fs.promises.open(tmp, 'w');
    try { for await (const c of r.body) { stall.refresh(); await out.writeFile(c); got += c.length; if (got > rel.size) break; onPart(got / rel.size); } } finally { await out.close(); }
  } finally { clearTimeout(stall); }
  if (!await good(tmp, rel)) { fs.rmSync(tmp, { force: true }); throw new Error('The download was damaged'); }
  fs.renameSync(tmp, file); return file;
}
// Starts setup, which shows its progress, replaces the app in this folder and opens it again. Resolves once setup is running, and the caller quits.
const install = (file, dir) => new Promise((yes, no) => {
  const p = spawn(file, ['/SILENT', '/SUPPRESSMSGBOXES', '/NORESTART', '/REOPEN=yes', '/DIR=' + dir], { detached: true, stdio: 'ignore' }); p.on('error', no); p.on('spawn', () => { p.unref(); yes(p); });
});
module.exports = { PAGE, newer, able, latest, notes, good, download, install };
