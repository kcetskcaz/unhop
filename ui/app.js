'use strict';
const $ = s => document.querySelector(s), esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const DAY = 864e5, day0 = (d = new Date()) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const plus = (n, d = day0()) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const from = s => { const [a, b, c] = s.split('-'); return new Date(+a, b - 1, +c); };
const gap = (a, b) => Math.round((a - b) / DAY);
const fmt = (d, o = { month: 'short', day: 'numeric' }) => d.toLocaleDateString('en-US', o);
const dur = m => m < 60 ? m + ' min' : Math.floor(m / 60) + 'h' + (m % 60 ? ' ' + m % 60 + 'm' : '');
const hrs = m => { const h = Math.max(1, Math.round(m / 60)); return h + (h === 1 ? ' hour' : ' hours'); };
const days = n => n + (n === 1 ? ' day' : ' days');

let S, games = [], every = [], byId = new Map(), info = {}, view = 'now', filter = 'all', only = { cozy: false, inst: false, replay: false, begun: false }, weeks = 12, sort = 'recent', q = '', month = 0, tt, shown = 120;

/* ---- data ---- */
const G = id => byId.get(id) || { id, t: 'Game no longer in Steam', min: 0, last: 0 };
const M = id => S.meta[id] || {};
const meta = (id, o) => { S.meta[id] = { ...S.meta[id], ...o }; };
const KIND = { h: 'Main story', n: 'With extras', c: 'Completionist' };
const auto = id => soundTimes(info.times?.[id]), kind = id => { const a = auto(id), k = M(id).kind || 'n'; return a[k] ? k : ['n', 'h', 'c'].find(x => a[x]); };
const len = id => (M(id).len || 0) * 60 || auto(id)[kind(id)] || 0; // your own number wins over IGDB's
const lenForm = (id, go) => `<form data-f="len" data-id="${id}" style="padding:0"><label for="len-${id}">Hours to finish</label><div class="len"><input id="len-${id}" class="hours" type="number" min="1" max="2000" required value="${M(id).len || ''}"><button class="btn ${go}">Save length</button><button type="button" class="btn text" data-a="hltb" data-id="${id}">Look up on HowLongToBeat</button></div></form>`;
const lenPick = id => { const a = auto(id), on = !M(id).len && kind(id); return kind(id) ? `<div><p class="mute" style="margin-bottom:8px">How far do you want to take it? Times from IGDB.com</p><div class="chips">${Object.keys(KIND).filter(k => a[k]).map(k => `<button type="button" data-a="kind" data-id="${id}" data-k="${k}" aria-pressed="${on === k}">${KIND[k]}, ${hrs(a[k])}</button>`).join('')}</div></div>` : ''; };
const logs = () => [...S.log].sort((a, b) => b.at - a.at);
const lastNote = id => logs().find(l => l.g === id && l.at >= (M(id).over?.at || 0) && (l.next || l.did));
const nextOf = id => lastNote(id)?.next || M(id).back || '';
const slotOf = id => id && id === S.main ? 'main' : id && id === S.cozy ? 'cozy' : '';
const cozy = g => M(g.id).cozy ?? (!!g.cozy || slotOf(g.id) === 'cozy'); // your own choice wins over the guess from Steam's tags
// skip: left out of finishing stats, for games with no real ending. It sits beside the mark, so counting the game again brings the mark, dates and ratings back.
const status = g => slotOf(g.id) ? 'playing' : S.queue.includes(g.id) ? 'queue' : M(g.id).skip && M(g.id).st !== 'done' ? 'ignored' : M(g.id).st === 'finished' ? 'finished' : M(g.id).st === 'done' ? 'done' : M(g.id).st === 'aside' ? 'aside' : g.min ? 'started' : 'new';
const when = ms => { const n = gap(day0(), day0(new Date(ms))), d = new Date(ms); return n === 0 ? 'Today' : n === 1 ? 'Yesterday' : n < 7 ? fmt(d, { weekday: 'long' }) : far(d) ? until(d) : fmt(d, { weekday: 'short', month: 'short', day: 'numeric' }); };
const onDay = ms => { const w = when(ms); return w === 'Today' || w === 'Yesterday' ? w.toLowerCase() : 'on ' + w; };
// Steam's total can lag behind, so add sessions it hasn't counted yet and the one in progress.
const played = id => G(id).min + (S.counted?.[id] || 0) + (S.live?.g === id ? Math.floor(liveSecs() / 60) : 0);
/* Finishing: each finish is kept as { at, min, stars, say }, so replays add to the list. min is the game's total at that point. */
const allFins = id => M(id).fin || (M(id).st === 'finished' ? [{ at: G(id).last * 1000, min: G(id).min }] : []), fins = id => M(id).skip ? [] : allFins(id);
const runMin = id => Math.max(0, played(id) - Math.max(M(id).over?.min || 0, M(id).st === 'finished' ? 0 : M(id).fin?.at(-1)?.min || 0)); // time since you last finished it or started over
const finished = (id, f = {}, replay = false) => { const s = slotOf(id); if (M(id).skip && M(id).st === 'finished') return meta(id, { skip: false }); meta(id, { fin: [...(M(id).fin || []), { at: G(id).last * 1000, min: played(id), ...f }], st: 'finished', replay, skip: false, over: undefined, parked: undefined }); if (s) S[s] = 0; S.queue = S.queue.filter(x => x !== id); };
const stars = n => n ? `<span class="rate" role="img" aria-label="${n} out of 5 stars">${'★'.repeat(n)}<i>${'★'.repeat(5 - n)}</i></span>` : '';
const NO_END = [3810, 1670, 4364, 128, 1775, 5055, 176981, 4328, 699, 701, 1644, 1100687]; // Sandbox, 4X, Grand Strategy, MMO, PvP, eSports, Battle Royale, City Builder, Racing, Sports, Driving, Automobile Sim
const near = g => {
  if (slotOf(g.id) || M(g.id).st || M(g.id).skip || !g.min) return false; const e = prog(g.id), m = runMin(g.id), l = len(g.id);
  return e.how === 'ended' || ((e.how === 'story' ? e.mid >= .6 : l > 0 && m >= l * .6 && m < l) && !(g.tags || []).slice(0, 8).some(t => NO_END.includes(t)));
};
const leftOf = id => { const e = prog(id), m = e.left; return e.how === 'ended' ? 'Story finished' : m < 60 ? 'Under an hour left' : `About ${hrs(m)} left`; };
// How far through, and how long is left. See percent.js for the rules.
const prog = id => estimate({ m: runMin(id), own: (M(id).len || 0) * 60, t: auto(id), kind: kind(id), story: M(id).hours ? null : info.story?.[id], replay: !!M(id).fin?.length || !!M(id).over });
const basis = e => e.how === 'story' ? `the ${e.story.have} of ${e.story.of} story milestones you’ve reached` : e.how === 'own' ? 'the length you set' : 'IGDB’s times';
// How far you could take a game, and what's left of each: your own length, the story, extras, everything
function aims(id) {
  const t = auto(id), m = runMin(id), replay = !!M(id).fin?.length || !!M(id).over, est = (k, story) => estimate({ m, own: 0, t, kind: k, story, replay }), tale = est('h', M(id).hours ? null : info.story?.[id]);
  return [...(M(id).len ? [{ k: 'own', e: prog(id) }] : []), ...(t.h || tale.how === 'story' || tale.how === 'ended' ? [{ k: 'h', e: tale }] : []), ...['n', 'c'].filter(k => t[k]).map(k => ({ k, e: est(k, null) }))].map(x => ({ ...x, left: Math.max(x.e.left, x.k === 'n' || x.k === 'c' ? tale.left || 0 : 0) }));
}
let planWk = 0; // the slider while you drag it, before it's saved
// The plan for your main game: how far you're taking it (the story, until you choose otherwise) and hours a week.
function finish() {
  const id = S.main, L = id ? aims(id) : [], a = L.find(x => x.k === (M(id).len ? 'own' : M(id).kind)) || L.find(x => x.k === 'h') || L[0], usually = weekly(S.log, Date.now()) / 60, wk = planWk || M(id).wk || Math.max(1, Math.min(30, Math.round(usually))) || 5;
  if (!a) return { L, k: '', e: { how: 'none' }, left: 0, wk, usually, date: null, split: null };
  const n = a.left > 0 ? daysFor(a.left, wk) : 0, p = n ? pace(S.log, id, a.left, Date.now()) : null;
  return { L, k: a.k, e: a.e, left: a.left, wk, usually, date: n && n < 1500 ? plus(n) : null, split: p && p.days < 1500 ? plus(p.days) : null };
}
const far = d => d.getFullYear() !== new Date().getFullYear() && Math.abs(gap(d, day0())) >= 300; // needs its year to be clear
const until = d => fmt(d, far(d) ? { month: 'short', day: 'numeric', year: 'numeric' } : undefined);
// A shorter name for headlines: no edition, and no subtitle unless you're also playing another game that shares the first part.
const brief = id => { const t = G(id).t.replace(/[™®©]/g, '').replace(/\s*[-–:]\s*[^-–:]*\bEdition$|\s+Enhanced$/i, '').trim(), h = t.split(': ')[0]; return h.length >= 6 && !games.some(g => g.id !== id && g.t.startsWith(h) && (slotOf(g.id) || S.queue.includes(g.id) || Date.now() - g.last * 1000 < 90 * DAY)) ? h : t; };
const usual = e => e.span ? `usually ${Math.round(e.span[0] / 60)} to ${hrs(e.span[1])}` : `of about ${hrs(e.total)}`;
// How far through a slot's game you are. The cozy panel already shows your hours, so it leaves them out.
// Under 20 story milestones the bar is one block per milestone; more than that and the blocks get too thin, so it stays smooth.
function progress(kind = 'main') {
  const id = S[kind], cz = kind === 'cozy', e = prog(id), m = runMin(id), btn = t => `<button data-a="open" data-id="${id}">${t}</button>`, again = M(id).fin?.length ? ' this time' : '';
  if (e.how === 'none') return cz ? `<div class="done cozy"><p><b>Length not known yet</b>${btn('Set length')}</p></div>` : `<div class="done"><p>${dur(m)} played, length not known ${btn('Set length')}</p></div>`;
  const says = e.how === 'story' ? `${e.story.have} of ${e.story.of} story milestones${cz ? '' : `, ${dur(m)} played`}` : e.how === 'ended' ? `${cz ? '' : dur(m) + ' played. '}Mark it finished, or carry on with the extras.` : cz ? usual(e) : `${dur(m)} played${again}, ${usual(e)}`;
  const n = e.story?.of, have = e.how === 'ended' ? n : e.story?.have, blocks = (e.how === 'story' || e.how === 'ended') && n < 20;
  const bar = blocks ? `<span class="segs" style="--n:${n}" role="img" aria-label="${e.how === 'ended' ? 'Story finished' : `${have} of ${n} story milestones`}">${'<b class="y"></b>'.repeat(have)}${'<b></b>'.repeat(n - have)}</span>` : `<i style="--w:${Math.round(e.lo * 100)}%;--h:${Math.round(e.hi * 100)}%"></i>`;
  return `<div class="done${cz ? ' cozy' : ''}"><p><b>${sayPercent(e)}</b>${says}${btn(e.how === 'story' || e.how === 'ended' ? 'How this works' : 'Change length')}</p>${bar}</div>`;
}
// In a game's details: what the percentage is based on, and a way to switch
function howFar(id) {
  const e = prog(id), st = M(id).st, can = info.story?.[id] && !M(id).fin?.length; if (!runMin(id) || st === 'finished' || st === 'done' || M(id).skip || e.how === 'none') return '';
  const why = e.how === 'story' || e.how === 'ended' ? `From your Steam achievements: ${e.story.have} of ${e.story.of} story milestones reached.` : e.how === 'own' ? 'Based on the length you set.' : `From your hours: ${dur(runMin(id))} played, ${usual(e)}.`;
  return `<div class="far"><h3>${sayPercent(e)}</h3><p class="mute">${why}</p>${can && !M(id).len ? `<button class="btn text" data-a="byhours" data-id="${id}">${M(id).hours ? 'Use story milestones' : 'Use hours instead'}</button>` : ''}</div>`;
}
// Games added by hand have negative ids and no Steam data, so their playtime is whatever you've logged.
const own = () => (S.own || []).map(o => { const l = S.log.filter(l => l.g === o.id); return { ...o, own: true, min: l.reduce((a, l) => a + l.m, 0), last: Math.max(0, ...l.map(l => l.at)) / 1000 }; });
// Family library games are left out unless Settings includes them. Any you've played or picked stay, since they're part of your history.
const used = g => g.min || slotOf(g.id) || S.queue.includes(g.id) || S.hold?.g === g.id || M(g.id).st === 'finished' || M(g.id).replay || S.log.some(l => l.g === g.id);
// Demos are timed and count toward focus, but only join the library while they're one of your picks.
const chosen = g => slotOf(g.id) || S.queue.includes(g.id) || S.hold?.g === g.id || M(g.id).parked;
function take(v) { S = v.S; every = [...v.games, ...own()]; games = every.filter(g => (!g.demo || chosen(g)) && (S.settings.family || !g.fam || used(g))); byId = new Map(every.map(g => [g.id, g])); info = v; }
const inSteam = () => games.filter(g => !g.own && !g.demo).length, famSay = g => (g.demo ? ', demo' : '') + (g.fam ? ', in your family library' : '');
// Apply a change here, then save it. If a session was logged meanwhile the save is refused, so redo it on the new copy.
async function change(text, fn) {
  const before = JSON.stringify(S), had = S.main;
  for (let i = 0; i < 3; i++) {
    const rev = S.rev; fn(); const v = await unhop.save(S); take(v);
    if (v.S.rev === rev + 1) { if ($('#dlg').open) $('#dlg').close(); draw(); if (text) toast(text, { before, rev: v.S.rev }); if (text && had && !S.main) whatsNext(had, { before, rev: v.S.rev }); return true; }
  }
  draw(); toast('That didn’t save. Try again.'); return false;
}

/* ---- pictures ---- */
const pic = id => { const g = G(id); return g.cover ? `<img src="art://cover/${id}" alt="" loading="lazy">` : g.head ? `<img class="fit" src="art://head/${id}" alt="" loading="lazy">` : `<span class="alt">${esc(g.t)}</span>`; };
const wide = id => { const g = G(id); return g.hero ? `<img src="art://hero/${id}" alt="">` : g.head ? `<img src="art://head/${id}" alt="">` : ''; };
const relPic = r => r.img ? `<img src="${esc(r.img)}" alt="" loading="lazy">` : `<span class="alt">${esc(r.t)}</span>`;
const tones = new Map();
// Each panel's dark tone comes from its game's own artwork.
function tone(id) {
  if (tones.has(id)) return; tones.set(id, '#22252b'); const g = G(id); if (!g.hero && !g.cover) return;
  const im = new Image(); im.crossOrigin = 'anonymous'; im.src = `art://${g.hero ? 'hero' : 'cover'}/${id}`;
  im.onload = () => {
    const c = document.createElement('canvas'); c.width = c.height = 16; const x = c.getContext('2d'); x.drawImage(im, 0, 0, 16, 16);
    const p = x.getImageData(0, 0, 16, 16).data, s = [0, 0, 0]; let w = 0;
    for (let i = 0; i < p.length; i += 4) { const k = 8 + Math.max(p[i], p[i + 1], p[i + 2]) - Math.min(p[i], p[i + 1], p[i + 2]); w += k; for (let j = 0; j < 3; j++) s[j] += p[i + j] * k; }
    const a = s.map(v => v / w), top = Math.max(...a, 1); tones.set(id, `rgb(${a.map(v => Math.round(v / top * 54)).join(' ')})`);
    document.querySelectorAll(`[data-tone="${id}"]`).forEach(e => e.style.setProperty('--d', tones.get(id)));
  };
}

