'use strict';
// The finish planner's sums, and where its pictures go. Kept free of the page so they can be tested.
const WEEK = 7 * 864e5;
// Minutes a week you've played lately, across every game: the last 8 weeks, or fewer if the log is newer than that.
function weekly(log, now) {
  const past = log.filter(l => l.at <= now); if (!past.length) return 0;
  const n = Math.min(8, Math.max(1, (now - past.reduce((a, l) => Math.min(a, l.at), now)) / WEEK));
  return past.filter(l => l.at > now - n * WEEK - 1).reduce((a, l) => a + l.m, 0) / n;
}
const daysFor = (left, hours) => Math.ceil(left / (hours * 60) * 7);
const hoursFor = (left, days) => Math.ceil(left / 60 / (days / 7)); // whole hours a week, rounded up so keeping to it is enough

// Release pictures along the timeline. at: each date in %, in order. w and gap: picture width and spacing in %.
// Each picture has to touch its own date, so it slides left to make room; one that still can't fit is left as a bare marker (null).
function pins(at, w, gap) {
  const show = at.map(() => true);
  for (;;) {
    const x = at.map(() => null); let next = 100 + gap, bad = -1, after = -1;
    for (let i = at.length - 1; i >= 0; i--) {
      if (!show[i]) continue;
      x[i] = Math.min(at[i], next - gap - w); if (x[i] < 0 || x[i] < at[i] - w) { bad = after >= 0 ? after : i; break; }
      next = x[i]; after = i;
    }
    if (bad < 0) return x; show[bad] = false;
  }
}

// How long since you last played, in words
function ago(d) {
  const W = ['', 'a', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'], say = (n, u) => `${W[n] || n} ${u}${n === 1 ? '' : 's'}`;
  if (d < 45) return 'about a month'; const m = Math.round(d / 30.4); if (m < 11) return say(m, 'month');
  const y = d / 365.25, r = Math.max(1, Math.round(y)); return `${y < r - .04 ? 'almost ' : y > r + .1 ? 'over ' : 'about '}${say(r, 'year')}`;
}
if (typeof module !== 'undefined') module.exports = { weekly, daysFor, hoursFor, pins, ago };
