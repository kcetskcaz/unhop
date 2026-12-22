// A copy of your notes and sessions for each day, brought up to date after every change, in a folder you choose. Only files with this exact kind of name are ever removed.
const fs = require('node:fs'), path = require('node:path');
const NAME = /^Unhop backup \d{4}-\d{2}-\d{2}\.json$/, KEEP = 30;
const dayOf = t => { const d = new Date(t), p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };
// Backups get a folder of their own, so choosing OneDrive or Documents doesn't scatter files through it.
const homeIn = dir => path.basename(dir) === 'Unhop backups' ? dir : path.join(dir, 'Unhop backups');
function write(dir, S, now = Date.now()) {
  fs.mkdirSync(dir, { recursive: true });
  const f = path.join(dir, `Unhop backup ${dayOf(now)}.json`); fs.writeFileSync(f + '.tmp', JSON.stringify({ ...S, live: null }, null, 1)); fs.renameSync(f + '.tmp', f);
  for (const n of fs.readdirSync(dir).filter(n => NAME.test(n)).sort().slice(0, -KEEP)) try { fs.rmSync(path.join(dir, n)); } catch { /* in use; tomorrow will do */ }
  return f;
}
// null if the file isn't Unhop data
function read(file) { try { const s = JSON.parse(fs.readFileSync(file, 'utf8')); return s?.v === 1 && Array.isArray(s.log) && s.meta && typeof s.meta === 'object' ? s : null; } catch { return null; } }
module.exports = { write, read, dayOf, homeIn, KEEP };