/* ---- pieces ---- */
// What some play moved, measured the same way as the game's progress bar: story milestones Steam saw you earn between
// from and to, or else that time's share of the game's length. Blank when there's nothing to say.
function gained(id, from, to, m, est) {
  const st = M(id).st, T = info.earned?.[id]; if (st === 'done') return '';
  const e = prog(id), over = st === 'finished';
  if (e.how === 'story' || e.how === 'ended' || (over && T)) { if (est || !T) return ''; const n = T.filter(t => t >= from - 6e4 && t <= to + 5 * 6e4).length; return n ? `+${n} story milestone${n > 1 ? 's' : ''}` : ''; }
  const p = !over && ['own', 'hours'].includes(e.how) && e.total ? Math.round(m / e.total * 100) : 0; return p >= 1 ? `+${p}%` : '';
}
const gain = l => { const t = gained(l.g, l.at, l.at + l.m * 6e4, l.m, l.est); return t ? `<span class="gain">${t}</span>` : ''; };
// same: the game before it on that day was this one too, so its cover and name aren't repeated. The Add note button already says there's no note.
const entry = (l, same) => `<li${same ? ' class="same"' : ''}>${same ? '' : `<div class="pic">${pic(l.g)}</div>`}<div><div class="top">${same ? '' : `<h3>${esc(G(l.g).t)}</h3>`}<time>${dur(l.m)}</time>${gain(l)}<button class="ed" data-a="edit" data-id="${l.id}" aria-label="${l.did || l.next ? 'Edit' : 'Add'} note for ${esc(G(l.g).t)}, ${when(l.at)}">${l.did || l.next ? 'Edit' : 'Add note'}</button></div>${l.did ? `<p>${esc(l.did)}</p>` : ''}${l.next ? `<p class="nx">Next: ${esc(l.next)}</p>` : ''}${l.est && !l.did && !l.next && !l.hist ? '<p class="mute">Found in your Steam playtime.</p>' : ''}</div></li>`;
// The last few sessions under a heading for each day, with everything played that day as its total.
function recent() {
  let day, last, out = '';
  for (const l of logs().slice(0, 4)) {
    const d = +day0(new Date(l.at));
    if (d !== day) out += `<li class="daytop">${when(l.at)}<span>${dur(S.log.filter(x => +day0(new Date(x.at)) === d).reduce((a, x) => a + x.m, 0))} played</span></li>`;
    out += entry(l, d === day && l.g === last); day = d; last = l.g;
  }
  return out;
}
// The first three games in the backlog, beside your week, so a new game waits its turn.
function upNext() {
  const all = S.queue.filter(id => byId.has(id)), Q = all.slice(0, 3), hold = heldNow();
  const say = !Q.length ? 'Nothing lined up yet.' : S.main && S.cozy ? 'What to play once you finish one of your two.' : 'These show up first when you choose a game.';
  return `<div class="upn"><h2>Up next</h2><p class="mute">${say}</p>${Q.length ? `<ul>${Q.map(id => `<li><button data-a="open" data-id="${id}"><div class="pic">${pic(id)}</div><span><strong>${esc(G(id).t)}</strong><small>${about(G(id))}</small></span></button></li>`).join('')}</ul>` : ''}${hold && Date.now() < hold.until ? `<ul><li><button data-a="open" data-id="${hold.g}"><div class="pic">${pic(hold.g)}</div><span><strong>${esc(G(hold.g).t)}</strong><small>On hold until ${fmt(new Date(hold.until), { weekday: 'long' })}</small></span></button></li></ul>` : ''}${all.length > 3 ? `<button class="btn text" data-a="seebacklog">See all ${all.length} in your backlog</button>` : '<button class="btn text" data-a="addnext">Add a game</button>'}</div>`;
}

const liveSecs = () => S.live ? Math.max(0, Math.floor((S.live.ms + Math.max(0, Math.min(6e4, Date.now() - S.live.beat))) / 1e3)) : 0;
const liveEntry = () => S.live ? `<li><div class="pic">${pic(S.live.g)}</div><div><div class="top"><h3>${esc(G(S.live.g).t)}</h3><time>Playing now, <span class="clock"></span></time><button class="ed" data-a="jot">${S.draft ? 'Edit' : 'Add note'}</button></div>${S.draft?.did ? `<p>${esc(S.draft.did)}</p>` : ''}${S.draft?.next ? `<p class="nx">Next: ${esc(S.draft.next)}</p>` : ''}</div></li>` : '';

function slot(kind) {
  const id = S[kind], m = kind === 'main', H = m ? 'h1' : 'h2';
  if (!id) {
    const fan = [...games].filter(g => !slotOf(g.id) && !['finished', 'done', 'aside'].includes(status(g))).sort((a, b) => (m ? 0 : cozy(b) - cozy(a)) || S.queue.includes(b.id) - S.queue.includes(a.id) || b.last - a.last).slice(0, m ? 5 : 3);
    return `<section class="slot empty"><div class="fan">${fan.map(g => `<button data-a="pick" data-id="${g.id}" data-k="${kind}" aria-label="Make ${esc(g.t)} your ${kind} game"><div class="pic">${pic(g.id)}</div></button>`).join('')}</div><div><${H}>${m ? 'Which game are you going to finish?' : 'And one to relax with'}</${H}><p>${m ? 'Pick one of these or search your library. Your notes for it will show up here.' : 'For nights when you’re too tired for the main one.'}</p><div class="row"><button class="btn ${m ? 'go' : 'warm'}" data-a="suggest" data-id="${kind}">Suggest three games</button><button class="btn" data-a="choose" data-id="${kind}">Choose a ${kind} game</button></div></div></section>`;
  }
  tone(id); const g = G(id), n = lastNote(id), nx = nextOf(id), live = S.live?.g === id, idle = gap(day0(), day0(new Date(lastAt(id)))), over = M(id).over && !runMin(id);
  if (!live && !over && runMin(id) && lastAt(id) && idle >= 30) return welcome(kind, idle, g, n, nx, H);
  return `<section class="slot" data-tone="${id}" style="--d:${tones.get(id)};--tag:var(--${kind})"><div class="art">${wide(id)}</div><div class="who">${esc(g.t)}<span>${m ? 'Main game' : 'Cozy game'}</span><button data-a="choose" data-id="${kind}" aria-label="Change ${kind} game">Change</button></div><div>${live ?
    `<p class="do">Playing now</p><div class="clock"></div><p class="last">${nx ? 'The plan was: ' + esc(nx) : 'You can leave yourself a note when you’re done.'}</p>${progress(kind)}<div class="row"><button class="btn ${m ? 'go' : 'warm'}" data-a="jot">${S.draft ? 'Edit your note' : 'Jot a note now'}</button></div>` :
    `<p class="do">${nx ? 'Do this next' : 'No note yet'}</p><${H} class="${nx.length > 75 ? 'long' : ''}">${esc(nx || (g.min && !over ? 'Where did you leave off?' : over ? 'Starting over. Leave yourself a note when you stop.' : 'You haven’t started this one yet.'))}</${H}><p class="last">${n ? esc(`${when(n.at)} you played ${dur(n.m)}. ${n.did}`) : g.min ? dur(g.min) + ' played' + (g.last ? ', last ' + onDay(g.last * 1000) : '') : ''}</p>${progress(kind)}<div class="row">${playBtn(g, m ? 'go' : 'warm')}<button class="btn" data-a="note" data-id="${id}">${nx ? 'Edit note' : 'Write a note'}</button><button class="btn" data-a="finish" data-id="${id}">Mark finished</button></div>`}</div></section>`;
}

// A main or cozy game you haven't touched for a month: what you were doing, from your notes and what Steam recorded
function welcome(kind, idle, g, n, nx, H) {
  const id = g.id, m = kind === 'main', F = feats(id).filter(f => f.at && f.at >= (M(id).over?.at || 0)).slice(0, n?.did ? 1 : 2), row = (at, a, b) => `<li><time>${until(new Date(at))}</time><div><strong>${esc(a)}</strong>${b ? `<span>${esc(b)}</span>` : ''}</div></li>`;
  const B = [...(n?.did ? [row(n.at, 'Your note', n.did)] : []), ...F.map(f => row(f.at, f.n, f.d))], b = playBtn(g, m ? 'go' : 'warm').replace('Start playing', m ? 'Pick up where I left off' : 'Pick it back up');
  return `<section class="slot back" data-tone="${id}" style="--d:${tones.get(id)};--tag:var(--${kind})"><div class="art">${wide(id)}</div><div class="who">${esc(g.t)}<span>${m ? 'Main game' : 'Cozy game'}</span><button data-a="choose" data-id="${kind}" aria-label="Change ${kind} game">Change</button></div><div><p class="do">It’s been ${ago(idle)}${nx ? '. You were about to' : ''}</p><${H} class="${nx.length > 75 ? 'long' : ''}">${esc(nx || 'Welcome back')}</${H}><p class="last">${dur(runMin(id))} played, last ${onDay(lastAt(id))}.${F.length ? n?.did ? '' : F.length > 1 ? ' The last things Steam recorded:' : ' The last thing Steam recorded:' : B.length ? '' : ' There are no notes from then, so a recap might help.'}</p>${B.length ? `<ul class="beats">${B.join('')}</ul>` : ''}<div class="row">${b}<button class="btn" data-a="startover" data-id="${id}">I’m starting over</button><button class="btn" data-a="recap" data-id="${id}">Find a story recap</button></div></div></section>`;
}

