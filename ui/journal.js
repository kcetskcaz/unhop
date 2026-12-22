'use strict';
// The Journal: a notebook for each game, a timeline by week, and search across notes. Uses the helpers in app.js.
const hasNote = l => !!(l.did || l.next);

// Sessions, newest first, into weeks (from Sunday), then days, then one row per game.
function byWeek(L) {
  const weeks = [], start = (t, back = 0) => { const d = new Date(t); return +new Date(d.getFullYear(), d.getMonth(), d.getDate() - back); };
  for (const l of L) {
    const wk = start(l.at, new Date(l.at).getDay()), dy = start(l.at);
    let w = weeks.at(-1); if (w?.at !== wk) weeks.push(w = { at: wk, m: 0, days: [] });
    let d = w.days.at(-1); if (d?.at !== dy) w.days.push(d = { at: dy, rows: [] });
    let r = d.rows.find(r => r.g === l.g); if (!r) d.rows.push(r = { g: l.g, m: 0, list: [] });
    w.m += l.m; r.m += l.m; r.list.push(l);
  }
  return weeks;
}
// Every word has to appear somewhere in the note or the game's name.
const matches = (words, ...text) => { const t = text.join(' ').toLowerCase(); return words.every(w => t.includes(w)); };
const wordsOf = s => s.toLowerCase().split(/\s+/).filter(Boolean);
// Splits text into [piece, isMatch] so the page can highlight matches without ever treating a note as markup.
function pieces(text, words) {
  const out = [], low = text.toLowerCase(); if (low.length !== text.length) return [[text, false]]; let i = 0;
  while (i < text.length) {
    let at = -1, n = 0; for (const w of words) { const k = low.indexOf(w, i); if (k >= 0 && (at < 0 || k < at || (k === at && w.length > n))) { at = k; n = w.length; } }
    if (at < 0) { out.push([text.slice(i), false]); break; }
    if (at > i) out.push([text.slice(i, at), false]); out.push([text.slice(at, at + n), true]); i = at + n;
  }
  return out;
}

const J = { how: 'games', book: 0, noted: false, q: '', weeks: 6, from: 0 }; // how the Journal is being looked at
const mark = t => J.q.trim() ? pieces(String(t), wordsOf(J.q)).map(([s, on]) => on ? `<mark>${esc(s)}</mark>` : esc(s)).join('') : esc(t);
const notesOf = id => logs().filter(l => l.g === id && hasNote(l));
const editBtn = (l, label) => `<button class="ed" data-a="edit" data-id="${l.id}" aria-label="${hasNote(l) ? 'Edit' : 'Add'} note for ${esc(G(l.g).t)}, ${when(l.at)}">${label || (hasNote(l) ? 'Edit' : 'Add note')}</button>`;
const noteText = (l, skipNext) => `${l.did ? `<p>${mark(l.did)}</p>` : ''}${l.next && !skipNext ? `<p class="nx">Next: ${mark(l.next)}</p>` : ''}`;
const clockTime = ms => new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
// Whether you're done with a game, shown beside its name
const endWord = id => { const st = M(id).st; return slotOf(id) || M(id).skip && st !== 'done' ? '' : st === 'finished' ? 'Finished' : st === 'done' ? 'Not for me' : ''; };
const endTag = id => { const t = endWord(id); return t && `<span class="tag over">${t === 'Finished' ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 13l5 5 9-11"/></svg>' : ''}${t}</span>`; };
const farText = id => { const t = !M(id).st && !M(id).skip && runMin(id) ? sayPercent(prog(id)) : ''; return t ? t[0].toLowerCase() + t.slice(1) : ''; };
const several = n => n === 1 ? '1 session' : n + ' sessions';

