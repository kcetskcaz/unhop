const test = require('node:test'), assert = require('node:assert/strict');
const week = require('../ui/week'), backups = require('../lib/backup'), milestones = require('../lib/milestones'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { fresh, tick, reconcile, importHistory, addDemos } = require('../lib/sessions'), { refresh } = require('../lib/store');
const { parseVdf, parseAppInfo, readInfo, dig, parseHistory, parseLog, isSoftware } = require('../lib/steam');
const MIN = 6e4, yes = () => true;
const run = (S, id, mins, t = 1e12) => { let ev = []; for (let i = 0; i <= mins * 12; i++) ev.push(tick(S, id, t + i * 5000, yes)); const end = t + mins * MIN + 5000; ev.push(tick(S, 0, end, yes)); return { ev, end }; };

test('a game opening and closing becomes one session', () => {
  const S = fresh(); S.main = 10; const { ev } = run(S, 10, 30);
  assert.equal(ev[0].started, 10); assert.equal(ev.at(-1).ended.m, 30); assert.equal(S.log.length, 1); assert.equal(S.live, null); assert.equal(S.nudge, 0);
});
test('a game outside the two slots raises the nudge', () => { const S = fresh(); S.main = 10; run(S, 11, 20); assert.equal(S.nudge, S.log[0].id); });
test('a mis-click is not logged', () => { const S = fresh(); run(S, 10, 1); assert.equal(S.log.length, 0); });
test('time asleep is not counted', () => {
  const S = fresh(); tick(S, 10, 0, yes); for (let t = 5000; t <= 10 * MIN; t += 5000) tick(S, 10, t, yes);
  const wake = 8 * 60 * MIN; tick(S, 10, wake, yes); const r = tick(S, 0, wake + 5000, yes); assert.equal(r.ended.m, 10);
});
test('not being able to ask Steam does not end a session', () => { const S = fresh(); tick(S, 10, 0, yes); tick(S, null, 5000, yes); assert.ok(S.live); });
test('switching straight to another game logs the first and starts the second', () => {
  const S = fresh(); for (let t = 0; t <= 5 * MIN; t += 5000) tick(S, 10, t, yes); const r = tick(S, 11, 5 * MIN + 5000, yes);
  assert.equal(r.ended.g, 10); assert.equal(r.started, 11);
});
test('a note jotted mid-game is kept with the session', () => {
  const S = fresh(); tick(S, 10, 0, yes); S.draft = { did: 'a', next: 'b' }; for (let t = 0; t <= 5 * MIN; t += 5000) tick(S, 10, t, yes); tick(S, 0, 5 * MIN + 5000, yes);
  assert.equal(S.log[0].next, 'b'); assert.equal(S.draft, null);
});
test('first sync sets a baseline without inventing history', () => { const S = fresh(); assert.equal(reconcile(S, [{ id: 10, min: 500, last: 1 }], 1e12).length, 0); });
test('play while the app was closed is found once', () => {
  const S = fresh(), now = 1e12; reconcile(S, [{ id: 10, min: 500, last: 1 }], now);
  const g = [{ id: 10, min: 560, last: now / 1000 + 7200 }], later = now + 3 * 36e5;
  const f = reconcile(S, g, later); assert.equal(f[0].m, 60); assert.equal(f[0].est, true); assert.equal(f[0].at, now + 36e5); assert.equal(reconcile(S, g, later).length, 0);
});
test('a session already watched live is not logged twice, even if Steam reports it in parts', () => {
  const S = fresh(), t = 1e12; reconcile(S, [{ id: 10, min: 500, last: 1 }], t - 1); const { end } = run(S, 10, 60, t), last = end / 1000;
  reconcile(S, [{ id: 10, min: 500, last }], end); reconcile(S, [{ id: 10, min: 530, last }], end); reconcile(S, [{ id: 10, min: 561, last }], end);
  assert.equal(S.log.length, 1); assert.deepEqual(S.counted, {});
});
test('a new game with old playtime is not treated as a new session', () => {
  const S = fresh(), t = 1e12; reconcile(S, [], t); assert.equal(reconcile(S, [{ id: 9, min: 900, last: t / 1000 - 30 * 86400 }], t + 1000).length, 0);
});
test('vdf text with escapes and nesting', () => {
  const o = parseVdf('"A"\n{\n\t"path"\t"C:\\\\Games \\"x\\""\n\t"b" { "1" "2" }\n}'); assert.equal(dig(o, 'a', 'PATH'), 'C:\\Games "x"'); assert.equal(dig(o, 'a', 'b', '1'), '2');
});
/* Made-up appinfo files, in Steam's old layout (one file) and new layout (many) */
const u32 = (...n) => { const b = Buffer.alloc(4 * n.length); n.forEach((x, i) => b.writeUInt32LE(x, 4 * i)); return b; }, z = s => Buffer.from(s + '\0');
const NAMES = ['appinfo', 'appid', 'common', 'name', 'type', 'store_tags', '0'];
const entry = (key, id, name) => Buffer.concat([[0], key(0), [2], key(1), u32(id), [0], key(2), [1], key(3), z(name), [1], key(4), z('Game'), [0], key(5), [2], key(6), u32(122), [8, 8, 8, 8]].map(x => Buffer.from(x)));
const newInfo = (...apps) => { const names = Buffer.concat(NAMES.map(z)), data = Buffer.concat(apps.map(a => Buffer.concat([Buffer.alloc(20, 7), entry(i => u32(i), ...a)]))), index = Buffer.alloc(apps.length * 80 + 8); return Buffer.concat([u32(0x0756442a, 1, 0, 256, apps.length, index.length, NAMES.length, names.length, data.length, 0, 0), index, names, data]); };
const oldInfo = (...apps) => Buffer.concat([u32(0x07564428, 1), ...apps.map(a => { const e = entry(i => z(NAMES[i]), ...a); return Buffer.concat([u32(a[0], 60 + e.length), Buffer.alloc(60), e]); }), u32(0)]);
test('Steam’s app list reads the same in the old and new layouts', () => {
  const want = [[10, { name: 'One', type: 'game', tags: [122] }], [266, { name: 'Twö', type: 'game', tags: [122] }]], apps = [[10, 'One'], [266, 'Twö']];
  assert.deepEqual([...parseAppInfo(oldInfo(...apps))], want); assert.deepEqual([...parseAppInfo(newInfo(...apps))], want); assert.equal(parseAppInfo(newInfo()).size, 0);
  assert.throws(() => parseAppInfo(newInfo(...apps).subarray(0, -5)), /Incomplete/); assert.throws(() => parseAppInfo(u32(0x0756442b, 1)), /Unknown appinfo format/);
});
test('the app list is found in either place, and a half-written file keeps its last good read', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'unhop-info-')), at = (...p) => path.join(dir, 'appcache', ...p), put = (f, b, s) => { fs.writeFileSync(f, b); fs.utimesSync(f, s, s); }, ids = () => [...readInfo(dir).keys()].sort((a, b) => a - b); t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.mkdirSync(at('appinfo'), { recursive: true }); assert.throws(ids, /ENOENT/);
  put(at('appinfo.vdf'), oldInfo([1, 'Old']), 1000); assert.deepEqual(ids(), [1]);
  put(at('appinfo', 'appinfo_0a.vdf'), newInfo([10, 'A']), 2000); put(at('appinfo', 'appinfo_ff.vdf'), newInfo([255, 'B'], [511, 'C']), 2000); put(at('appinfo', 'notes.txt'), 'x', 2000); assert.deepEqual(ids(), [10, 255, 511]);
  put(at('appinfo.vdf'), '', 9000); assert.deepEqual(ids(), [10, 255, 511]); fs.rmSync(at('appinfo.vdf')); assert.deepEqual(ids(), [10, 255, 511]);
  put(at('appinfo', 'appinfo_0a.vdf'), newInfo([10, 'A'], [266, 'D']).subarray(0, -5), 3000); assert.deepEqual(ids(), [10, 255, 511]);
  put(at('appinfo', 'appinfo_0a.vdf'), newInfo([10, 'A'], [266, 'D']), 3000); assert.deepEqual(ids(), [10, 255, 266, 511]);
});