// The line under a library cover: hours and how far through, or how long an unplayed game is. Always one line, so rows stay even.
const under = g => { const p = share(g.id), m = played(g.id), l = len(g.id); return `<span>${m ? (m < 60 ? m + ' min' : Math.round(m / 60) + 'h') + ' played' : 'Not started'}</span>${p !== null ? `<span>${p}%</span>` : !m && l && !M(g.id).skip ? `<span>${Math.max(1, Math.round(l / 60))}h long</span>` : ''}`; };
const card = (g, small, extra = '') => { small ??= under(g); const p = share(g.id); if (p !== null) extra = meter(p, slotOf(g.id)) + extra; const s = slotOf(g.id), st = status(g), f = s ? (s === 'main' ? 'Main game' : 'Cozy game') : st === 'queue' ? (S.queue.indexOf(g.id) < 3 ? 'Up next' : 'Backlog') : st === 'aside' ? (filter === 'hidden' ? '' : 'Hidden') : st === 'ignored' ? 'Ignored in stats' : M(g.id).replay ? 'To replay' : st === 'finished' ? 'Finished' : st === 'done' && filter !== 'hidden' ? 'Not for me' : '', fin = st === 'finished', no = st === 'done'; return `<div class="card"><button class="game" data-a="open" data-id="${g.id}"><div class="pic">${pic(g.id)}${f ? `<span class="flag ${s}">${f}</span>` : ''}</div><span class="t" title="${esc(g.t)}">${esc(g.t)}</span><small>${small}</small>${extra}</button><button class="tick" data-a="mark" data-id="${g.id}" data-k="${fin ? '' : 'finished'}" aria-pressed="${fin}" aria-label="${esc(g.t)} finished" title="${fin ? 'Finished. Click to clear' : 'Mark finished'}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 13l5 5 9-11"/></svg></button>${s || fin ? '' : `<button class="tick nope" data-a="mark" data-id="${g.id}" data-k="${no ? '' : 'done'}" aria-pressed="${no}" aria-label="${esc(g.t)} not for me" title="${no ? 'Not for me. Click to bring it back' : 'Not for me'}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6 0 9.5 7 9.5 7a15 15 0 0 1-2.2 3M6.6 6.6C3.9 8.4 2.5 12 2.5 12s3.5 7 9.5 7a9 9 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg></button>`}</div>`; };
const about = g => (g.min ? dur(g.min) + ' played' : 'Not started') + (len(g.id) && !M(g.id).skip ? ', about ' + hrs(len(g.id)) + ' long' : '');
// Finished games, newest first, with a short recap of each year.
function finishedShelf(L) {
  const R = L.flatMap(g => fins(g.id).map((f, i, a) => ({ g, f, n: i + 1, m: Math.max(0, f.min - (a[i - 1]?.min || 0)) }))).sort((a, b) => b.f.at - a.f.at || a.g.t.localeCompare(b.g.t)), Y = new Map();
  for (const x of R) { const y = x.f.at ? new Date(x.f.at).getFullYear() : 'Date not known'; Y.set(y, [...(Y.get(y) || []), x]); }
  return '<p class="mute" style="margin-bottom:26px">Dates start as the day you last played. Open a game to change the date, rate it or add a thought.</p>' + [...Y].map(([y, X]) => {
    const long = [...X].sort((a, b) => b.m - a.m)[0], fav = [...X].filter(x => x.f.stars >= 4).sort((a, b) => b.f.stars - a.f.stars || b.m - a.m)[0];
    return `<section class="year"><h2>${y}</h2><p class="mute">${X.length} ${X.length === 1 ? 'game' : 'games'}, ${hrs(X.reduce((a, x) => a + x.m, 0))} played.${X.length > 1 && long.m ? ` Longest: ${esc(long.g.t)}.` : ''}${fav ? ` Favorite: ${esc(fav.g.t)}.` : ''}</p><div class="shelf">${X.map(x => card(x.g, (x.f.at ? fmt(new Date(x.f.at)) + ', ' : '') + dur(x.m) + (x.n > 1 ? ', replay' : ''), stars(x.f.stars) + (x.f.say ? `<span class="say">${esc(x.f.say)}</span>` : ''))).join('')}</div></section>`;
  }).join('');
}

/* ---- focus score ---- */
const allLogs = () => [...S.log, ...(S.live ? [{ g: S.live.g, at: S.live.at, m: Math.floor(liveSecs() / 60) }] : [])];
const focusWeeks = n => { const L = allLogs(); return [...Array(n)].map((_, i) => focusWeek(L, S.picks || [], +plus(-6 - 7 * i), +plus(1 - 7 * i))); }; // newest first
function focusChart() {
  const W = focusWeeks(weeks).reverse(), n = W.length, lab = w => fmt(new Date(w.from)), step = n > 12 ? 8 : 1;
  if (W.every(w => w.score === null)) return `<section class="stat" id="focus"><div><h2 class="big">Focus score by week</h2><p class="mute">The share of your play time that went to your two games.</p></div><div><p class="mute">Nothing played in ${n > 12 ? 'the past year' : 'the last 12 weeks'}.</p></div></section>`;
  const says = w => w.score === null ? 'Nothing played' : `${w.score}% focus, ${dur(w.focus)} of ${dur(w.tot)}`, split = w => w.real && w.focus ? ['main', 'cozy'].filter(k => w.split[k]).map(k => `${dur(w.split[k])} ${k}`).join(', ') : '';
  // Main at the bottom, cozy on top, with a thin gap between them
  const fill = w => { if (!w.real) return 'var(--other)'; const { main, cozy } = w.split; if (!main || !cozy) return `var(--${cozy ? 'cozy' : 'main'}-mark)`; const p = (main / w.focus * 100).toFixed(1) + '%'; return `linear-gradient(to top,var(--main-mark) ${p},transparent ${p} calc(${p} + 2px),var(--cozy-mark) calc(${p} + 2px))`; };
  return `<section class="stat" id="focus"><div><h2 class="big">Focus score by week</h2><p class="mute">The share of your play time that went to your two games.</p><ul class="key inline">${W.some(w => w.real) ? '<li><i style="background:var(--main-mark)"></i>Main game</li><li><i style="background:var(--cozy-mark)"></i>Cozy game</li>' : ''}${W.some(w => w.score !== null && !w.real) ? '<li><i style="background:var(--other)"></i>Estimated from your two most-played games that week</li>' : ''}</ul><div class="chips">${[[12, '12 weeks'], [52, 'Past year']].map(([n, t]) => `<button data-a="weeks" data-id="${n}" aria-pressed="${weeks === n}">${t}</button>`).join('')}</div></div><div><div class="plot"><span style="bottom:100%">100%</span><span style="bottom:50%">50%</span><span style="bottom:0">0%</span><ol class="bars" style="--n:${n}">${W.map((w, i) => `<li tabindex="0" class="${i < n * .2 ? 'l' : i > n * .75 ? 'r' : ''}" aria-label="Week of ${lab(w)}: ${says(w)}${split(w) ? ', ' + split(w) : ''}"><b style="height:${w.score || 0}%;background:${fill(w)}">${n <= 12 && i === n - 1 && w.score !== null ? `<em>${w.score}%</em>` : ''}</b><div class="tip" aria-hidden="true"><strong>Week of ${lab(w)}</strong>${says(w)}${split(w) ? '<br>' + split(w) : w.score !== null && !w.real ? '<br>Estimated' : ''}</div>${(n - 1 - i) % step ? '' : `<small>${lab(w)}</small>`}</li>`).join('')}</ol></div>
<details><summary>Show as a table</summary><table><thead><tr><th>Week of</th><th>Focus</th><th>Your two games</th><th>Main</th><th>Cozy</th><th>All play</th></tr></thead><tbody>${[...W].reverse().map(w => `<tr><td>${fmt(new Date(w.from), { month: 'short', day: 'numeric', year: 'numeric' })}</td><td>${w.score === null ? 'Nothing played' : w.score + '%' + (w.real ? '' : ' (estimated)')}</td><td>${dur(w.focus)}</td><td>${w.real ? dur(w.split.main) : ''}</td><td>${w.real ? dur(w.split.cozy) : ''}</td><td>${dur(w.tot)}</td></tr>`).join('')}</tbody></table></details></div></section>`;
}

/* ---- the other stats ---- */
const FORMAT = [4182, 3859, 492, 4191, 3871, 1756, 493, 3839, 1697, 1685, 3843, 3841, 7368, 7481, 1669]; // Singleplayer, Multiplayer, Indie, 2D, Moddable and the like say little about taste
const facts = () => games.map(g => ({ ...g, last: g.last * 1000, st: M(g.id).skip && M(g.id).st === 'finished' ? '' : M(g.id).st || '', skip: !!M(g.id).skip, len: len(g.id), busy: !!slotOf(g.id) || S.queue.includes(g.id) || !!M(g.id).replay, endless: !!M(g.id).skip || noEnd(g) }));
const noEnd = g => (g.tags || []).slice(0, 8).some(t => NO_END.includes(t)); // a guess from Steam's tags
// Mostly played against other people, going by Steam's tags: Multiplayer (3859) is near the top, Singleplayer (4182) isn't, and it's competitive (PvP, eSports or Competitive).
const versus = g => { const t = g.tags || [], top = t.slice(0, 8); return top.includes(3859) && !top.includes(4182) && [1775, 5055, 3878].some(x => t.includes(x)); };
const doubtful = () => games.filter(g => M(g.id).st === 'finished' && !M(g.id).skip && !M(g.id).keep && noEnd(g)); // marked finished, but may have no ending
const rowBar = (name, pct, says, c) => `<li><span>${esc(name)}</span><div><b style="width:${pct}%;background:var(${c})"></b></div><em>${says}</em></li>`;
const forDays = ms => { const n = Math.round(ms / DAY); return n < 1 ? 'less than a day' : days(n); };
function hopStats() {
  const P = S.picks || [], since = S.hopsFrom || 0, H = hops(P, S.hopSkip || [], since, BRIEF), from = since || P[0]?.at, real = H.list.filter(h => !h.off), played = h => allLogs().filter(l => l.g === h.from && l.at >= h.start && l.at < h.at).reduce((a, l) => a + l.m, 0);
  const big = !from ? 'Choose a main game to start counting' : `${H.count ? H.count + (H.count === 1 ? ' hop' : ' hops') : 'No hops'} since ${until(new Date(from))}`;
  const sub = [H.now && `${esc(G(H.now.g).t)} has been your main game for ${forDays(Date.now() - H.now.at)}.`, real.length >= 3 && `You usually stay with a main game for about ${forDays(middle(real.map(h => h.at - h.start)))}.`].filter(Boolean).join(' ');
  return `<section class="stat" id="hops"><div><h2 class="big">${big}</h2>${sub ? `<p class="mute">${sub}</p>` : ''}${P.length || since ? `<div class="row">${P.length ? '<button class="btn" data-a="hopreset">Reset count</button>' : ''}${since ? '<button class="btn text" data-a="hopall">Count from the beginning again</button>' : ''}</div>` : ''}</div><div>${H.list.length ? `<ul class="rel hops">${[...H.list].reverse().slice(0, 5).map(h => `<li class="${h.off ? 'off' : ''}"><div class="pic">${pic(h.to)}</div><div><h3>${esc(G(h.from).t)} to ${esc(G(h.to).t)}</h3><p class="mute">${until(new Date(h.at))}, after ${forDays(h.at - h.start)}${played(h) ? ' and ' + dur(played(h)) + ' played' : ''}. ${h.done ? 'You finished it, so this isn’t a hop.' : h.off ? 'Ignored.' : ''}</p></div>${h.done ? '<span></span>' : `<button class="btn" data-a="hop" data-id="${h.key}" aria-label="${h.off ? 'Count' : 'Ignore'} the switch to ${esc(G(h.to).t)}">${h.off ? 'Count it' : 'Ignore'}</button>`}</li>`).join('')}</ul>` : '<p class="mute">A hop is when you change your main game without finishing it. They’ll be listed here, and you can ignore any that shouldn’t count.</p>'}</div></section>`;
}
function followStats(F) {
  const max = Math.max(1, ...F.bins), L = ['Under 1 hour', '1 to 2 hours', '2 to 5 hours', '5 to 10 hours', '10 to 20 hours', 'Over 20 hours'], r = finishRate(F), D = doubtful().length, I = games.filter(g => M(g.id).skip).length;
  const review = F.full.length ? `<p class="check">${F.full.length === 1 ? 'One more has' : F.full.length + ' more have'} enough hours to be finished.</p><button class="btn" data-a="review">Review ${F.full.length === 1 ? 'it' : 'them'}</button>` : '';
  if (!F.finished.length) return `<section class="stat" id="follow"><div><h2 class="big">How often you finish games</h2>${review.replace('more has', 'game has').replace('more have', 'games have')}</div><div><p class="mute">This fills in once you mark a game finished.</p></div></section>`;
  const parts = [['Finished', F.finished.length, '--c1'], ['Stopped', F.dropped.length, '--c2'], ['Still playing', F.going.length, '--c3'], ['Not sure', F.full.length, '--lift']].filter(p => p[1]);
  return `<section class="stat" id="follow"><div><h2 class="big">${r === null ? `You’ve finished ${F.finished.length} ${F.finished.length === 1 ? 'game' : 'games'}` : `You finish ${r}% of the games you start`}</h2><p class="mute">${F.dropped.length ? `${F.finished.length} finished and ${F.dropped.length} stopped. When you stop, it’s usually about ${dur(Math.round(F.stop / 15) * 15 || F.stop)} in${F.part ? `, around ${F.part}% of the way through` : ''}.` : 'Nothing dropped yet.'}</p>${review}${D ? `<p class="check">${D === 1 ? 'One game you marked finished may have' : D + ' games you marked finished may have'} no real ending, like racing or sandbox games. You can leave ${D === 1 ? 'it' : 'them'} out of this number.</p>` : ''}${D || I ? `<div class="row"><button class="btn ${D ? '' : 'text'}" data-a="endings">${D ? 'Choose what to ignore' : `Ignored games (${I})`}</button></div>` : ''}</div><div>
${parts.length ? `<div class="split" aria-hidden="true">${parts.map(p => `<b style="flex:${p[1]};background:var(${p[2]})"></b>`).join('')}</div><ul class="key inline across">${parts.map(p => `<li><i style="background:var(${p[2]})"></i>${p[0]} <strong>${p[1]}</strong></li>`).join('')}</ul>` : ''}
${F.dropped.length ? `<h3 class="sub">How far you got in the ${F.dropped.length} you stopped playing</h3><ul class="rows">${F.bins.map((n, i) => rowBar(L[i], n / max * 100, n, '--c2')).join('')}</ul>` : ''}
<p class="mute aside">Stopped means marked not for me, or not played for two months. Games under 30 minutes, and games without an ending, are left out.${F.full.length ? ' Not sure means you’ve played longer than the game usually takes, but haven’t marked it.' : ''}</p></div></section>`;
}
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], hour = h => (h % 12 || 12) + (h < 12 ? ' AM' : ' PM');
function habitStats() {
  const H = habits(S.log, +plus(-365)); if (H.n < 5) return '<section class="stat" id="habits"><div><h2 class="big">When you play</h2></div><div><p class="mute">This fills in after a few more sessions.</p></div></section>';
  const d = H.days.indexOf(Math.max(...H.days)), p = ['morning', 'afternoon', 'evening', 'late at night'][H.parts.indexOf(Math.max(...H.parts))];
  return `<section class="stat" id="habits"><div><h2 class="big">You play most on ${DAYS[d]}s and ${p === 'late at night' ? p : 'in the ' + p}</h2><p class="mute">A typical session lasts ${dur(H.typical)}. From ${H.n} sessions in the past year.</p><p class="mute scale">Less <i></i> More</p></div><div><div class="heat" role="img" aria-label="Hours played by weekday and time of day. The table below has the totals.">${H.grid.map((r, i) => `<span>${DAYS[i].slice(0, 3)}</span>${r.map((m, h) => `<i class="${h < 5 ? 'l' : h > 18 ? 'r' : ''}" style="background:${m ? `color-mix(in oklab,var(--c1) ${Math.round(18 + 82 * m / H.max)}%,var(--panel))` : 'var(--panel)'}"><em class="tip"><strong>${DAYS[i]}, ${hour(h)}</strong>${m ? dur(m) + ' in the past year' : 'Never'}</em></i>`).join('')}`).join('')}<span></span>${[0, 6, 12, 18].map(h => `<small style="grid-column:${h + 2}/span 6">${h === 12 ? 'Noon' : h ? hour(h) : 'Midnight'}</small>`).join('')}</div>
<details><summary>Show as a table</summary><table><thead><tr><th>Day</th><th>Morning</th><th>Afternoon</th><th>Evening</th><th>Late night</th></tr></thead><tbody>${H.grid.map((r, i) => `<tr><td>${DAYS[i]}</td>${[[5, 12], [12, 17], [17, 21]].map(([a, b]) => `<td>${dur(r.slice(a, b).reduce((x, y) => x + y, 0))}</td>`).join('')}<td>${dur(r.slice(21).concat(r.slice(0, 5)).reduce((x, y) => x + y, 0))}</td></tr>`).join('')}</tbody></table></details></div></section>`;
}
function backlogStats(F) {
  const B = backlog(S.log, facts().filter(g => !g.skip), games.flatMap(g => fins(g.id).map(f => ({ id: g.id, at: f.at }))), 12, Date.now()), sum = k => B.reduce((a, m) => a + m[k].length, 0), a = sum('started'), b = sum('finished'), max = Math.max(2, ...B.flatMap(m => [m.started.length, m.finished.length])), name = m => fmt(new Date(m.at), { month: 'short' });
  if (!a && !b) return '<section class="stat" id="backlog"><div><h2 class="big">Games you start and finish</h2></div><div><p class="mute">This fills in once you start or finish a game.</p></div></section>';
  return `<section class="stat" id="backlog"><div><h2 class="big">${a > b ? 'You’re starting games faster than you finish them' : a < b ? 'You’re finishing games faster than you start them' : 'You’re finishing as many games as you start'}</h2><p class="mute">${a} started and ${b} finished since ${B.length ? fmt(new Date(B[0].at), { month: 'long', year: 'numeric' }) : 'now'}. ${games.filter(g => status(g) === 'new').length} in your library are still unplayed.</p><ul class="key inline"><li><i style="background:var(--c2)"></i>Started</li><li><i style="background:var(--c1)"></i>Finished</li></ul></div><div><div class="plot low"><span style="bottom:100%">${max}</span><span style="bottom:0">0</span><ol class="bars pair" style="--n:${B.length}">${B.map((m, i) => `<li tabindex="0" class="${i < 3 ? 'l' : i > B.length - 4 ? 'r' : ''}" aria-label="${name(m)}: ${m.started.length} started, ${m.finished.length} finished"><b style="height:${m.started.length / max * 100}%;background:var(--c2)"></b><b style="height:${m.finished.length / max * 100}%;background:var(--c1)"></b><div class="tip" aria-hidden="true"><strong>${fmt(new Date(m.at), { month: 'long', year: 'numeric' })}</strong>${['started', 'finished'].map(k => m[k].length ? `${k === 'started' ? 'Started' : 'Finished'}: ${m[k].slice(0, 4).map(id => esc(G(id).t)).join(', ')}${m[k].length > 4 ? ' and ' + (m[k].length - 4) + ' more' : ''}` : `Nothing ${k}`).join('<br>')}</div><small>${name(m)}</small></li>`).join('')}</ol></div>
<details><summary>Show as a table</summary><table><thead><tr><th>Month</th><th>Started</th><th>Finished</th></tr></thead><tbody>${[...B].reverse().map(m => `<tr><td>${fmt(new Date(m.at), { month: 'long', year: 'numeric' })}</td><td>${m.started.length}</td><td>${m.finished.length}</td></tr>`).join('')}</tbody></table></details></div></section>`;
}
function tasteStats(F) {
  const T = taste(F.finished.filter(g => !g.endless), F.dropped, FORMAT), N = info.tags || {}, rows = (L, k, c) => `<ul class="rows">${L.filter(x => N[x.t]).map(x => rowBar(N[x.t], x[k] / x.n * 100, `${x[k]} of ${x.n}`, c)).join('')}</ul>`, none = t => `<h2 class="big">What you tend to finish</h2></div><div><p class="mute">${t}</p>`;
  const ok = F.finished.length >= 5 && F.dropped.length >= 5 && T.more.length + T.less.length;
  return `<section class="stat" id="taste"><div>${!ok ? none('This fills in once you’ve marked at least five games finished and stopped playing five others.') : !Object.keys(N).length ? none('Waiting for tag names from Steam. They’ll load when you’re online.') : `<h2 class="big">${T.more.length ? `You finish ${T.more.slice(0, 2).map(x => N[x.t] && `<span class="whole">${esc(N[x.t])}</span>`).filter(Boolean).join(' and ')} games more often than others` : 'You finish all kinds of games about equally'}</h2><p class="mute">Based on Steam’s tags. Most games have several, so one game can count more than once.</p></div><div><div class="pairs">${T.more.length ? '<div><h3 class="sub">You finish these more</h3>' + rows(T.more, 'yes', '--c1') + '</div>' : ''}${T.less.length ? '<div><h3 class="sub">You stop playing these more</h3>' + rows(T.less, 'no', '--c2') + '</div>' : ''}</div>`}</div></section>`;
}
// Minutes for each of the last 12 months, and what they went to
function timeStats() {
  const L = allLogs(), t = new Date(), at = i => +new Date(t.getFullYear(), t.getMonth() - 11 + i, 1), B = [...Array(12)].map((_, i) => ({ at: at(i), m: 0, by: {} }));
  for (const l of L) { const b = l.at >= at(0) && B.findLast(b => l.at >= b.at); if (b) { b.m += l.m; b.by[l.g] = (b.by[l.g] || 0) + l.m; } }
  const all = {}; for (const b of B) for (const g in b.by) all[g] = (all[g] || 0) + b.by[g];
  const tot = B.reduce((a, b) => a + b.m, 0), T = most(all).slice(0, 5), top = Math.max(1, Math.ceil(Math.max(...B.map(b => b.m)) / 600)) * 600, life = games.reduce((a, g) => a + played(g.id), 0), name = b => fmt(new Date(b.at), { month: 'short' }), full = b => fmt(new Date(b.at), { month: 'long', year: 'numeric' });
  if (!tot) return '<section class="stat" id="time"><div><h2 class="big">Your hours</h2></div><div><p class="mute">This fills in once you’ve logged a few sessions.</p></div></section>';
  const wks = Math.max(1, (Date.now() - Math.max(at(0), Math.min(...L.map(l => l.at)))) / (7 * DAY));
  return `<section class="stat" id="time"><div><h2 class="big">You’ve played ${hrs(tot)} since ${full(B[0])}</h2><p class="mute">That’s about ${hrs(tot / wks)} a week. Your whole library adds up to ${hrs(life).replace(/\B(?=(\d{3})+ )/g, ',')}.</p></div><div><div class="plot low"><span style="bottom:100%">${top / 60}h</span><span style="bottom:0">0</span><ol class="bars" style="--n:12">${B.map((b, i) => `<li tabindex="0" class="${i < 3 ? 'l' : i > 8 ? 'r' : ''}" aria-label="${full(b)}: ${b.m ? dur(b.m) : 'nothing played'}"><b style="height:${b.m / top * 100}%;background:var(--c1)"></b><div class="tip" aria-hidden="true"><strong>${full(b)}</strong>${b.m ? `${dur(b.m)}<br>Mostly ${esc(G(most(b.by)[0]).t)}` : 'Nothing played'}</div><small>${name(b)}</small></li>`).join('')}</ol></div>
<h3 class="sub">Where the time went</h3><ul class="rows names">${T.map(g => rowBar(G(g).t, all[g] / all[T[0]] * 100, dur(all[g]).replace(/h .*/, 'h'), { main: '--main-mark', cozy: '--cozy-mark' }[slotOf(Number(g))] || '--other')).join('')}</ul>
<details><summary>Show as a table</summary><table><thead><tr><th>Month</th><th>Played</th><th>Most played</th></tr></thead><tbody>${[...B].reverse().map(b => `<tr><td>${full(b)}</td><td>${b.m ? dur(b.m) : 'Nothing'}</td><td>${b.m ? esc(G(most(b.by)[0]).t) : ''}</td></tr>`).join('')}</tbody></table></details></div></section>`;
}
const finishRate = F => F.finished.length && F.finished.length + F.dropped.length >= 5 ? Math.round(F.finished.length / (F.finished.length + F.dropped.length) * 100) : null;
// The four numbers at the top
function glance() {
  const H = hops(S.picks || [], S.hopSkip || [], S.hopsFrom || 0, BRIEF).count, since = S.hopsFrom || S.picks?.[0]?.at, F = followThrough(facts(), Date.now()), r = finishRate(F), y = new Date().getFullYear(), jan = +new Date(y, 0, 1), n = games.reduce((a, g) => a + fins(g.id).filter(f => f.at >= jan).length, 0), m = allLogs().filter(l => l.at >= jan).reduce((a, l) => a + l.m, 0);
  return [[since ? H : '–', `${H === 1 ? 'hop' : 'hops'}${since ? ' since ' + until(new Date(since)) : ''}`], [r === null ? '–' : r + '%', 'of games you start, you finish'], [n, `${n === 1 ? 'game' : 'games'} finished in ${y}`], [m < 60 ? dur(m) : Math.round(m / 60) + 'h', 'played in ' + y]].map(([v, t]) => `<div><b>${v}</b><span>${t}</span></div>`).join('');
}
// From whether you're sticking with your games, to whether you finish them, to how you play in general
const moreStats = () => { const F = followThrough(facts(), Date.now()), part = (t, h) => `<h2 class="part">${t}</h2>${h}`; return part('Staying focused', focusChart() + hopStats()) + part('Finishing games', followStats(F) + backlogStats(F) + tasteStats(F)) + part('Your play time', timeStats() + habitStats()); };

/* ---- backups ---- */
function backupBox() {
  const d = S.settings.backupDir, t = S.backupAt && new Date(S.backupAt);
  return `<div id="backups"><h4>Backups</h4><p>${!d ? 'Your notes and sessions are only saved on this PC. Pick a folder, like one in OneDrive, and Unhop will keep the last 30 days of backups there.' : `Unhop backs up to ${esc(d)} after every change and keeps the last 30 days. ${S.backupErr ? '' : t ? `Last saved ${onDay(+t)} at ${clockTime(+t)}.` : ''}`}</p>${d && S.backupErr ? `<p class="check">The last backup didn’t work. ${esc(S.backupErr)}</p>` : ''}</div><div class="row">${d ? '<button class="btn" data-a="backupnow">Back up now</button><button class="btn text" data-a="backupdir">Change folder</button><button class="btn text" data-a="backupoff">Stop backing up</button>' : '<button class="btn" data-a="backupdir">Choose a folder</button>'}<button class="btn text" data-a="restore">Restore a backup</button></div>`;
}