function bookList() {
  const L = logs(), seen = new Map(), ids = [...new Set([S.main, S.cozy, S.live?.g, ...L.map(l => l.g), ...Object.keys(S.meta).map(Number).filter(id => M(id).back)])].filter(Boolean);
  for (const l of L) { const x = seen.get(l.g) || { last: l.at, n: 0, notes: 0 }; x.n++; if (hasNote(l)) x.notes++; seen.set(l.g, x); }
  const at = id => S.live?.g === id ? Date.now() : seen.get(id)?.last || G(id).last * 1000 || 0, x = id => seen.get(id) || { n: 0, notes: 0 }, has = id => x(id).notes || M(id).back;
  const recent = a => a.sort((a, b) => at(b) - at(a)), mine = ids.filter(slotOf), noted = recent(ids.filter(id => !slotOf(id) && has(id))), rest = recent(ids.filter(id => !slotOf(id) && !has(id)));
  const said = id => S.live?.g === id ? 'Playing now' : at(id) ? 'Last played ' + onDay(at(id)) : 'Not played yet';
  const card = id => { const nx = nextOf(id), l = L.find(l => l.g === id && hasNote(l)), s = slotOf(id); return `<li><button class="book" data-a="book" data-id="${id}"><span class="pic">${pic(id)}</span><span><strong>${esc(G(id).t)}${s ? ` <span class="tag ${s}">${s === 'main' ? 'Main game' : 'Cozy game'}</span>` : ' ' + endTag(id)}</strong>${nx ? `<span class="nx">Next: ${esc(nx)}</span>` : l?.did ? `<span class="nx">${esc(l.did)}</span>` : '<span class="soft">No notes yet</span>'}<span class="soft">${said(id)}${x(id).notes ? `, ${x(id).notes} ${x(id).notes === 1 ? 'note' : 'notes'}` : ''}${farText(id) ? ', ' + farText(id) : ''}</span></span></button></li>`; };
  const slim = id => `<li><button class="book slim" data-a="book" data-id="${id}"><span class="pic">${pic(id)}</span><span><strong>${esc(G(id).t)}</strong><span class="soft">${endWord(id) ? `<b>${endWord(id)}</b>, ${said(id)[0].toLowerCase() + said(id).slice(1)}` : said(id)}</span></span></button></li>`;
  if (!ids.length) return '<p class="mute">Your sessions and notes will collect here. Play a Steam game while Unhop is running, or log one by hand.</p>';
  return `${mine.length ? `<section class="shelfed"><h2>Playing</h2><ul class="books">${mine.map(card).join('')}</ul></section>` : ''}${noted.length ? `<section class="shelfed"><h2>Other games with notes</h2><ul class="books">${noted.map(card).join('')}</ul></section>` : ''}${rest.length ? `<section class="shelfed"><h2>No notes yet</h2><ul class="books small">${rest.map(slim).join('')}</ul></section>` : ''}`;
}

// Beside the notes: when you played, and the story milestones you've reached
function runChart(L) {
  if (L.length < 2) return ''; const a = L.at(-1).at, b = L[0].at, long = b - a > 26 * 7 * DAY, B = [];
  for (let d = long ? new Date(new Date(a).getFullYear(), new Date(a).getMonth(), 1) : plus(-new Date(a).getDay(), day0(new Date(a))); +d <= b; d = long ? new Date(d.getFullYear(), d.getMonth() + 1, 1) : plus(7, d)) B.push({ at: +d, m: 0 });
  if (B.length < 2) return ''; for (const l of L) B.findLast(x => l.at >= x.at).m += l.m;
  const top = Math.max(...B.map(x => x.m)), word = long ? 'month' : 'week', name = x => long ? fmt(new Date(x.at), { month: 'long', year: 'numeric' }) : 'Week of ' + until(new Date(x.at)), end = x => fmt(new Date(x.at), { month: 'short', ...(new Date(a).getFullYear() === new Date(b).getFullYear() ? {} : { year: 'numeric' }) });
  return `<section><h2>Your run</h2><p class="mute">${several(L.length)} over ${B.length} ${word}s</p><ol class="runbars">${B.map((x, i) => `<li tabindex="0" class="${i < B.length * .3 ? 'l' : i > B.length * .7 ? 'r' : ''}" aria-label="${name(x)}: ${x.m ? dur(x.m) : 'not played'}"><b style="height:${x.m / top * 100}%"></b><div class="tip" aria-hidden="true"><strong>${name(x)}</strong>${x.m ? dur(x.m) : 'Not played'}</div></li>`).join('')}</ol><div class="ends2"><span>${end(B[0])}</span><span>${end(B.at(-1))}</span></div></section>`;
}
function beatList(id) {
  const F = feats(id), story = F.filter(f => f.story), L = story.length ? story : F; if (!L.length) return '';
  const li = f => `<li class="${f.end ? 'end' : ''}"><strong>${esc(f.n)}</strong><span class="soft">${esc([f.d.replace(/[.\s]+$/, ''), f.at && until(new Date(f.at))].filter(Boolean).join(', '))}</span></li>`;
  return `<section><h2>${story.length ? 'Story milestones' : 'Achievements'}</h2><p class="mute">Only ones you’ve earned, so no spoilers.</p><ul class="beats2">${L.slice(0, 8).map(li).join('')}</ul>${L.length > 8 ? `<details><summary>Show ${L.length - 8} earlier</summary><ul class="beats2">${L.slice(8).map(li).join('')}</ul></details>` : ''}</section>`;
}