const T = (h, m) => +new Date(2026, 11, 19, h, m);
test('Steam log lines become sessions, and a restart drops an unfinished one', () => {
  const p = (h, s) => '[2026-12-19 ' + h + ':00] ' + s;
  const r = parseHistory([p('09:00', 'AppID 7 adding PID 1 as a tracked process'), p('09:30', 'Client version: 1'), p('10:00', 'AppID 5 adding PID 1 as a'), p('10:01', 'AppID 5 adding PID 2 as a'), p('11:00', 'Remove 5 from running list'), p('12:00', 'Remove 7 from running list')].join('\r\n'));
  assert.deepEqual(r, [{ g: 5, at: T(10, 0), end: T(11, 0) }]);
});
test('history is imported once and deleted sessions stay deleted', () => {
  const S = fresh(), h = [{ g: 5, at: T(10, 0), end: T(11, 0) }]; assert.equal(importHistory(S, h, yes).length, 1); assert.equal(S.nudge, 0); S.log = []; assert.equal(importHistory(S, h, yes).length, 0);
});
test('history skips a session that was watched live', () => {
  const S = fresh(); S.log.push({ id: 1, g: 5, at: T(10, 1), m: 58 }); assert.equal(importHistory(S, [{ g: 5, at: T(10, 0), end: T(11, 0) }], yes).length, 0);
});
test('play while closed is found in the log and not again in the totals', () => {
  const S = fresh(); reconcile(S, [{ id: 5, min: 100, last: T(8, 0) / 1000 }], T(9, 0)); importHistory(S, [{ g: 5, at: T(10, 0), end: T(11, 0) }], yes);
  assert.equal(reconcile(S, [{ id: 5, min: 160, last: T(11, 0) / 1000 }], T(12, 0)).length, 0); assert.equal(S.log.length, 1); assert.deepEqual(S.counted, {});
});
test('totals that catch up late do not repeat a logged session', () => {
  const S = fresh(); importHistory(S, [{ g: 5, at: T(10, 0), end: T(11, 0) }], yes); reconcile(S, [{ id: 5, min: 100, last: T(8, 0) / 1000 }], T(11, 5));
  assert.equal(reconcile(S, [{ id: 5, min: 160, last: T(11, 0) / 1000 }], T(12, 0)).length, 0);
});
test('even a few seconds of a main or cozy game is logged', () => {
  const S = fresh(); S.cozy = 10; tick(S, 10, 0, yes); const r = tick(S, 0, 25000, yes); assert.equal(r.ended.m, 1); assert.equal(r.stopped, 10);
});
test('a game reopened within seconds is its own session, not a repeat of the one before', () => {
  const S = fresh(), a = T(10, 0), h = [{ g: 5, at: a, end: a + 7 * MIN + 31e3 }, { g: 5, at: a + 7 * MIN + 36e3, end: a + 210 * MIN }, { g: 5, at: a + 210 * MIN + 2e3, end: a + 213 * MIN }];
  assert.deepEqual(importHistory(S, h, yes).map(s => s.m), [8, 202, 3]); S.histTo = 0; assert.equal(importHistory(S, h, yes).length, 0, 'and none is added twice');
});
// Unhop closes partway through a game. Its saved copy is up to half a minute old.
const cut = (min = 59) => { const S = fresh(), a = T(10, 0); S.main = 5; reconcile(S, [{ id: 5, min: 100, last: T(8, 0) / 1000 }], a - MIN); for (let t = a + 2000; t <= a + min * MIN; t += 5000) tick(S, 5, t, yes, () => a); S.live.away = true; return { S, a }; };
test('Unhop closing during a game: the whole sitting is one session once the game ends', () => {
  const { S, a } = cut(), end = a + 144 * MIN, now = end + 76e3, g = [{ id: 5, min: 244, last: end / 1000 }];
  importHistory(S, [{ g: 5, at: a, end }], yes); reconcile(S, g, now); const r = tick(S, 0, now + 1000, yes, () => 0); assert.equal(r.ended.m, 144); assert.equal(r.stopped, 5);
  importHistory(S, [{ g: 5, at: a, end }], yes); reconcile(S, g, now + 2e4); assert.equal(S.log.length, 1); assert.deepEqual(S.counted, {});
});
test('Unhop closing and reopening while the game stays open counts the time between', () => {
  const { S, a } = cut(), back = a + 90 * MIN; importHistory(S, [], yes); reconcile(S, [{ id: 5, min: 190, last: back / 1000 }], back, new Map([[5, a]])); tick(S, 5, back + 1000, yes, () => a);
  for (let t = back; t <= a + 120 * MIN; t += 5000) tick(S, 5, t, yes, () => a); const end = a + 120 * MIN + 1000; const r = tick(S, 0, end + 2000, yes); assert.equal(r.ended.m, 120);
  importHistory(S, [{ g: 5, at: a, end }], yes); reconcile(S, [{ id: 5, min: 220, last: end / 1000 }], end + 2e4); assert.equal(S.log.length, 1); assert.deepEqual(S.counted, {});
});
test('Unhop closed while a game ended and was opened again: two sessions, both whole', () => {
  const { S, a } = cut(30), end = a + 50 * MIN, again = a + 60 * MIN, now = a + 80 * MIN; importHistory(S, [{ g: 5, at: a, end }], yes); reconcile(S, [{ id: 5, min: 150, last: end / 1000 }], now, new Map([[5, again]]));
  const r = tick(S, 5, now + 1000, yes, () => again); assert.equal(r.ended.m, 50); assert.equal(r.started, 5); assert.equal(S.live.at, again); tick(S, 5, now + 5000, yes, () => again);
  const r2 = tick(S, 0, now + 8000, yes); assert.equal(r2.ended.m, 20); assert.equal(S.log.length, 2);
});
test('opening Unhop partway through a game counts from when the game started', () => {
  const S = fresh(), a = T(10, 0); S.main = 5; S.histTo = T(9, 0); tick(S, 5, a + 40 * MIN, yes, () => a); const r = tick(S, 0, a + 40 * MIN + 5000, yes); assert.equal(r.ended.m, 40); assert.equal(r.ended.at, a);
});
test('going back to a game left open behind another does not count its earlier time twice', () => {
  const S = fresh(), a = T(10, 0), open = { 5: a, 6: a + 20 * MIN }, since = id => open[id]; let t = a + 1000; S.main = 5;
  for (; t < a + 20 * MIN; t += 5000) tick(S, 5, t, yes, since); for (; t < a + 50 * MIN; t += 5000) tick(S, 6, t, yes, since); for (; t < a + 60 * MIN; t += 5000) tick(S, 5, t, yes, since); tick(S, 0, t, yes, since);
  assert.deepEqual(S.log.map(l => [l.g, l.m]), [[5, 20], [6, 30], [5, 10]]);
});
test('sleep still isn’t counted when the game closes as the PC wakes', () => {
  const S = fresh(), a = T(1, 0); S.main = 5; for (let t = a; t <= a + 10 * MIN; t += 5000) tick(S, 5, t, yes, () => a); const wake = a + 9 * 60 * MIN;
  importHistory(S, [{ g: 5, at: a, end: wake }], yes); assert.equal(tick(S, 0, wake + 2000, yes).ended.m, 10);
});
test('the log says which games are still open', () => {
  const r = parseLog('[2026-12-19 10:00:00] AppID 5 adding PID 1 as a\n[2026-12-19 10:05:00] AppID 7 adding PID 2 as a\n[2026-12-19 11:00:00] Remove 5 from running list'); assert.deepEqual([...r.open], [[7, T(10, 5)]]); assert.equal(r.done.length, 1);
});
test('deleting a session right after playing does not bring it back from the log', () => {
  const S = fresh(), a = T(10, 0); S.main = 5; tick(S, 5, a, yes); for (let t = a; t <= a + 5 * MIN; t += 5000) tick(S, 5, t, yes); tick(S, 0, a + 5 * MIN + 5000, yes);
  S.log = []; assert.equal(importHistory(S, [{ g: 5, at: a, end: a + 5 * MIN + 3000 }], yes).length, 0);
});

