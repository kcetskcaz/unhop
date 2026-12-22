'use strict';
// The backlog: every game you want to play, in your order. The first three are Up next.
const arrow = (a, id, d, say, off) => `<button class="icon" data-a="${a}" data-id="${id}" aria-label="${say}" title="${say}" ${off ? 'disabled' : ''}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg></button>`;
const moves = (id, i, n) => `<div class="mv">${i > 2 ? arrow('top', id, 'M6 5h12M6 18l6-7 6 7', 'Move to the top') : ''}${arrow('up', id, 'M6 15l6-6 6 6', 'Move up', !i)}${arrow('down', id, 'M6 9l6 6 6-6', 'Move down', i === n - 1)}${i < 3 ? `<button class="btn text" data-a="unqueue" data-id="${id}" aria-label="Take out ${esc(G(id).t)}">Take out</button>` : ''}</div>`;
// How far you're taking a game: your own length or choice if you've set one, otherwise the story. The time left and the start dates both use it.
const planOf = id => { const L = aims(id); return L.find(x => x.k === (M(id).len ? 'own' : M(id).kind)) || L.find(x => x.k === 'h') || L[0]; };
const planLeft = id => Math.max(0, planOf(id)?.left || 0);
function backlogSay(g) {
  const a = planOf(g.id), n = planLeft(g.id), again = M(g.id).replay || fins(g.id).length, new0 = !runMin(g.id), story = a?.k === 'h';
  if (!n) return again ? 'To replay' : a?.e.how === 'ended' ? 'Story finished' : about(g);
  const t = n < 60 ? 'under an hour' : 'about ' + hrs(n), s = new0 ? `${again ? 'To replay' : 'Not started'}, ${t}${story ? ' for the story' : ' long'}` : t + (story ? ' left in the story' : ' left');
  return s[0].toUpperCase() + s.slice(1);
}
// Games you've begun and not finished, dropped or hidden, including ones in your backlog. Not your two games.
const begun = g => status(g) === 'started' || (status(g) === 'queue' && g.min > 0 && !allFins(g.id).length);
// Roughly when you'd get to each of the first three, at the pace set for your main game. Stops at the first game whose length isn't known.
function starts(ids) {
  const f = finish(), out = []; let at = S.main ? f.date : day0();
  for (const id of ids) { out.push(at); const left = planLeft(id); at = at && left ? plus(daysFor(left, f.wk), at) : null; }
  return out;
}
function backlogList(L) {
  const ids = S.queue.filter(id => byId.has(id)), show = new Set(L.map(g => g.id)), D = starts(ids.slice(0, 3)), n = ids.length, pics = id => `<button class="pic" data-a="open" data-id="${id}" aria-label="${esc(G(id).t)} details">${pic(id)}</button>`;
  const top = ids.slice(0, 3).filter(id => show.has(id)), rest = ids.slice(3).filter(id => show.has(id));
  return `${top.length ? `<h2>Up next</h2><ul class="soon">${top.map(id => { const i = ids.indexOf(id); return `<li draggable="true" data-drag="${id}">${pics(id)}<div><h3>${esc(G(id).t)}</h3><p class="mute">${backlogSay(G(id))}</p>${D[i] ? `<p class="mute">${+D[i] <= +day0() ? 'You could start now' : `You’d start around ${until(D[i])}`}</p>` : ''}${moves(id, i, n)}</div></li>`; }).join('')}</ul>` : ''}${rest.length ? `<h2 style="margin-bottom:14px">After that</h2><ul class="later">${rest.map(id => { const i = ids.indexOf(id); return `<li draggable="true" data-drag="${id}"><b>${i + 1}</b>${pics(id)}<div><h3>${esc(G(id).t)}</h3><p class="mute">${backlogSay(G(id))}</p></div>${moves(id, i, n)}<button class="btn text" data-a="unqueue" data-id="${id}">Take out</button></li>`; }).join('')}</ul>` : ''}`;
}
function hiddenShelf(L) {
  const part = (t, say, X) => X.length ? `<div class="year"><h2>${t}</h2><p class="mute">${say}</p><div class="shelf">${X.map(g => card(g)).join('')}</div></div>` : '';
  return part('Hidden for now', 'These don’t show in All, and Unhop won’t suggest them. Hiding a game doesn’t affect what else it suggests.', L.filter(g => status(g) === 'aside')) + part('Not for me', 'Unhop suggests fewer games like these.', L.filter(g => status(g) === 'done'));
}
const filterNote = () => filter === 'queue' ? `<div class="head"><p class="mute">${S.queue.length ? `${S.queue.length} ${S.queue.length === 1 ? 'game' : 'games'}, in the order you want to play them${S.queue.length > 1 ? '. Drag to reorder.' : ''}` : ''}</p><button class="btn go" data-a="addnext">Add a game</button></div>` : filter === 'all' && piles().some(p => p.L.length) ? '<div class="head"><p class="mute">Seeing games you won’t get to?</p><button class="btn" data-a="tidy">Hide old games</button></div>' : '';
// Groups of games you probably won't get to. Each game is only in the first group it fits.
function piles() {
  const seen = new Set(), F = [['old', 'Not played in five years', 'Based on the day you last played', g => g.last && Date.now() - g.last * 1000 > 5 * 365 * DAY], ['multi', 'Mostly multiplayer', 'A guess from Steam’s tags', versus], ['open', 'No real ending', 'A guess from Steam’s tags', noEnd]];
  const pool = games.filter(g => ['started', 'new'].includes(status(g)) && !cozy(g));
  return F.map(([k, t, say, fit]) => ({ k, t, say, L: pool.filter(g => !seen.has(g.id) && fit(g) && seen.add(g.id)) }));
}
// Your main game just ended, one way or another: offer the top of the backlog.
let undoNext = null; // the popup covers the usual Undo, so it has its own
function whatsNext(was, undo) {
  const ids = S.queue.filter(id => byId.has(id) && !slotOf(id)), id = ids[0], st = M(was).st; if (!id) return; undoNext = undo; $('#toast').hidden = true;
  const N = games.filter(g => near(g) && !ids.includes(g.id)).sort((a, b) => prog(a.id).left - prog(b.id).left).slice(0, 2);
  const row = g => `<li><div class="pic">${pic(g.id)}</div><div><h3>${esc(g.t)}</h3><p class="mute">${backlogSay(g)}</p></div><button class="btn" data-a="pick" data-id="${g.id}" data-k="main">Choose</button></li>`, part = (t, L) => L.length ? `<div><h3>${t}</h3><ul class="rel" style="margin-top:12px">${L.map(row).join('')}</ul></div>` : '';
  ask(`<div class="sheet picknext"><div><p class="mute">${st === 'finished' ? 'You finished' : st === 'done' ? 'You dropped' : 'You parked'} ${esc(brief(was))}. <button class="to" data-a="undonext">Undo</button></p><h2 id="dt" style="margin-top:6px">Next is ${esc(brief(id))}. Still want to play it?</h2></div><div class="nextup"><div class="pic">${pic(id)}</div><div><h3>${esc(G(id).t)}</h3><p class="mute">${backlogSay(G(id))}</p><div class="row"><button class="btn go" data-a="pick" data-id="${id}" data-k="main">Make it my main game</button></div></div></div>${part('Next in your backlog', ids.slice(1, 3).map(G))}${part('Close to finishing', N)}<div class="row"><button class="btn" data-a="choose" data-id="main">Choose something else</button><button class="btn text" data-a="close">Decide later</button></div></div>`);
}
const shift = (id, to) => change('', () => { const Q = S.queue, i = Q.indexOf(num(id)), j = to(i); if (i < 0 || j < 0 || j >= Q.length) return; Q.splice(j, 0, Q.splice(i, 1)[0]); });
// Dragging a game onto another puts it in that one's place. The arrows do the same from the keyboard.
let drag = 0;
const dropOn = e => { const li = drag && e.target.closest?.('[data-drag]'), id = li ? num(li.dataset.drag) : 0; return id && id !== drag ? { li, to: S.queue.indexOf(id) } : null; };
const unmark = () => document.querySelectorAll('[data-drag]').forEach(x => x.classList.remove('before', 'after'));
if (typeof document !== 'undefined') {
  document.addEventListener('dragstart', e => { const li = e.target.closest?.('[data-drag]'); if (!li) return; drag = num(li.dataset.drag); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', G(drag).t); li.classList.add('held'); });
  document.addEventListener('dragover', e => { unmark(); const d = dropOn(e); if (!d) return; e.preventDefault(); d.li.classList.add(S.queue.indexOf(drag) < d.to ? 'after' : 'before'); });
  document.addEventListener('drop', e => { const d = dropOn(e); if (!d) return; e.preventDefault(); shift(drag, () => d.to); });
  document.addEventListener('dragend', () => { drag = 0; unmark(); document.querySelector('.held')?.classList.remove('held'); });
}
const backlogActions = {
  up(id) { shift(id, i => i - 1); }, down(id) { shift(id, i => i + 1); }, top(id) { shift(id, () => 0); },
  seebacklog() { filter = 'queue'; location.hash = 'library'; },
  hide(id) { id = num(id); change(G(id).t + ' is hidden', () => { meta(id, { st: 'aside' }); S.queue = S.queue.filter(x => x !== id); }); },
  unhide(id) { id = num(id); change(G(id).t + ' is back in your library', () => meta(id, { st: '' })); },
  tidy() { ask(`<div class="sheet"><div><h2 id="dt">Hide old games</h2><p class="mute" style="margin-top:6px">Hidden games leave All and wait in the Hidden tab. You can bring any of them back.</p></div><ul class="groups">${piles().filter(p => p.L.length).map(p => `<li><div><h3>${p.t}</h3><p class="mute">${p.L.length} ${p.L.length === 1 ? 'game' : 'games'}. ${p.say}</p></div><button class="btn" data-a="pile" data-id="${p.k}">Look through them</button></li>`).join('')}</ul><div class="row"><button class="btn text" data-a="close">Done</button></div></div>`); },
  pile(k) { const p = piles().find(p => p.k === k); ask(`<div class="sheet"><div><h2 id="dt">${p.t}</h2><p class="mute" style="margin-top:6px">Tick the games you want to hide.</p></div><div class="list ticks">${p.L.map(g => `<label><input type="checkbox" value="${g.id}"><span class="pic">${pic(g.id)}</span><span>${esc(g.t)}<small>${g.min ? dur(g.min) + ' played' : 'Not started'}${g.last ? ', last ' + onDay(g.last * 1000) : ''}</small></span></label>`).join('')}</div><div class="row"><button class="btn go" data-a="hidepile">Hide ticked games</button><button class="btn" data-a="tickall">Tick all</button><button class="btn text" data-a="tidy">Back</button></div></div>`); },
  tickall() { document.querySelectorAll('.ticks input').forEach(x => { x.checked = true; }); },
  undonext() { const u = undoNext; if (!u || S.rev !== u.rev) { $('#dlg').close(); return toast('Something else was saved since, so this can’t be undone'); } const old = JSON.parse(u.before); $('#toast').hidden = true; change('', () => { S = { ...old, rev: S.rev }; }); },
  hidepile() { const ids = [...document.querySelectorAll('.ticks input:checked')].map(x => num(x.value)); if (!ids.length) return toast('Tick at least one game first'); change(`${ids.length} ${ids.length === 1 ? 'game' : 'games'} hidden`, () => ids.forEach(id => meta(id, { st: 'aside' }))); }
};
