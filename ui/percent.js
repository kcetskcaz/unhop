'use strict';
// How far through a game are you? In order: the length you set yourself, story milestones, then a range from IGDB's times.
// Replayed on finished games, IGDB's quick-to-thorough range held the true figure about 6 times in 10, so it is shown as "roughly".
function byHours(m, t, kind) {
  const base = t[kind]; if (!base) return { how: 'none', left: 0 };
  let [lo, hi] = { h: [t.h, t.n || t.h * 1.5], n: [t.h || t.n * .7, t.c || t.n * 1.5], c: [t.n || t.c * .7, t.c] }[kind];
  if (!(lo <= base && base <= hi) || hi / lo > 6) { lo = base * .7; hi = base * 1.5; } // times that contradict each other
  hi = Math.max(hi, lo * 1.25); const span = [lo, hi];
  if (m >= hi) return { how: 'past', lo: 1, hi: 1, mid: 1, span, total: hi, left: 0, least: 0, most: 0 };
  const total = m < base ? base : (m + hi) / 2;
  return { how: 'hours', lo: m / hi, hi: Math.min(1, m / lo), mid: m / total, span, total, left: total - m, least: Math.max(0, lo - m), most: hi - m };
}
// m: minutes this time through. own: minutes you set. t: IGDB minutes {h, n, c}. story: {have, of, end}. replay: achievements don't reset, so they can't help.
function estimate({ m, own, t = {}, kind, story, replay }) {
  if (own) return { how: m < own ? 'own' : 'past', lo: Math.min(1, m / own), hi: Math.min(1, m / own), mid: Math.min(1, m / own), total: own, left: own - m, least: own - m, most: own - m };
  const H = byHours(m, t, kind); if (!story || replay || kind === 'c') return H; // going for everything is more than the story
  if (story.end) return { how: 'ended', lo: 1, hi: 1, mid: 1, left: 0, least: 0, most: 0, story };
  const p = story.have / story.of, total = m / p; if (m < 30 || story.have < 3 || p < .15) return H; // too early to say
  if (H.span && (total < H.span[0] / 3 || total > H.span[1] * 3)) return H; // nothing like the usual length, so something is off
  const at = x => m / Math.min(.97, Math.max(.05, x)) - m;
  return { how: 'story', lo: p, hi: p, mid: p, total, left: total - m, least: at(p + .1), most: at(p - .1), story };
}
// IGDB's times come from players and some are far off: 16,222 hours for one game, 1 hour for another. Any that can't be right
// are dropped, and if what's left still contradicts itself the game counts as having no known length. Minutes in and out.
function soundTimes(t) {
  if (!t) return {}; const all = [t.h, t.n, t.c].filter(Boolean), ok = all.filter(m => m <= 6e4); if (all.length - ok.length > 1) return {}; // over 1,000 hours
  let [h, n, c] = [t.h, t.n, t.c].map(m => m <= 6e4 ? m || 0 : 0);
  if (n && c && n > c * 2) { if (h >= c) return {}; n = 0; } // extras can't take longer than everything
  if (h && n > h * 15) n = 0;
  if (n && c > n * 30) { if (n < 120) return {}; c = 0; }
  return { ...(h ? { h } : {}), ...(n ? { n } : {}), ...(c ? { c } : {}) };
}
const near5 = x => Math.round(x * 20) * 5;
function sayPercent(e) {
  const lo = near5(e.lo), hi = near5(e.hi);
  return e.how === 'none' ? '' : e.how === 'ended' ? 'You’ve finished the story' : e.how === 'past' ? 'Past the usual length' : e.how === 'own' ? `About ${Math.floor(e.mid * 100)}% complete` : e.how === 'story' ? `About ${Math.min(95, near5(e.mid))}% through the story`
    : hi < 5 ? 'Just getting started' : lo === hi ? `Roughly ${lo}% complete` : hi >= 95 ? `At least ${Math.max(5, lo)}% complete` : `Roughly ${Math.max(5, lo) === hi ? hi : Math.max(5, lo) + ' to ' + hi}% complete`;
}
if (typeof module !== 'undefined') module.exports = { estimate, sayPercent, soundTimes };
