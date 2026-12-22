'use strict';
// Focus score: the share of play time that went to your two games.
// picks is the history of your main and cozy games, so a session is judged by what they were at the time.
// Weeks from before that history began are estimated from the two most-played games that week, which runs a little high.
const BRIEF = 5 * 6e4; // a pick changed again within five minutes was a change of mind, not a choice
// The first pick always stays: it records what you were already playing when the history began.
const settled = picks => picks.filter((p, i) => !i || i === picks.length - 1 || picks[i + 1].at - p.at >= BRIEF);
// What a session's game was to you when it started or ended: 'main', 'cozy' or ''. P is settled(picks).
// Both ends count, so a game you make your main game while playing it isn't held against you.
function roleOf(P, l) {
  for (const t of [l.at, l.at + l.m * 6e4]) { let p = P[0]; for (const x of P) if (x.at <= t) p = x; if (p && l.g === p.main) return 'main'; if (p && l.g === p.cozy) return 'cozy'; }
  return '';
}
function focusWeek(log, picks, from, to) {
  const L = log.filter(l => l.at >= from && l.at < to), P = settled(picks), by = {}; let tot = 0;
  for (const l of L) { by[l.g] = (by[l.g] || 0) + l.m; tot += l.m; }
  const real = P.length > 0 && to > P[0].at, top = Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 2).map(e => Number(e[0]));
  const other = {}, mine = {}, role = {}, split = { main: 0, cozy: 0 }; let focus = 0; // mine: minutes for each game that counted; role: what it was to you; split: minutes as main and as cozy, once the history begins
  for (const l of L) { const k = real ? roleOf(P, l) : top.includes(l.g) ? 'top' : ''; if (k) { focus += l.m; if (k in split) split[k] += l.m; mine[l.g] = (mine[l.g] || 0) + l.m; role[l.g] = k; } else other[l.g] = (other[l.g] || 0) + l.m; }
  return { from, tot, focus, real, other, mine, role, split, score: tot ? Math.round(focus / tot * 100) : null };
}
// When a game stopped being your main or cozy game, or 0 if it still is
function leftAt(P, g, k) { let i = -1; P.forEach((p, j) => { if (p[k] === g) i = j; }); return P[i + 1]?.at || 0; }
if (typeof module !== 'undefined') module.exports = { focusWeek, settled, roleOf, leftAt };