const { pace } = require('../ui/pace'), NOW = T(12, 0), wkAgo = w => NOW - w * 7 * 864e5 - 36e5;
test('a main game you have not started yet still gets a date from your usual week', () => {
  const log = Array.from({ length: 12 }, (_, i) => ({ g: 1, at: wkAgo(i), m: 600 })), p = pace(log, 2, 1200, NOW); assert.equal(Math.round(p.rate), 600); assert.equal(p.days, 14); assert.ok(p.low <= 14 && p.high >= 14);
});
test('playing the main game more than usual brings the date closer', () => {
  const log = Array.from({ length: 12 }, (_, i) => ({ g: 1, at: wkAgo(i), m: 300 })); const a = pace(log, 2, 3000, NOW); log.push({ g: 2, at: wkAgo(0), m: 1200 }); assert.ok(pace(log, 2, 3000, NOW).days < a.days);
});
test('uneven weeks widen the range', () => {
  const run = m => { const p = pace(Array.from({ length: 24 }, (_, i) => ({ g: 1, at: wkAgo(i), m: m(i) })), 1, 1500, NOW); return p.high - p.low; }; assert.ok(run(() => 330) <= 1); assert.ok(run(i => i % 12 < 6 ? 60 : 600) >= 7); // busy and quiet months
});
test('no history or nothing left gives no date', () => { assert.equal(pace([], 1, 600, NOW), null); assert.equal(pace([{ g: 1, at: wkAgo(0), m: 60 }], 1, 0, NOW), null); });

const { isCozy } = require('../lib/cozy');
test('cozy games are recognized from their tags', () => {
  assert.ok(isCozy([87918, 10235, 1654])); assert.ok(isCozy([1664, 97376])); assert.ok(isCozy([1664, 1654, 597])); assert.ok(isCozy([599, 10235, 597]));
});
test('tense or frightening games are not cozy', () => {
  assert.ok(!isCozy([1721, 4726, 10235, 597])); assert.ok(!isCozy([1662, 1654])); assert.ok(!isCozy([699, 3878, 1654])); assert.ok(!isCozy([19, 1663])); assert.ok(!isCozy([]));
});
test('one joke tag far down the list does not count', () => { assert.ok(isCozy([1, 2, 3, 4, 5, 6, 7, 8, 9, 11, 12, 1654, 1721])); });

