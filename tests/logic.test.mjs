import test from 'node:test';
import assert from 'node:assert/strict';
import { DAY_MS, DEFAULT_SETTINGS, toLocalDateString, parseLocalDate, addDays, daysUntil, isValidDateString, quadrantOf, createClock, devOverrideAllowed, validateItemFields, clampName,
  compactDueLabel, longDueLabel, formatHeaderDate, anchorText, nudgeText, axisLabels, settingsCopy, importPrompt,
  sortForBox, sortDone, purgeExpiredDone, daysUntilDelete, doneLabel, msUntilNextLocalMidnight,
  SETTINGS_LIMITS, RETENTION_STEPS, stepRetention, shortenRetentionPrompt, moveBefore, cardSubtitle,
  IMPORTANCE_MAX, DEFAULT_IMPORTANCE, convertImportance } from '../src/logic.js';

test('runs in America/Los_Angeles', () => {
  assert.equal(new Date(2026, 11, 21).getTimezoneOffset(), 480);
  assert.equal(new Date('2026-12-21').getDate(), 20); // the bug parseLocalDate avoids
});
test('toLocalDateString keeps the local day at 11:30 pm', () => {
  assert.equal(toLocalDateString(new Date(2026, 11, 21, 23, 30)), '2026-12-21');
});
test('parseLocalDate returns local midnight', () => {
  const d = parseLocalDate('2026-12-21');
  assert.deepEqual([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours()], [2026, 11, 21, 0]);
});
test('daysUntil', () => {
  assert.equal(daysUntil('2026-12-21', '2026-12-21'), 0);
  assert.equal(daysUntil('2026-12-23', '2026-12-21'), 2);
  assert.equal(daysUntil('2026-12-19', '2026-12-21'), -2);
});
test('daysUntil across fall back (2026-11-01)', () => {
  assert.equal(daysUntil('2026-11-01', '2026-10-31'), 1);
  assert.equal(daysUntil('2026-11-02', '2026-11-01'), 1);
  assert.equal(daysUntil('2026-11-08', '2026-10-25'), 14);
});
test('daysUntil across spring forward (2027-03-14)', () => {
  assert.equal(daysUntil('2027-03-14', '2027-03-13'), 1);
  assert.equal(daysUntil('2027-03-15', '2027-03-14'), 1);
  assert.equal(daysUntil('2027-03-20', '2027-03-10'), 10);
});
test('addDays', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2027-03-13', 2), '2027-03-15');
  assert.equal(addDays('2026-12-21', -2), '2026-12-19');
});
test('isValidDateString', () => {
  for (const s of ['2026-12-21', '2028-02-29']) assert.equal(isValidDateString(s), true, s);
  for (const s of ['2026-02-29', '2026-13-01', '2026-1-01', '2026-12-21T00:00', 'abc', '', null]) assert.equal(isValidDateString(s), false, String(s));
});

