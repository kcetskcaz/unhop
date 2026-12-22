// Session rules, kept free of files and windows so they can be tested.
const fresh = () => ({ v: 1, rev: 0, main: 0, cozy: 0, queue: [], meta: {}, log: [], rel: [], nudge: 0, live: null, draft: null,
  seen: null, counted: {}, lastSync: 0, settings: { popup: true, popupAll: true, remind: true, week: true, family: false, updates: true, theme: 'system', setup: true, tips: ['library', 'stats'] } }); // setup and tips: what a new user hasn't seen yet

const SHORTEST = 2;        // minutes; for games outside the two slots, anything less was probably a mis-click
const MISSED = 5;          // minutes of unexplained playtime worth logging
const LONGEST = 24 * 60;    // minutes; a longer logged session was left open, not played
const LONGEST_GAP = 60e3;  // a longer gap between checks means the PC was asleep, or Unhop was closed
const SAME = 45e3;         // logged minutes are rounded, so a game reopened within seconds can seem to overlap the session before it

const add = (S, e) => { const s = { id: S.log.reduce((m, l) => Math.max(m, l.id), 0) + 1, did: '', next: '', ...e }; S.log.push(s); return s; };
const isSlot = (S, id) => id === S.main || id === S.cozy;

function finishLive(S, now) {
  const L = S.live, m = Math.round(L.ms / 6e4); S.live = null;
  const d = S.draft; S.draft = null;
  S.histTo = Math.max(S.histTo || 0, now); // this one is handled; don't offer it again from Steam's log
  if (m < SHORTEST && !isSlot(S, L.g)) return null;
  S.counted[L.g] = (S.counted[L.g] || 0) + m;
  const s = add(S, { g: L.g, at: L.at, m: Math.max(1, m), did: d?.did || '', next: d?.next || '' });
  if (!isSlot(S, L.g)) S.nudge = s.id;
  return s;
}

// running: appid, 0 for nothing, or null when Steam could not be asked
// since: when Steam's log says a game now open was started, or 0. Used when Unhop opens partway through a game.
// live.away: the timer was reloaded from disk, so Unhop was closed for a while. live.over: Steam's log says that sitting has ended.
function tick(S, running, now, known, since = () => 0) {
  const out = { started: 0, ended: null, stopped: 0 };
  if (running === null) return out;
  const handled = S.histTo || 0;
  if (S.live) {
    const L = S.live, gap = now - L.beat, from = L.away && running === L.g ? since(running) : 0; delete L.away;
    const same = running === L.g && !L.over && !(from > L.beat), kept = same && from && gap <= LONGEST * 6e4; // kept: the game stayed open the whole time Unhop was closed
    if (!L.over && gap > 0 && (gap <= LONGEST_GAP || kept)) L.ms += gap;
    if (same) { L.beat = now; return out; }
    out.stopped = L.g; out.ended = finishLive(S, now);
  }
  if (running && known(running)) {
    const from = since(running), at = from > handled && from < now && now - from <= LONGEST * 6e4 ? from : now;
    S.live = { g: running, at, beat: now, ms: now - at }; out.started = running;
  }
  return out;
}

// Add sessions from Steam's log that aren't here yet. Each is offered once, so deleting one is final.
function importHistory(S, history, known) {
  const first = !S.histTo, from = S.histTo || 0, found = [];
  for (const h of history) {
    if (h.end <= from) continue;
    S.histTo = Math.max(S.histTo || 0, h.end);
    const m = Math.round((h.end - h.at) / 6e4);
    if (m < SHORTEST || m > LONGEST || !known(h.g)) continue;
    const L = S.live;
    if (L?.g === h.g && h.end > L.at && h.at <= L.beat) { // the sitting being timed
      const gap = h.end - L.beat; if (gap > 0) { if (gap <= LONGEST_GAP || L.away) L.ms += gap; L.beat = h.end; L.over = true; }
      continue;
    }
    if (S.log.some(l => l.g === h.g && Math.min(h.end, l.at + l.m * 6e4) - Math.max(h.at, l.at) > SAME)) continue;
    if (S.seen && h.end > S.lastSync) S.counted[h.g] = (S.counted[h.g] || 0) + m;
    const s = add(S, { g: h.g, at: h.at, m, hist: true }); found.push(s);
    if (!first && !isSlot(S, h.g)) S.nudge = s.id;
  }
  return found;
}

// Demos weren't followed before, so their earlier sessions are added once from Steam's log. They never raise the nudge: that play is long over.
function addDemos(S, history, isDemo) {
  const found = []; if (S.demos) return found; S.demos = true;
  for (const h of history) {
    const m = Math.round((h.end - h.at) / 6e4); if (h.end > (S.histTo || 0) || m < SHORTEST || m > LONGEST || !isDemo(h.g)) continue; // later ones come in the usual way
    if (!S.log.some(l => l.g === h.g && Math.min(h.end, l.at + l.m * 6e4) - Math.max(h.at, l.at) > SAME)) found.push(add(S, { g: h.g, at: h.at, m, hist: true }));
  }
  return found;
}

// Compare Steam's totals with what was already logged, to catch play while Unhop was closed.
// open: games Steam says are open now. Their time is logged when they close.
function reconcile(S, games, now, open = new Map()) {
  const first = !S.seen, found = []; if (first) S.seen = {};
  for (const g of games) {
    const before = S.seen[g.id];
    if (first) { S.seen[g.id] = g.min; continue; }
    if (S.live?.g === g.id || open.has(g.id)) continue;
    const grew = g.min - (before ?? 0);
    if (grew <= 0) { S.seen[g.id] = g.min; continue; }
    const had = S.counted[g.id] || 0, extra = grew - had;
    S.seen[g.id] = g.min;
    if (extra < 0) S.counted[g.id] = -extra; else delete S.counted[g.id];
    const end = g.last * 1000;
    const logged = S.log.some(l => l.g === g.id && Math.abs(l.at + l.m * 6e4 - end) < 15 * 6e4);
    if (extra >= MISSED && !logged && end > S.lastSync - 864e5) {
      const s = add(S, { g: g.id, at: Math.min(end, now) - extra * 6e4, m: extra, est: true }); found.push(s);
      if (!isSlot(S, g.id)) S.nudge = s.id;
    }
  }
  S.lastSync = now;
  return found;
}

module.exports = { fresh, tick, importHistory, addDemos, reconcile, isSlot };