const { focusWeek } = require('../ui/focus'), { suggest } = require('../ui/suggest');
test('focus judges each session by your two games at the time', () => {
  const picks = [{ at: 100, main: 1, cozy: 2 }, { at: 200, main: 3, cozy: 2 }], log = [{ g: 1, at: 150, m: 60 }, { g: 1, at: 250, m: 60 }, { g: 2, at: 260, m: 60 }, { g: 3, at: 270, m: 60 }];
  const w = focusWeek(log, picks, 0, 300); assert.equal(w.score, 75); assert.ok(w.real); assert.deepEqual(w.other, { 1: 60 }); assert.equal(w.split.main + w.split.cozy, w.focus);
});
test('weeks before your picks are estimated from the top two, and empty weeks have no score', () => {
  const log = [1, 2, 3].map(g => ({ g, at: 10, m: g * 10 })), w = focusWeek(log, [{ at: 100, main: 1, cozy: 0 }], 0, 50); assert.ok(!w.real); assert.equal(w.score, 83); assert.deepEqual(w.split, { main: 0, cozy: 0 }); assert.equal(focusWeek([], [], 0, 50).score, null);
});
test('suggestions favor games like the ones you stuck with, and never compare a game with itself', () => {
  const g = (id, tags, min = 0) => ({ id, t: 'g' + id, tags, min }), liked = [g(1, [10, 11, 12], 3000), g(2, [10, 11, 13], 1200)], passed = [g(3, [20, 21], 60)], pool = [g(4, [20, 21]), g(5, [10, 11]), g(6, [30]), liked[0]];
  const r = suggest(pool, liked, passed, [...pool, ...liked, ...passed]); assert.ok(r.findIndex(x => x.g.id === 5) < r.findIndex(x => x.g.id === 4)); assert.equal(r.at(-1).g.id, 4); assert.equal(r.length, 4); assert.ok(r.every(x => x.like?.id !== x.g.id));
});

const I = require('../ui/insights'), D = 864e5;
test('a hop is leaving a main game unfinished; finishing, clearing and cozy changes are not hops', () => {
  const p = [{ at: 1, main: 1, cozy: 9 }, { at: 2, main: 1, cozy: 8 }, { at: 3, main: 2, cozy: 8 }, { at: 4, main: 0, cozy: 8, done: true }, { at: 5, main: 3, cozy: 8 }, { at: 6, main: 0, cozy: 8 }, { at: 7, main: 3, cozy: 8 }, { at: 8, main: 0, cozy: 8 }, { at: 9, main: 4, cozy: 8 }];
  const h = I.hops(p, [], 0); assert.equal(h.count, 2); assert.deepEqual(h.list.map(x => [x.from, x.to, x.done]), [[1, 2, false], [2, 3, true], [3, 4, false]]); assert.deepEqual(h.now, { g: 4, at: 9 });
});
test('ignored hops join up the time around them, and a reset hides earlier ones', () => {
  const p = [{ at: 1, main: 1 }, { at: 5, main: 2 }, { at: 6, main: 1 }, { at: 20, main: 3 }]; const h = I.hops(p, [5, 6], 0);
  assert.equal(h.count, 1); assert.equal(h.list.at(-1).start, 1); const r = I.hops(p, [], 10); assert.equal(r.count, 1); assert.equal(r.list[0].start, 10); assert.equal(I.hops(p, [], 30).count, 0); assert.equal(I.hops(p, [], 30).now.at, 30); assert.equal(I.hops([], [], 0).now, null);
});
test('a main game changed again within five minutes is not a hop, and a finish just before still counts as one', () => {
  const M5 = 5 * MIN, p = [{ at: 0, main: 1 }, { at: 100 * MIN, main: 2 }, { at: 101 * MIN, main: 3 }], h = I.hops(p, [], 0, M5); assert.equal(h.count, 1); assert.deepEqual([h.list[0].from, h.list[0].to, h.list[0].at], [1, 3, 101 * MIN]);
  assert.equal(I.hops([{ at: 0, main: 1 }, { at: 100 * MIN, main: 2 }, { at: 101 * MIN, main: 1 }], [], 0, M5).count, 0, 'and straight back is nothing at all');
  assert.equal(I.hops([{ at: 0, main: 1 }, { at: 100 * MIN, main: 0, done: true }, { at: 101 * MIN, main: 2 }], [], 0, M5).count, 0, 'finished, then chose another');
  assert.equal(I.hops([{ at: 0, main: 1 }, { at: 100 * MIN, main: 2, done: true }, { at: 101 * MIN, main: 3 }], [], 0, M5).count, 0, 'finished, chose, changed your mind');
  assert.equal(I.hops([{ at: 0, main: 1 }, { at: 100 * MIN, main: 2 }, { at: 101 * MIN, main: 3, done: true }], [], 0, M5).count, 1, 'finishing the passed-over game does not excuse leaving the first');
  assert.equal(I.hops([{ at: 0, main: 1, cozy: 5 }, { at: 100 * MIN, main: 2, cozy: 5 }, { at: 101 * MIN, main: 2, cozy: 6 }], [], 0, M5).list[0].at, 100 * MIN, 'a cozy change does not move it');
  assert.equal(I.hops([{ at: 0, main: 1 }, { at: MIN, main: 2 }], [], 0, M5).count, 1, 'the first pick always stays');
});
test('earlier demo sessions are added once, quietly', () => {
  const S = fresh(), demo = id => id === 7, h = [{ g: 7, at: T(9, 0), end: T(10, 9) }, { g: 8, at: T(10, 20), end: T(10, 50) }, { g: 7, at: T(12, 0), end: T(12, 30) }]; S.histTo = T(11, 0);
  assert.deepEqual(addDemos(S, h, demo).map(s => [s.g, s.m]), [[7, 69]]); assert.equal(S.nudge, 0); S.log = []; assert.equal(addDemos(S, h, demo).length, 0, 'deleting it is final');
  assert.equal(importHistory(S, h, yes).length, 1, 'later play comes in the usual way');
});
test('a tracked release follows the store, even when its date is withdrawn', () => {
  const rel = (d, says, o) => ({ id: 1, t: 'x', d, says, ...o }), no = says => ({ date: '', says, soon: true });
  let r = rel('2027-02-04', 'Feb 4, 2027'); assert.ok(refresh(r, no('Q3 2027'))); assert.deepEqual([r.d, r.says, r.was], ['', 'Q3 2027', '2027-02-04']);
  assert.ok(refresh(r, { date: '2027-09-01', says: 'Sep 1, 2027', soon: true })); assert.deepEqual([r.d, r.was], ['2027-09-01', '2027-02-04']); assert.ok(!refresh(r, { date: '2027-09-01', says: 'Sep 1, 2027', soon: true }));
  r = rel('', 'Q2 2027'); assert.ok(refresh(r, no('2028'))); assert.equal(r.says, '2028'); assert.equal(r.was, undefined);
  r = rel('2027-05-05', 'Q2 2027'); refresh(r, no('Q3 2027')); assert.equal(r.d, '2027-05-05', 'a date you typed stays'); r = rel('2026-01-01', 'Jan 1, 2026'); assert.ok(!refresh(r, { date: '', says: '', soon: false })); assert.equal(r.d, '2026-01-01'); assert.ok(!refresh(r, null));
});
test('follow-through sorts games into finished, dropped, over-length and still going', () => {
  const now = 100 * D, g = (o) => ({ min: 100, len: 600, st: '', busy: false, last: 0, ...o }), F = I.followThrough([g({ st: 'finished' }), g({}), g({ min: 700 }), g({ busy: true }), g({ last: 90 * D }), g({ min: 5 }), g({ endless: true }), g({ st: 'done', min: 45 })], now);
  assert.deepEqual([F.finished.length, F.dropped.length, F.full.length, F.going.length], [1, 2, 1, 2]); assert.deepEqual(F.bins, [1, 1, 0, 0, 0, 0]);
});
test('play time is split across the hours and days it covers', () => {
  const at = +new Date(2026, 11, 19, 23, 30), H = I.habits([{ at, m: 90 }, { at, m: 60, est: true }], 0); assert.equal(H.grid[6][23], 30); assert.equal(H.grid[0][0], 60); assert.equal(H.n, 1);
});
test('a game that began before the log is not counted as started', () => {
  const now = +new Date(2026, 11, 19), m = x => +new Date(2026, x, 10), B = I.backlog([{ g: 9, at: m(5), m: 5 }, { g: 1, at: m(10), m: 100 }, { g: 2, at: m(10), m: 100 }], [{ id: 1, min: 110 }, { id: 2, min: 5000 }], [{ id: 2, at: m(11) }, { id: 3, at: 0 }], 12, now);
  assert.equal(B.length, 6); assert.deepEqual(B.at(-2).started, [1]); assert.deepEqual(B.at(-1).finished, [2]);
});
test('taste needs enough games and leans toward the average', () => {
  const n = (k, t) => Array.from({ length: k }, () => ({ tags: t })), T = I.taste(n(6, [1]), [...n(6, [2]), ...n(1, [3])], []); assert.deepEqual(T.more.map(x => x.t), [1]); assert.deepEqual(T.less.map(x => x.t), [2]);
});