function bookPage(id) {
  const g = G(id), L = logs().filter(l => l.g === id), N = L.filter(hasNote), nx = nextOf(id), playing = S.live?.g === id, s = slotOf(id), bare = L.filter(l => !hasNote(l)), side = runChart(L) + beatList(id);
  const add = playing ? `<button class="btn go" data-a="jot">${S.draft ? 'Edit this session’s note' : 'Add a note'}</button>` : L[0] && !hasNote(L[0]) ? `<button class="btn go" data-a="edit" data-id="${L[0].id}">Add a note</button>` : `<button class="btn go" data-a="note" data-id="${id}">${N.length || nx ? 'Edit latest note' : 'Add a note'}</button>`;
  return `<button class="btn text backto" data-a="book" data-id="0">All games</button><header class="cover"><div class="pic">${pic(id)}</div><div><h1 tabindex="-1">${esc(g.t)}</h1><p class="mute">${played(id) ? dur(played(id)) + ' played' : 'Not started'}${L.length ? `, ${several(L.length)} here since ${fmt(new Date(L.at(-1).at), { month: 'long', year: 'numeric' })}` : ''}</p>${s ? `<p><span class="tag ${s}">${s === 'main' ? 'Main game' : 'Cozy game'}</span></p>` : endTag(id) ? `<p>${endTag(id)}</p>` : ''}<div class="row">${add}<button class="btn" data-a="open" data-id="${id}">Game details</button></div></div></header>
${side ? '<div class="gp"><div>' : ''}${nx ? `<div class="quote next"><span class="mute">What’s next</span><p>${esc(nx)}</p></div>` : ''}${playing ? `<ul class="log live">${liveEntry()}</ul>` : ''}
<h2 class="day">Notes</h2>${N.length ? `<ul class="log leaf">${N.map((l, i) => `<li><div class="top"><h3>${when(l.at)}</h3><time>${dur(l.m)}</time>${gain(l)}${editBtn(l)}</div>${noteText(l, !i && l.next === nx) || '<p class="mute">Only a next step, shown above.</p>'}</li>`).join('')}</ul>` : `<p class="mute">Nothing written yet. ${bare.length ? 'Add a note to any session below, or wait for Unhop to ask when you next close the game.' : 'Unhop will ask when you next close the game.'}</p>`}
${bare.length ? `<details class="bare" ${N.length ? '' : 'open'}><summary>Show ${several(bare.length)} without notes</summary><ul class="slims">${bare.map(l => `<li><span>${when(l.at)}, ${clockTime(l.at)}${gain(l)}</span><time>${dur(l.m)}</time>${editBtn(l)}</li>`).join('')}</ul></details>` : ''}${side ? `</div><aside>${side}</aside></div>` : ''}`;
}