/* ---- updates ---- */
function updateBox() {
  const u = info.update, v = esc(u.version || ''), B = (a, t, x = '') => `<button class="btn ${x}" data-a="${a}">${t}</button>`;
  const [say, b] = { checking: ['Checking for updates…', ''], getting: [`Downloading version ${v}, ${u.part}% done.`, ''], installing: ['Unhop will close, update and open again.', ''], latest: ['You have the latest version.', B('upcheck', 'Check for updates')], none: ['There are no versions on GitHub yet.', B('upcheck', 'Check for updates')], failed: [esc(u.say || ''), B('upcheck', 'Check for updates')],
    ready: [`Version ${v} is ready to install. ${S.live ? 'Close your game first, since Unhop has to restart.' : 'Unhop will close for a moment and open again.'}`, `<button class="btn go" data-a="upnow" ${S.live ? 'disabled' : ''}>Update and restart</button>`] }[u.state] || ['', B('upcheck', 'Check for updates')];
  return `${say ? `<p class="${['ready', 'failed'].includes(u.state) ? 'check' : ''}">${say}</p>` : ''}${b ? `<div class="row">${b}</div>` : ''}`;
}
let boxed = ''; // redrawn only when it changes, so a button keeps its focus
function showUpdate() {
  const on = info.update.state === 'ready', g = $('.gear'), b = $('#update'), h = b && updateBox(); g.classList.toggle('dot', on); g.setAttribute('aria-label', on ? 'Settings, update ready' : 'Settings');
  if (b && (h !== boxed || !b.innerHTML)) { const f = b.contains(document.activeElement) && document.activeElement.dataset.a; b.innerHTML = boxed = h; if (f) (b.querySelector(`[data-a=${f}]`) || b.querySelector('button') || b).focus(); }
}

/* ---- the Sunday check-in ---- */
const dueWeek = () => S.settings.week ? recapWeek(Date.now()) : 0;
const most = by => Object.keys(by).map(Number).sort((a, b) => by[b] - by[a]); // most-played first
const showWeek = () => recapWeek(Date.now()) || monday(Date.now()); // the week a check-in is for, or else this week so far
function recapHtml(w) {
  const end = weekEnd(w), to = Math.min(end, Date.now()), L = allLogs(), P = S.picks || [], { by, tot } = weekMinutes(L, w, to);
  const f = focusWeek(L, P, w, to), pf = focusWeek(L, P, monday(w - 1), w), H = hops(P, S.hopSkip || [], S.hopsFrom || 0, BRIEF).list.filter(h => h.at >= w && h.at < to && !h.off && !h.done).length;
  const ses = L.filter(l => l.at >= w && l.at < to), noted = ses.filter(l => l.did || l.next).length, day = t => fmt(new Date(t), { weekday: 'long', month: 'short', day: 'numeric' });
  // Everything that was your main or cozy game while you played it, then what you have now.
  const Q = settled(P), KIND = { main: 'Main game', cozy: 'Cozy game', top: 'One of your two most played' }, now = [['main', S.main], ['cozy', S.cozy]].filter(x => x[1]), then = Object.keys(f.mine).map(Number).sort((a, b) => (f.role[a] === 'cozy') - (f.role[b] === 'cozy') || f.mine[b] - f.mine[a]);
  const label = (g, k) => { if (k === 'top') return KIND.top; const left = leftAt(Q, g, k); return !left ? KIND[k] : left >= end ? KIND[k] + ' that week' : `${KIND[k]} until ${fmt(new Date(left), { weekday: 'long' })}`; };
  const two = [...then.map(g => [label(g, f.role[g]), g]), ...now.filter(([, g]) => !then.includes(g)).map(([k, g]) => [`Your ${k} game now`, g])], others = Object.entries(by).filter(([g]) => !two.some(x => x[1] === +g)).sort((a, b) => b[1] - a[1]);
  const row = ([k, id]) => { const m = by[id] || 0, gn = gained(id, w, to, m), say = M(id).st === 'finished' ? 'Finished' : sayPercent(prog(id)); return `<li><div class="pic">${pic(id)}</div><div><h3>${esc(G(id).t)}</h3><p class="mute">${k}.${m ? ` ${dur(m)} played${gn ? ', ' + gn : ''}.` : ''}${say ? ' ' + say + '.' : ''}</p></div></li>`; };
  const fig = (v, t) => `<div><b>${v}</b><span>${t}</span></div>`, nx = S.main && nextOf(S.main), won = games.filter(g => fins(g.id).some(x => x.at >= w && x.at < end));
  return `<div class="sheet"><div><h2 id="dt">${to < end && !recapWeek(Date.now()) ? 'Your week so far' : 'Your week'}</h2><p class="mute">${day(w)} to ${day(Math.min(to, end - 1))}</p></div>
<div class="figs">${fig(tot ? dur(tot) : 'None', 'played')}${fig(f.score === null ? '–' : f.score + '%', f.score !== null && pf.score !== null && pf.score !== f.score ? `focus, ${f.score > pf.score ? 'up' : 'down'} from ${pf.score}%` : 'focus')}${fig(H, H === 1 ? 'hop' : 'hops')}${fig(`${noted} of ${ses.length}`, 'sessions with a note')}</div>
${won.length ? `<div class="quote"><span class="mute">Finished this week</span><p>${won.map(g => esc(g.t)).join(', ')}</p></div>` : ''}${two.length ? `<ul class="rel">${two.map(row).join('')}</ul>` : ''}${others.length ? `<p class="mute">Also played: ${others.slice(0, 4).map(([g, m]) => `${esc(G(+g).t)} (${dur(m)})`).join(', ')}${others.length > 4 ? ` and ${others.length - 4} more` : ''}.</p>` : ''}
${nx ? `<div class="quote"><span class="mute">Next time in ${esc(G(S.main).t)}</span><p>${esc(nx)}</p></div>` : ''}<div class="row"><button class="btn go" data-a="close">Done</button><button class="btn text" data-a="tostats">See all your stats</button></div></div>`;
}

/* ---- the finish planner ---- */
const tracked = () => [...S.rel].sort((a, b) => (a.d || '9') < (b.d || '9') ? -1 : 1), isOut = r => !!r.d && from(r.d) <= day0(), ahead = () => tracked().filter(r => r.d && from(r.d) > day0());
const TO = { h: 'finish the story', n: 'finish, extras included,', c: 'see everything in it', own: 'finish it' }, aWeek = h => h === 1 ? '1 hour a week' : h + ' hours a week';
function planHead(f) {
  const id = S.main, t = esc(brief(id)), nx = ahead()[0], k = nx && f.date ? gap(from(nx.d), f.date) : 0;
  const title = !id ? 'Choose a main game to see when you’d finish it' : f.date ? `Stick with ${t} and you’d ${TO[f.k]} by ${until(f.date)}` : f.e.how === 'none' ? `How long is ${t}?` : f.e.how === 'ended' ? `You’ve finished the story of ${t}` : f.left <= 0 ? `You’ve played past the usual length of ${t}` : `At ${aWeek(f.wk)}, ${t} is years away`;
  const sub = f.date ? [nx && (k > 0 ? `That’s ${days(k)} before ${nx.t} comes out.` : k ? `That’s ${days(-k)} after ${nx.t} comes out.` : `That’s the day ${nx.t} comes out.`), f.split && gap(f.split, f.date) >= 14 && `If you keep splitting your time like you have this past year, it’s more like ${until(f.split)}.`].filter(Boolean).join(' ')
    : f.e.how === 'ended' ? `Mark it finished${f.L.some(x => x.left > 0) ? ', or pick how much more you want to do' : ', or carry on with the extras'}.` : id && f.e.how === 'none' ? `You’ve played ${dur(played(id))} so far. ${info.igdb ? 'IGDB has no reliable time for this one, so enter a rough total.' : 'Connect IGDB to fill this in for every game, or enter a rough total.'}` : '';
  return `<h1>${title}</h1>${sub ? `<p>${esc(sub)}</p>` : ''}`;
}
function planRoad(f) {
  const R = ahead(), wide = Math.min(1400, innerWidth * .94), px = innerWidth < 680 ? 84 : R.length > 5 ? 104 : 138; if (!R.length && !f.date) return '';
  const span = Math.max(60, ...R.map(r => gap(from(r.d), day0())), f.date ? gap(f.date, day0()) : 0) * 1.06, pos = d => gap(d, day0()) / span * 100, X = pins(R.map(r => pos(from(r.d))), px / wide * 100, 10 / wide * 100);
  return `<div class="track ${R.length ? '' : 'bare'}" style="--w:${px}px"><div class="road"><b style="width:${f.date ? pos(f.date) : 0}%"></b></div>${R.map((r, i) => `<i class="pin" style="left:${pos(from(r.d))}%" title="${esc(r.t)}, ${until(from(r.d))}"></i>${X[i] === null ? '' : `<div class="m" style="left:${X[i]}%" title="${esc(r.t)}"><span>${until(from(r.d))}</span><div class="pic">${relPic(r)}</div></div>`}`).join('')}<span class="s">Today</span>${f.date ? `<span class="end" style="left:clamp(${far(f.date) ? 128 : 108}px,${pos(f.date)}%,calc(100% - ${far(f.date) ? 74 : 52}px))">Finish ${until(f.date)}</span>` : ''}</div>`;
}
const aimText = x => `${x.k === 'own' ? 'Your length' : KIND[x.k]}, ${x.left > 0 ? hrs(x.left).replace(/ hours?/, 'h') + ' left' : 'done'}`;
const usually = f => f.usually >= .5 ? `You’ve been playing about ${hrs(f.usually * 60)} a week across all your games.` : 'You haven’t played much lately, so this is a guess.';
function planTop(f) {
  const id = S.main, any = f.L.some(x => x.left > 0), need = id && !f.date && f.left <= 0 && f.e.how !== 'ended';
  return `<div class="plan"><div id="planhead">${planHead(f)}</div>${any ? `<div class="ctl">${f.L.length > 1 ? `<div class="chips" role="group" aria-label="How far you want to take it">${f.L.map(x => `<button data-a="aim" data-id="${x.k}" aria-pressed="${x.k === f.k}" ${x.k === 'own' && f.k === 'own' ? 'disabled' : ''}>${aimText(x)}</button>`).join('')}</div>` : ''}<label for="wk"><span>Time for ${esc(brief(id))}</span><output id="wkout" for="wk">${aWeek(f.wk)}</output></label><input id="wk" type="range" min="1" max="30" value="${Math.min(30, f.wk)}" aria-valuetext="${aWeek(f.wk)}"><p class="mute">${usually(f)}${f.left > 0 ? ` ${hrs(f.left)} left, going by ${f.k === 'own' ? 'the length you set' : f.e.how === 'story' ? basis(f.e) : 'IGDB’s times'}.` : ''}</p></div>` : ''}</div>${need ? `<div class="sheet" style="padding:18px 0 0">${info.igdb ? '' : '<div class="row"><button class="btn go" data-a="igdb">Connect IGDB</button></div>'}${lenForm(id, info.igdb ? 'go' : '')}</div>` : ''}<div id="planroad">${planRoad(f)}</div>`;
}
// For each release: would you finish first, and what would it take?
function relList(f) {
  const R = tracked(), out = R.filter(isOut).reverse(), extra = f.L.find(x => x.k === 'n' && x.left > f.left && f.k === 'h'), t = esc(brief(S.main));
  const away = r => { if (!r.d) return r.says || 'No date yet'; const k = gap(from(r.d), day0()); return fmt(from(r.d), { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }) + (k > 0 ? ', in ' + days(k) : k === 0 ? ', out today' : k > -14 ? ', out ' + days(-k) + ' ago' : ', out ' + (k > -61 ? Math.round(-k / 7) + ' weeks' : Math.round(-k / 30.4) + ' months') + ' ago'); };
  const says = r => {
    const n = r.d ? gap(from(r.d), day0()) : 0; if (n < 1 || !(f.left > 0)) return ''; const k = f.date ? gap(from(r.d), f.date) : -1, a = hoursFor(f.left, n), b = extra && hoursFor(extra.left, n);
    const need = a > 60 ? 'Too close to finish first.' : k >= 0 && b && b <= f.wk ? 'There’s time for the extras too.' : `Finishing first takes ${aWeek(a)}${b && b <= 60 ? `, or ${b} with extras` : ''}.`;
    return `<p><b>${!f.date ? '' : k > 0 ? `You’d finish ${t} ${days(k)} before` : k ? `You’d finish ${t} ${days(-k)} after` : `You’d finish ${t} that day`}</b></p><p class="mute">${need}</p>`;
  };
  const list = L => `<ul class="rel">${L.map(r => `<li><div class="pic">${relPic(r)}</div><div><h3>${esc(r.t)}</h3><p>${esc(away(r))}</p>${r.was ? `<p class="mute">${esc((r.d ? 'Moved from ' : 'Was due ') + until(from(r.was)))}</p>` : ''}${says(r)}</div><button class="icon" data-a="delrel" data-id="${r.id}" aria-label="Stop tracking ${esc(r.t)}"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></li>`).join('')}</ul>`;
  const soon = R.filter(r => !isOut(r)); return R.length ? `${soon.length ? list(soon) : ''}${out.length ? `<h3 class="sub" style="margin:28px 0 12px">Already out</h3>${list(out)}` : ''}` : '<p class="mute">Nothing tracked yet. Add a release to see whether you’ll finish your main game first.</p>';
}

/* ---- parked games ---- */
const lastAt = id => Math.max(G(id).last * 1000 || 0, ...S.log.filter(l => l.g === id).map(l => l.at));
// When a game was parked: set when you swap it out, or for older swaps, taken from the history of your two games.
const parkedAt = id => { if (M(id).parked !== undefined) return M(id).parked || 0; const P = settled(S.picks || []); return Math.max(...['main', 'cozy'].map(k => P.some(p => p[k] === id) ? leftAt(P, id, k) : 0)); };
// Games you swapped out come first, then others you left near the end in the past year; the shortest finish first in each.
const parked = () => games.filter(g => !slotOf(g.id) && !S.queue.includes(g.id) && !M(g.id).st && !M(g.id).skip && !M(g.id).replay && M(g.id).parked !== false && (g.min || g.own)).map(g => ({ g, at: parkedAt(g.id), e: prog(g.id) }))
  .filter(x => M(x.g.id).parked || (runMin(x.g.id) >= 30 && !noEnd(x.g) && ['story', 'hours', 'own'].includes(x.e.how) && (x.at || (near(x.g) && Date.now() - lastAt(x.g.id) < 365 * DAY)))).sort((a, b) => !!b.at - !!a.at || (a.e.left || 1e9) - (b.e.left || 1e9));
function parkedRow({ g, at, e }) {
  const id = g.id, nx = nextOf(id), f = nx ? null : feats(id).find(f => f.story), l = lastAt(id), k = cozy(g) ? 'cozy' : 'main', pct = share(id);
  return `<li><button class="pic" data-a="open" data-id="${id}" aria-label="${esc(g.t)} details">${pic(id)}</button><div><h3>${esc(g.t)}</h3><p class="mute">${e.how === 'none' ? `${dur(runMin(id))} played.` : e.how === 'past' ? 'Past the usual length.' : leftOf(id) + '.'} ${nx ? 'Next: ' + esc(nx) : f ? `Last milestone: ${esc(f.n)}.` : at ? `Parked ${onDay(at)}.` : l ? `Last played ${gap(day0(), day0(new Date(l))) < 7 ? onDay(l) : until(new Date(l))}.` : ''}</p>${pct === null ? '' : meter(pct)}</div><button class="btn" data-a="pick" data-id="${id}" data-k="${k}" aria-label="Return to ${esc(g.t)}">Return</button></li>`;
}
function parkedList() { const L = parked(); return L.length ? `<div class="parks" id="parked"><h2>Parked</h2><p class="mute">Games you left partway through.</p><ul class="pk">${L.slice(0, 3).map(parkedRow).join('')}</ul>${L.length > 3 ? `<button class="btn text" data-a="allparked">See all ${L.length}</button>` : ''}</div>` : ''; }
// Achievements you've earned in a game. They're fetched the first time a page needs them, then the page is drawn again.
const featsHad = new Map();
function feats(id) {
  const had = featsHad.get(id); if (had?.at === info.syncedAt || id < 0) return had?.L || [];
  featsHad.set(id, { at: info.syncedAt, L: had?.L || [] }); unhop.feats(id).then(L => { const old = featsHad.get(id); if (JSON.stringify(old.L) === JSON.stringify(L)) return; old.L = L; if (['now', 'journal'].includes(view) && !$('#view').contains(document.activeElement)) draw(); else if (view === 'journal' && document.activeElement?.matches('.cover h1')) { draw(); $('.cover h1')?.focus({ preventScroll: true }); } });
  return had?.L || [];
}
// How far through a game is, as one number for a small bar, or null when there's nothing fair to show
const share = id => { const e = prog(id), g = G(id); return !runMin(id) || M(id).st || M(id).skip || !['story', 'own', 'hours'].includes(e.how) || (noEnd(g) && !slotOf(id) && e.how !== 'own') ? null : Math.max(1, Math.min(99, Math.round(e.mid * 100))); };
const meter = (p, c = '') => `<span class="meter ${c}" aria-hidden="true"><b style="width:${p}%"></b></span>`;
// Since when your main game has been your main game
const mainSince = () => { const P = S.picks || []; let t = 0; for (let i = P.length - 1; i >= 0 && P[i].main === S.main; i--) t = P[i].at; return t; };
// Ten days without playing your main game: ask once, then stay quiet until you've played it and stopped again.
function stalled() { const id = S.main; if (!id || S.live) return 0; const since = mainSince(), from = Math.max(lastAt(id), since), n = Math.floor((Date.now() - from) / DAY); return from && n >= 10 && !(M(id).kept >= from) ? { n, never: lastAt(id) < since } : 0; }
const heldNow = () => S.hold && S.main && !slotOf(S.hold.g) && byId.has(S.hold.g) ? S.hold : null;