const T = '2026-12-21';
const q = (dueDate, importance, s = {}) => quadrantOf({ dueDate, importance }, T, { ...DEFAULT_SETTINGS, ...s });
// Importance is 1–5 since v5 (it was 1–10); 4 and up is important by default.
test('importance runs 1–5, new items start at 3, and 4 and up is important', () => {
  assert.equal(IMPORTANCE_MAX, 5);
  assert.equal(DEFAULT_IMPORTANCE, 3);
  assert.equal(DEFAULT_SETTINGS.importantMin, 4);
  assert.deepEqual(SETTINGS_LIMITS.importantMin, [2, 5]);
});
test('quadrantOf: SPEC §7.2 table on the 1–5 scale', () => {
  assert.equal(q('2026-12-21', 5), 1);
  assert.equal(q('2026-12-22', 4), 1);
  assert.equal(q('2026-12-23', 4), 2);
  assert.equal(q('2026-12-23', 3), 4);
  assert.equal(q('2026-12-19', 2), 3);
  assert.equal(q('2026-12-30', 5), 2);
});
test('quadrantOf: nowWindowDays 0 and 3', () => {
  assert.equal(q('2026-12-21', 4, { nowWindowDays: 0 }), 1);
  assert.equal(q('2026-12-22', 4, { nowWindowDays: 0 }), 2);
  assert.equal(q('2026-12-20', 2, { nowWindowDays: 0 }), 3);
  assert.equal(q('2026-12-24', 4, { nowWindowDays: 3 }), 1);
  assert.equal(q('2026-12-25', 4, { nowWindowDays: 3 }), 2);
  assert.equal(q('2026-12-25', 1, { nowWindowDays: 3 }), 4);
});
test('quadrantOf: importantMin 2, 4 and 5', () => {
  assert.equal(q('2026-12-21', 2, { importantMin: 2 }), 1);
  assert.equal(q('2026-12-21', 1, { importantMin: 2 }), 3);
  assert.equal(q('2026-12-30', 3, { importantMin: 4 }), 4);
  assert.equal(q('2026-12-30', 4, { importantMin: 4 }), 2);
  assert.equal(q('2026-12-21', 4, { importantMin: 5 }), 3);
  assert.equal(q('2026-12-21', 5, { importantMin: 5 }), 1);
});

// Converting stored 1–10 ratings: halve and round, but never across the
// threshold the owner had, so every item stays in its row.
test('convertImportance with the old default threshold of 6', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(v => convertImportance(v, 6)), [1, 1, 2, 2, 3, 4, 4, 4, 5, 5]);
});
test('convertImportance keeps every item in its row, whatever the old threshold', () => {
  for (const oldMin of [2, 3, 5, 6, 7, 8, 9, 10])
    for (let v = 1; v <= 10; v++) {
      const n = convertImportance(v, oldMin), wasTop = v >= oldMin;
      assert.ok(Number.isInteger(n) && n >= 1 && n <= 5, `${v} @ ${oldMin} -> ${n}`);
      assert.equal(n >= 4, wasTop, `${v} @ ${oldMin} -> ${n} must stay in the ${wasTop ? 'top' : 'bottom'} row`);
      if (v > 1) assert.ok(n >= convertImportance(v - 1, oldMin), `order kept at ${v} @ ${oldMin}`);
    }
});
test('createClock without an override', () => {
  const c = createClock('', () => new Date(2026, 11, 21, 23, 30));
  assert.equal(c.overridden, false);
  assert.equal(c.today(), '2026-12-21');
  assert.equal(c.now().getTime(), new Date(2026, 11, 21, 23, 30).getTime());
});
test('createClock with ?today= shifts today and now by the same days', () => {
  const c = createClock('?today=2026-12-23', () => new Date(2026, 11, 21, 10, 0));
  assert.equal(c.overridden, true);
  assert.equal(c.today(), '2026-12-23');
  assert.equal(c.now().getTime(), new Date(2026, 11, 23, 10, 0).getTime());
});
test('createClock ignores an invalid ?today=', () => {
  const c = createClock('?today=2026-02-30', () => new Date(2026, 11, 21, 10, 0));
  assert.equal(c.overridden, false);
  assert.equal(c.today(), '2026-12-21');
});