function weekName(at) {
  const now = day0(), sun = plus(-now.getDay(), now), n = Math.round((sun - at) / (7 * DAY)), a = new Date(at), b = plus(6, a), y = a.getFullYear() === now.getFullYear() ? '' : ', ' + b.getFullYear();
  return n === 0 ? 'This week' : n === 1 ? 'Last week' : `${fmt(a)} to ${a.getMonth() === b.getMonth() ? b.getDate() : fmt(b)}${y}`;
}
function timeline() {
  const W = byWeek(logs().filter(l => !J.noted || hasNote(l))); if (!W.length && !S.live) return `<p class="mute">${J.noted ? 'No notes yet. They’ll appear here once you write some.' : 'Your sessions will collect here. Play a Steam game while Unhop is running, or log one by hand.'}</p>`;
  const row = r => { const n = r.list.filter(hasNote), t = `<button class="gname" data-a="book" data-id="${r.g}">${esc(G(r.g).t)}</button><time>${dur(r.m)}</time>`, one = r.list.length === 1;
    const all = one ? '' : `<details><summary>Show ${several(r.list.length)}</summary><ul class="slims">${r.list.map(l => `<li><span>${clockTime(l.at)}</span><time>${dur(l.m)}</time>${editBtn(l)}</li>`).join('')}</ul></details>`;
    return `<li class="${n.length ? 'full' : ''}"><div class="pic">${pic(r.g)}</div><div><div class="top">${t}${n.length && !one ? '' : editBtn(r.list[0])}</div>${n.map(l => noteText(l)).join('')}${all}</div></li>`; };
  return `${S.live && !J.noted ? `<ul class="log live">${liveEntry()}</ul>` : ''}${W.slice(0, J.weeks).map(w => `<section class="wk"><div class="wkhead"><h2>${weekName(w.at)}</h2><span class="mute">${J.noted ? '' : dur(w.m) + ' played'}</span></div>${w.days.map(d => `<div class="dayrow"><h3>${when(d.at)}</h3><ul>${d.rows.map(row).join('')}</ul></div>`).join('')}</section>`).join('')}${W.length > J.weeks ? '<div class="row" style="justify-content:center;margin-top:28px"><button class="btn" data-a="earlier">Show earlier weeks</button></div>' : ''}`;
}

function found() {
  const w = wordsOf(J.q), A = logs().filter(l => hasNote(l) && matches(w, l.did || '', l.next || '', G(l.g).t)), B = Object.keys(S.meta).map(Number).filter(id => M(id).back && !lastNote(id) && matches(w, M(id).back, G(id).t));
  const n = A.length + B.length; if (!n) return `<p class="mute" role="status">No notes mention “${esc(J.q.trim())}”.</p>`;
  return `<p class="mute" role="status" style="margin-bottom:18px">${n === 1 ? '1 note' : n + ' notes'}</p><ul class="log">${A.map(l => `<li><div class="pic">${pic(l.g)}</div><div><div class="top"><button class="gname" data-a="book" data-id="${l.g}">${mark(G(l.g).t)}</button><time>${when(l.at)}, ${dur(l.m)}</time>${editBtn(l)}</div>${noteText(l)}</div></li>`).join('')}${B.map(id => `<li><div class="pic">${pic(id)}</div><div><div class="top"><button class="gname" data-a="book" data-id="${id}">${mark(G(id).t)}</button><button class="ed" data-a="note" data-id="${id}">Edit</button></div><p class="nx">Next: ${mark(M(id).back)}</p></div></li>`).join('')}</ul>`;
}
const pages = () => J.q.trim() ? found() : J.how === 'games' ? bookList() : timeline();

function journalPage() {
  if (J.book) return `<div class="wrap">${bookPage(J.book)}</div>`;
  return `<div class="wrap"><div class="head"><h1>Journal</h1><div class="row"><input class="find" id="jq" type="search" placeholder="Search your notes" aria-label="Search your notes" value="${esc(J.q)}"><button class="btn go" data-a="add">Log a session</button></div></div>
<div class="sift" id="jhow" ${J.q.trim() ? 'hidden' : ''}><div class="chips" role="group" aria-label="View">${[['games', 'By game'], ['time', 'Timeline']].map(([k, n]) => `<button data-a="jhow" data-id="${k}" aria-pressed="${J.how === k}">${n}</button>`).join('')}</div>${J.how === 'time' ? `<div class="only"><button data-a="noted" aria-pressed="${J.noted}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 13l5 5 9-11"/></svg>Only with notes</button></div>` : ''}</div><div id="pages">${pages()}</div></div>`;
}
const journalActions = {
  jhow(k) { J.how = k; J.weeks = 6; draw(); }, noted() { J.noted = !J.noted; J.weeks = 6; draw(); }, earlier() { J.weeks += 6; draw(); },
  book(id) { id = Number(id); if ($('#dlg').open) $('#dlg').close(); if (id) { if (view === 'journal' && !J.book) J.from = scrollY; J.book = id; if (view !== 'journal') { spot.journal = 0; location.hash = 'journal'; return; } draw(); scrollTo(0, 0); $('.cover h1').focus({ preventScroll: true }); } else { J.book = 0; draw(); scrollTo(0, J.from); } },
};
if (typeof module !== 'undefined') module.exports = { byWeek, matches, wordsOf, pieces };