const Jn = require('../ui/journal');
test('the timeline has one row per game per day, in weeks from Sunday', () => {
  const t = (d, h) => +new Date(2026, 11, d, h), W = Jn.byWeek([{ id: 4, g: 1, at: t(20, 9), m: 10 }, { id: 3, g: 1, at: t(19, 20), m: 30 }, { id: 2, g: 2, at: t(19, 12), m: 5 }, { id: 1, g: 1, at: t(19, 9), m: 60 }]);
  assert.equal(W.length, 2); assert.equal(W[1].m, 95); assert.deepEqual(W[1].days[0].rows.map(r => [r.g, r.m, r.list.length]), [[1, 90, 2], [2, 5, 1]]);
});
test('search needs every word, and highlights pieces without losing any text', () => {
  assert.ok(Jn.matches(Jn.wordsOf(' Forge  old '), 'Find the OLD forge')); assert.ok(!Jn.matches(['forge', 'new'], 'old forge'));
  const p = Jn.pieces('Forge <b>a forge</b>', ['forge']); assert.equal(p.map(x => x[0]).join(''), 'Forge <b>a forge</b>'); assert.equal(p.filter(x => x[1]).length, 2);
});

const Ms = require('../lib/milestones'), Pc = require('../ui/percent');
const ach = (id, d, hid = true, on = false) => ({ id, n: id, d, hid, on }), seven = n => [...Array(6)].map((_, i) => ach('s' + i, 'Reach a place.', true, i < n)), common = Object.fromEntries([...Array(6)].map((_, i) => ['s' + i, 90 - i * 5]));
test('milestones are the story beats at least as common as finishing', () => {
  const L = [...seven(4), ach('END', 'Finish the story.', false), ach('rare', 'Find a secret.', true, true), ach('opt', 'Collect 50 flowers.', false, true)];
  assert.deepEqual(Ms.storyOf(L, { ...common, end: 40, rare: 5, opt: 80 }), { have: 4, of: 7, end: false, times: [] });
  assert.equal(Ms.storyOf(L, {}), null); assert.equal(Ms.storyOf(L.slice(3), { ...common, end: 40 }), null); assert.equal(Ms.storyOf(seven(3), common), null);
});
test('only a plain ending counts, not harder modes or side stories', () => {
  for (const d of ['Finish the story.', 'Complete the game with any ending.', 'Finish the game on any difficulty.', 'You completed the story.', 'Complete the main storyline.', 'Reach the end.', "Finish the game (with a heartfelt 'thank you!' from us)."]) assert.ok(Ms.isEnd(ach('x', d)), d);
  for (const d of ['Complete the game in Tactician Mode', 'Finish the game within 40 hours.', 'Complete the game without launching a Solar Sail.', 'Complete the Drift driving story', 'Complete a campaign mission or a match of multiplayer.', 'Complete every level of the game', 'You finished the game in Hardcore mode.', '']) assert.ok(!Ms.isEnd(ach('x', d)), d);
});
test('Steam’s achievement files are read, and a broken one is refused', () => {
  const s = t => Buffer.from(t + '\0'), i = (k, v) => { const b = Buffer.alloc(4); b.writeInt32LE(v); return Buffer.concat([Buffer.from([2]), s(k), b]); }, o = (k, ...c) => Buffer.concat([Buffer.from([0]), s(k), ...c, Buffer.from([8])]), t = (k, v) => Buffer.concat([Buffer.from([1]), s(k), s(v)]);
  const bit = (n, name, d) => o(String(n), t('name', name), o('display', o('desc', t('english', d), t('german', 'x')), t('hidden', '1')));
  const schema = o('10', o('stats', o('1', o('bits', bit(0, 'A', 'First'), bit(31, 'B', 'Last'))))), user = o('cache', o('1', i('data', -2147483648)));
  assert.deepEqual(Ms.listOf(Ms.parseStats(schema), Ms.parseStats(user)).map(a => [a.id, a.d, a.hid, a.on]), [['A', 'First', true, false], ['B', 'Last', true, true]]);
  assert.throws(() => Ms.parseStats(Buffer.from([0, 65, 0, 99, 66, 0]))); assert.equal(Ms.readList('C:/nowhere', '1', 10), null);
});
test('story milestones give the percentage and time left; anything doubtful falls back to hours', () => {
  const t = { h: 1800, n: 2520, c: 3300 }, on = (o = {}) => Pc.estimate({ m: 1430, own: 0, t, kind: 'n', story: { have: 5, of: 10, end: false }, replay: false, ...o });
  assert.equal(on().how, 'story'); assert.equal(on().left, 1430); assert.equal(Pc.sayPercent(on()), 'About 50% through the story'); assert.ok(on().least < on().left && on().left < on().most);
  for (const o of [{ story: null }, { replay: true }, { kind: 'c' }, { story: { have: 2, of: 10 } }, { story: { have: 3, of: 40 } }, { m: 20000, story: { have: 3, of: 12 } }, { m: 60, story: { have: 9, of: 10 } }]) assert.notEqual(on(o).how, 'story', JSON.stringify(o));
  assert.equal(on({ story: { have: 9, of: 10, end: true } }).how, 'ended'); assert.equal(on({ own: 2860 }).how, 'own'); assert.equal(Pc.sayPercent(on({ own: 2860 })), 'About 50% complete');
  assert.equal(on({ t: {}, kind: undefined, story: null }).how, 'none'); assert.equal(on({ t: {}, kind: undefined }).how, 'story');
});
test('hours give a range from the quick to the thorough time', () => {
  const at = (m, t = { h: 1800, n: 2520, c: 3300 }, kind = 'n') => Pc.estimate({ m, t, kind });
  assert.equal(Pc.sayPercent(at(1430)), 'Roughly 45 to 80% complete'); assert.equal(Pc.sayPercent(at(1900)), 'At least 60% complete'); assert.equal(Pc.sayPercent(at(3400)), 'Past the usual length'); assert.equal(Pc.sayPercent(at(20)), 'Just getting started');
  assert.ok(at(2700).left > 0); const odd = at(600, { h: 60, n: 25000, c: 60 }); assert.ok(odd.lo <= odd.mid && odd.mid <= odd.hi); const one = at(600, { n: 1200 }); assert.ok(one.lo < .5 && one.hi > .5);
  for (let m = 1; m < 4000; m += 37) for (const k of ['h', 'n', 'c']) { const e = at(m, undefined, k); assert.ok(e.lo <= e.mid + 1e-9 && e.mid <= e.hi + 1e-9 && e.least <= e.left + 1e-9 && e.left <= e.most + 1e-9 && !/NaN|undefined/.test(Pc.sayPercent(e)), m + k); }
});