const V = {
  stats() {
    if (!allLogs().length && !games.some(g => fins(g.id).length)) return `<section class="run"><h1>Nothing to show yet</h1><p>Your stats fill in as you play Steam games with Unhop running. You can also log a session by hand.</p><div class="row" style="margin-top:20px">${S.main ? '' : '<button class="btn go" data-a="choose" data-id="main">Choose a main game</button>'}<button class="btn" data-a="add">Log a session</button></div></section>`;
    const W = focusWeeks(5), now = W[0], past = W.slice(1).filter(w => w.real && w.score !== null), avg = past.length && Math.round(past.reduce((a, w) => a + w.focus, 0) / past.reduce((a, w) => a + w.tot, 0) * 100);
    const away = {}; for (const w of W.slice(0, 4)) for (const g in w.other) if (!slotOf(+g)) away[g] = (away[g] || 0) + w.other[g]; const A = Object.entries(away).sort((a, b) => b[1] - a[1]).slice(0, 3);
    const title = !S.main && !S.cozy ? 'Choose a main or cozy game to start your focus score' : now.score === null ? 'Nothing played in the last 7 days' : `${now.score}% of your play time went to your main and cozy games in the last 7 days`;
    const d = now.score - avg, sub = now.score === null ? '' : past.length ? (d ? `That’s ${d > 0 ? 'up' : 'down'} from ${avg}% over the ${past.length === 1 ? 'week' : past.length + ' weeks'} before.` : 'That’s the same as the weeks before.') : now.real ? 'Unhop started keeping track of your main and cozy games this week, so earlier weeks are estimates that run a little high.' : '';
    return `<section class="run lead"><div><h1>${title}</h1>${sub ? `<p>${sub}</p>` : ''}<div class="row" style="margin-top:20px"><button class="btn go" data-a="week">Week in review</button></div></div><div class="figs">${glance()}</div><div class="pulls"><h2>What pulled you away</h2>${A.length ? `<ul>${A.map(([g, m]) => `<li><button class="book slim" data-a="open" data-id="${g}"><span class="pic">${pic(+g)}</span><span><strong>${esc(G(+g).t)}</strong><span class="soft">${dur(m)} in the last four weeks</span></span></button></li>`).join('')}</ul>` : '<p>Nothing in the last four weeks.</p>'}</div></section><div class="wrap stats">${tip('stats')}${moreStats()}</div>`;
  },
  now() {
    const start = +plus(-6), w = [...S.log, ...(S.live ? [{ g: S.live.g, at: S.live.at, m: Math.floor(liveSecs() / 60) }] : [])].filter(l => l.at >= start), sum = f => w.filter(f).reduce((a, l) => a + l.m, 0);
    // Each session keeps the colour of what its game was to you then, so changing your main game doesn't recolour the past.
    const R = settled(S.picks || []), role = new Map(w.map(l => [l, roleOf(R, l)])), held = k => [...new Set([S[k], ...[...w].sort((a, b) => b.at - a.at).filter(l => role.get(l) === k).map(l => l.g)])].filter(Boolean);
    // One line for your main games and one for cozy. With more than one that week, the names go underneath.
    const K = [...['main', 'cozy'].flatMap(k => { const H = held(k), P = H.filter(g => sum(l => l.g === g && role.get(l) === k)), L = P.length ? P : H.slice(0, 1); return L.length ? [[L.length > 1 ? (k === 'main' ? 'Main games' : 'Cozy games') : G(L[0]).t, '--' + k + '-mark', l => role.get(l) === k, L.length > 1 ? L.map(brief).join(', ') : '']] : []; }), ['Other games', '--other', l => !role.get(l)]];
    const D = [...Array(7)].map((_, i) => { const d = plus(i - 6); return { d, v: K.map(k => w.filter(l => k[2](l) && +day0(new Date(l.at)) === +d).reduce((a, l) => a + l.m, 0)) }; }), max = Math.max(60, ...D.map(x => x.v.reduce((a, b) => a + b)));
    const x = S.nudge && S.log.find(l => l.id === S.nudge && !slotOf(l.g)), other = S.live && !slotOf(S.live.g), dw = dueWeek(), hold = heldNow(), still = stalled();
    let wk = dw && S.weekSeen !== dw && !S.live ? { ...weekMinutes(S.log, dw, weekEnd(dw)), f: focusWeek(S.log, S.picks || [], dw, weekEnd(dw)) } : null; if (wk && !wk.tot) wk = null;
    const ask = (g, h, p, b) => `<aside class="nudge"><div class="pic">${pic(g)}</div><div><h3>${h}</h3><p>${p}</p></div><div class="row">${b}</div></aside>`;
    const add = id => S.queue.includes(id) ? '' : `<button class="btn" data-a="queue" data-id="${id}">Add to backlog</button>`;
    return `<div class="duo">${slot('main')}${slot('cozy')}</div>${other ? ask(S.live.g, `You’re playing ${esc(G(S.live.g).t)}`, S.main && nextOf(S.main) ? `In ${esc(G(S.main).t)} you were about to: ${esc(nextOf(S.main))}` : 'It’s not one of your two games.', add(S.live.g)) :
      x && (S.main || S.cozy) ? ask(x.g, `You played ${esc(G(x.g).t)} for ${dur(x.m)} ${onDay(x.at)}`, 'It’s not one of your two games. Want to line it up for later?', `<button class="btn" data-a="oneoff">Just a one-off</button>${add(x.g)}`) :
      hold && Date.now() >= hold.until ? ask(hold.g, `Still want to play ${esc(G(hold.g).t)}?`, `You put it on hold ${onDay(hold.at)}. If you swap, ${esc(brief(S.main))} gets parked and you can pick it back up later.`, `<button class="btn" data-a="holdno">Stay with ${esc(brief(S.main))}</button><button class="btn go" data-a="holdgo">Swap to it</button>`) :
      wk ? ask(most(wk.f.focus ? wk.f.mine : wk.by)[0], `Your week: ${dur(wk.tot)} played`, `${wk.f.focus ? `${wk.f.score}% went to ${new Intl.ListFormat('en').format(most(wk.f.mine).slice(0, 3).map(g => esc(G(g).t)))}. ` : ''}See how it went.`, '<button class="btn go" data-a="week">See your week</button><button class="btn text" data-a="weekno">Hide</button>') :
      still ? ask(S.main, still.never ? `${esc(brief(S.main))} has been your main game for ${still.n} days, and you haven’t played it` : `You haven’t played ${esc(brief(S.main))} in ${still.n} days`, 'Still want to finish it?', '<button class="btn" data-a="keepmain">Keep it</button><button class="btn" data-a="park">Park it</button><button class="btn" data-a="choose" data-id="main">Swap it</button>') : ''}
<div class="wrap two"><section><div class="head"><h2>Recent sessions</h2><button class="btn" data-a="add">Log a session</button></div>${S.log.length || S.live ? `<ul class="log">${liveEntry()}${recent()}</ul>` : '<p class="mute">Nothing logged yet. Play any Steam game while Unhop is running and it will show up here.</p>'}</section>
<section><div class="head"><h2>The last 7 days</h2>${(f => S.main || S.cozy ? f.score === null ? '' : `<a class="to" href="#stats">${f.score}% focus</a>` : '')(focusWeeks(1)[0])}</div><ol class="week">${D.map((x, i) => `<li class="${i === 6 ? 'now' : ''}" aria-label="${fmt(x.d, { weekday: 'long' })}: ${dur(x.v.reduce((a, b) => a + b))}">${x.v.map((v, j) => v ? `<b style="height:${v / max * 150}px;background:var(${K[j][1]})"></b>` : '').reverse().join('')}<span>${fmt(x.d, { weekday: 'short' })}</span></li>`).join('')}</ol><ul class="key">${K.map(k => `<li><i style="background:var(${k[1]})"></i><span>${esc(k[0])}${k[3] ? `<small>${esc(k[3])}</small>` : ''}</span><b>${dur(sum(k[2]))}</b></li>`).join('')}</ul>${parkedList()}${upNext()}</section></div>`;
  },
  journal: () => journalPage(),
  library() {
    const F = [['all', 'All'], ['playing', 'Playing'], ['queue', 'Backlog'], ['finished', 'Finished'], ['hidden', 'Hidden']];
    return `<div class="wrap"><div class="head"><h1>Library</h1><div class="row"><input class="find" id="find" type="search" placeholder="Search your games" aria-label="Search your games" value="${esc(q)}"><select id="sort" aria-label="Sort by" style="width:auto" ${['finished', 'queue'].includes(filter) ? 'hidden' : ''}>${[['recent', 'Last played'], ['name', 'Name'], ['most', 'Most played']].map(([k, n]) => `<option value="${k}" ${sort === k ? 'selected' : ''}>${n}</option>`).join('')}</select></div></div>${tip('library')}<div class="sift"><div class="chips">${F.map(([k, n]) => `<button data-a="filter" data-id="${k}" aria-pressed="${filter === k}">${n}</button>`).join('')}</div><div class="only" role="group" aria-label="Show only">${[...(filter === 'finished' ? [['replay', 'To replay']] : filter === 'all' ? [['begun', 'Started']] : []), ['cozy', 'Cozy'], ['inst', 'Installed']].map(([k, n]) => `<button data-a="only" data-id="${k}" aria-pressed="${only[k]}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 13l5 5 9-11"/></svg>${n}</button>`).join('')}</div></div>${filterNote()}<div id="shelf">${shelf()}</div></div>`;
  },
  releases() {
    const f = finish();
    const b = new Date(), m = new Date(b.getFullYear(), b.getMonth() + month, 1), n = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate();
    return `<section class="run" id="plan">${planTop(f)}</section>
<div class="wrap two"><section><div class="head"><h2>${fmt(m, { month: 'long', year: 'numeric' })}</h2><div class="row"><button class="icon" data-a="mon" data-id="-1" aria-label="Previous month"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button><button class="icon" data-a="mon" data-id="1" aria-label="Next month"><svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg></button></div></div><div class="cal">${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(x => `<span>${x}</span>`).join('')}${'<div class="no"></div>'.repeat(m.getDay())}${[...Array(n)].map((_, i) => { const d = new Date(m.getFullYear(), m.getMonth(), i + 1), r = S.rel.filter(r => r.d === iso(d)), e = f.date && +d === +f.date; return r.length ? `<div class="is" title="${r.map(x => esc(x.t)).join(', ')}" style="background:#15171b"><div class="art">${r[0].img ? relPic(r[0]) : ''}</div><em>${i + 1}</em><b>${r.map(x => esc(x.t)).join(', ')}</b></div>` : `<div class="${+d === +day0() ? 'today' : ''} ${e ? 'fin' : ''}">${i + 1}${e ? '<br>Finish' : ''}</div>`; }).join('')}</div></section>
<section><div class="head"><h2>Tracking</h2><button class="btn" data-a="newrel">Track a release</button></div><div id="rels">${relList(f)}</div></section></div>`;
  }
};

const ORDER = { recent: (a, b) => b.last - a.last || a.t.localeCompare(b.t), name: (a, b) => a.t.localeCompare(b.t), most: (a, b) => b.min - a.min };
// All starts with your main game, cozy game and up next, in that order; the chosen sort covers the rest.
const rank = g => { const s = slotOf(g.id), i = S.queue.indexOf(g.id); return s === 'main' ? 0 : s === 'cozy' ? 1 : i >= 0 && i < 3 ? 2 + i : 99; };
function shelf() {
  // All leaves out games marked not for me, unless you search for one.
  const L = games.filter(g => (filter === 'all' ? !['done', 'aside'].includes(status(g)) || q.trim() ? !only.begun || begun(g) : false : filter === 'hidden' ? ['done', 'aside'].includes(status(g)) : (filter === 'finished' ? fins(g.id).length && (!only.replay || M(g.id).replay) : status(g) === filter)) && (!only.cozy || cozy(g)) && (!only.inst || g.inst) && g.t.toLowerCase().includes(q.trim().toLowerCase())).sort((a, b) => (filter === 'all' && !only.begun ? rank(a) - rank(b) : 0) || ORDER[sort](a, b));
  if (filter === 'finished' && L.length) return finishedShelf(L);
  if (filter === 'queue' && S.queue.length) return backlogList(L);
  if (filter === 'hidden' && L.length) return hiddenShelf(L);
  const N = filter === 'all' && only.begun ? L.filter(near).sort((a, b) => prog(a.id).left - prog(b.id).left) : [], rest = N.length ? L.filter(g => !N.includes(g)) : L;
  const top = N.length ? `<h2>Close to finishing</h2><p class="mute" style="margin:6px 0 18px">You’re at least 60% of the way through these.</p><div class="shelf">${N.map(g => card(g, `<span>${leftOf(g.id)}</span>${share(g.id) === null ? '' : `<span>${share(g.id)}%</span>`}`)).join('')}</div>${rest.length ? '<h2 style="margin:44px 0 18px">Other games you’ve started</h2>' : ''}` : '';
  return L.length ? `${top}<div class="shelf">${rest.slice(0, shown).map(g => card(g)).join('')}</div>${rest.length > shown ? `<div class="row" style="justify-content:center;margin-top:32px"><button class="btn" data-a="more">Show ${Math.min(120, rest.length - shown)} more</button></div>` : ''}` : `<p class="mute">No games here. ${q ? 'Try a different search.' : only.cozy || only.inst || (filter === 'all' && only.begun) ? 'Turn off a filter to see more.' : filter === 'queue' ? 'Add the games you want to play after your main one, in the order you want to play them.' : 'Open a game to add it to up next or mark it finished.'}</p>`;
}

