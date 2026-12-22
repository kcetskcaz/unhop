'use strict';
// The panel you get by clicking the tray icon: the next step in each of your two games, and a button to start it.
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';'), box = document.querySelector('#tray');
const hm = m => m < 60 ? m + ' min' : Math.floor(m / 60) + 'h' + (m % 60 ? ' ' + (m % 60) + 'm' : '');
const says = g => g.live !== null ? `Playing now, ${hm(g.live)}` : g.next || (g.min ? 'No note yet' : 'Not started yet');
const btn = (g, c, small) => g.live !== null ? `<button class="btn ${c}" data-do="note">${small ? 'Note' : 'Jot a note'}</button>` : g.own ? `<button class="btn ${c}" data-do="open">${small ? 'Open' : 'Open Unhop'}</button>` : `<button class="btn ${c}" data-play="${g.id}" aria-label="${g.inst ? 'Start' : 'Install'} ${esc(g.t)}">${!g.inst ? small ? 'Install' : 'Install in Steam' : small ? 'Play' : 'Start playing'}</button>`;
let last = '';
async function paint() {
  const { main: m, cozy: c } = await unhop.panel();
  const html = `<section class="big-one ${m?.art ? '' : 'plain'}">${m ? `${m.art ? `<div class="art"><img src="art://${m.art}/${m.id}" alt=""></div>` : ''}<p class="game-name">${esc(m.t)}</p><h1 class="step">${esc(says(m))}</h1>${btn(m, 'go')}` : '<h1 class="step">Which game are you going to finish?</h1><button class="btn go" data-do="choose">Choose a main game</button>'}</section>
${c ? `<section class="small-one"><div class="pic">${c.pic ? `<img src="art://${c.pic}/${c.id}" alt="">` : ''}</div><div><strong>${esc(c.t)}</strong><p>${esc(says(c))}</p></div>${btn(c, '', true)}</section>` : ''}
<footer class="ends">${m || c ? '<button class="btn text" data-do="note">Write a note</button>' : '<span></span>'}<button class="btn text" data-do="open">Open Unhop</button></footer>`;
  if (html !== last) { const was = document.activeElement?.dataset; box.innerHTML = last = html; if (was?.play) box.querySelector(`[data-play="${was.play}"]`)?.focus(); }
  unhop.panelFit(Math.ceil(box.getBoundingClientRect().height));
}
document.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.play) { unhop.play(Number(b.dataset.play)); unhop.panelDo('hide'); } else unhop.panelDo(b.dataset.do); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') unhop.panelDo('hide'); });
unhop.onState(paint); paint(); document.fonts.ready.then(paint);
setInterval(() => { if (document.visibilityState === 'visible') paint(); }, 20000);
