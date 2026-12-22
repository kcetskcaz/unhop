// Looks up upcoming games on Steam's public store. Sends only the search words or a game's id.
const get = async u => { const r = await fetch(u, { signal: AbortSignal.timeout(8000) }); if (!r.ok) throw new Error('Steam’s store did not answer'); return r.json(); };
const MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

// "Jan 22, 2027" or "22 Jan, 2027" gives a date; "Q1 2027" and "Coming soon" do not.
function parseDate(s) {
  const t = String(s || ''), a = t.match(/^([A-Za-z]{3})[a-z]* (\d{1,2}),? (\d{4})$/), b = t.match(/^(\d{1,2}) ([A-Za-z]{3})[a-z]*,? (\d{4})$/);
  const [m, d, y] = a ? [a[1], a[2], a[3]] : b ? [b[2], b[1], b[3]] : [];
  const i = m ? MON.indexOf(m.toLowerCase()) : -1;
  return i < 0 ? '' : `${y}-${String(i + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}
async function search(q) {
  if (!q.trim()) return [];
  const j = await get('https://store.steampowered.com/api/storesearch/?l=english&cc=US&term=' + encodeURIComponent(q.trim()));
  return (j.items || []).slice(0, 6).map(x => ({ app: Number(x.id), t: String(x.name) }));
}
async function details(id) {
  if (!Number.isInteger(id) || id <= 0) return null;
  const d = (await get(`https://store.steampowered.com/api/appdetails?l=english&cc=US&appids=${id}`))?.[id]?.data;
  return d ? { app: id, t: String(d.name), soon: !!d.release_date?.coming_soon, says: String(d.release_date?.date || ''), date: parseDate(d.release_date?.date), img: String(d.header_image || '') } : null;
}
// Brings a tracked release up to date with the store. Returns true if anything changed.
function refresh(r, d) {
  if (!d) return false; const was = r.d, says = r.says;
  if (d.date) { if (d.date !== r.d) { if (r.d) r.was = r.d; r.d = d.date; } }
  else if (d.soon && r.d && (parseDate(r.says) === r.d || r.was)) { r.was = r.d; r.d = ''; } // Steam took its date back. One you typed yourself is left alone.
  if (d.says) r.says = d.says;
  return r.d !== was || r.says !== says;
}
// Names for the numbered player tags in Steam's files
async function tags() { return Object.fromEntries((await get('https://store.steampowered.com/tagdata/populartags/english')).map(t => [Number(t.tagid), String(t.name)])); }
module.exports = { tags, search, details, parseDate, refresh };
