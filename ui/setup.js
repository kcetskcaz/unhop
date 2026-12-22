'use strict';
// First-run setup: your main game, a cozy one, then how notes work. After it, Library and Stats each show one tip until you press Got it.
// S.settings.setup and S.settings.tips say what's still to show. Anyone with saved data from before this existed sees neither.
let su = null; // while setup is open: the step, the games picked so far, the two you had when it opened, and away while its suggestions are showing
const TIPS = { library: 'Point at a cover to mark a game finished or not for you. Open it to add it to your backlog.', stats: 'A hop is when you swap your main game for another before you finish it.' };
const tip = k => S.settings.tips.includes(k) ? `<div class="tipbar" role="note"><p>${TIPS[k]}</p><button class="btn" data-a="gotit" data-id="${k}">Got it</button></div>` : '';

// Up to ten covers, last played first. Your main game is one to finish, so games with no ending and cozy ones only show when there's room or you search.
function setupPicks(kind, s = '') {
  const k = s.trim().toLowerCase(), main = kind === 'main', on = su[kind], late = g => main && (cozy(g) || noEnd(g) || versus(g));
  const L = (k ? every : games).filter(g => g.id === on && !k || g.id !== su[main ? 'cozy' : 'main'] && !['finished', 'done', 'aside'].includes(status(g)) && (k ? g.t.toLowerCase().includes(k) : main || cozy(g))).sort((a, b) => (b.id === on) - (a.id === on) || late(a) - late(b) || b.last - a.last || a.t.localeCompare(b.t)).slice(0, 10);
  return L.map(g => `<button type="button" data-a="supick" data-id="${g.id}" aria-pressed="${g.id === on}" aria-label="${esc(g.t)}" title="${esc(g.t)}"><span class="pic">${pic(g.id)}<span class="flag ${kind}">${main ? 'Main game' : 'Cozy game'}</span></span></button>`).join('') || `<p class="mute">${k ? 'No games match.' : 'None of your games look cozy to Unhop. Search to pick any game.'}</p>`;
}
function setupPage(step) {
  Object.assign(su, { step, away: false }); const main = step === 1, kind = main ? 'main' : 'cozy', none = main && (info.problem || !inSteam());
  const dots = `<div class="dots" role="img" aria-label="Step ${step} of 3">${[1, 2, 3].map(i => `<i class="${i === step ? 'on' : ''}"></i>`).join('')}</div>`, btn = (a, t, c = 'text', x = '') => `<button type="button" class="btn ${c}" data-a="${a}" ${x}>${t}</button>`;
  const page = (t, say, h, b) => ask(`<div class="sheet"><div><h2 id="dt">${t}</h2><p class="mute">${say}</p></div>${h}<div class="row">${b}${dots}</div></div>`);
  if (none) page('Unhop can’t see any Steam games', info.problem ? `${esc(info.problem)}. Check that Steam is installed and you’ve signed in, then try again.` : 'Your Steam library looks empty. Open Steam to check, then try again.', '', btn('suretry', 'Try again', 'go') + btn('close', 'Set up later'));
  else if (step < 3) page(main ? 'Which game do you want to finish?' : 'Pick a cozy game too', main ? 'This is your main game. Unhop will remind you what you were doing each time you come back to it.' : `Something easy for nights when you’re too tired for ${esc(brief(S.main))}.`,
    `<input id="suq" type="search" data-k="${kind}" placeholder="Search your games" aria-label="Search your games"><div class="covers" id="supicks">${setupPicks(kind)}</div>`, btn('sunext', 'Next', 'go', su[kind] ? '' : 'disabled') + btn('susuggest', 'Suggest three games', '', `data-id="${kind}"`) + (main ? btn('close', 'Set up later') : btn('suskip', 'Skip') + btn('suback', 'Back')));
  else page('Now go play', 'Unhop sits by the clock and times your Steam games. Click the bunny there to see what’s next.', `<div class="how"><div><p class="mute">When you close a game, it asks</p><strong>What will you do next?</strong><p class="typed">Take the ferry to the north island</p></div><div><p class="mute">Next time, you’ll see</p><strong>${esc(brief(S.main))}</strong><p class="big">Take the ferry to the north island</p></div></div>
<label class="sw" for="su-login">Start with Windows<small>Unhop has to be running to ask you for a note.</small><input type="checkbox" role="switch" id="su-login" ${S.settings.setup || info.login ? 'checked' : ''}></label>`, btn('sudone', 'Done', 'go') + btn('suback', 'Back'));
  const t = $('#dt'); t.tabIndex = -1; t.focus({ preventScroll: true });
}
// Closed before the end, by Set up later or Esc. With no games to pick from yet, it's offered again next time.
function setupLeft() { su = null; if (S.settings.setup && !info.problem && inSteam()) change('', () => { S.settings.setup = false; }).then(() => toast('You can open setup again from Settings')); }
const setupActions = {
  setup() { su = { step: 1, main: S.main, cozy: S.cozy, had: [S.main, S.cozy] }; setupPage(1); },
  async setupagain() { await change('', () => { S.settings.tips = Object.keys(TIPS); }); A.setup(); },
  supick(id) { su[su.step === 1 ? 'main' : 'cozy'] = num(id); document.querySelectorAll('#supicks button').forEach(b => b.setAttribute('aria-pressed', b.dataset.id === id)); $('#dlg [data-a=sunext]').disabled = false; },
  // Each step is saved as you go. A game you already had is parked, the same as swapping it out.
  async sunext() {
    const { step } = su, k = step === 1 ? 'main' : 'cozy', id = su[k], was = S[k];
    if (id !== was && !await change('', () => { if (was && su.had.includes(was)) meta(was, { st: '', parked: Date.now() }); setSlot(id, k); })) return;
    setupPage(step + 1);
  },
  suskip() { su.cozy = S.cozy; setupPage(3); }, suback() { setupPage(su.step - 1); },
  susuggest(kind) { su.away = true; A.suggest(kind); },
  async suretry(_, b) { b.disabled = true; b.textContent = 'Looking…'; await new Promise(r => setTimeout(r, 300)); take(await unhop.sync()); draw(); if (su) setupPage(1); },
  async sudone() { const on = $('#su-login').checked; if (on !== info.login) info.login = (await unhop.login(on)).login; su = null; if (S.settings.setup) await change('', () => { S.settings.setup = false; }); else $('#dlg').close(); },
  async gotit(k) { await change('', () => { S.settings.tips = S.settings.tips.filter(x => x !== k); }); $('.tabs [aria-current]').focus({ preventScroll: true }); }
};
if (typeof document !== 'undefined') {
  // Saving closes the popup and the next step opens straight after, so only a popup that's still closed counts.
  // This watches the popup itself, because its close event doesn't come while the window is hidden.
  new MutationObserver(() => setTimeout(() => { if (!su || $('#dlg').open) return; if (su.away) setupPage(su.step); else setupLeft(); })).observe(document.querySelector('#dlg'), { attributeFilter: ['open'] });
  document.addEventListener('input', e => { if (e.target.id === 'suq') $('#supicks').innerHTML = setupPicks(e.target.dataset.k, e.target.value); });
}