const L = 'en-US';
test('compactDueLabel', () => {
  const c = d => compactDueLabel(d, T, L);
  assert.deepEqual(c('2026-12-19'), { text: '2d late', late: true });
  assert.deepEqual(c('2026-12-20'), { text: '1d late', late: true });
  assert.deepEqual(c('2026-12-21'), { text: 'Today', late: false });
  assert.deepEqual(c('2026-12-22'), { text: 'Tmrw', late: false });
  assert.deepEqual(c('2026-12-23'), { text: 'Wed', late: false });
  assert.deepEqual(c('2026-12-27'), { text: 'Sun', late: false });
  assert.deepEqual(c('2026-12-28'), { text: 'Dec 28', late: false });
});
test('longDueLabel', () => {
  const l = d => longDueLabel(d, T, L);
  assert.deepEqual(l('2026-12-19'), { text: 'Sat, Dec 19 · 2 days late', late: true });
  assert.deepEqual(l('2026-12-20'), { text: 'Sun, Dec 20 · 1 day late', late: true });
  assert.deepEqual(l('2026-12-21'), { text: 'Today', late: false });
  assert.deepEqual(l('2026-12-22'), { text: 'Tomorrow', late: false });
  assert.deepEqual(l('2026-12-23'), { text: 'Wed, Dec 23 · in 2 days', late: false });
  assert.deepEqual(l('2026-12-28'), { text: 'Mon, Dec 28 · in 7 days', late: false });
});
test('formatHeaderDate', () => assert.equal(formatHeaderDate(T, L), 'Monday, December 21'));
test('anchorText has one line per tile, 1 to 5', () => {
  assert.deepEqual([1, 2, 3, 4, 5].map(anchorText), ['Fine if it never happens.', 'Nice to have. Skipping it costs little.',
    'Worth doing, but a delay barely matters.', 'Moves a real goal forward or keeps a commitment.', 'Real cost to you or someone else if it slips.']);
});

const mk = (id, importance, completedAt = null) => ({ id, importance, completedAt });
const eleven = [0, 1, 2, 3, 4, 5].map(i => mk('t' + i, 4)).concat([0, 1, 2, 3, 4].map(i => mk('b' + i, 2)));
const nudge = (items, importance, editingId = null, settings = DEFAULT_SETTINGS) => nudgeText(items, { editingId, importance, settings });
test('nudgeText appears only when more than half of 4+ others are in the top row', () => {
  assert.equal(nudge(eleven, 4), '6 of 11 active to-dos are already in the top row. Does this one belong there too?');
  assert.equal(nudge(eleven, 3), null);
  assert.equal(nudge([mk('a', 4), mk('b', 4), mk('c', 4)], 4), null);
  assert.equal(nudge([mk('a', 4), mk('b', 4), mk('c', 2), mk('d', 2)], 4), null);
  assert.equal(nudge([mk('a', 4), mk('b', 4), mk('c', 4), mk('d', 2)], 4), '3 of 4 active to-dos are already in the top row. Does this one belong there too?');
});
test('nudgeText skips the item being edited and done items, and follows the threshold', () => {
  const items = [mk('me', 5), mk('a', 4), mk('b', 4), mk('c', 2), mk('d', 2), mk('x', 5, '2026-12-20T00:00:00.000Z')];
  assert.equal(nudge(items, 5, 'me'), null);
  assert.equal(nudge(eleven, 5, null, { ...DEFAULT_SETTINGS, importantMin: 5 }), null);
});
test('axisLabels', () => {
  assert.deepEqual(axisLabels(DEFAULT_SETTINGS), { soon: 'today + 1d', later: '2+ days', top: '4–5', bottom: '1–3' });
  assert.deepEqual(axisLabels({ nowWindowDays: 0, importantMin: 2 }), { soon: 'today', later: '1+ days', top: '2–5', bottom: '1' });
  assert.deepEqual(axisLabels({ nowWindowDays: 3, importantMin: 5 }), { soon: 'today + 3d', later: '4+ days', top: '5', bottom: '1–4' });
});
test('settingsCopy', () => {
  assert.deepEqual(settingsCopy(DEFAULT_SETTINGS), { windowValue: 'Today + 1 day', windowHelp: 'Due in 2 or more days goes to Due later.', thresholdValue: '4 and up is important', thresholdHelp: 'Top row: 4–5 · Bottom row: 1–3',
    retentionValue: '7 days', retentionHelp: 'Done items delete themselves 7 days after you check them off.' });
  assert.deepEqual(settingsCopy({ nowWindowDays: 0, importantMin: 5, doneRetentionDays: 1 }), { windowValue: 'Today only', windowHelp: 'Due in 1 or more days goes to Due later.', thresholdValue: '5 and up is important', thresholdHelp: 'Top row: 5 · Bottom row: 1–4',
    retentionValue: '1 day', retentionHelp: 'Done items delete themselves 1 day after you check them off.' });
  assert.equal(settingsCopy({ ...DEFAULT_SETTINGS, nowWindowDays: 3 }).windowValue, 'Today + 3 days');
});
test('done retention defaults to 7 days and is limited to 1–30', () => {
  assert.equal(DEFAULT_SETTINGS.doneRetentionDays, 7);
  assert.deepEqual(SETTINGS_LIMITS.doneRetentionDays, [1, 30]);
  assert.deepEqual(RETENTION_STEPS, [1, 2, 3, 5, 7, 10, 14, 21, 30]);
});
test('stepRetention moves along the steps and stops at the ends', () => {
  assert.equal(stepRetention(7, 1), 10);
  assert.equal(stepRetention(7, -1), 5);
  assert.equal(stepRetention(30, 1), 30);
  assert.equal(stepRetention(1, -1), 1);
});
test('stepRetention from a value between steps (say, from a backup) goes to the nearest step that way', () => {
  assert.equal(stepRetention(12, 1), 14);
  assert.equal(stepRetention(12, -1), 10);
  assert.equal(stepRetention(4, 1), 5);
  assert.equal(stepRetention(4, -1), 3);
});
test('shortenRetentionPrompt', () => {
  assert.equal(shortenRetentionPrompt(1, 5), 'Delete 1 done item now? It was checked off more than 5 days ago.');
  assert.equal(shortenRetentionPrompt(4, 1), 'Delete 4 done items now? They were checked off more than 1 day ago.');
});
test('importPrompt', () => {
  assert.equal(importPrompt(13, 2), 'Replace all 13 current items with 2 items from the backup?');
  assert.equal(importPrompt(1, 1), 'Replace all 1 current item with 1 item from the backup?');
});

