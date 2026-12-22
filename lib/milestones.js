// How far into a game's story you are, from Steam achievements. Steam keeps each game's list and your unlocks in
// appcache/stats; the share of all players who have each one comes from Steam's public web service (asked by game number only).
// The rule: find one achievement that plainly means "finished the story". A story beat everyone has to pass is at least
// as common as that one, so the story-like achievements at least that common are the milestones.
// Anything unclear gives null, and the app goes by hours instead.
const fs = require('node:fs'), path = require('node:path');

/* Steam's binary key-values: one type byte, a name, then the value */
function parseStats(b) {
  let p = 0; const str = () => { const e = b.indexOf(0, p); if (e < 0) throw new Error('Cut short'); const s = b.toString('utf8', p, e); p = e + 1; return s; };
  const obj = () => {
    const o = {};
    while (p < b.length) {
      const t = b[p++]; if (t === 8) break; const k = str();
      if (t === 0) o[k] = obj(); else if (t === 1) o[k] = str();
      else if (t === 2 || t === 4 || t === 6) { o[k] = b.readInt32LE(p); p += 4; } else if (t === 3) { o[k] = b.readFloatLE(p); p += 4; }
      else if (t === 7 || t === 10) { o[k] = Number(b.readBigUInt64LE(p)); p += 8; } else throw new Error('Unknown value type ' + t);
    }
    return o;
  };
  return obj();
}
const text = x => String((x && typeof x === 'object' ? x.english : x) ?? '');
function listOf(schema, user) {
  const stats = Object.values(schema)[0]?.stats || {}, mine = Object.values(user)[0] || {}, out = [];
  for (const [k, s] of Object.entries(stats)) for (const [bit, a] of Object.entries(s?.bits || {})) if (a?.name)
    out.push({ id: String(a.name), n: text(a.display?.name), d: text(a.display?.desc), hid: Number(a.display?.hidden) === 1, on: !!(((mine[k]?.data || 0) >>> Number(bit)) & 1), at: (Number(mine[k]?.AchievementTimes?.[bit]) || 0) * 1000 });
  return out;
}

const ENDS = /\b(finish(ed)?|complet(e|ed)|beat(en)?|conclude(d)?)\b (the )?(main |entire |whole )?(game|story|storyline|campaign|quest)\b|\b(finish|complete)(ed|d)? the final mission\b|\breach(ed)? the (end|ending)\b/i;
// Harder modes, speed runs, side stories and the like: rarer than simply finishing, so they'd give the wrong answer.
const NOT = /hard|tactician|honou?r|nightmare|brutal|death march|explorer|classic mode|in .{0,20} mode|less than|within|under \d|without|\bwith\b|new game|multiplayer|co-?op|every|all |\bonly\b|playing|launching|\d+ ?(hours?|minutes?|%)|content|as an?\b|by saving|difficulty level|map\b|drift|race|driving|legends|optional|dlc|expansion|'s story|’s story/i;
const plain = s => s.replace(/\([^)]*\)/g, ' ').replace(/\b(on|in) (any|easy|normal)( difficulty)?( mode| setting)?/ig, ' ').replace(/with any ending/ig, ' ');
const isEnd = a => ENDS.test(plain(a.d)) && !NOT.test(a.n + ' ' + plain(a.d));
const storyLike = a => a.hid || (/\b(complete|finish|reach|defeat|arrive|escape|leave|enter|return|meet|kill|find your way|survive|prologue|chapter|act)\w*/i.test(a.d) && !/\d/.test(a.d));
const FEWEST = 6; // fewer milestones than this is too coarse to be a percentage

// share: achievement id (lower case) -> percent of players who have it
function beatsOf(list, share) {
  const A = list.map(a => ({ ...a, p: Number(share[a.id.toLowerCase()]) || 0 }));
  const end = A.filter(a => a.p >= 3 && a.p <= 80 && isEnd(a)).sort((a, b) => b.p - a.p)[0]; if (!end) return null;
  const M = A.filter(a => a === end || (a.p >= end.p && storyLike(a)));
  return M.length < FEWEST ? null : { M, end };
}
function storyOf(list, share) {
  const b = beatsOf(list, share); if (!b) return null; const { M, end } = b;
  // times: when each milestone you have was earned, so a session can show what it moved. Times only, never names.
  return { have: M.filter(a => a.on).length, of: M.length, end: end.on, times: M.filter(a => a.on && a.at).map(a => a.at).sort((x, y) => x - y) };
}

// The achievements you've earned, newest first, marking story milestones. Ones you lack are never listed, so nothing is spoiled.
function earnedOf(list, share) {
  const b = share && beatsOf(list, share), S = new Set(b?.M.map(a => a.id));
  return list.filter(a => a.on && a.n).sort((x, y) => y.at - x.at).map(a => ({ n: a.n, d: a.d, at: a.at, story: S.has(a.id), end: b?.end.id === a.id }));
}

const seen = new Map(); // unchanged files aren't read twice
function readList(steam, account, id) {
  const dir = path.join(steam, 'appcache', 'stats'), a = path.join(dir, `UserGameStatsSchema_${id}.bin`), b = path.join(dir, `UserGameStats_${account}_${id}.bin`);
  try {
    const key = fs.statSync(a).mtimeMs + ':' + fs.statSync(b).mtimeMs, had = seen.get(id); if (had?.key === key) return had.list;
    const list = listOf(parseStats(fs.readFileSync(a)), parseStats(fs.readFileSync(b))); seen.set(id, { key, list }); return list;
  } catch { return null; } // no achievements, never opened on this PC, or a format this doesn't know
}
async function shares(id) {
  const r = await fetch(`https://api.steampowered.com/ISteamUserStats/GetGlobalAchievementPercentagesForApp/v2/?gameid=${id}`, { signal: AbortSignal.timeout(10000) }); if (!r.ok) throw new Error('Steam answered ' + r.status);
  return Object.fromEntries(((await r.json())?.achievementpercentages?.achievements || []).map(a => [String(a.name).toLowerCase(), Number(a.percent)]));
}
module.exports = { parseStats, listOf, isEnd, storyOf, earnedOf, readList, shares };