/* ---- drawing ---- */
let lastView = ''; const spot = {}; // each tab keeps its own place
function draw(top) {
  const h = location.hash.slice(1); if (top) spot[view] = scrollY; view = V[h] ? h : 'now';
  const hold = document.activeElement?.matches('#view .hours') ? document.activeElement.value : null;
  const sought = document.activeElement?.matches('#find,#jq') && view === lastView ? [document.activeElement.id, document.activeElement.selectionStart] : null; lastView = view;
  $('#view').innerHTML = (info.problem ? `<p class="warn">${esc(info.problem)}. Check that Steam is installed and you’ve signed in, then sync again.</p>` : '') + V[view]();
  if (hold !== null && $('#view .hours')) { $('#view .hours').value = hold; $('#view .hours').focus(); }
  if (sought && $('#' + sought[0])) { const f = $('#' + sought[0]); f.focus(); f.setSelectionRange(sought[1], sought[1]); } // a background update must not stop your typing
  document.querySelectorAll('.tabs a').forEach(a => a.hash === '#' + view ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  if (top) scrollTo(0, spot[view] || 0); clock(); stamp();
}
function clock() { if (!S?.live) return; const s = liveSecs(), p = n => String(n).padStart(2, '0'), t = (s >= 3600 ? Math.floor(s / 3600) + ':' + p(Math.floor(s / 60) % 60) : Math.floor(s / 60)) + ':' + p(s % 60); document.querySelectorAll('.clock').forEach(c => { c.textContent = t; }); }
setInterval(() => { if (S?.live && view === 'now' && !$('#dlg').open && !$('#view').contains(document.activeElement)) draw(); }, 60000); // keep the 7-day chart moving
function stamp() { const m = Math.floor((Date.now() - info.syncedAt) / 6e4); $('#synced').textContent = info.problem ? 'Steam not synced' : m < 1 ? 'Steam synced just now' : `Steam synced ${m} min ago`; }
setInterval(clock, 1000); setInterval(stamp, 20000);
function toast(t, undo) {
  clearTimeout(tt); const b = $('#toast'); b.hidden = false; b.textContent = t; b.style.paddingRight = undo ? '' : '20px'; b.dataset.rev = undo?.rev ?? '';
  if (undo) { const u = document.createElement('button'); u.textContent = 'Undo'; u.onclick = () => { b.hidden = true; const old = JSON.parse(undo.before); if (S.rev === undo.rev) change('', () => { S = { ...old, rev: S.rev }; }); }; b.append(u); }
  tt = setTimeout(() => { b.hidden = true; }, 6000);
}
const shut = '<div class="shut"><button type="button" class="icon" data-a="close" aria-label="Close" title="Close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>'; // stays in the corner while a popup scrolls
// A note you typed but didn't save is kept on this PC, and put back when you open that note again.
const loose = { get: k => { try { return JSON.parse(localStorage.getItem('note:' + k)); } catch { return null; } }, set: (k, v) => localStorage.setItem('note:' + k, JSON.stringify(v)), drop: k => localStorage.removeItem('note:' + k) };
function stash() {
  const f = $('#dlg form[data-f=note]'); if (!f || f.dataset.done) return; const T = ['#f-did', '#f-next'].map($); f.dataset.done = 1;
  if (T.some(t => t && t.value !== t.defaultValue && t.value.trim())) { loose.set(f.dataset.key, { did: T[0]?.value ?? '', next: T[1]?.value ?? '' }); toast('Note not saved. What you typed will be there if you reopen it'); }
}
const ask = h => { stash(); const d = $('#dlg'); d.className = su && !su.away ? 'su' : ''; d.innerHTML = shut + h; if (!d.open) d.showModal(); d.scrollTop = 0; const t = $('#dt'); if (t && document.activeElement?.closest('.shut')) { t.tabIndex = -1; t.focus({ preventScroll: true }); } };
const playBtn = (g, c) => g.own ? `<button class="btn ${c}" data-a="add" data-id="${g.id}">Log a session</button>` : `<button class="btn ${c}" data-a="play" data-id="${g.id}">${g.inst ? 'Start playing' : 'Install in Steam'}</button>`;
const cancel = '<button type="button" class="btn text" data-a="close">Cancel</button>';

/* ---- dialogs ---- */
function noteForm(l, mode) {
  const key = mode === 'add' ? 'add' : l.id ? 's' + l.id : 'g' + l.g, kept = loose.get(key) || (mode === 'ask' && loose.get('g' + l.g));
  if (mode === 'ask') loose.drop('g' + l.g); if (kept) loose.set(key, kept);
  ask(`<div class="top-art">${wide(l.g)}</div><form data-f="note" data-id="${l.id || ''}" data-g="${l.g}" data-key="${key}" data-mode="${mode}"><h2 id="dt">${mode === 'ask' ? `You played ${esc(G(l.g).t)} for ${dur(l.m)}` : mode === 'add' ? 'Log a session' : esc(G(l.g).t)}</h2>${mode === 'add' ? `<label for="f-g">Game<select id="f-g">${[...games].sort((a, b) => !!slotOf(b.id) - !!slotOf(a.id) || b.last - a.last).map(x => `<option value="${x.id}" ${x.id === l.g ? 'selected' : ''}>${esc(x.t)}</option>`).join('')}</select></label><label for="f-day">Day<input id="f-day" type="date" required max="${iso(day0())}" value="${iso(day0())}" style="width:190px"></label>` : ''}
${mode === 'plain' ? '' : `<label for="f-did">What were you doing?<textarea id="f-did" placeholder="Beat the second boss, sold the old armor">${esc(l.did)}</textarea></label>`}
<label for="f-next">What will you do next?<small>This is the first thing you’ll see when you come back.</small><textarea id="f-next" placeholder="Head north to the mill">${esc(l.next)}</textarea></label>
${mode === 'add' || mode === 'edit' ? `<label for="f-m">Minutes played<input id="f-m" type="number" min="1" max="1440" required value="${l.m}" style="width:130px"></label>` : ''}
<div class="row"><button class="btn go">Save note</button>${mode === 'edit' ? `<button type="button" class="btn text" data-a="dellog" data-id="${l.id}">Delete session</button>` : mode === 'ask' ? `<button type="button" class="btn text" data-a="close">Skip</button>${l.m < 2 ? `<button type="button" class="btn text" data-a="dellog" data-id="${l.id}">Don’t keep this session</button>` : ''}` : cancel}</div></form>`);
  if (kept) { if ($('#f-did') && kept.did) $('#f-did').value = kept.did; if (kept.next) $('#f-next').value = kept.next; }
  $(mode === 'plain' ? '#f-next' : '#f-did').focus();
}
// Before you swap your main game: what's going on, and one thing to try first. Swap now is always there.
const WHYS = { fun: '', stuck: 'I’m stuck', much: 'It’s too much right now', meh: 'I’m just not into it', fin: 'I finished it' };
function pauseForm(id, r = 'fun', note) {
  const a = G(S.main), b = G(id), A1 = esc(brief(a.id)), B1 = esc(brief(id)), nx = nextOf(a.id), since = mainSince(), m = allLogs().filter(l => l.g === a.id && l.at + l.m * 6e4 >= since).reduce((x, l) => x + l.m, 0), hold = S.hold?.g === id && Date.now() < S.hold.until ? S.hold : null, day = fmt(plus(3), { weekday: 'long' }), park = r !== 'meh' && r !== 'fin';
  const c = S.cozy && S.cozy !== id ? G(S.cozy) : null, stay = `<button type="button" class="btn go" data-a="close">Stay with ${A1}</button>`;
  const [say, go] = { fun: hold ? [`${B1} is on hold until ${fmt(new Date(hold.until), { weekday: 'long' })}.`, stay] : [`Wait until ${day}. If you still want to play ${B1} then, go for it.`, `<button type="button" class="btn go" data-a="hold" data-id="${id}">Hold it until ${day}</button>`],
    stuck: ['Look up the part you’re stuck on and give it one more try.', `<button type="button" class="btn go" data-a="guide" data-id="${a.id}">Find a guide</button>`],
    much: c ? [`Play ${esc(c.t)} tonight. ${A1} isn’t going anywhere.`, c.own ? stay : `<button type="button" class="btn go" data-a="play" data-id="${c.id}">${c.inst ? 'Play' : 'Install'} ${esc(brief(c.id))}</button>`] : ['Pick a cozy game for nights like this.', '<button type="button" class="btn go" data-a="choose" data-id="cozy">Choose a cozy game</button>'],
    meh: [`You gave it ${dur(runMin(a.id))}. You can stop there.`, `<button class="btn go" name="why" value="done">Mark not for me and swap</button>`], fin: ['Nice! It’ll go on your finished shelf.', '<button class="btn go" name="why" value="finished">Mark finished and swap</button>'] }[r];
  ask(`<div class="top-art">${wide(a.id)}</div><form data-f="swap" data-id="${id}" data-mode="main"><div><h2 id="dt">Swap ${A1} for ${B1}?</h2><p class="mute" style="margin-top:6px">${A1} has been your main game for ${forDays(Date.now() - since)}, and you${m ? `’ve played it for ${dur(m)}` : ' haven’t played it yet'}.${nx && park ? ` You were about to: ${esc(nx)}` : ''}</p></div><div><h3 style="font-size:17px;margin-bottom:10px">Why the switch?</h3><div class="chips" role="group" aria-label="Why the switch?">${Object.entries(WHYS).map(([k, t]) => `<button type="button" data-a="why" data-id="${id}" data-k="${k}" aria-pressed="${k === r}">${t || B1 + ' looks more fun'}</button>`).join('')}</div></div>
<div class="quote" role="status">${park && !hold ? '<span class="mute">Try this first</span>' : ''}<p>${say}</p></div><div class="row">${go}<button class="btn" name="why" value="">${park ? 'Swap now' : 'Swap and park it instead'}</button>${park && !S.queue.includes(id) ? `<button type="button" class="btn text" data-a="queue" data-id="${id}">Add to backlog</button>` : ''}</div>
${park ? `<label for="f-back">Note for when you return<small>You’ll see this when you pick ${A1} back up.</small><textarea id="f-back" style="min-height:64px">${esc(note ?? nx)}</textarea></label>` : ''}</form>`);
}
function swapForm(id, kind) {
  if (kind === 'main') return pauseForm(id);
  const a = G(S[kind]), b = G(id), nx = nextOf(a.id);
  ask(`<form data-f="swap" data-id="${id}" data-mode="${kind}"><h2 id="dt">Swap ${esc(a.t)} for ${esc(b.t)}?</h2>${nx ? `<div class="quote"><span class="mute">You were about to</span><p>${esc(nx)}</p></div>` : ''}
<fieldset><legend>If you swap, what happens to ${esc(a.t)}?</legend>${[['', 'I’ll come back to it'], ['finished', 'I finished it'], ['done', 'It’s not for me']].map(([v, t], i) => `<label class="pick"><input type="radio" name="why" value="${v}" ${i ? '' : 'checked'}>${t}</label>`).join('')}</fieldset>
<label for="f-back">Note for when you return<textarea id="f-back">${esc(nx)}</textarea></label>
<div class="row"><button class="btn warm">Swap to ${esc(b.t)}</button>${cancel}</div></form>`);
}
function openGame(id) {
  const g = G(id), s = slotOf(id), nx = nextOf(id), st = status(g);
  ask(`${wide(id) ? `<div class="top-art" style="height:210px">${wide(id)}</div>` : ''}<div class="sheet"><div><h2 id="dt">${esc(g.t)}</h2><p class="mute">${g.min ? dur(g.min) + ' played' : 'Not started'}${g.last ? ', last ' + onDay(g.last * 1000) : ''}${famSay(g)}</p></div>${nx ? `<div class="quote"><span class="mute">Next time</span><p>${esc(nx)}</p></div>` : ''}${fins(id).map((f, i) => `<div class="quote fin-note"><div><span class="mute">Finished${f.at ? ' ' + fmt(new Date(f.at), { month: 'short', day: 'numeric', year: 'numeric' }) : ''}</span>${stars(f.stars)}${f.say ? `<p>${esc(f.say)}</p>` : ''}</div><button class="btn text" data-a="editfin" data-id="${id}" data-i="${i}">${f.stars || f.say ? 'Edit' : 'Add rating'}</button></div>`).reverse().join('')}<div class="row">${s ? playBtn(g, 'go') : `${st === 'queue' ? `<button class="btn" data-a="unqueue" data-id="${id}">Remove from backlog</button>` : `<button class="btn go" data-a="queue" data-id="${id}">Add to backlog</button>`}<button class="btn" data-a="pick" data-id="${id}" data-k="main">Make main game</button><button class="btn" data-a="pick" data-id="${id}" data-k="cozy">Make cozy game</button>`}${st === 'finished' || st === 'done' ? '' : `<button class="btn" data-a="finish" data-id="${id}">Mark finished</button>`}${st === 'finished' ? `<button class="btn" data-a="replay" data-id="${id}">${M(id).replay ? 'Remove from replays' : 'Want to replay'}</button>` : ''}${S.log.some(l => l.g === id) || nx ? `<button class="btn text" data-a="book" data-id="${id}">Open journal</button>` : ''}</div>
${howFar(id)}${lenPick(id)}${kind(id) ? `<details class="more" ${M(id).len ? 'open' : ''}><summary>Set your own hours</summary>${lenForm(id, '')}</details>` : lenForm(id, '')}
<details class="more"><summary>More</summary><div class="row">${s ? '' : st === 'finished' || st === 'done' ? `<button class="btn text" data-a="mark" data-id="${id}" data-k="">Clear “${st === 'finished' ? 'finished' : 'not for me'}”</button>` : `<button class="btn text" data-a="mark" data-id="${id}" data-k="done">Not for me</button>${st === 'aside' ? `<button class="btn text" data-a="unhide" data-id="${id}">Stop hiding</button>` : `<button class="btn text" data-a="hide" data-id="${id}">Hide from library</button>`}`}<button class="btn text" data-a="skip" data-id="${id}" title="For games with no real ending">${M(id).skip ? 'Count in stats' : 'Ignore in stats'}</button>${s === 'cozy' ? '' : `<button class="btn text" data-a="cozy" data-id="${id}">${cozy(g) ? 'Remove from cozy' : 'Add to cozy'}</button>`}${g.own && !s && !g.min ? `<button class="btn text" data-a="delown" data-id="${id}">Delete game</button>` : ''}${!s && parked().some(x => x.g.id === id) ? `<button class="btn text" data-a="unpark" data-id="${id}">Remove from parked</button>` : ''}${runMin(id) && st !== 'finished' && st !== 'done' ? `<button class="btn text" data-a="again" data-id="${id}">I restarted this</button>` : ''}${M(id).over ? `<button class="btn text" data-a="overno" data-id="${id}">Count earlier hours again</button>` : ''}</div></details></div>`);
}
const choices = (kind, s = '') => (s.trim() ? every : games).filter(g => !slotOf(g.id) && (kind !== 'cozy' || s.trim() || cozy(g) || S.queue.includes(g.id)) && !['finished', 'done', 'aside'].includes(status(g)) && g.t.toLowerCase().includes(s.trim().toLowerCase())).sort((a, b) => S.queue.includes(b.id) - S.queue.includes(a.id) || b.last - a.last).slice(0, 40).map(g => `<li><div class="pic">${pic(g.id)}</div><div><h3>${esc(g.t)}</h3><p class="mute">${S.queue.includes(g.id) ? 'Up next' : g.min ? dur(g.min) + ' played' : 'Not started'}${famSay(g)}${len(g.id) ? ', about ' + hrs(len(g.id)) + ' long' : ''}</p></div><button class="btn" data-a="pick" data-id="${g.id}" data-k="${kind}" aria-label="Choose ${esc(g.t)}">Choose</button></li>`).join('') || '<li><span></span><p class="mute">No games match.</p></li>';

// Adding to the backlog: any game in the library, or one typed in by hand.
let from4 = 'new'; // browsing starts with unplayed games; searching always covers everything
const LISTS = { new: ['Not started', g => status(g) === 'new'], near: ['Close to finishing', near], replay: ['To replay', g => !!M(g.id).replay], all: ['All games', () => true] };
function hits(s = '') {
  const x = s.trim(), k = x.toLowerCase(), L = (k ? every : games).filter(g => !slotOf(g.id) && !S.queue.includes(g.id) && (k ? g.t.toLowerCase().includes(k) : LISTS[from4][1](g))).sort((a, b) => b.last - a.last || a.t.localeCompare(b.t)).slice(0, 500);
  const hand = x && !every.some(g => g.t.toLowerCase() === k) ? `<li><div class="pic"></div><div><h3>${esc(x)}</h3><p class="mute">Not in your Steam library</p></div><button class="btn" data-a="addown">Add by hand</button></li>` : '';
  return L.map(g => `<li><div class="pic">${pic(g.id)}</div><div><h3>${esc(g.t)}</h3><p class="mute">${near(g) ? leftOf(g.id) + ', ' : ''}${{ finished: 'Finished', done: 'Not for me', aside: 'Hidden' }[status(g)] || (g.min ? dur(g.min) + ' played' : 'Not started')}${famSay(g)}${len(g.id) ? ', about ' + hrs(len(g.id)) + ' long' : ''}</p></div><button class="btn" data-a="queue" data-id="${g.id}" aria-label="Add ${esc(g.t)}">Add</button></li>`).join('') + hand || `<li><span></span><p class="mute">${k ? 'That game is already in your backlog or one of your two games.' : from4 === 'replay' ? 'Nothing here yet. Open a finished game and choose “Want to replay”.' : 'No games here. Choose All games to see your whole library.'}</p></li>`;
}
const num = s => Number(s), setSlot = (id, kind) => { S[kind] = id; if (M(id).st === 'finished') meta(id, { fin: allFins(id) }); meta(id, { st: '', replay: false, parked: undefined, ...(kind === 'cozy' ? { cozy: true } : {}) }); if (S.hold?.g === id) S.hold = null; S.queue = S.queue.filter(x => x !== id); if (S.log.find(l => l.id === S.nudge)?.g === id) S.nudge = 0; };
// Finishing a game, or editing a finish: when, how good, and one line about it.
function finishForm(id, i = -1) {
  const f = fins(id)[i] || { at: G(id).last * 1000 || Date.now() }, isNew = i < 0;
  ask(`<form data-f="fin" data-id="${id}" data-i="${i}"><div><h2 id="dt">${isNew ? 'Mark ' + esc(G(id).t) + ' finished' : esc(G(id).t)}</h2><p class="mute" style="margin-top:6px">${dur(isNew ? runMin(id) : f.min)} played${isNew ? '. Everything below is optional.' : ''}</p></div><fieldset><legend>How was it?</legend><div class="stars">${[1, 2, 3, 4, 5].map(n => `<label title="${n} out of 5"><input type="radio" name="stars" value="${n}" aria-label="${n} out of 5 stars" ${f.stars === n ? 'checked' : ''}><span aria-hidden="true">★</span></label>`).join('')}<label class="none"><input type="radio" name="stars" value="0" ${f.stars ? '' : 'checked'}><span>No rating</span></label></div></fieldset>
<label for="f-say">What did you think?<textarea id="f-say" maxlength="280" placeholder="The last act made the slow start worth it">${esc(f.say)}</textarea></label><label for="f-when">Finished on<input id="f-when" type="date" max="${iso(day0())}" value="${f.at ? iso(new Date(f.at)) : ''}" style="width:190px"></label><label class="pick"><input id="f-again" type="checkbox" ${M(id).replay ? 'checked' : ''}>I want to replay this someday</label><div class="row"><button class="btn go">${isNew ? 'Mark finished' : 'Save'}</button>${cancel}</div></form>`);
}
// You began a game again some time ago: count only what you've played since that day.
const runStart = id => { let t = 0; for (const l of logs().filter(l => l.g === id)) { if (t && t - l.at > 30 * DAY) break; t = l.at; } return t; }; // where your latest run of sessions began
const since = (id, t) => allLogs().filter(l => l.g === id && l.at >= t).reduce((a, l) => a + l.m, 0);
const againSay = (id, day) => { const n = day ? since(id, +from(day)) : 0, old = Math.max(0, played(id) - n); return n ? `${dur(n)} since then will count.${old ? ` The ${dur(old)} before it won’t.` : ''}` : 'You haven’t played since then, so you’ll start from zero.'; };
function againForm(id) {
  const d = iso(runStart(id) ? new Date(runStart(id)) : day0());
  ask(`<form data-f="again" data-id="${id}"><div><h2 id="dt">When did you start ${esc(G(id).t)} again?</h2><p class="mute" style="margin-top:6px">Your progress will count from that day. Nothing gets deleted.</p></div><label for="f-since">Started again on<input id="f-since" type="date" required max="${iso(day0())}" value="${d}" style="width:190px"></label><p id="since-say" role="status">${againSay(id, d)}</p><div class="row"><button class="btn go">Count from this day</button>${cancel}</div></form>`);
}
/* Suggestions */
let sg = null, sWhy;
const TIMES = { any: 'Any length', short: 'Under 10 hours', mid: '10 to 30 hours', long: 'Over 30 hours' };
function makeSuggestions(kind) {
  const two = g => slotOf(g.id), st = g => M(g.id).st, ends = g => kind !== 'main' || S.queue.includes(g.id) || !(M(g.id).skip || noEnd(g) || versus(g)); // your main game is one to finish, so it needs an ending
  const liked = games.filter(g => g.tags?.length && ends(g) && (st(g) === 'finished' || (st(g) !== 'done' && g.min >= 600)));
  const pool = games.filter(g => !two(g) && ends(g) && !/\b(experimental|test server|playtest|beta|demo|dedicated server)\b/i.test(g.t) && st(g) !== 'done' && len(g.id) < 12000 && (S.queue.includes(g.id) || M(g.id).replay || (!st(g) && g.min < 120)) && (kind !== 'cozy' || cozy(g)))
    .map(g => ({ ...g, bonus: (S.queue.includes(g.id) ? .15 : 0) + (M(g.id).replay ? .1 : 0) + (g.inst ? .03 : 0) }));
  return suggest(pool, liked, games.filter(g => st(g) === 'done'), games);
}
function suggestForm() {
  const next = S.rel.filter(r => r.d && from(r.d) > day0()).sort((a, b) => a.d < b.d ? -1 : 1)[0], rate = pace(S.log, 0, 1200, Date.now())?.rate || 0, left = id => Math.max(60, len(id) - (M(id).st === 'finished' || M(id).fin ? 0 : runMin(id)));
  const fits = { any: () => true, short: m => m < 600, mid: m => m >= 600 && m <= 1800, long: m => m > 1800, rel: m => next && m <= rate * gap(from(next.d), day0()) / 7 };
  const L = sg.all.filter(x => sg.time === 'any' || (len(x.g.id) && fits[sg.time](left(x.g.id)))), show = L.slice(sg.off, sg.off + 3);
  const why = x => [S.queue.includes(x.g.id) && 'It’s already in your backlog.', M(x.g.id).replay && 'You wanted to replay it.', x.like && `Similar to ${x.like.t}, which you ${M(x.like.id).st === 'finished' && !M(x.like.id).skip ? 'finished' : 'played for ' + hrs(x.like.min)}.`].filter(Boolean).join(' ') || 'You haven’t tried it yet.';
  ask(`<div class="sheet"><div><h2 id="dt">${sg.kind === 'main' ? 'What to play next' : 'Cozy games to try'}</h2><p class="mute" style="margin-top:6px">From your library, based on what you’ve finished or played a lot.</p></div><div class="chips">${Object.entries({ ...TIMES, ...(next ? { rel: 'Done before ' + next.t } : {}) }).map(([k, t]) => `<button data-a="sgtime" data-id="${k}" aria-pressed="${sg.time === k}">${esc(t)}</button>`).join('')}</div>${show.length ? `<ul class="rel sug">${show.map(x => `<li><div class="pic">${pic(x.g.id)}</div><div><h3>${esc(x.g.t)}</h3><p class="mute">${len(x.g.id) ? 'About ' + hrs(left(x.g.id)) + '. ' : ''}${esc(why(x))}</p><div class="row"><button class="btn" data-a="pick" data-id="${x.g.id}" data-k="${sg.kind}" aria-label="Make ${esc(x.g.t)} your ${sg.kind} game">Make ${sg.kind} game</button>${S.queue.includes(x.g.id) ? '' : `<button class="btn text" data-a="queue" data-id="${x.g.id}" aria-label="Add ${esc(x.g.t)} to up next">Add to backlog</button>`}</div></div></li>`).join('')}</ul>` : '<p class="mute">No games fit that. Try another length.</p>'}<div class="row">${L.length > 3 ? '<button class="btn" data-a="sgmore">Show three others</button>' : ''}${cancel}</div></div>`);
  sg.n = L.length;
}
const A = {
  why(id, e) { const n = $('#f-back')?.value; pauseForm(num(id), e.dataset.k, n ?? sWhy); sWhy = n ?? sWhy; $(`#dlg [data-a=why][data-k=${e.dataset.k}]`).focus({ preventScroll: true }); },
  hold(id) { id = num(id); const t = +plus(3); change(`${G(id).t} is on hold until ${fmt(plus(3), { weekday: 'long' })}`, () => { S.hold = { g: id, at: Date.now(), until: t }; }); },
  holdno() { change('Staying with ' + G(S.main).t, () => { S.hold = null; }); },
  holdgo() { const id = S.hold.g; change(G(id).t + ' is your main game', () => { meta(S.main, { st: '', parked: Date.now() }); setSlot(id, 'main'); }); },
  keepmain() { const id = S.main; change('Keeping ' + G(id).t, () => meta(id, { kept: Date.now() })); },
  park() { const id = S.main; change(G(id).t + ' is parked', () => { meta(id, { st: '', parked: Date.now() }); S.main = 0; }); },
  unpark(id) { id = num(id); change(G(id).t + ' won’t be listed as parked', () => meta(id, { parked: false })); },
  allparked() { ask(`<div class="sheet"><div><h2 id="dt">Parked games</h2><p class="mute" style="margin-top:6px">Games you swapped out, then ones from the past year you’re close to finishing. To take one off the list, open it and choose “Remove from parked”.</p></div><div class="parks list"><ul class="pk">${parked().map(parkedRow).join('')}</ul></div><div class="row"><button class="btn go" data-a="close">Done</button></div></div>`); },
  guide(id) { unhop.look({ id: num(id), what: 'guide' }); }, recap(id) { unhop.look({ id: num(id), what: 'recap' }); },
  startover(id) { id = num(id); change('Starting from zero. Your hours and notes are still here', () => meta(id, { over: { min: played(id), at: Date.now() }, back: '' })); },
  again(id) { againForm(num(id)); },
  overno(id) { id = num(id); change('Counting all your hours again', () => meta(id, { over: undefined })); },
  async aim(k) { if (k === 'own') return; await change('', () => meta(S.main, { kind: k, len: 0 })); $(`#plan [data-a=aim][data-id=${k}]`)?.focus({ preventScroll: true }); },
  finish(id) { finishForm(num(id)); }, editfin(id, e) { finishForm(num(id), num(e.dataset.i)); },
  replay(id) { id = num(id); const on = !M(id).replay; change(G(id).t + (on ? ' added to your replays' : ' removed from your replays'), () => meta(id, { replay: on })); },
  suggest(kind) { sg = { kind, time: 'any', off: 0, all: makeSuggestions(kind) }; suggestForm(); },
  sgtime(k) { Object.assign(sg, { time: k, off: 0 }); suggestForm(); $(`#dlg [data-a=sgtime][data-id=${k}]`).focus(); },
  sgmore() { sg.off = sg.off + 3 >= sg.n ? 0 : sg.off + 3; suggestForm(); $('#dlg [data-a=sgmore]')?.focus(); },
  hop(k) { k = num(k); const on = !(S.hopSkip || []).includes(k); change(on ? 'Hop ignored' : 'Hop counted', () => { S.hopSkip = on ? [...(S.hopSkip || []), k] : S.hopSkip.filter(x => x !== k); }); },
  hopreset() { const t = Date.now(); change('Hop count reset', () => { S.hopsFrom = t; }); },
  hopall() { change('Counting every hop again', () => { S.hopsFrom = 0; }); },
  skip(id) { id = num(id); const on = !M(id).skip; change(G(id).t + (on ? ' is ignored in your finishing stats' : ' counts in your stats again'), () => meta(id, { skip: on })); },
  // Games marked finished that Steam's tags say have no real ending. Keep means the mark is right, so it isn't asked about again.
  endings() { const L = doubtful().sort((a, b) => b.min - a.min), I = games.filter(g => M(g.id).skip).sort((a, b) => b.min - a.min); if (!L.length && !I.length) { $('#dlg').close(); return; }
    const row = (g, b) => `<li><div class="pic">${pic(g.id)}</div><div><h3>${esc(g.t)}</h3><p class="mute">${g.min ? dur(g.min) + ' played' : 'Not started'}</p></div><div class="row tight">${b}</div></li>`, btn = (g, k, t) => `<button class="btn ${k === 'keep' ? 'text' : ''}" data-a="ending" data-id="${g.id}" data-k="${k}" aria-label="${t} ${esc(g.t)}">${t}</button>`;
    ask(`<div class="sheet"><div><h2 id="dt">Games with no real ending</h2><p class="mute" style="margin-top:6px">Ignored games stay in your library and their hours still count. They just won’t show up as finished or stopped.</p></div><div class="list">${L.length ? `<div class="head"><h3>Marked finished</h3>${L.length > 1 ? `<button class="btn text" data-a="ending" data-id="0" data-k="all">Ignore all ${L.length}</button>` : ''}</div><ul class="rel">${L.map(g => row(g, btn(g, 'skip', 'Ignore') + btn(g, 'keep', 'Keep'))).join('')}</ul>` : ''}${I.length ? `<div class="head"><h3>Ignored</h3></div><ul class="rel">${I.map(g => row(g, btn(g, 'count', 'Count again'))).join('')}</ul>` : ''}</div><div class="row"><button class="btn go" data-a="close" autofocus>Done</button></div></div>`); },
  async ending(id, e) { const k = e.dataset.k, top = $('#dlg').scrollTop, inner = $('#dlg .list')?.scrollTop || 0; id = num(id); await change(k === 'all' ? 'All of them are ignored in your finishing stats' : '', () => { for (const i of k === 'all' ? doubtful().map(g => g.id) : [id]) meta(i, k === 'keep' ? { keep: true } : { skip: k !== 'count', keep: k === 'count' }); }); A.endings(); $('#dlg').scrollTop = top; const l = $('#dlg .list'); if (l) l.scrollTop = inner; },
  review() { const L = followThrough(facts(), Date.now()).full.sort((a, b) => b.min - a.min); if (!L.length) { $('#dlg').close(); return; } ask(`<div class="sheet"><div><h2 id="dt">Did you finish these?</h2><p class="mute" style="margin-top:6px">You’ve played each one longer than it usually takes.</p></div><ul class="rel list">${L.map(g => `<li><div class="pic">${pic(g.id)}</div><div><h3>${esc(g.t)}</h3><p class="mute">${dur(g.min)} played, usually about ${hrs(g.len)}</p></div><button class="btn" data-a="reviewed" data-id="${g.id}" aria-label="Mark ${esc(g.t)} finished">Finished</button></li>`).join('')}</ul><div class="row"><button class="btn go" data-a="close" autofocus>Done</button></div></div>`); },
  async reviewed(id) { const top = $('#dlg .list').scrollTop; id = num(id); await change('', () => finished(id)); A.review(); const l = $('#dlg .list'); if (l) l.scrollTop = top; },
  weeks(n) { weeks = num(n); draw(); $(`[data-a=weeks][data-id="${n}"]`).focus(); },
  hltb: id => { unhop.hltb(num(id)); }, twitch: () => { unhop.twitch(); },
  async byhours(id) { id = num(id); const on = !M(id).hours; await change(on ? 'Going by hours' : 'Going by story milestones', () => meta(id, { hours: on })); openGame(id); },
  kind(id, e) { change('Length set to ' + KIND[e.dataset.k].toLowerCase(), () => meta(num(id), { kind: e.dataset.k, len: 0 })); },
  igdb() { ask(`<form data-f="igdb"><h2 id="dt">Connect IGDB</h2><p>IGDB is a free game database with completion times. It needs two codes from your own Twitch account. You only do this once.</p><ol class="steps"><li>Turn on two-factor login in your Twitch security settings, if it isn’t on already.</li><li><button type="button" class="btn" data-a="twitch">Open Twitch’s developer page</button></li><li>Register an application. Any unique name works, the redirect URL is <b>http://localhost</b>, the category is Application Integration and the client type is Confidential.</li><li>Open the application with Manage, copy its Client ID, then press New Secret and copy that too.</li></ol><label for="i-id">Client ID<input id="i-id" required autocomplete="off" spellcheck="false"></label><label for="i-secret">Client secret<small>Encrypted on this PC and sent only to Twitch.</small><input id="i-secret" type="password" required autocomplete="off"></label><p class="bad" id="i-bad" role="alert" hidden></p><div class="row"><button class="btn go">Connect</button>${cancel}</div></form>`); },
  async unigdb() { take(await unhop.disconnect()); A.settings(); draw(); },
  play: async id => { $('#dlg').close(); await unhop.play(num(id)); toast('Opening ' + G(num(id)).t + ' in Steam'); },
  jot() { noteForm({ g: S.live.g, ...S.draft }, 'jot'); },
  note(id) { const n = lastNote(num(id)); n ? noteForm(n, 'edit') : noteForm({ g: num(id), next: M(id).back }, 'plain'); },
  edit(id) { noteForm(S.log.find(l => l.id === num(id)), 'edit'); },
  add(id) { noteForm({ g: num(id) || S.main, m: 60 }, 'add'); },
  dellog(id) { change('Session deleted', () => { S.log = S.log.filter(l => l.id !== num(id)); }); },
  choose(kind) { ask(`<div class="sheet"><div><h2 id="dt">Choose a ${kind} game</h2>${kind === 'cozy' ? '<p class="mute" style="margin-top:6px">These are the cozy games in your library. Search to pick any other game.</p>' : ''}</div><input id="pickq" type="search" data-k="${kind}" placeholder="Search your games" aria-label="Search your games"><ul class="rel list" id="picks">${choices(kind)}</ul><div class="row"><button class="btn" data-a="suggest" data-id="${kind}">Suggest three games</button>${cancel}</div></div>`); $('#pickq').focus(); },
  pick(id, e) { id = num(id); const k = e.dataset.k; sWhy = undefined; if (su) { su[k] = id; return A.sunext(); } S[k] ? swapForm(id, k) : change(`${G(id).t} is your ${k} game`, () => setSlot(id, k)); },
  open(id) { openGame(num(id)); }, close() { stash(); $('#dlg').close(); },
  queue(id) { id = num(id); change(G(id).t + ' added to your backlog', () => { if (!S.queue.includes(id)) S.queue.push(id); if (M(id).st === 'aside') meta(id, { st: '' }); S.nudge = 0; }); },
  nextf(k) { from4 = k; document.querySelectorAll('#nextf button').forEach(b => b.setAttribute('aria-pressed', b.dataset.id === k)); $('#nexts').innerHTML = hits(); $('#nexts').scrollTop = 0; },
  addnext() { from4 = 'new'; ask(`<div class="sheet"><h2 id="dt">Add to your backlog</h2><input id="nextq" type="search" maxlength="90" placeholder="Search your games, or type any title" aria-label="Search your games, or type any title"><div class="chips" id="nextf">${Object.entries(LISTS).map(([k, [n]]) => `<button type="button" data-a="nextf" data-id="${k}" aria-pressed="${k === from4}">${n}</button>`).join('')}</div><ul class="rel list" id="nexts">${hits()}</ul><div class="row">${cancel}</div></div>`); $('#nextq')?.focus(); },
  addown() { const t = $('#nextq').value.trim(); if (t) change(t + ' added to your backlog', () => { const id = Math.min(0, ...(S.own || []).map(o => o.id)) - 1; S.own = [...(S.own || []), { id, t }]; S.queue.push(id); }); },
  delown(id) { id = num(id); change('Game deleted', () => { S.own = S.own.filter(o => o.id !== id); S.queue = S.queue.filter(x => x !== id); delete S.meta[id]; }); },
  unqueue(id) { change('Removed from your backlog', () => { S.queue = S.queue.filter(x => x !== num(id)); }); },
  mark(id, e) { const k = e.dataset.k; id = num(id); const t = G(id).t; change(k === 'finished' ? t + ' marked finished' : k ? t + ' marked as not for you' : t + ' is no longer marked', () => { if (k === 'finished') return finished(id); const s = slotOf(id); if (k && s) S[s] = 0; meta(id, { st: k, replay: false, ...(!k && M(id).st === 'finished' ? { fin: fins(id).slice(0, -1) } : {}) }); if (k) S.queue = S.queue.filter(x => x !== num(id)); }); },
  oneoff() { change('Marked as a one-off', () => { S.nudge = 0; }); },
  async week() { const w = showWeek(); if (dueWeek() === w && S.weekSeen !== w) await change('', () => { S.weekSeen = w; }); ask(recapHtml(w)); },
  async backupdir() { take(await unhop.backupDir()); draw(); A.settings(); $('#backups').scrollIntoView({ block: 'center' }); },
  async backupnow() { take(await unhop.backupNow()); draw(); A.settings(); $('#backups').scrollIntoView({ block: 'center' }); if (!S.backupErr) toast('Backed up'); },
  async backupoff() { take(await unhop.backupOff()); draw(); A.settings(); $('#backups').scrollIntoView({ block: 'center' }); },
  async restore() {
    const r = await unhop.restorePick(); if (!r) return; if (r.error) return toast(r.error);
    ask(`<div class="sheet"><h2 id="dt">Replace what’s in Unhop now?</h2><p>${esc(r.name)} has ${r.sessions} sessions and ${r.notes} notes. You have ${S.log.length} sessions and ${S.log.filter(l => l.did || l.next).length} notes now. Unhop keeps a copy of those in its data folder.</p><div class="row"><button class="btn go" data-a="restoreyes">Restore this backup</button><button class="btn text" data-a="close">Cancel</button></div></div>`);
  },
  async restoreyes() { take(await unhop.restoreYes()); $('#dlg').close(); draw(); toast('Backup restored'); },
  tostats() { $('#dlg').close(); location.hash = 'stats'; },
  weekno() { const w = dueWeek(); change('', () => { S.weekSeen = w; }); },
  cozy(id) { id = num(id); const on = !cozy(G(id)); change(G(id).t + (on ? ' added to your cozy games' : ' removed from your cozy games'), () => meta(id, { cozy: on })); },
  only(k) { only[k] = !only[k]; shown = 120; draw(); $(`.only [data-id=${k}]`).focus(); },
  filter(id) { filter = id; shown = 120; draw(); }, more() { shown += 120; $('#shelf').innerHTML = shelf(); }, ...journalActions, ...backlogActions, ...setupActions, mon(n) { month += num(n); draw(); },
  newrel() { ask(`<form data-f="rel"><h2 id="dt">Track a release</h2><label for="r-t">Game<small>Search Steam’s store, or type any game and add the date yourself.</small><input id="r-t" required maxlength="90" autocomplete="off"></label><div class="row"><button type="button" class="btn" data-a="find">Search Steam</button></div><div class="hits" id="hits"></div><label for="r-d">Release date<small id="r-s">Leave this empty if there’s no date yet.</small><input id="r-d" type="date" style="width:190px"></label><div class="row"><button class="btn go">Track release</button>${cancel}</div></form>`); $('#r-t').focus(); },
  async find() { const h = $('#hits'); h.textContent = 'Searching…'; try { const r = await unhop.search($('#r-t').value); h.innerHTML = r.map(x => `<button type="button" data-a="hit" data-id="${x.app}">${esc(x.t)}</button>`).join('') || '<p class="mute">Steam has no match. You can still add it by hand.</p>'; } catch { h.innerHTML = '<p class="mute">Couldn’t reach Steam’s store. Check your connection, or add the game by hand.</p>'; } },
  async hit(id) { const h = $('#hits'); h.textContent = 'Getting the date…'; try { const d = await unhop.details(num(id)); if (!d) throw 0; const f = h.closest('form'); Object.assign(f.dataset, { app: d.app, img: d.img, says: d.says, hit: d.t }); $('#r-t').value = d.t; $('#r-d').value = d.date; $('#r-s').textContent = d.soon ? (d.date ? 'From Steam. Unhop checks daily in case it moves.' : `Steam says “${d.says || 'coming soon'}”. Unhop checks daily for a date.`) : `This one is already out (${d.says}).`; h.textContent = ''; } catch { h.innerHTML = '<p class="mute">Steam didn’t give details for that one. You can fill in the date by hand.</p>'; } },
  delrel(id) { change('Stopped tracking', () => { S.rel = S.rel.filter(r => r.id !== num(id)); }); },
  upcheck: () => unhop.updateCheck(), upnow: () => unhop.updateNow(), upnotes: () => unhop.updateNotes(),
  async relnotes() {
    const box = h => ask(`<div class="sheet"><h2 id="dt">Release notes</h2>${h}<div class="row"><button class="btn" data-a="settings">Back</button><button class="btn text" data-a="upnotes">Open on GitHub</button></div></div>`); box('<p class="mute" id="rn" role="status">Getting the release notes…</p>');
    const L = await unhop.releaseNotes(), p = $('#rn'); if (!p) return; // closed while it was loading
    if (!L?.length) { p.textContent = L ? 'There are no versions on GitHub yet.' : 'Couldn’t get the release notes. Check your internet connection and try again.'; return; }
    p.outerHTML = `<div class="notes" id="rn">${L.map(r => `<section><h3>Version ${esc(r.version)}${r.version === info.version ? '<span>Installed</span>' : ''}</h3>${r.at ? `<p class="mute">${fmt(new Date(r.at), { month: 'long', day: 'numeric', year: 'numeric' })}</p>` : ''}${r.lines.map(l => l.item ? `<li>${esc(l.t)}</li>` : `<p>${esc(l.t)}</p>`).join('').replace(/(?:<li>.*?<\/li>)+/gs, '<ul>$&</ul>')}</section>`).join('')}</div>`;
  },
  async sync() { $('.sync').classList.add('busy'); $('#synced').textContent = 'Syncing…'; await new Promise(r => setTimeout(r, 300)); take(await unhop.sync()); $('.sync').classList.remove('busy'); draw(); if (!info.problem) toast(`Found ${inSteam()} games`); },
  // Everything saves as you change it, so there's no Done button. The groups sit in two columns when there's room.
  settings() {
    const sw = (id, t, s, on, o = {}) => `<label class="sw${o.under ? ' under' : ''}" for="${id}">${t}<small>${s}</small><input type="checkbox" role="switch" id="${id}" ${on ? 'checked' : ''} ${o.off ? 'disabled' : ''}></label>`;
    const group = (t, h) => `<section><h3>${t}</h3><div class="panel">${h}</div></section>`, s = S.settings, fam = info.family;
    const look = `<div class="item"><h4 id="s-theme">Theme</h4><div class="seg" role="radiogroup" aria-labelledby="s-theme">${[['system', 'Match Windows'], ['light', 'Light'], ['dark', 'Dark']].map(([k, t]) => `<label><input type="radio" name="theme" value="${k}" ${(s.theme || 'system') === k ? 'checked' : ''}>${t}</label>`).join('')}</div></div>`;
    const notes = sw('s-popup', 'Ask for a note when I close a game', 'Unhop opens so you can write down where you left off.', s.popup)
      + sw('s-popupAll', 'Ask about every Steam game', 'Any game you had open for 2 minutes or more. Turn this off to be asked only about your main and cozy games.', s.popupAll, { under: true, off: !s.popup })
      + sw('s-remind', 'Remind me when I open a game', 'Shows the next step you wrote down. If it isn’t one of your two games, Unhop points that out.', s.remind)
      + sw('s-week', 'Sunday check-in', 'See how your week went. It shows up on Sunday evening and stays through Monday.', s.week);
    const library = (fam === 0 ? '' : sw('s-family', 'Include family library games', fam === null ? 'Unhop can’t tell which games are your family’s right now, so it’s including them all.' : `${fam} ${fam === 1 ? 'game belongs' : 'games belong'} only to other people in your Steam family. If you turn this off, you’ll still see the ones you’ve played or picked.`, fam === null || s.family, { off: fam === null }))
      + `<div class="item"><div><h4>Completion times</h4><p>${info.igdb ? `Connected to IGDB, which has times for ${games.filter(g => !g.own && kind(g.id)).length} of your ${inSteam()} games.` : 'Connect IGDB to see how long each game takes to finish.'}</p></div><div class="row">${info.igdb ? '<button class="btn" data-a="unigdb">Disconnect IGDB</button>' : '<button class="btn" data-a="igdb">Connect IGDB</button>'}</div></div>`;
    ask(`<div class="sheet prefs"><h2 id="dt">Settings</h2><div>${group('Notes and reminders', notes)}${group('Library', library)}</div><div>${group('Appearance', look)}${group('Startup and backups', sw('s-login', 'Start with Windows', 'Unhop waits in the tray and logs your games as you play.', info.login) + `<div class="item">${backupBox()}</div>`)}${group('About', `<div class="item" id="about"><div><h4>Version ${esc(info.version)}</h4><p>Your notes and sessions are saved in ${esc(info.home)}</p></div><div class="row"><button class="btn" data-a="relnotes">Release notes</button><button class="btn text" data-a="setupagain">Show setup and tips again</button></div>${info.update.can ? '<div id="update" role="status" tabindex="-1"></div>' : ''}</div>` + (info.update.can ? sw('s-updates', 'Get updates automatically', 'Unhop downloads new versions from GitHub. You choose when to install them.', s.updates) : ''))}</div></div>`); showUpdate();
  }
};
$('#dlg').addEventListener('cancel', stash); addEventListener('pagehide', stash); // Esc, and Unhop itself closing
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'), nf = b?.closest('form[data-f=note]'); if (nf && (b.dataset.a === 'dellog' || (b.dataset.a === 'close' && !b.closest('.shut')))) { nf.dataset.done = 1; loose.drop(nf.dataset.key); } if (b) A[b.dataset.a](b.dataset.id, b); else if (e.target === $('#dlg') && !$('#dlg form') && !su) $('#dlg').close(); });
document.addEventListener('input', e => { const t = e.target; if (t.id === 'wk') { planWk = num(t.value); const f = finish(); $('#planhead').innerHTML = planHead(f); $('#planroad').innerHTML = planRoad(f); $('#rels').innerHTML = relList(f); $('#wkout').textContent = aWeek(planWk); t.setAttribute('aria-valuetext', aWeek(planWk) + (f.date ? ', finishing ' + until(f.date) : '')); } if (t.id === 'f-since') $('#since-say').textContent = againSay(num(t.form.dataset.id), t.value); if (t.id === 'find') { q = t.value; shown = 120; $('#shelf').innerHTML = shelf(); } if (t.id === 'jq') { J.q = t.value; $('#jhow').hidden = !!J.q.trim(); $('#pages').innerHTML = pages(); } if (t.id === 'nextq') { $('#nextf').hidden = !!t.value.trim(); $('#nexts').innerHTML = hits(t.value); } if (t.id === 'pickq') $('#picks').innerHTML = choices(t.dataset.k, t.value); });
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'r-t') { e.preventDefault(); A.find(); } });
document.addEventListener('change', async e => {
  const t = e.target; if (t.id === 'wk') { const w = num(t.value), id = S.main; await change('', () => meta(id, { wk: w })); planWk = 0; $('#wk')?.focus({ preventScroll: true }); }
  if (t.id === 'sort') { sort = t.value; $('#shelf').innerHTML = shelf(); }
  if (t.id === 's-login') info.login = (await unhop.login(t.checked)).login;
  if (t.name === 'theme') { S.settings.theme = t.value; take(await unhop.save(S)); }
  if (t.id === 's-popup') $('#s-popupAll').disabled = !t.checked;
  if (['s-popup', 's-popupAll', 's-remind', 's-week', 's-family', 's-updates'].includes(t.id)) { S.settings[t.id.slice(2)] = t.checked; take(await unhop.save(S)); if (t.id === 's-family') { shown = 120; draw(); A.settings(); $('#s-family').focus(); } }
});
document.addEventListener('submit', async e => {
  e.preventDefault(); const f = e.target, v = i => $(i)?.value.trim() ?? '', k = f.dataset.mode, id = num(f.dataset.id), g = num(f.dataset.g);
  if (f.dataset.f === 'len') { const h = num(f.querySelector('input').value); change('Length saved', () => meta(id, { len: h })); }
  if (f.dataset.f === 'again') { const t = +from(v('#f-since')); change('Counting from ' + until(new Date(t)), () => meta(id, { over: { min: Math.max(0, played(id) - since(id, t)), at: t } })); }
  if (f.dataset.f === 'igdb') {
    const b = f.querySelector('.go'), bad = $('#i-bad'); b.disabled = true; b.textContent = 'Connecting…'; bad.hidden = true;
    const r = await unhop.connect({ id: v('#i-id'), secret: v('#i-secret') });
    if (r.error) { b.disabled = false; b.textContent = 'Connect'; bad.textContent = r.error; bad.hidden = false; return; }
    take(r); $('#dlg').close(); draw(); toast(`Found times for ${games.filter(g => kind(g.id)).length} games`); return;
  }
  if (f.dataset.f === 'note') {
    const did = v('#f-did'), next = v('#f-next'), m = num(v('#f-m')), pick = num(v('#f-g')), day = v('#f-day');
    f.dataset.done = 1; const ok = await change('Note saved', () => {
      if (k === 'jot') S.live ? S.draft = { did, next } : meta(g, { back: next });
      else if (k === 'plain') meta(g, { back: next });
      else if (k === 'add') S.log.push({ id: S.log.reduce((a, l) => Math.max(a, l.id), 0) + 1, g: pick, at: day === iso(day0()) ? Date.now() - m * 6e4 : +from(day) + 20 * 36e5, m, did, next });
      else { const l = S.log.find(l => l.id === id); if (l) Object.assign(l, { did, next }, m ? { m } : {}); }
    }); if (ok) loose.drop(f.dataset.key); else delete f.dataset.done;
  }
  if (f.dataset.f === 'fin') {
    const i = num(f.dataset.i), old = fins(id)[i], day = v('#f-when'), at = !day ? 0 : old?.at && iso(new Date(old.at)) === day ? old.at : +from(day) + 12 * 36e5, rec = { at, stars: num(f.querySelector('[name=stars]:checked').value), say: v('#f-say') }, again = $('#f-again').checked;
    change(G(id).t + (i < 0 ? ' marked finished' : ' updated'), () => { if (i < 0) finished(id, rec, again); else meta(id, { fin: fins(id).map((x, j) => j === i ? { ...x, ...rec } : x), replay: again }); });
  }
  if (f.dataset.f === 'rel') { const t = v('#r-t'), same = f.dataset.hit === t; change('Release tracked', () => S.rel.push({ id: S.rel.reduce((a, r) => Math.max(a, r.id), 0) + 1, t, d: v('#r-d') || (f.dataset.d ?? ''), ...(same ? { app: num(f.dataset.app), img: f.dataset.img, says: f.dataset.says } : {}) })); }
  if (f.dataset.f === 'swap') {
    const why = f.querySelector('[name=why]:checked')?.value ?? e.submitter?.value ?? '', note = $('#f-back'), back = v('#f-back');
    change(`${G(id).t} is your ${k} game`, () => { const a = S[k], l = lastNote(a); if (why === 'finished') finished(a); meta(a, { st: why, ...(why ? {} : { parked: Date.now() }), ...(note ? { back } : {}) }); if (l && note) l.next = back; setSlot(id, k); });
  }
});
addEventListener('hashchange', () => draw(1));
let sized; addEventListener('resize', () => { clearTimeout(sized); sized = setTimeout(() => { if (S && view === 'releases') $('#planroad').innerHTML = planRoad(finish()); }, 150); });
document.querySelector('.tabs').addEventListener('click', e => { if (e.target.closest('[aria-current]')) { e.preventDefault(); if (view === 'journal' && J.book) { J.book = 0; draw(); } scrollTo(0, 0); } }); // the tab you're on goes back to the top
unhop.onState(v => {
  const rev = S?.rev; take(v); if (v.S.rev !== rev && Number($('#toast').dataset.rev || -1) !== v.S.rev) $('#toast').hidden = true; // Undo must not erase a session logged since
  draw(); showUpdate(); if (v.say) toast(v.say); if (v.open === 'update') whenFree(() => { A.settings(); $('#about').scrollIntoView({ block: 'center' }); }); if (v.ask) askFor(v.ask); if (v.open === 'week') whenFree(A.week); if (v.open === 'choose' && !su) A.choose('main'); if (v.open === 'note' && !su && !($('#dlg').open && $('#dlg form[data-f=note]'))) S.live ? A.jot() : S.main || S.cozy ? A.note(S.main || S.cozy) : A.add();
});
// Your week waits until you've finished with setup, or a form that's open.
const whenFree = fn => su || ($('#dlg').open && $('#dlg form')) ? setTimeout(() => whenFree(fn), 300) : fn();
// The note prompt. If you were mid-note when the game closed, keep what you typed; if another dialog is open, wait for it.
function askFor(id) {
  const l = S.log.find(l => l.id === id), d = $('#dlg'), f = d.open && d.querySelector('form'); if (!l) return;
  if (f && f.dataset.mode === 'jot') { f.dataset.done = 1; loose.drop(f.dataset.key); return noteForm({ ...l, did: $('#f-did').value, next: $('#f-next').value }, 'ask'); }
  if (f || su) return setTimeout(() => askFor(id), 300);
  noteForm(l, 'ask');
}
unhop.onLive(l => { if (S) { S.live = l; clock(); } });
unhop.onUpdate(u => { if (S) { info.update = u; showUpdate(); } });
unhop.onKept(t => { if (S) S.backupAt = t; });
unhop.get().then(v => { take(v); draw(); showUpdate(); if (S.settings.setup) A.setup(); });
