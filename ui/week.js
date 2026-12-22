'use strict';
// The Sunday check-in: a look back at the week, Monday to Sunday. It's offered from 6 PM on Sunday until Monday ends,
// so a week where the PC was off on Sunday evening still gets one. Kept free of the page so the app and its tests share it.
const monday = t => { const d = new Date(t); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return +d; };
const weekEnd = w => { const d = new Date(w); d.setDate(d.getDate() + 7); return +d; };
// The week a check-in is due for at time t, as the moment its Monday began, or 0 if none is due right now.
function recapWeek(t) { const d = new Date(t), w = monday(t); return d.getDay() === 0 && d.getHours() >= 18 ? w : d.getDay() === 1 ? monday(w - 1) : 0; }
function weekMinutes(log, from, to) { const by = {}; let tot = 0; for (const l of log) if (l.at >= from && l.at < to) { by[l.g] = (by[l.g] || 0) + l.m; tot += l.m; } return { by, tot }; }
if (typeof module !== 'undefined') module.exports = { monday, weekEnd, recapWeek, weekMinutes };
