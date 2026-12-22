'use strict';
// Picks what to play next by comparing player tags with the games you've stuck with.
// pool: candidates. liked: games you finished or put real time into. passed: games marked "not for me".
// Each needs { id, t, tags, min }. Returns every candidate, best first, with the liked game it most resembles.
function suggest(pool, liked, passed, all) {
  const seen = new Map(); for (const g of all) for (const t of new Set(g.tags || [])) seen.set(t, (seen.get(t) || 0) + 1);
  const rare = t => Math.log(1 + all.length / (seen.get(t) || 1)); // sharing "Farming Sim" says more than sharing "Singleplayer"
  const vec = g => new Map((g.tags || []).map((t, i) => [t, rare(t) * (1 - i / 30)])), size = v => Math.sqrt([...v.values()].reduce((a, x) => a + x * x, 0)) || 1;
  const prep = L => L.map(g => { const v = vec(g); return { g, v, n: size(v) }; });
  const alike = (a, b) => { let s = 0; for (const [t, x] of a.v) s += x * (b.v.get(t) || 0); return s / a.n / b.n; };
  const L = prep(liked), P = prep(passed);
  const out = prep(pool).map(c => {
    const near = L.filter(l => l.g.id !== c.g.id).map(l => ({ g: l.g, s: alike(c, l) * (.6 + .4 * Math.min(1, l.g.min / 1800)) })).sort((a, b) => b.s - a.s);
    const top = near.slice(0, 3), bad = Math.max(0, ...P.filter(p => p.g.id !== c.g.id).map(p => alike(c, p)));
    return { g: c.g, c, like: near[0]?.s > .3 ? near[0].g : null, score: top.reduce((a, x) => a + x.s, 0) / (top.length || 1) - .4 * bad + (c.g.bonus || 0) };
  }).sort((a, b) => b.score - a.score);
  // Avoid offering three of the same kind of game at once.
  const picked = []; while (out.length) { let k = 0, best = -9; out.slice(0, 40).forEach((x, i) => { const s = x.score - .35 * Math.max(0, ...picked.slice(-2).map(p => alike(x.c, p.c))); if (s > best) { best = s; k = i; } }); picked.push(out.splice(k, 1)[0]); }
  return picked.map(({ g, like, score }) => ({ g, like, score }));
}
if (typeof module !== 'undefined') module.exports = { suggest };