const it = (id, importance, dueDate, createdAt, completedAt = null) => ({ id, importance, dueDate, createdAt, completedAt });
const A = it('a', 7, '2026-12-23', '2026-12-01T00:00:00.000Z'), B = it('b', 9, '2026-12-30', '2026-12-02T00:00:00.000Z'),
      C = it('c', 7, '2026-12-22', '2026-12-03T00:00:00.000Z'), D = it('d', 7, '2026-12-22', '2026-12-04T00:00:00.000Z'),
      E = it('e', 9, '2026-12-22', '2026-12-05T00:00:00.000Z');
test('sortForBox: importance desc, due asc, created asc; input untouched', () => {
  const input = [A, B, C, D, E];
  assert.deepEqual(sortForBox(input).map(i => i.id), ['e', 'b', 'c', 'd', 'a']);
  assert.deepEqual(input.map(i => i.id), ['a', 'b', 'c', 'd', 'e']);
});
// The List's order is the order of the items array, so moving is the only
// way it changes. A move must never add, drop or alter an item.
const ids = items => items.map(i => i.id);
const X = it('x', 5, '2026-12-22', '2026-12-06T00:00:00.000Z', '2026-12-20T10:00:00.000Z'); // done, between active items
test('moveBefore moves an item up, down and to the end', () => {
  const input = [A, B, C, D, E];
  assert.deepEqual(ids(moveBefore(input, 'd', 'b')), ['a', 'd', 'b', 'c', 'e']);
  assert.deepEqual(ids(moveBefore(input, 'a', 'd')), ['b', 'c', 'a', 'd', 'e']);
  assert.deepEqual(ids(moveBefore(input, 'b', null)), ['a', 'c', 'd', 'e', 'b']);
  assert.deepEqual(ids(moveBefore(input, 'e', 'a')), ['e', 'a', 'b', 'c', 'd']);
  assert.deepEqual(ids(input), ['a', 'b', 'c', 'd', 'e'], 'input untouched');
});
test('moveBefore leaves done items where they are', () => {
  assert.deepEqual(ids(moveBefore([A, X, B, C], 'c', 'b')), ['a', 'x', 'c', 'b']);
  assert.deepEqual(ids(moveBefore([A, X, B, C], 'a', null)), ['x', 'b', 'c', 'a']);
});
test('moveBefore returns an unchanged copy for an unknown id, an unknown target or the same id', () => {
  const input = [A, B, C];
  for (const [id, before] of [['nope', 'b'], ['a', 'nope'], ['b', 'b'], [undefined, 'a']]) {
    const out = moveBefore(input, id, before);
    assert.notEqual(out, input, 'a copy');
    assert.deepEqual(ids(out), ['a', 'b', 'c'], `${id} before ${before}`);
  }
});
test('moveBefore always returns the same items, just reordered', () => {
  const input = [A, X, B, C, D, E];
  for (const from of ids(input)) for (const to of [...ids(input), null]) {
    const out = moveBefore(input, from, to);
    assert.equal(out.length, input.length);
    assert.deepEqual([...out].sort((p, q) => p.id.localeCompare(q.id)), [...input].sort((p, q) => p.id.localeCompare(q.id)), `${from} before ${to}`);
    for (const i of out) assert.ok(input.includes(i), 'same objects, unaltered');
  }
});

