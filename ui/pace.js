'use strict';
// When will the main game be finished? Works from the past year of play, so a game you've only just picked gets a date too.
// 1. Over stretches as long as this game should take, how much did your most-played game really get? That counts quiet weeks and switching games.
// 2. Average that with your last 8 weeks of play times the share one game usually gets, so a change in free time shows up.
// 3. Blend in the main game's own recent weeks (up to 4) as they build up.
// The range runs from your quickest tenth of stretches to your slowest. Replayed on real history it is still somewhat optimistic past a month.
function pace(log, id, left, now) {
  const W = 7 * 864e5, avg = a => a.reduce((x, y) => x + y, 0) / (a.length || 1);
  const at = (a, p) => { a = [...a].sort((x, y) => x - y); return a.length ? a[Math.min(a.length - 1, Math.floor(a.length * p))] : 0; };
  const past = log.filter(l => l.at <= now); if (!past.length || !(left > 0)) return null;
  const n = Math.max(1, Math.min(52, Math.floor((now - past.reduce((a, l) => Math.min(a, l.at), now)) / W)));
  const weeks = Array.from({ length: n }, () => ({ by: {}, tot: 0 })); // newest first
  for (const l of past) { const w = weeks[Math.floor((now - l.at) / W)]; if (w) { w.by[l.g] = (w.by[l.g] || 0) + l.m; w.tot += l.m; } }
  const stretches = h => Array.from({ length: n - h + 1 }, (_, s) => {
    const by = {}; let tot = 0;
    for (const w of weeks.slice(s, s + h)) { tot += w.tot; for (const g in w.by) by[g] = (by[g] || 0) + w.by[g]; }
    const top = Math.max(0, ...Object.values(by)); return { rate: top / h, share: tot ? top / tot : null };
  });
  const recent = avg(weeks.slice(0, 8).map(w => w.tot));
  let seen = 0; while (seen < 4 && weeks[seen]?.by[id]) seen++;
  const own = avg(weeks.slice(0, seen).map(w => w.by[id]));
  let h = 4, rate = 0, rates = [];
  for (let i = 0; i < 8; i++) { // the length of stretch depends on the answer, so settle on one
    const s = stretches(Math.min(h, Math.max(1, n >> 1))); rates = s.map(x => x.rate);
    const usual = (recent * at(s.filter(x => x.share !== null).map(x => x.share), .5) + at(rates, .5)) / 2;
    rate = (own * seen + usual * 4) / (seen + 4); if (!(rate > 0)) return null;
    const next = Math.max(1, Math.min(12, Math.round(left / rate))); if (next === h) break; h = next;
  }
  const mid = at(rates, .5) || rate, days = f => left / (rate * Math.max(f, .2)) * 7, d = days(1);
  return { rate, days: Math.ceil(d), low: Math.ceil(Math.min(d, days(at(rates, .9) / mid))), high: Math.ceil(Math.max(d, days(at(rates, .1) / mid))) };
}
if (typeof module !== 'undefined') module.exports = { pace };
