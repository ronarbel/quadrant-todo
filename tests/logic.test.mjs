import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SETTINGS, toLocalDateString, parseLocalDate, addDays, daysUntil, isValidDateString, quadrantOf, createClock } from '../src/logic.js';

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
test('quadrantOf: SPEC §7.2 table', () => {
  assert.equal(q('2026-12-21', 8), 1);
  assert.equal(q('2026-12-22', 6), 1);
  assert.equal(q('2026-12-23', 6), 2);
  assert.equal(q('2026-12-23', 5), 4);
  assert.equal(q('2026-12-19', 3), 3);
  assert.equal(q('2026-12-30', 9), 2);
});
test('quadrantOf: nowWindowDays 0 and 3', () => {
  assert.equal(q('2026-12-21', 7, { nowWindowDays: 0 }), 1);
  assert.equal(q('2026-12-22', 7, { nowWindowDays: 0 }), 2);
  assert.equal(q('2026-12-20', 2, { nowWindowDays: 0 }), 3);
  assert.equal(q('2026-12-24', 7, { nowWindowDays: 3 }), 1);
  assert.equal(q('2026-12-25', 7, { nowWindowDays: 3 }), 2);
  assert.equal(q('2026-12-25', 1, { nowWindowDays: 3 }), 4);
});
test('quadrantOf: importantMin 2, 8 and 10', () => {
  assert.equal(q('2026-12-21', 2, { importantMin: 2 }), 1);
  assert.equal(q('2026-12-21', 1, { importantMin: 2 }), 3);
  assert.equal(q('2026-12-30', 7, { importantMin: 8 }), 4);
  assert.equal(q('2026-12-30', 8, { importantMin: 8 }), 2);
  assert.equal(q('2026-12-21', 9, { importantMin: 10 }), 3);
  assert.equal(q('2026-12-21', 10, { importantMin: 10 }), 1);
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
