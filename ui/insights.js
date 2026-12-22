'use strict';
// The numbers behind the Stats page, kept free of the page itself so they can be tested.
const middle = a => { a = [...a].sort((x, y) => x - y); return a.length ? a[Math.floor((a.length - 1) / 2)] : 0; };

// Switches of main game, from the saved history of picks. A switch is a hop unless the old game was finished.
// brief: a main game changed again within this long was a change of mind, so it's passed over, as the focus score does. The first pick always stays.
// An ignored switch is treated as if it never happened, so the time before and after it counts as one stretch.
function hops(picks, skip, since, brief = 0) {
  const mains = picks.filter((p, i) => !i || p.main !== picks[i - 1].main), P = []; let held = null; // held: how the switch that began with a passed-over pick started
  mains.forEach((p, i) => { if (i && p.main && mains[i + 1]?.at - p.at < brief) { held ??= { done: p.done }; return; } P.push(held ? { ...p, done: held.done } : p); held = null; });
  const out = []; let cur = null, gone = null;
  for (const p of P) {
    if (p.main === (cur?.g || 0)) continue;
    if (cur) { gone = { ...cur, left: p.at, done: !!p.done }; cur = null; }
    if (!p.main) continue;
    if (!gone) { cur = { g: p.main, at: p.at }; continue; }
    if (gone.g === p.main && !gone.done) { cur = { g: p.main, at: gone.at }; gone = null; continue; } // put back after being cleared
    const off = skip.includes(gone.left); out.push({ key: gone.left, from: gone.g, to: p.main, start: gone.at, at: gone.left, done: gone.done, off });
    cur = { g: p.main, at: off ? gone.at : p.at }; gone = null;
  }
  const list = out.filter(h => h.at >= since).map(h => ({ ...h, start: Math.max(h.start, since) }));
  return { list, count: list.filter(h => !h.off && !h.done).length, now: cur && { g: cur.g, at: Math.max(cur.at, since) } };
}

// g: { min, len, st, busy, last } in minutes and ms. busy: one of your two games, up next, or marked for replay.
function followThrough(games, now) {
  const S = { finished: [], dropped: [], full: [], going: [] };
  for (const g of games) {
    if (g.st === 'finished') { S.finished.push(g); continue; }
    if (g.min < 30 || g.endless) continue; // too short to call a start, or a game with no end
    if (g.st === 'done') S.dropped.push(g);
    else if (g.len && g.min >= g.len) S.full.push(g);
    else if (g.busy || now - g.last < 60 * 864e5) S.going.push(g);
    else S.dropped.push(g);
  }
  const edge = [60, 120, 300, 600, 1200, Infinity], bins = edge.map((e, i) => S.dropped.filter(g => g.min < e && g.min >= (edge[i - 1] || 0)).length), part = S.dropped.filter(g => g.len).map(g => g.min / g.len);
  return { ...S, bins, stop: middle(S.dropped.map(g => g.min)), part: part.length >= 5 ? Math.round(middle(part) * 100) : null };
}

// Minutes by weekday and hour. Sessions found only from Steam's totals have no reliable start time, so they're left out.
function habits(log, since) {
  const grid = Array.from({ length: 7 }, () => Array(24).fill(0)), L = log.filter(l => l.at >= since && !l.est && l.m >= 2);
  for (const l of L) { let t = l.at, left = l.m; while (left > 0) { const d = new Date(t), n = Math.min(left, 60 - d.getMinutes()); grid[d.getDay()][d.getHours()] += n; left -= n; t += n * 6e4; } }
  const days = grid.map(r => r.reduce((a, b) => a + b, 0)), parts = [[5, 12], [12, 17], [17, 21], [21, 29]].map(([a, b]) => { let s = 0; for (let h = a; h < b; h++) s += grid.reduce((x, r) => x + r[h % 24], 0); return s; });
  return { grid, days, parts, n: L.length, typical: middle(L.map(l => l.m)), longest: L.reduce((a, l) => l.m > (a?.m || 0) ? l : a, null), max: Math.max(...grid.flat()) };
}

// Games started and finished each month. A game counts as started only if its logged time covers nearly all its playtime; otherwise it began before the log.
function backlog(log, games, fins, months, now) {
  const by = new Map(); for (const l of log) { const x = by.get(l.g) || { first: l.at, m: 0 }; x.first = Math.min(x.first, l.at); x.m += l.m; by.set(l.g, x); }
  const key = t => { const d = new Date(t); return d.getFullYear() * 12 + d.getMonth(); }, end = key(now), begin = log.length ? key(log.reduce((a, l) => Math.min(a, l.at), now)) + 1 : end;
  const out = []; for (let k = Math.max(begin, end - months + 1); k <= end; k++) out.push({ k, at: +new Date(Math.floor(k / 12), k % 12, 1), started: [], finished: [] });
  const put = (t, f, id) => { const m = out.find(x => x.k === key(t)); if (m) m[f].push(id); };
  for (const g of games) { const x = by.get(g.id); if (x && x.m >= 30 && x.m >= g.min * .8) put(x.first, 'started', g.id); }
  for (const f of fins) if (f.at) put(f.at, 'finished', f.id);
  return out;
}

// Which tags you finish more or less often than your usual rate. Small counts are pulled toward the average.
function taste(finished, dropped, ignore) {
  const T = new Map(), add = (L, k) => { for (const g of L) for (const t of (g.tags || []).slice(0, 8)) if (!ignore.includes(t)) { const x = T.get(t) || { t, yes: 0, no: 0 }; x[k]++; T.set(t, x); } };
  add(finished, 'yes'); add(dropped, 'no'); const base = finished.length / ((finished.length + dropped.length) || 1);
  const R = [...T.values()].filter(x => x.yes + x.no >= 5).map(x => ({ ...x, n: x.yes + x.no, lift: (x.yes + base * 6) / (x.yes + x.no + 6) - base })).sort((a, b) => b.lift - a.lift || b.n - a.n);
  return { base, more: R.filter(x => x.lift > .03).slice(0, 5), less: R.filter(x => x.lift < -.03).reverse().slice(0, 5) };
}
if (typeof module !== 'undefined') module.exports = { hops, followThrough, habits, backlog, taste, middle };
