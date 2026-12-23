'use strict';
// My Picks: your two games, beside the backlog of every game you want to play next, in your order. The first three are Up next.
const arrow = (a, id, d, say, off) => `<button class="icon" data-a="${a}" data-id="${id}" aria-label="${say}" title="${say}" ${off ? 'disabled' : ''}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg></button>`;
const moves = (id, i, n) => `<div class="mv">${arrow('top', id, 'M6 5h12M6 18l6-7 6 7', 'Move to the top', !i)}${arrow('up', id, 'M6 15l6-6 6 6', 'Move up', !i)}${arrow('down', id, 'M6 9l6 6 6-6', 'Move down', i === n - 1)}<button class="btn text" data-a="unqueue" data-id="${id}" aria-label="Remove ${esc(G(id).t)}">Remove</button></div>`;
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
function picksPage() {
  const ids = S.queue.filter(id => byId.has(id)), n = ids.length, D = starts(ids.slice(0, 3)), sifted = only.cozy || only.inst, fits = id => (!only.cozy || cozy(G(id))) && (!only.inst || G(id).inst), show = ids.filter(fits);
  const two = ['main', 'cozy'].filter(k => S[k] ? fits(S[k]) : !sifted).map(k => {
    const id = S[k], tag = `<span class="tag ${k}">${k === 'main' ? 'Main game' : 'Cozy game'}</span>`; if (!id) return `<div class="pick2 none">${tag}<p class="mute">Nothing picked yet.</p><button class="btn" data-a="choose" data-id="${k}">Choose a ${k} game</button></div>`;
    const p = share(id); return `<button class="pick2" data-a="open" data-id="${id}"><span class="pic">${pic(id)}</span><span>${tag}<strong>${esc(G(id).t)}</strong><span class="mute">${played(id) ? dur(played(id)) + ' played' : 'Not started'}${p === null ? '' : `, ${p}%`}</span>${p === null ? '' : meter(p, k)}</span></button>`;
  });
  const row = id => { const i = ids.indexOf(id); return `<li class="${i < 3 ? 'nx' : ''}" draggable="true" data-drag="${id}"><b>${i + 1}</b><button class="pic" data-a="open" data-id="${id}" aria-label="${esc(G(id).t)} details">${pic(id)}</button><div><h3>${esc(G(id).t)}</h3><p class="mute">${backlogSay(G(id))}</p>${D[i] ? `<p class="mute">${+D[i] <= +day0() ? 'You could start now' : `You’d start around ${until(D[i])}`}</p>` : ''}</div>${moves(id, i, n)}</li>`; };
  const say = !n ? 'Add the games you want to play after your main one, in the order you want to play them.' : !show.length ? 'Turn off a filter to see more.' : `${n} ${n === 1 ? 'game' : 'games'}.${n > 1 ? ' Drag to change the order.' : ''}`;
  return `<div class="mine${two.length ? '' : ' alone'}">${two.length ? `<aside><div class="minehead"><div><h2>Playing</h2><p class="mute">Your two games.</p></div></div>${two.join('')}</aside>` : ''}<section class="line"><div class="minehead"><div><h2>Backlog</h2><p class="mute">${say}</p></div><button class="btn go" data-a="addnext">Add a game</button></div>${show.length ? `<ul class="later">${show.map(row).join('')}</ul>` : ''}</section></div>`;
}
function hiddenShelf(L) {
  const part = (t, say, X) => X.length ? `<div class="year"><h2>${t}</h2><p class="mute">${say}</p><div class="shelf">${X.map(g => card(g)).join('')}</div></div>` : '';
  return part('Hidden for now', 'These don’t show in All, and Unhop won’t suggest them. Hiding a game doesn’t affect what else it suggests.', L.filter(g => status(g) === 'aside')) + part('Not for me', 'Unhop suggests fewer games like these.', L.filter(g => status(g) === 'done'));
}
const filterNote = () => filter === 'all' && piles().some(p => p.L.length) ? '<div class="head"><p class="mute">Seeing games you won’t get to?</p><button class="btn" data-a="tidy">Hide old games</button></div>' : '';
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
/* Moving games. The rest slide to their new places, unless Windows is set to show fewer animations. */
const rows = () => [...document.querySelectorAll('.later>li')], idOf = li => num(li.dataset.drag);
const sliding = new Map(); // what's moving now, so a new move starts from where things are on screen
const spots = () => new Map(rows().map(li => { const r = li.getBoundingClientRect(), p = li.children[1].getBoundingClientRect(); return [idOf(li), { x: r.left, y: r.top + scrollY, w: p.width, t: li.children[2].getBoundingClientRect().left - r.left }]; }));
function settle(was) {
  sliding.forEach(L => L.forEach(a => a.cancel())); sliding.clear(); if (matchMedia('(prefers-reduced-motion:reduce)').matches) return;
  const now = spots(), o = { duration: 220, easing: 'cubic-bezier(.2,.7,.3,1)' };
  for (const li of rows()) {
    const a = was.get(idOf(li)), b = now.get(idOf(li)), L = []; if (!a || li === held) continue; // the gap itself goes straight to its new place
    if (a.x !== b.x || a.y !== b.y) L.push(li.animate([{ transform: `translate(${a.x - b.x}px,${a.y - b.y}px)` }, { transform: 'none' }], o));
    if (a.w !== b.w) L.push(li.children[1].animate([{ transform: `scale(${a.w / b.w})` }, { transform: 'none' }], o)); // the first three have bigger covers
    if (a.t !== b.t) L.push(li.children[2].animate([{ transform: `translateX(${a.t - b.t}px)` }, { transform: 'none' }], o));
    if (L.length) sliding.set(idOf(li), L);
  }
}
const glide = async (fn, was = spots()) => { await fn(); settle(was); };
const shift = async (id, to) => {
  const a = document.activeElement?.closest('.later [data-a]')?.dataset.a;
  await glide(() => change('', () => { const Q = S.queue, i = Q.indexOf(num(id)), j = to(i); if (i < 0 || j < 0 || j >= Q.length) return; Q.splice(j, 0, Q.splice(i, 1)[0]); }));
  if (a) [a, 'down', 'up'].map(x => document.querySelector(`.later [data-a=${x}][data-id="${id}"]:enabled`)).find(Boolean)?.focus({ preventScroll: true }); // keeps your place from the keyboard
};
/* Dragging: the game moves through the list as you go, so the gap shows where it will land. Letting go outside the list puts it back. The arrows do the same from the keyboard. */
let held = null, grip = null;
// The backlog as the page shows it now. Games a filter is hiding keep their places.
function asShown() {
  const id = idOf(held), was = S.queue.indexOf(id), Q = S.queue.filter(x => x !== id), at = li => li ? S.queue.indexOf(idOf(li)) : -1, p = at(held.previousElementSibling), n = at(held.nextElementSibling);
  if (p > was) Q.splice(Q.indexOf(S.queue[p]) + 1, 0, id); else if (n >= 0 && n < was) Q.splice(Q.indexOf(S.queue[n]), 0, id); else return [...S.queue];
  return Q;
}
const renumber = Q => { const known = Q.filter(id => byId.has(id)); rows().forEach(li => { const i = known.indexOf(idOf(li)); li.firstElementChild.textContent = i + 1; li.classList.toggle('nx', i < 3); }); };
const letGo = () => { held?.classList.remove('held'); held?.parentElement?.classList.remove('moving'); held = null; };
if (typeof document !== 'undefined') {
  document.addEventListener('dragstart', e => {
    const li = e.target.closest?.('[data-drag]'); if (!li) return; letGo(); held = li; const r = li.getBoundingClientRect(); grip = { x: e.clientX - r.left, y: e.clientY - r.top };
    e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', G(idOf(li)).t); setTimeout(() => { if (held === li) { li.classList.add('held'); li.parentElement.classList.add('moving'); } }); // after the picture under the pointer is taken
  });
  document.addEventListener('dragover', e => {
    if (!held?.isConnected || !e.target.closest?.('.line')) return; e.preventDefault();
    const ul = held.parentElement, y = e.clientY - ul.getBoundingClientRect().top, next = rows().find(li => li !== held && li.offsetTop + li.offsetHeight / 2 > y) || null; // offsetTop ignores the sliding
    if (next === held.nextElementSibling) return; const was = spots(); ul.insertBefore(held, next); renumber(asShown()); settle(was);
  });
  document.addEventListener('drop', e => {
    if (!held?.isConnected || !e.target.closest?.('.line')) return; e.preventDefault(); const id = idOf(held), Q = asShown(), was = spots(), r = was.get(id); letGo();
    if (Q.join() === S.queue.join()) return; was.set(id, { ...r, x: e.clientX - grip.x, y: e.clientY - grip.y + scrollY }); // slides in from the pointer
    glide(() => change('', () => { if (Q.length === S.queue.length && Q.every(x => S.queue.includes(x))) S.queue = Q; }), was);
  });
  document.addEventListener('dragend', () => {
    if (held?.isConnected) { const was = spots(), ul = held.parentElement; rows().sort((a, b) => S.queue.indexOf(idOf(a)) - S.queue.indexOf(idOf(b))).forEach(li => ul.append(li)); renumber(S.queue); letGo(); settle(was); } letGo();
  });
}
const backlogActions = {
  up(id) { shift(id, i => i - 1); }, down(id) { shift(id, i => i + 1); }, top(id) { shift(id, () => 0); },
  seebacklog() { filter = 'picks'; q = ''; location.hash = 'library'; },
  hide(id) { id = num(id); change(G(id).t + ' is hidden', () => { meta(id, { st: 'aside' }); S.queue = S.queue.filter(x => x !== id); }); },
  unhide(id) { id = num(id); change(G(id).t + ' is back in your library', () => meta(id, { st: '' })); },
  tidy() { ask(`<div class="sheet"><div><h2 id="dt">Hide old games</h2><p class="mute" style="margin-top:6px">Hidden games leave All and wait in the Hidden tab. You can bring any of them back.</p></div><ul class="groups">${piles().filter(p => p.L.length).map(p => `<li><div><h3>${p.t}</h3><p class="mute">${p.L.length} ${p.L.length === 1 ? 'game' : 'games'}. ${p.say}</p></div><button class="btn" data-a="pile" data-id="${p.k}">Look through them</button></li>`).join('')}</ul><div class="row"><button class="btn text" data-a="close">Done</button></div></div>`); },
  pile(k) { const p = piles().find(p => p.k === k); ask(`<div class="sheet"><div><h2 id="dt">${p.t}</h2><p class="mute" style="margin-top:6px">Tick the games you want to hide.</p></div><div class="list ticks">${p.L.map(g => `<label><input type="checkbox" value="${g.id}"><span class="pic">${pic(g.id)}</span><span>${esc(g.t)}<small>${g.min ? dur(g.min) + ' played' : 'Not started'}${g.last ? ', last ' + onDay(g.last * 1000) : ''}</small></span></label>`).join('')}</div><div class="row"><button class="btn go" data-a="hidepile">Hide ticked games</button><button class="btn" data-a="tickall">Tick all</button><button class="btn text" data-a="tidy">Back</button></div></div>`); },
  tickall() { document.querySelectorAll('.ticks input').forEach(x => { x.checked = true; }); },
  undonext() { const u = undoNext; if (!u || S.rev !== u.rev) { $('#dlg').close(); return toast('Something else was saved since, so this can’t be undone'); } const old = JSON.parse(u.before); $('#toast').hidden = true; change('', () => { S = { ...old, rev: S.rev }; }); },
  hidepile() { const ids = [...document.querySelectorAll('.ticks input:checked')].map(x => num(x.value)); if (!ids.length) return toast('Tick at least one game first'); change(`${ids.length} ${ids.length === 1 ? 'game' : 'games'} hidden`, () => ids.forEach(id => meta(id, { st: 'aside' }))); }
};
