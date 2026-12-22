// Completion times from IGDB's official API (free for personal use, needs the user's own Twitch app codes).
const wait = ms => new Promise(r => setTimeout(r, ms));
const chunk = (a, n) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));
const STEAM = 1; // IGDB's number for Steam in external_game_source
let token = null;

async function signIn({ id, secret }) {
  if (token && token.id === id && token.until > Date.now()) return token.value;
  const r = await fetch('https://id.twitch.tv/oauth2/token', { method: 'POST', body: new URLSearchParams({ client_id: id, client_secret: secret, grant_type: 'client_credentials' }), signal: AbortSignal.timeout(10e3) });
  if (r.status === 400 || r.status === 401 || r.status === 403) throw new Error('Twitch didn’t accept those codes. Check that you copied both in full.');
  if (!r.ok) throw new Error('Twitch isn’t answering right now. Try again in a few minutes.');
  const j = await r.json(); token = { id, value: j.access_token, until: Date.now() + (j.expires_in - 300) * 1e3 };
  return token.value;
}
async function ask(keys, table, body) {
  for (let i = 0; ; i++) {
    const r = await fetch('https://api.igdb.com/v4/' + table, { method: 'POST', headers: { 'Client-ID': keys.id, Authorization: 'Bearer ' + await signIn(keys), Accept: 'application/json' }, body, signal: AbortSignal.timeout(15e3) });
    await wait(280); // IGDB allows 4 requests a second
    if (r.ok) return r.json();
    if (r.status === 429 && i < 3) { await wait(1000); continue; }
    if (r.status === 401) token = null;
    throw new Error('IGDB isn’t answering right now. Try again in a few minutes.');
  }
}

// Steam app ids in, { appid: { h, n, c } } out, in minutes: main story, with extras, completionist
async function lookup(keys, appids) {
  const games = new Map(), parents = new Map(), times = new Map();
  for (const ids of chunk(appids.filter(Number.isInteger), 200))
    for (const x of await ask(keys, 'external_games', `fields uid,game; where external_game_source = ${STEAM} & uid = (${ids.map(i => `"${i}"`).join(',')}); limit 500;`))
      if (x.game) games.set(Number(x.uid), [...(games.get(Number(x.uid)) || []), x.game]);
  const load = async ids => {
    for (const c of chunk([...new Set(ids)].filter(i => !times.has(i)), 400))
      for (const t of await ask(keys, 'game_time_to_beats', `fields game_id,hastily,normally,completely; where game_id = (${c.join(',')}); limit 500;`)) {
        const m = s => s > 0 ? Math.round(s / 60) : 0, v = { h: m(t.hastily), n: m(t.normally), c: m(t.completely) };
        if (v.h || v.n || v.c) times.set(t.game_id, v);
      }
  };
  await load([...games.values()].flat());
  // Enhanced and special editions often have no times of their own, so use the original game's.
  const bare = [...games.values()].filter(g => !g.some(i => times.has(i))).flat();
  for (const c of chunk(bare, 400)) for (const g of await ask(keys, 'games', `fields version_parent,parent_game; where id = (${c.join(',')}); limit 500;`)) { const p = g.version_parent || g.parent_game; if (p) parents.set(g.id, p); }
  await load([...parents.values()]);
  const out = {};
  for (const [app, ids] of games) { const hit = [...ids, ...ids.map(i => parents.get(i))].find(i => times.has(i)); if (hit) out[app] = times.get(hit); }
  return out;
}
module.exports = { lookup };