test('impossible lengths are dropped, and honest ones are left alone', () => {
  const h = (a, b, c) => { const s = Pc.soundTimes({ h: a * 60, n: b * 60, c: c * 60 }); return [s.h, s.n, s.c].map(m => (m || 0) / 60); };
  assert.deepEqual(h(55, 136, 258), [55, 136, 258]); assert.deepEqual(h(4.5, 46, 175), [4.5, 46, 175], 'a short run but long to master'); assert.deepEqual(h(9, 8.5, 15), [9, 8.5, 15]);
  assert.deepEqual(h(75, 16222, 216228), [0, 0, 0]); assert.deepEqual(h(9, 33501, 40), [9, 0, 40]); assert.deepEqual(h(1, 1, 132), [0, 0, 0]); assert.deepEqual(h(1, 418, 1), [0, 0, 0]); assert.deepEqual(h(87, 609, 71), [0, 0, 0]); assert.deepEqual(h(0, 1387, 0), [0, 0, 0]); assert.deepEqual(h(6, 6, 1556), [6, 6, 0]); assert.deepEqual(Pc.soundTimes(undefined), {});
});
const Pl = require('../ui/plan');
const Fa = require('../lib/family');
test('a game counts as family only when nobody but the rest of the family owns it', () => {
  const vi = n => { const o = []; do { o.push(n % 128 + (n > 127 ? 128 : 0)); n = Math.floor(n / 128); } while (n); return o; }, ME = 54321, THEM = 939000111;
  const lic = (pack, owner) => { const m = [8, ...vi(pack), 0x15, 1, 2, 3, 4, 0x42, 2, 85, 83, 0x60, ...vi(owner), 0x88, 1, ...vi(2 ** 60)]; return [0x12, ...vi(m.length), ...m]; };
  const raw = Fa.scramble(Buffer.from([8, 1, ...lic(0, ME), ...lic(700, ME), ...lic(800, THEM), ...lic(900, THEM), ...lic(900, ME), 1, 2, 3, 4]), ME), L = Fa.parseLicences(raw, ME);
  assert.deepEqual([...L].map(([k, v]) => [k, [...v]]), [[0, [ME]], [700, [ME]], [800, [THEM]], [900, [THEM, ME]]]);
  const u = n => { const b = Buffer.alloc(4); b.writeUInt32LE(n); return b; }, z = s => Buffer.from(s + '\0'), pack = (id, apps) => Buffer.concat([u(id), Buffer.alloc(32), Buffer.from([0]), z(String(id)), Buffer.from([2]), z('packageid'), u(id), Buffer.from([0]), z('appids'), ...apps.flatMap((a, i) => [Buffer.from([2]), z(String(i)), u(a)]), Buffer.from([8, 8, 8])]);
  const P = Fa.parsePackages(Buffer.concat([u(0x06565528), u(1), pack(700, [1, 2]), pack(800, [2, 3]), pack(900, [4]), u(0xffffffff)]));
  assert.deepEqual([...Fa.familyOnly(L, P, ME)], [3], 'both own 2 and 4; no licence mentions anything else');
  assert.throws(() => Fa.parseLicences(raw, ME + 1), /Unknown licence format/); assert.throws(() => Fa.parsePackages(Buffer.from('nonsense file')), /Unknown packageinfo/);
  const e = console.error; console.error = () => {}; try { assert.equal(Fa.readFamily('Z:/none', 'Z:/none/1'), null, 'cannot tell, so nothing is hidden'); } finally { console.error = e; }
});
test('the finish planner: recent hours, days to finish, and the hours a deadline needs agree with each other', () => {
  assert.equal(Pl.weekly([], NOW), 0); assert.equal(Math.round(Pl.weekly(Array.from({ length: 20 }, (_, i) => ({ at: wkAgo(i), m: 420 })), NOW)), 420); assert.equal(Pl.weekly([{ at: NOW - 864e5, m: 60 }], NOW), 60);
  assert.equal(Pl.daysFor(2400, 7), 40); for (const left of [60, 777, 2400, 7260]) for (const d of [3, 45, 191]) { const w = Pl.hoursFor(left, d); assert.ok(Pl.daysFor(left, w) <= d); assert.ok(w === 1 || Pl.daysFor(left, w - 1) > d); }
});
test('release pictures never overlap or leave their date, and crowded ones give way', () => {
  for (const at of [[22, 31.6, 94], [5, 6], [1, 2, 3, 4], [50, 50, 50], [99], [0.5]]) { const X = Pl.pins(at, 11, 1), S = X.map((x, i) => [x, at[i]]).filter(p => p[0] !== null); assert.ok(S.length); S.forEach(([x, a], i) => { assert.ok(x >= 0 && x + 11 <= 100.01 && a >= x - .01 && a <= x + 11.01, at + ''); if (i) assert.ok(x - S[i - 1][0] >= 11.99); }); }
  assert.ok(Pl.pins([22, 31.6, 94], 11, 1).every(x => x !== null));
});
test('time away is said in plain words', () => { assert.deepEqual([31, 61, 183, 350, 688, 730, 1200].map(Pl.ago), ['about a month', 'two months', 'six months', 'almost a year', 'almost two years', 'about two years', 'over three years']); });
test('only achievements you have are listed, with story milestones marked', () => {
  const L = [...seven(4).map((a, i) => ({ ...a, at: i + 1 })), { ...ach('END', 'Finish the story.', false), at: 0 }, { ...ach('opt', 'Collect 50 flowers.', false, true), at: 9 }], E = Ms.earnedOf(L, { ...common, end: 40, opt: 80 });
  assert.deepEqual(E.map(a => [a.n, a.story]), [['opt', false], ['s3', true], ['s2', true], ['s1', true], ['s0', true]]); assert.ok(Ms.earnedOf(L).every(a => !a.story));
});