test('cardSubtitle names the row and column of each card', () => {
  const s = DEFAULT_SETTINGS;
  assert.equal(cardSubtitle(1, s), 'Important 4–5 · Due today + 1d');
  assert.equal(cardSubtitle(2, s), 'Important 4–5 · Due in 2+ days');
  assert.equal(cardSubtitle(3, s), 'Less important 1–3 · Due today + 1d');
  assert.equal(cardSubtitle(4, s), 'Less important 1–3 · Due in 2+ days');
});
test('cardSubtitle follows both settings', () => {
  const s = { ...DEFAULT_SETTINGS, nowWindowDays: 0, importantMin: 5 };
  assert.equal(cardSubtitle(1, s), 'Important 5 · Due today');
  assert.equal(cardSubtitle(2, s), 'Important 5 · Due in 1+ days');
  assert.equal(cardSubtitle(3, s), 'Less important 1–4 · Due today');
  assert.equal(cardSubtitle(4, { ...DEFAULT_SETTINGS, nowWindowDays: 3, importantMin: 2 }), 'Less important 1 · Due in 4+ days');
});
test('sortDone: most recently completed first', () => {
  const x = mk('x', 1, '2026-12-19T10:00:00.000Z'), y = mk('y', 1, '2026-12-20T10:00:00.000Z'), z = mk('z', 1, '2026-12-18T10:00:00.000Z');
  assert.deepEqual(sortDone([x, y, z]).map(i => i.id), ['y', 'x', 'z']);
});
test('purgeExpiredDone removes at exactly 7 days and keeps 1 s newer', () => {
  const now = new Date(2026, 11, 21, 12, 0, 0), iso = ms => new Date(ms).toISOString();
  const items = [mk('active', 5), mk('exact', 5, iso(now.getTime() - 7 * DAY_MS)), mk('newer', 5, iso(now.getTime() - 7 * DAY_MS + 1000))];
  assert.deepEqual(purgeExpiredDone(items, now).map(i => i.id), ['active', 'newer']);
});
test('purgeExpiredDone uses the retention it is given', () => {
  const now = new Date(2026, 11, 21, 12, 0, 0), iso = ms => new Date(ms).toISOString();
  const items = [mk('active', 5), mk('d2', 5, iso(now.getTime() - 2 * DAY_MS)), mk('d20', 5, iso(now.getTime() - 20 * DAY_MS)),
    mk('d30', 5, iso(now.getTime() - 30 * DAY_MS)), mk('d29', 5, iso(now.getTime() - 30 * DAY_MS + 1000))];
  assert.deepEqual(purgeExpiredDone(items, now, 30).map(i => i.id), ['active', 'd2', 'd20', 'd29']);
  assert.deepEqual(purgeExpiredDone(items, now, 1).map(i => i.id), ['active']);
  assert.deepEqual(purgeExpiredDone(items, now, 7).map(i => i.id), ['active', 'd2']);
});
test('daysUntilDelete and doneLabel', () => {
  const now = new Date(2026, 11, 21, 12, 0);
  assert.equal(doneLabel(new Date(2026, 11, 20, 12, 0).toISOString(), now, 7, L), 'Done Dec 20 · deletes in 6 days');
  assert.equal(daysUntilDelete(now.toISOString(), now, 7), 7);
  assert.equal(daysUntilDelete(new Date(now.getTime() - 6.5 * DAY_MS).toISOString(), now, 7), 1);
  assert.equal(doneLabel(new Date(now.getTime() - 7 * DAY_MS + 1000).toISOString(), now, 7, L), 'Done Dec 14 · deletes in 1 day');
});
test('daysUntilDelete and doneLabel follow the retention setting', () => {
  const now = new Date(2026, 11, 21, 12, 0);
  assert.equal(daysUntilDelete(now.toISOString(), now, 30), 30);
  assert.equal(doneLabel(new Date(2026, 11, 20, 12, 0).toISOString(), now, 30, L), 'Done Dec 20 · deletes in 29 days');
  assert.equal(doneLabel(now.toISOString(), now, 1, L), 'Done Dec 21 · deletes in 1 day');
});
test('msUntilNextLocalMidnight, including 25- and 23-hour days', () => {
  assert.equal(msUntilNextLocalMidnight(new Date(2026, 11, 21, 23, 59, 0)), 60_000);
  assert.equal(msUntilNextLocalMidnight(new Date(2026, 10, 1, 0, 30)), 24.5 * 3_600_000);
  assert.equal(msUntilNextLocalMidnight(new Date(2027, 2, 14, 0, 30)), 22.5 * 3_600_000);
});