test('software filed as a game is left out of the library, but real games with an odd tag stay', () => {
  assert.ok(isSoftware(365720, [122, 5348, 87, 13906]), 'a mod loader tagged Utilities'); assert.ok(isSoftware(2834910, [1621, 1036, 599, 1752, 8013]), 'music lessons tagged Software'); assert.ok(isSoftware(480, []), 'Valve test app');
  assert.ok(!isSoftware(1, [122, 4182, 1036]), 'an educational game'); assert.ok(!isSoftware(2, [19, 21, 4182, 492, 1695, 7208, 87]), 'Utilities far down the list'); assert.ok(!isSoftware(3), 'no tags known');
});
test('the check-in is due from Sunday at 6 PM until Monday ends, for the week that began on Monday', () => {
  const w = +new Date(2026, 11, 14), at = (d, h) => week.recapWeek(+new Date(2026, 11, d, h));
  assert.deepEqual([at(20, 17), at(20, 18), at(21, 0), at(21, 23), at(22, 0), at(16, 20)], [0, w, w, w, 0, 0]); assert.equal(week.weekEnd(w), +new Date(2026, 11, 21));
  const L = [{ g: 1, at: w - 1, m: 9 }, { g: 1, at: w, m: 5 }, { g: 2, at: week.weekEnd(w) - 1, m: 7 }, { g: 2, at: week.weekEnd(w), m: 9 }]; assert.deepEqual(week.weekMinutes(L, w, week.weekEnd(w)), { by: { 1: 5, 2: 7 }, tot: 12 });
});
test('backups keep the last 30 days and never touch other files', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'unhop-backup-')), S = { ...fresh(), log: [{ id: 1, g: 10, at: 1, m: 5, did: 'x' }], live: { g: 10 } };
  try {
    fs.writeFileSync(path.join(dir, 'Unhop backup notes.json'), 'mine'); fs.writeFileSync(path.join(dir, 'a.json'), '{}');
    for (let i = 1; i <= 33; i++) backups.write(dir, S, +new Date(2026, 0, i, 12));
    const N = fs.readdirSync(dir).filter(n => /\d{4}/.test(n)).sort(); assert.equal(N.length, 30); assert.equal(N[0], 'Unhop backup 2026-01-04.json'); assert.ok(fs.existsSync(path.join(dir, 'Unhop backup notes.json')) && fs.existsSync(path.join(dir, 'a.json')));
    const s = backups.read(path.join(dir, N[29])); assert.equal(s.log[0].did, 'x'); assert.equal(s.live, null); assert.equal(backups.read(path.join(dir, 'a.json')), null); assert.equal(backups.read(path.join(dir, 'gone.json')), null);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
test('milestones carry the time each was earned, and nothing for ones you lack', () => {
  const L = milestones.listOf({ 1: { stats: { 3: { bits: { 0: { name: 'A' }, 1: { name: 'B' } } } } } }, { cache: { 3: { data: 1, AchievementTimes: { 0: 1000 } } } }); assert.deepEqual(L.map(a => [a.on, a.at]), [[true, 1e6], [false, 0]]);
});
test('a pick changed within five minutes is ignored, the first one never is, and a game made your main while playing it counts', () => {
  const F = require('../ui/focus'), H = 36e5, P = [{ at: 10 * H, main: 1, cozy: 9 }, { at: 10 * H + 6e4, main: 2, cozy: 9 }, { at: 18 * H, main: 4, cozy: 9 }, { at: 18 * H + 6e4, main: 2, cozy: 9 }, { at: 20 * H, main: 3, cozy: 9 }];
  const f = F.focusWeek([{ g: 1, at: 2 * H, m: 50 }, { g: 2, at: 9.8 * H, m: 100 }, { g: 9, at: 12 * H, m: 50 }, { g: 3, at: 15 * H, m: 10 }, { g: 4, at: 18 * H, m: 5 }], P, 0, 48 * H);
  assert.deepEqual([f.mine, f.other, f.role], [{ 1: 50, 2: 100, 9: 50 }, { 3: 10, 4: 5 }, { 1: 'main', 2: 'main', 9: 'cozy' }]); assert.deepEqual(f.split, { main: 150, cozy: 50 }); const S = F.settled(P); assert.deepEqual([F.leftAt(S, 1, 'main'), F.leftAt(S, 2, 'main'), F.leftAt(S, 3, 'main'), F.leftAt(S, 9, 'cozy')], [10 * H + 6e4, 20 * H, 0, 0]);
});
test('updates compare versions by number', () => {
  const { newer } = require('../lib/update'); assert.ok(newer('0.3.10', '0.3.9')); assert.ok(newer('v1.0.0', '0.9.9')); assert.ok(!newer('0.3.0', '0.3.0')); assert.ok(!newer('0.2.9', '0.3.0')); assert.ok(!newer('nonsense', '0.3.0'));
});
test('release notes are the latest version’s changes, without the install steps', async t => {
  const U = require('../lib/update'), r = { tag_name: 'v0.3.9', draft: false, prerelease: false, published_at: '2026-12-01T00:00:00Z', body: '## Changes\r\n\r\n- One\r\n- **Two** in [Settings](https://example.com)\r\n\r\n## Installing\r\n\r\nDownload it.' }; let answer; t.mock.method(globalThis, 'fetch', async () => answer);
  answer = Response.json(r); assert.deepEqual(await U.notes(), { version: '0.3.9', at: r.published_at, lines: [{ item: true, t: 'One' }, { item: true, t: 'Two in Settings' }] });
  answer = Response.json({ ...r, body: null }); assert.deepEqual((await U.notes()).lines, []); answer = Response.json({ ...r, draft: true }); assert.equal(await U.notes(), null);
  answer = new Response('', { status: 404 }); assert.equal(await U.notes(), null); answer = new Response('', { status: 500 }); await assert.rejects(U.notes());
});
test('a release lists what’s new from its pull requests, as plain text', () => {
  const { whatsNew, pulls, list } = require('../tools/notes');
  assert.deepEqual(pulls('Fix a typo\nMerge pull request #12 from a/b\nAdd a thing (#9)\nMerge pull request #12 from a/b'), [12, 9]);
  assert.deepEqual(whatsNew('Hi\r\n\r\n## What’s new\r\n\r\n<!-- - a hint -->\r\n- **One** for [you](https://example.com)\r\n- <img src=x onerror=y>Two, thanks @someone\r\n\r\n## Details\r\n\r\n- Not this'), ['One for you', 'Two, thanks someone']);
  assert.deepEqual(whatsNew("## What's new\n- Last part"), ['Last part']); assert.deepEqual(whatsNew(null), []); assert.deepEqual(whatsNew('- Loose'), []); assert.equal(list([]), '- Small fixes.');
});
test('only a published release with a checked setup exe is offered, and a damaged download is thrown away', async t => {
  const U = require('../lib/update'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'unhop-update-')), body = Buffer.from('pretend setup'), sha = require('node:crypto').createHash('sha256').update(body).digest('hex'); t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const asset = { name: 'Unhop-Setup-0.4.0.exe', size: body.length, digest: 'sha256:' + sha, browser_download_url: U.PAGE + '/download/v0.4.0/Unhop-Setup-0.4.0.exe' }, out = { tag_name: 'v0.4.0', draft: false, prerelease: false, assets: [asset] };
  let answer; t.mock.method(globalThis, 'fetch', async () => answer); const see = d => { answer = Response.json(d); return U.latest(); };
  const rel = await see(out); assert.equal(rel.version, '0.4.0');
  for (const d of [{ ...out, draft: true }, { ...out, prerelease: true }, { ...out, assets: [] }, { ...out, tag_name: 'beta' }, { ...out, assets: [{ ...asset, digest: null }] }, { ...out, assets: [{ ...asset, browser_download_url: 'https://example.com/x.exe' }] }]) assert.equal(await see(d), null);
  answer = new Response('', { status: 404 }); assert.equal(await U.latest(), null); answer = new Response('', { status: 500 }); await assert.rejects(U.latest());
  answer = new Response('pretend virus'); await assert.rejects(U.download(rel, dir), /damaged/); assert.deepEqual(fs.readdirSync(dir), []);
  fs.writeFileSync(path.join(dir, 'Unhop-Setup-0.3.0.exe'), 'old'); let part = 0; answer = new Response(body); const f = await U.download(rel, dir, p => { part = p; }); assert.equal(part, 1); assert.deepEqual(fs.readdirSync(dir), [rel.name]);
  answer = null; assert.equal(await U.download(rel, dir), f); // already there, so not fetched again
  fs.writeFileSync(f, 'pretend virus'); assert.equal(await U.good(f, rel), false);
});