test('the ?today= override is honored only on a local dev server', () => {
  assert.equal(devOverrideAllowed('localhost'), true);
  assert.equal(devOverrideAllowed('127.0.0.1'), true);
  assert.equal(devOverrideAllowed('ronarbel.github.io'), false);
  assert.equal(devOverrideAllowed(''), false);
});

// Review fix: the sheet must never save fields the loader would reject.
test('validateItemFields accepts what the loader accepts and nothing else', () => {
  const ok = { name: 'Renew passport', dueDate: '2026-12-23', importance: 4 };
  assert.equal(validateItemFields(ok), null);
  assert.equal(validateItemFields({ ...ok, name: 'a'.repeat(98) + '\u{1F600}' }), null); // exactly 100 code units
  for (const bad of [{ name: '   ' }, { name: 'x'.repeat(101) }, { name: '\u{1F600}'.repeat(51) }, { dueDate: '0026-12-21' }, { dueDate: '' }, { importance: 6 }, { importance: 0 }, { importance: 3.5 }])
    assert.notEqual(validateItemFields({ ...ok, ...bad }), null, JSON.stringify(bad));
});
test('clampName keeps a name within 100 code units without splitting an emoji', () => {
  assert.equal(clampName('short'), 'short');
  assert.equal(clampName('x'.repeat(120)).length, 100);
  assert.equal(clampName('a'.repeat(99) + '\u{1F600}'), 'a'.repeat(99));
  assert.equal(clampName('a'.repeat(98) + '\u{1F600}'), 'a'.repeat(98) + '\u{1F600}');
});
