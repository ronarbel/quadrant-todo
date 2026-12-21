# Quadrant MVP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the Quadrant four-quadrant to-do PWA described in SPEC.md and publish it at `https://ronarbel.github.io/quadrant-todo/`.

**Architecture:** A static site with no build step.
- `src/logic.js` is pure and DOM-free. It holds every rule for dates, quadrants, labels, copy, sorting and purging, and is tested with `node --test`.
- `src/store.js` handles persistence. Storage is injected, so it can be tested in Node too.
- `src/ui.js` renders into static markup in `index.html`.
- `src/main.js` owns the state, the clock and the refresh triggers.
- `sw.js` precaches one versioned app shell and serves it cache-first.

**Tech Stack:** HTML, CSS, ES modules, a service worker and a web app manifest. Node 22 built-ins (`node:test`, `node:zlib`) for tests and icon generation. System Chrome, driven over the DevTools protocol, for browser checks.

**Spec:** `SPEC.md` plus `docs/superpowers/specs/2026-12-21-quadrant-build-notes-design.md`. Where the two differ, the build notes win. The visual reference is `design/mockup.html`: port its CSS and markup structure, but not its JS structure.

## Global Constraints

- Zero dependencies and no build step. `package.json` is exactly `{"type":"module","private":true,"scripts":{"test":"TZ=America/Los_Angeles node --test tests/"}}`.
- Target iOS 16.4+ Safari. Don't use `light-dark()`, `@starting-style` or CSS nesting. Dark mode is `@media (prefers-color-scheme: dark)` overriding custom properties. `color-mix()` is fine.
- Never call `new Date('YYYY-MM-DD')`. Use `parseLocalDate`.
- Use relative URLs everywhere (`./`, `src/main.js`). Never use a leading `/`.
- The storage key is `quadrant-todo`. The state shape follows SPEC §5.
- Insert item names with `textContent` only, never `innerHTML`.
- Form inputs use `font-size` ≥ 16px. Tap targets are ≥ 44×44pt. Check circles (19px) get an `::after` hit area of `inset: -13px`, and edit icons (26px) get `inset: -10px`.
- Quadrant accents and tints match the SPEC §8 table exactly. Overdue text uses Q1 red.
- The wording comes from the mockup (build notes §3). Exact strings are given in the tasks below.
- `CACHE_VERSION` in `sw.js` and `APP_VERSION` in `src/logic.js` both stay `'quadrant-v1'` for the whole initial build.
- Commits use the repo-local no-reply identity that's already configured. Never commit the work email or any employer reference. End commit messages with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Nothing is pushed until the approval step in Task 10.

## Review Focus

1. **Tapping + must bring up the iPhone keyboard.** iOS raises it only if focus happens synchronously inside the tap. So the name input gets `autofocus` and `showModal()` runs in the click handler, never in a timer. *Test: Task 5 check.*
2. **Names with HTML or long unbroken text** (for example `<img src=x onerror=alert(1)>`, or 100 `W`s with no spaces) must show literally and stay inside a 190pt box. *Test: Task 4 edge check.*
3. **A re-render while the Add/Edit sheet is open** (on resume or at midnight) must keep what was typed and refresh the "Lands in" preview. *Test: Task 5 check.*
4. **Double-tapping a check circle during its fade** completes the item once and throws nothing. *Test: Task 4 check.*
5. **Cancelling the iOS share sheet** shows no error, and the import file input is cleared after each pick, so choosing the same file again still triggers an import. *Test: Task 7 check.*

## Browser-check harness (throwaway, outside the repo)

Write `cdp.mjs` and a `checks/` folder in the session scratchpad. Don't commit them.

`node cdp.mjs --url <url> [--seed <state.json>] [--profile <dir>] [--size 390x844] [--dark] [--shot <out.png>] <check.js>`

- It launches `/Applications/Google Chrome.app/Contents/MacOS/Google Chrome --headless=new --remote-debugging-port=<free port> --user-data-dir=<dir>`. The directory is a fresh temp dir unless `--profile` is given. It connects with Node 22's global `WebSocket`.
- It emulates a mobile viewport at DPR 3 (`Emulation.setDeviceMetricsOverride`). With `--dark`, it also sets `Emulation.setEmulatedMedia` with the feature `prefers-color-scheme: dark`.
- With `--seed`, it first loads the URL's origin, sets `localStorage['quadrant-todo']` to the seed file's text, then navigates to the URL.
- It waits for `load` plus 300 ms. Then it evaluates the prelude below followed by the check file, as the body of an async function (`awaitPromise`, `returnByValue`). It prints the JSON result, saves the screenshot if asked, kills Chrome, and exits 1 if the check threw.

Prelude:

```js
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const sleep = ms => new Promise(r => setTimeout(r, ms));
const eq = (got, want, msg) => { if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(`${msg}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`); };
const names = sel => $$(`${sel} .nm`).map(e => e.textContent);
const setVal = (sel, v) => { const e = $(sel); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); };
const stored = () => JSON.parse(localStorage.getItem('quadrant-todo'));
```

While checking, serve the repo root with `python3 -m http.server 8000`, run as a background task. Every check URL includes `?today=2026-12-21` so the dates are fixed. A fresh profile on each run means no stale service worker or storage carries over.

**`seed.json`** (scratchpad). Use `schemaVersion: 1` and the default settings. Give the items ids `s1`…`s13` in this order. `createdAt` and `updatedAt` are `2026-12-18T20:00:00.000Z` plus *n* minutes for item *n*. `completedAt` is `null` unless it's given here.

| # | name | dueDate | imp | completedAt | Quadrant on 12-21 |
|---|---|---|---|---|---|
| 1 | Pay credit card bill | 2026-12-20 | 7 | | 1 |
| 2 | Send design doc for review | 2026-12-21 | 8 | | 1 |
| 3 | Renew passport | 2026-12-22 | 9 | | 1 |
| 4 | Renew car registration | 2026-12-23 | 7 | | 2 |
| 5 | Draft 2027 goals | 2026-12-31 | 8 | | 2 |
| 6 | Start a guitar practice routine | 2027-01-04 | 6 | | 2 |
| 7 | Return library books | 2026-12-21 | 3 | | 3 |
| 8 | Pick up dry cleaning | 2026-12-22 | 4 | | 3 |
| 9 | Buy running shoes | 2026-12-23 | 4 | | 4 |
| 10 | Order a new phone case | 2026-12-26 | 2 | | 4 |
| 11 | Clean up photo library | 2027-01-10 | 3 | | 4 |
| 12 | Submit expense report | 2026-12-19 | 6 | 2026-12-20T20:00:00.000Z | done |
| 13 | Cancel unused subscription | 2026-12-17 | 3 | 2026-12-16T20:00:00.000Z | done |

---

### Task 1: Scaffold, dates, clock and quadrant assignment (SPEC milestone 1, part 1)

**Files:**
- Create: `package.json` (exact text in Global Constraints), `.nojekyll` (empty), `src/logic.js`, `tests/logic.test.mjs`

**Interfaces:**
- Produces (`src/logic.js`):
  - `DAY_MS = 86_400_000`
  - `DEFAULT_SETTINGS = { nowWindowDays: 1, importantMin: 6 }`
  - `SETTINGS_LIMITS = { nowWindowDays: [0, 14], importantMin: [2, 10] }`
  - `DONE_RETENTION_DAYS = 7`
  - `APP_VERSION = 'quadrant-v1'`
  - `QUADRANT_NAMES = ['', 'Do now', 'Plan', 'Squeeze in', 'Someday']`
  - `toLocalDateString(d: Date): string`
  - `parseLocalDate(s: string): Date`
  - `addDays(s: string, n: number): string`
  - `daysUntil(dueDate: string, today: string): number`
  - `isValidDateString(s: unknown): boolean`
  - `quadrantOf(item: {dueDate, importance}, today: string, settings): 1|2|3|4`
  - `createClock(search: string, nowFn = () => new Date()): { today(): string, now(): Date, overridden: boolean }`

- [ ] **Step 1: Write the failing tests** in `tests/logic.test.mjs`

```js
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
```

- [ ] **Step 2: Run the tests and confirm they fail.** Run `npm test`. Expected: FAIL, because `src/logic.js` can't be found.

- [ ] **Step 3: Implement the Task 1 exports in `src/logic.js`.**
  - Use SPEC §7.1's reference code for `toLocalDateString`, `parseLocalDate` and `daysUntil`, and SPEC §7.2's for `quadrantOf`.
  - `addDays` uses `setDate(getDate() + n)` on a parsed local date.
  - `isValidDateString` requires `/^\d{4}-\d{2}-\d{2}$/` and that `toLocalDateString(parseLocalDate(s)) === s`.
  - `createClock` reads `today` from `new URLSearchParams(search)`. If the value is valid, it computes `offsetDays = daysUntil(override, toLocalDateString(nowFn()))` once.
    - `now()` returns `new Date(nowFn().getTime() + offsetDays * DAY_MS)`.
    - `today()` returns `addDays(toLocalDateString(nowFn()), offsetDays)`, so the override keeps advancing across a real midnight.

- [ ] **Step 4: Run the tests and confirm they pass.** Run `npm test`. Expected: all tests pass.

- [ ] **Step 5: Commit.** Run `git add package.json .nojekyll src/logic.js tests/logic.test.mjs` and commit with the message `Add date, clock and quadrant logic`.

### Task 2: Labels, guidance copy, sorting, purge and midnight (SPEC milestone 1, part 2)

**Files:**
- Modify: `src/logic.js`, `tests/logic.test.mjs`

**Interfaces:**
- Consumes: the Task 1 exports.
- Produces (`src/logic.js`). `locale` is optional everywhere; `undefined` means the device locale.
  - `compactDueLabel(dueDate, today, locale?): { text: string, late: boolean }`
  - `longDueLabel(dueDate, today, locale?): { text: string, late: boolean }`
  - `formatHeaderDate(today, locale?): string`
  - `anchorText(importance: number): string`
  - `nudgeText(items, { editingId: string|null, importance: number, settings }): string|null`
  - `axisLabels(settings): { soon, later, top, bottom }`
  - `settingsCopy(settings): { windowValue, windowHelp, thresholdValue, thresholdHelp }`
  - `importPrompt(currentCount: number, backupCount: number): string`
  - `sortForBox(items)`, `sortForList(items)` and `sortDone(items)`, each returning a new array without mutating the input.
  - `purgeExpiredDone(items, now = new Date()): Item[]`
  - `daysUntilDelete(completedAt: string, now: Date): number`
  - `doneLabel(completedAt: string, now: Date, locale?): string`
  - `msUntilNextLocalMidnight(now: Date): number`

- [ ] **Step 1: Write the failing tests** by appending to `tests/logic.test.mjs`. Add `DAY_MS` and all the new names to the import line.

```js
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
test('anchorText covers 1 to 10', () => {
  const a = 'Fine if it never happens.', b = 'Nice to have. Skipping it costs little.', c = 'Worth doing, but a delay barely matters.',
        d = 'Moves a real goal forward or keeps a commitment.', e = 'Real cost to you or someone else if it slips.', f = 'Drop other things for this.';
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(anchorText), [a, a, b, b, c, d, d, e, e, f]);
});

const mk = (id, importance, completedAt = null) => ({ id, importance, completedAt });
const eleven = [0, 1, 2, 3, 4, 5].map(i => mk('t' + i, 7)).concat([0, 1, 2, 3, 4].map(i => mk('b' + i, 3)));
const nudge = (items, importance, editingId = null, settings = DEFAULT_SETTINGS) => nudgeText(items, { editingId, importance, settings });
test('nudgeText appears only when more than half of 4+ others are in the top row', () => {
  assert.equal(nudge(eleven, 7), '6 of 11 active to-dos are already in the top row. Does this one belong there too?');
  assert.equal(nudge(eleven, 5), null);
  assert.equal(nudge([mk('a', 7), mk('b', 7), mk('c', 7)], 7), null);
  assert.equal(nudge([mk('a', 7), mk('b', 7), mk('c', 3), mk('d', 3)], 7), null);
  assert.equal(nudge([mk('a', 7), mk('b', 7), mk('c', 7), mk('d', 3)], 7), '3 of 4 active to-dos are already in the top row. Does this one belong there too?');
});
test('nudgeText skips the item being edited and done items, and follows the threshold', () => {
  const items = [mk('me', 9), mk('a', 7), mk('b', 7), mk('c', 3), mk('d', 3), mk('x', 9, '2026-12-20T00:00:00.000Z')];
  assert.equal(nudge(items, 9, 'me'), null);
  assert.equal(nudge(eleven, 9, null, { ...DEFAULT_SETTINGS, importantMin: 8 }), null);
});
test('axisLabels', () => {
  assert.deepEqual(axisLabels(DEFAULT_SETTINGS), { soon: 'today + 1d', later: '2+ days', top: '6–10', bottom: '1–5' });
  assert.deepEqual(axisLabels({ nowWindowDays: 0, importantMin: 2 }), { soon: 'today', later: '1+ days', top: '2–10', bottom: '1' });
  assert.deepEqual(axisLabels({ nowWindowDays: 3, importantMin: 10 }), { soon: 'today + 3d', later: '4+ days', top: '10', bottom: '1–9' });
});
test('settingsCopy', () => {
  assert.deepEqual(settingsCopy(DEFAULT_SETTINGS), { windowValue: 'Today + 1 day', windowHelp: 'Due in 2 or more days goes to Later.', thresholdValue: '6 and up is important', thresholdHelp: 'Top row: 6–10 · Bottom row: 1–5' });
  assert.deepEqual(settingsCopy({ nowWindowDays: 0, importantMin: 10 }), { windowValue: 'Today only', windowHelp: 'Due in 1 or more days goes to Later.', thresholdValue: '10 and up is important', thresholdHelp: 'Top row: 10 · Bottom row: 1–9' });
  assert.equal(settingsCopy({ nowWindowDays: 3, importantMin: 6 }).windowValue, 'Today + 3 days');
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
test('sortForList: due asc, importance desc, created asc', () => {
  assert.deepEqual(sortForList([A, B, C, D, E]).map(i => i.id), ['e', 'c', 'd', 'a', 'b']);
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
test('daysUntilDelete and doneLabel', () => {
  const now = new Date(2026, 11, 21, 12, 0);
  assert.equal(doneLabel(new Date(2026, 11, 20, 12, 0).toISOString(), now, L), 'Done Dec 20 · deletes in 6 days');
  assert.equal(daysUntilDelete(now.toISOString(), now), 7);
  assert.equal(daysUntilDelete(new Date(now.getTime() - 6.5 * DAY_MS).toISOString(), now), 1);
  assert.equal(doneLabel(new Date(now.getTime() - 7 * DAY_MS + 1000).toISOString(), now, L), 'Done Dec 14 · deletes in 1 day');
});
test('msUntilNextLocalMidnight, including 25- and 23-hour days', () => {
  assert.equal(msUntilNextLocalMidnight(new Date(2026, 11, 21, 23, 59, 0)), 60_000);
  assert.equal(msUntilNextLocalMidnight(new Date(2026, 10, 1, 0, 30)), 24.5 * 3_600_000);
  assert.equal(msUntilNextLocalMidnight(new Date(2027, 2, 14, 0, 30)), 22.5 * 3_600_000);
});
```

- [ ] **Step 2: Run the tests and confirm they fail.** Run `npm test`. Expected: the new tests FAIL with "does not provide an export named".

- [ ] **Step 3: Implement the Task 2 exports in `src/logic.js`.**
  - **Dates:** format them with `new Intl.DateTimeFormat(locale, opts)` on `parseLocalDate(...)`.
    - Compact labels: `{weekday:'short'}` for 2 ≤ d ≤ 6, and `{month:'short', day:'numeric'}` for d ≥ 7.
    - Long labels: `{weekday:'short', month:'short', day:'numeric'}`.
    - Header date: `{weekday:'long', month:'long', day:'numeric'}`.
  - **Ranges:** a range helper prints `a–b` with an en dash, or just `a` when `a === b`.
  - **Nudge:** `nudgeText` counts active items (`!completedAt`) whose `id !== editingId`. It returns text only when `importance >= importantMin && others >= 4 && top / others > 0.5`.
  - **Purge:** `purgeExpiredDone` follows SPEC §7.5.
  - **Delete countdown:** `daysUntilDelete` is `Math.max(1, Math.ceil((Date.parse(completedAt) + DONE_RETENTION_DAYS * DAY_MS - now) / DAY_MS))`.
  - **Done label:** `doneLabel` is `` `Done ${month short + day of completedAt} · deletes in ${n} day${n === 1 ? '' : 's'}` ``.
  - **Midnight:** `msUntilNextLocalMidnight` is `new Date(y, m, d + 1) - now`.

- [ ] **Step 4: Run the tests and confirm they pass.** Run `npm test`. Expected: all tests pass.

- [ ] **Step 5: Commit** `src/logic.js` and `tests/logic.test.mjs` with the message `Add labels, guidance copy, sorting and purge logic`.

### Task 3: Store (SPEC milestone 2)

**Files:**
- Create: `src/store.js`, `tests/store.test.mjs`

**Interfaces:**
- Consumes: `DEFAULT_SETTINGS`, `SETTINGS_LIMITS` and `isValidDateString` from `src/logic.js`.
- Produces (`src/store.js`). Nothing in it touches `window` at import time.
  - `STORAGE_KEY = 'quadrant-todo'`
  - `emptyState(): State`, which returns `{ schemaVersion: 1, settings: { nowWindowDays: 1, importantMin: 6 }, items: [] }` as a fresh object each time.
  - `parseState(json: string): { ok: true, state: State } | { ok: false, error: string }`
  - `loadState(storage, nowIso: string): { state: State, quarantinedKey: string|null }`
  - `saveState(state, storage): boolean`
  - `exportJson(state): string`
  - `backupFileName(today: string): string`

**Validation rules for `parseState`:**
- The JSON must be an object with `schemaVersion === 1` and an `items` array.
- `settings` may be missing, and so may either of its keys. Missing values take their defaults. A value that is present must be an integer within `SETTINGS_LIMITS`.
- Each item needs:
  - `id`: a non-empty string. Ids must be unique.
  - `name`: a string whose trimmed length is 1–100. The trimmed value is what gets stored.
  - `dueDate`: passes `isValidDateString`.
  - `importance`: an integer from 1 to 10.
  - `createdAt` and `updatedAt`: strings that `Date.parse` accepts.
  - `completedAt`: `null` or a string that `Date.parse` accepts.
- Unknown fields are dropped. Fields are kept in this order: `id, name, dueDate, importance, createdAt, updatedAt, completedAt`.

- [ ] **Step 1: Write the failing tests** in `tests/store.test.mjs`

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { STORAGE_KEY, emptyState, parseState, loadState, saveState, exportJson, backupFileName } from '../src/store.js';

class MemStorage { constructor(init = {}) { this.m = new Map(Object.entries(init)); } getItem(k) { return this.m.has(k) ? this.m.get(k) : null; } setItem(k, v) { this.m.set(k, String(v)); } }
const NOW = '2026-12-21T20:50:00.000Z';
const item = (o = {}) => ({ id: 'a', name: 'Renew passport', dueDate: '2026-12-23', importance: 8, createdAt: NOW, updatedAt: NOW, completedAt: null, ...o });
const blob = (o = {}) => JSON.stringify({ schemaVersion: 1, settings: { nowWindowDays: 1, importantMin: 6 }, items: [item()], ...o });

test('a missing key starts empty', () => {
  assert.deepEqual(loadState(new MemStorage(), NOW), { state: { schemaVersion: 1, settings: { nowWindowDays: 1, importantMin: 6 }, items: [] }, quarantinedKey: null });
});
test('settings missing importantMin load with the default of 6', () => {
  const s = new MemStorage({ [STORAGE_KEY]: blob({ settings: { nowWindowDays: 3 } }) });
  assert.deepEqual(loadState(s, NOW).state.settings, { nowWindowDays: 3, importantMin: 6 });
});
test('a missing settings object loads the defaults', () => {
  const s = new MemStorage({ [STORAGE_KEY]: JSON.stringify({ schemaVersion: 1, items: [] }) });
  assert.deepEqual(loadState(s, NOW).state.settings, { nowWindowDays: 1, importantMin: 6 });
});
test('corrupt JSON is copied aside and never overwritten', () => {
  const s = new MemStorage({ [STORAGE_KEY]: '{not json' });
  const { state, quarantinedKey } = loadState(s, NOW);
  assert.equal(quarantinedKey, 'quadrant-todo.corrupt-2026-12-21T20:50:00.000Z');
  assert.equal(s.getItem(quarantinedKey), '{not json');
  assert.equal(s.getItem(STORAGE_KEY), '{not json');
  assert.deepEqual(state, emptyState());
});
test('data that fails validation is quarantined too', () => {
  const s = new MemStorage({ [STORAGE_KEY]: blob({ items: [item({ importance: 11 })] }) });
  assert.notEqual(loadState(s, NOW).quarantinedKey, null);
});
test('parseState rejects invalid blobs', () => {
  const bad = ['null', '[]', blob({ schemaVersion: 2 }), blob({ items: 'nope' }),
    blob({ settings: { nowWindowDays: 15, importantMin: 6 } }), blob({ settings: { nowWindowDays: 1, importantMin: 1 } }),
    blob({ items: [item({ name: '   ' })] }), blob({ items: [item({ name: 'x'.repeat(101) })] }),
    blob({ items: [item({ dueDate: '2026-02-30' })] }), blob({ items: [item({ importance: 5.5 })] }),
    blob({ items: [item({ importance: 0 })] }), blob({ items: [item({ completedAt: 'yesterday' })] }),
    blob({ items: [item({ id: '' })] }), blob({ items: [item(), item()] })];
  for (const b of bad) assert.equal(parseState(b).ok, false, b);
  assert.equal(parseState(blob({ items: [item({ name: 'x'.repeat(100) })] })).ok, true);
});
test('parseState trims names and drops unknown fields', () => {
  const r = parseState(blob({ items: [item({ name: '  Renew passport  ', extra: 1 })] }));
  assert.equal(r.ok, true);
  assert.deepEqual(r.state.items[0], item());
});
test('saveState writes JSON and reports failure', () => {
  const s = new MemStorage();
  assert.equal(saveState(emptyState(), s), true);
  assert.deepEqual(JSON.parse(s.getItem(STORAGE_KEY)), emptyState());
  assert.equal(saveState(emptyState(), { setItem() { throw new Error('QuotaExceededError'); } }), false);
});
test('export round-trips through parseState', () => {
  const state = { schemaVersion: 1, settings: { nowWindowDays: 3, importantMin: 7 }, items: [item(), item({ id: 'b', completedAt: NOW })] };
  assert.deepEqual(parseState(exportJson(state)), { ok: true, state });
});
test('backupFileName', () => assert.equal(backupFileName('2026-12-21'), 'quadrant-backup-2026-12-21.json'));
```

- [ ] **Step 2: Run the tests and confirm they fail.** Run `npm test`. Expected: `store.test.mjs` FAILS because the module can't be found.
- [ ] **Step 3: Implement `src/store.js`** to the interface and the rules above.
  - `loadState` behaves like this:
    - Missing key: return `emptyState()`.
    - Valid data: return the parsed state.
    - Otherwise: `setItem(\`${STORAGE_KEY}.corrupt-${nowIso}\`, raw)`, leave the original key alone, and return `emptyState()` with that key.
  - `saveState` wraps `setItem` in try/catch.
  - `exportJson` is `JSON.stringify(state, null, 2)`.
- [ ] **Step 4: Run the tests and confirm they pass.** Run `npm test`. Expected: all tests pass.
- [ ] **Step 5: Commit** `src/store.js` and `tests/store.test.mjs` with the message `Add store with validation, quarantine and export`.

### Task 4: App shell and Quadrant view (SPEC milestone 3, part 1)

**Files:**
- Create: `index.html`, `styles.css`, `src/main.js`, `src/ui.js`
- Scratchpad (not committed): `cdp.mjs`, `seed.json`, `seed-edge.json`, `checks/quadrant.js`, `checks/quadrant-edge.js`, `checks/quadrant-next-day.js`

**Interfaces:**
- Consumes: the `logic.js` and `store.js` exports.
- `src/main.js` builds `app` and calls `initUI(app)`:
  ```
  app = { getState(): State, today(): string, now(): Date, version: APP_VERSION,
          actions: { addItem({name, dueDate, importance}), updateItem(id, {name, dueDate, importance}),
                     completeItem(id), restoreItem(id), deleteItem(id),
                     setSetting(key: 'nowWindowDays'|'importantMin', value: number), replaceState(state) } }
  ```
  - Each action mutates the state, sets `updatedAt` (and `completedAt` where it applies) from `clock.now().toISOString()`, calls `persist()` and then `ui.render()`.
  - New ids come from `crypto.randomUUID()`.
  - `completeItem` does nothing if the item is missing or already done. `setSetting` clamps to `SETTINGS_LIMITS`.
  - `persist()` calls `saveState`. If that returns false, it shows `ui.notice("Couldn't save your change. Try again, and export a backup soon.")`.
- `src/ui.js` exports `initUI(app): { render(): void, notice(message: string): Promise<void> }`. In this task, `notice` may fall back to `alert`. Task 5 replaces it with the confirm card.
- Refresh (`main.js`): `refresh()` purges with `clock.now()` and saves if anything was removed. It then calls `ui.render()` and re-arms a single `setTimeout(refresh, msUntilNextLocalMidnight(new Date()) + 1000)`, clearing the previous timer first. It runs on boot, on `visibilitychange` when the page is `visible`, and on `pageshow`.
- Boot (`main.js`):
  - `clock = createClock(location.search)`.
  - Load with `loadState(localStorage, new Date().toISOString())`.
  - Call `navigator.storage?.persist?.()`.
  - If `quarantinedKey` is set, `notice("Your saved to-dos couldn't be read, so Quadrant started fresh. The unreadable copy is kept on this phone.")`.

**Markup and copy.** Keep the mockup's ids and classes, which the checks rely on. Header: `h1` "Quadrant", `#today` (`formatHeaderDate`), `#gear` (the mockup's slider icon, `aria-label="Settings"`), then `#add`. Grid `#vq`:
- `#cl1`: `<b>Due soon</b> · {soon}`
- `#cl2`: `<b>Later</b> · {later}`
- `#rl1`: `<b>Important</b> · {top}`
- `#rl2`: `<b>Less important</b> · {bottom}`
- `#b1`…`#b4`, each with `.n`, the name from `QUADRANT_NAMES`, `.ct` (the count) and `.ls`.

Box rows, sorted with `sortForBox`: `.it[data-id]` > `button.ck[data-act=done]` (tick svg, `aria-label="Mark {name} done"`) + `.tx` > `.nm[data-act=edit]` + `.mt` > `span` (the compact label, with class `late` when it's late) + `span.imp` + `button.ed[data-act=edit]` (pen svg). An empty box shows `<p class="em">Nothing here</p>`. The tab bar `#tq`/`#tl` and an empty `#vl` are present, and the tabs switch views. Dialog markup for later tasks can wait.
- Name cells get `overflow-wrap: anywhere` so unbroken text wraps inside the box.
- Tapping a check circle adds `.out` to the row and `.on` to the circle. After 240 ms (0 ms under `prefers-reduced-motion`), it calls `actions.completeItem(id)`. Clicks on a row that already has `.out` are ignored.

- [ ] **Step 1: Write the harness and fixtures** described under "Browser-check harness". `seed-edge.json` holds two active items: `<img src=x onerror=alert(1)>` (due 2026-12-21, imp 8) and 100 `W` characters (due 2026-12-21, imp 8).

- [ ] **Step 2: Write the checks**

`checks/quadrant.js` (run with `--seed seed.json`, URL `http://localhost:8000/?today=2026-12-21`):
```js
eq($('#today').textContent, 'Monday, December 21', 'header date');
eq(['#b1', '#b2', '#b3', '#b4'].map(b => $(b + ' .ct').textContent), ['3', '3', '2', '3'], 'counts');
eq(names('#b1'), ['Renew passport', 'Send design doc for review', 'Pay credit card bill'], 'Q1 order');
const late = $$('#b1 .it').find(r => r.textContent.includes('Pay credit')).querySelector('.mt span');
eq([late.textContent, late.classList.contains('late')], ['1d late', true], 'late label');
eq([$('#cl1').textContent, $('#cl2').textContent, $('#rl1').textContent, $('#rl2').textContent],
   ['Due soon · today + 1d', 'Later · 2+ days', 'Important · 6–10', 'Less important · 1–5'], 'axis labels');
window.__errs = []; addEventListener('error', e => __errs.push(e.message));
const ck = $('#b1 .it .ck'); ck.click(); ck.click(); await sleep(400);
eq(stored().items.filter(i => i.name === 'Renew passport' && i.completedAt).length, 1, 'completed once');
eq([$('#b1 .ct').textContent, __errs.length], ['2', 0], 'after double tap');
```
`checks/quadrant-next-day.js` (run with `--seed seed.json`, URL `?today=2026-12-22`):
```js
if (!names('#b1').includes('Renew car registration')) throw new Error('car registration should be in Do now');
if (!names('#b3').includes('Buy running shoes')) throw new Error('running shoes should be in Squeeze in');
```
`checks/quadrant-edge.js` (run with `--seed seed-edge.json`):
```js
eq($$('#vq img').length, 0, 'no injected img');
if (!names('#b1').includes('<img src=x onerror=alert(1)>')) throw new Error('HTML name not shown literally');
for (const b of $$('.bx')) if (b.scrollWidth > b.clientWidth) throw new Error(`${b.id} overflows`);
```

- [ ] **Step 3: Run the checks and confirm they fail.** Start the server, then run each check. Expected: all three FAIL, because there's no `index.html` yet.
- [ ] **Step 4: Implement** `index.html` (head from SPEC §9 minus the manifest and icon links, which Task 8 adds; `<link rel="stylesheet" href="styles.css">`; `<script type="module" src="src/main.js"></script>`), `styles.css` (the mockup's app CSS without the phone frame, `.mock`, `.notes`, `.sbar` or `.hind`; tokens per Global Constraints; safe-area padding on the header, the tab bar, and the left and right edges), `src/main.js` and `src/ui.js`.
- [ ] **Step 5: Run the checks and confirm they pass.** Run all three checks. Expected: each exits 0. Take `--shot` screenshots in light and `--dark` at 390x844, plus one of `design/mockup.html` at the same size. Look at them and fix any visible layout differences.
- [ ] **Step 6: Commit** `index.html`, `styles.css` and `src/` with the message `Add app shell and quadrant view`.

### Task 5: Add/Edit sheet and confirm card (SPEC milestone 3, part 2)

**Files:**
- Modify: `index.html`, `styles.css`, `src/ui.js`
- Scratchpad: `checks/sheet.js`

**Interfaces:**
- Consumes: `app.actions.addItem`, `updateItem`, `completeItem` and `deleteItem`, plus `anchorText`, `nudgeText`, `quadrantOf`, `longDueLabel` and `axisLabels`.
- Produces (`src/ui.js`, internal):
  - `confirmCard(message, { okLabel = 'OK', danger = false, cancel = true }): Promise<boolean>`, which uses `<dialog id="cf">` with `#cfT`, `#cfno` and `#cfyes`.
  - `notice(message)`, which is `confirmCard(message, { cancel: false })`.

**The sheet** is a `<dialog id="sheet" class="sh">` holding a `<form>`, styled as the mockup's bottom sheet (92% height, slide up, `::backdrop` at `rgba(0,0,0,.38)`). The mockup's ids are `#shT`, `#scan`, `#ssave`, `#fn`, `#fd`, `#frel`, `#ifld`, `#iv`, `#fi`, `#anc`, `#gdet`, `.thr`, `.thl`, `#nudge`, `#pill` and `#eact`/`#bdone`/`#bdel`.
- **Copy:**
  - Titles: "New to-do" and "Edit to-do".
  - Buttons: "Cancel", "Save", "Mark done" and "Delete".
  - Name placeholder: "What needs doing?". Slider end labels: "1 · trivial" and "10 · critical".
  - The callout, the `<details>` "How to rate importance" and its three paragraphs come from SPEC §6.3. `.thr` is `axisLabels().top` and `.thl` is `axisLabels().bottom`.
  - The pill reads "Lands in" + `<i class="n">{q}</i><span>{name}</span>`.
- **Opening:** `#add` and every `[data-act=edit]` open the sheet. For Add: set `autofocus` on `#fn` (remove it for Edit), then call `showModal()` synchronously in the click handler. The defaults are an empty name, `today()` and 5. `#gdet` starts closed and `#eact` is hidden for Add.
- **While editing:** `updateSheet()` reads the inputs and refreshes `#iv`, `#anc`, `#frel` (the long label), the quadrant tint on `#ifld`, `#pill` (`quadrantOf` with `due || today`), `#nudge` and `#ssave.disabled` (true unless `name.trim()` and the due date are both set). `render()` calls `updateSheet()` when the sheet is open and never resets the inputs.
- **Closing:** Save calls `addItem` or `updateItem` and closes. Cancel, Escape and tapping the backdrop close without saving.
- **Mark done and Delete:** Mark done calls `completeItem` and closes. Delete calls `confirmCard('Delete this to-do?', { okLabel: 'Delete', danger: true })` and then `deleteItem` and closes.

- [ ] **Step 1: Write `checks/sheet.js`** (run with `--seed seed.json`, URL `?today=2026-12-21`)

```js
$('#add').click();
eq([document.activeElement.id, $('#sheet').open, $('#shT').textContent], ['fn', true, 'New to-do'], 'add opens focused');
eq([$('#fd').value, $('#fi').value, $('#ssave').disabled], ['2026-12-21', '5', true], 'defaults');
setVal('#fn', '   '); eq($('#ssave').disabled, true, 'blank name');
setVal('#fn', 'Book dentist'); eq($('#ssave').disabled, false, 'name set');
setVal('#fd', ''); eq($('#ssave').disabled, true, 'cleared date'); setVal('#fd', '2026-12-21');
setVal('#fi', '7');
eq([$('#iv').textContent, $('#anc').textContent, $('#pill').textContent], ['7', 'Moves a real goal forward or keeps a commitment.', '1Do now'], 'slider 7');
eq([$('#nudge').hidden, $('#nudge').textContent], [false, '6 of 11 active to-dos are already in the top row. Does this one belong there too?'], 'nudge');
eq([$('.thr').textContent, $('.thl').textContent], ['6–10', '1–5'], 'guide ranges');
setVal('#fi', '5'); eq([$('#nudge').hidden, $('#pill').textContent], [true, '3Squeeze in'], 'slider 5');
document.dispatchEvent(new Event('visibilitychange'));
eq([$('#sheet').open, $('#fn').value], [true, 'Book dentist'], 'draft survives re-render');
setVal('#fd', '2026-12-23'); setVal('#fi', '7'); eq($('#pill').textContent, '2Plan', 'preview Plan');
$('#ssave').click(); await sleep(50);
eq([$('#sheet').open, $('#b2 .ct').textContent, names('#b2').includes('Book dentist')], [false, '4', true], 'saved into Plan');
$$('#b1 .nm').find(e => e.textContent === 'Renew passport').click();
eq([$('#shT').textContent, $('#fn').value, $('#fi').value, $('#eact').hidden], ['Edit to-do', 'Renew passport', '9', false], 'edit prefill');
setVal('#fi', '5'); $('#ssave').click(); await sleep(50);
if (!names('#b3').includes('Renew passport')) throw new Error('edit should move to Squeeze in');
$$('#b3 .nm').find(e => e.textContent === 'Renew passport').click(); $('#bdel').click(); await sleep(50);
eq([$('#cf').open, $('#cfT').textContent], [true, 'Delete this to-do?'], 'confirm card');
$('#cfyes').click(); await sleep(50);
eq([$('#sheet').open, stored().items.some(i => i.name === 'Renew passport')], [false, false], 'deleted');
$$('#b1 .nm').find(e => e.textContent === 'Pay credit card bill').click(); $('#bdone').click(); await sleep(50);
eq(stored().items.find(i => i.name === 'Pay credit card bill').completedAt !== null, true, 'mark done');
```

- [ ] **Step 2: Run the check and confirm it fails.** Run `node cdp.mjs ... checks/sheet.js`. Expected: FAIL at "add opens focused".
- [ ] **Step 3: Implement** the sheet, the confirm card and `notice` in `index.html`, `styles.css` and `src/ui.js`.
- [ ] **Step 4: Run the checks and confirm they pass.** Run `checks/sheet.js` and the three Task 4 checks again. Expected: all exit 0. Screenshot the open sheet in light and dark mode and compare it with the mockup's sheet.
- [ ] **Step 5: Commit** the changed files with the message `Add add/edit sheet with importance guidance and confirm card`.

### Task 6: List view and Done section (SPEC milestone 4)

**Files:**
- Modify: `index.html`, `styles.css`, `src/ui.js`
- Scratchpad: `checks/list.js`, `checks/purge.js`, `checks/empty.js`

**Interfaces:**
- Consumes: `restoreItem`, `deleteItem`, `completeItem`, `sortForList`, `sortDone`, `longDueLabel`, `doneLabel` and `confirmCard`.

**Markup and copy (from the mockup):**
- `#vl` holds `.gh` "Active" `<small id="acn">`, then `#al`, then `button#dtog.gh` "Done" `<small id="dcn">` with a chevron, then `#dl`, then `<p class="empty">Done items delete themselves 7 days after you check them off.</p>`.
- An active row is `.lr.q{n}[data-id]` > `.ck[data-act=done]`, then `.lt` > (`.nm[data-act=edit]` + `.sub` with `i.dot` and the long label, which gets class `late` when it's late), then `.imp`, then `.ed[data-act=edit]`.
- A done row is `.lr.dn[data-id]` > `.lt` (`.nm` + `.sub` from `doneLabel`), then `button.tbtn[data-act=restore]` "Restore", then `button.tbtn.red[data-act=del]` "Delete". Delete confirms with "Delete this to-do?".
- **Done starts collapsed** (`aria-expanded="false"`, `#dl` hidden) when the app loads, and the header tap toggles it.
- Empty states: active "No to-dos yet. Tap + to add one." and done "Nothing done yet."

- [ ] **Step 1: Write the checks**

`checks/list.js` (run with `--seed seed.json`, URL `?today=2026-12-21`):
```js
$('#tl').click();
eq([$('#vl').hidden, $('#vq').hidden, $('#acn').textContent, $('#dcn').textContent], [false, true, '11', '2'], 'list tab');
eq(names('#al').slice(0, 3), ['Pay credit card bill', 'Send design doc for review', 'Return library books'], 'active order');
const first = $('#al .lr');
eq([first.classList.contains('q1'), first.querySelector('.sub').textContent, !!first.querySelector('.late')], [true, 'Sun, Dec 20 · 1 day late', true], 'first row');
eq([$('#dtog').getAttribute('aria-expanded'), $('#dl').hidden], ['false', true], 'done collapsed');
$('#dtog').click();
eq(names('#dl'), ['Submit expense report', 'Cancel unused subscription'], 'done order');
if (!/^Done Dec 20 · deletes in \d+ days?$/.test($('#dl .sub').textContent)) throw new Error('done sub-line');
$('#dl [data-act=restore]').click(); await sleep(50);
eq([$('#acn').textContent, names('#b1').includes('Submit expense report')], ['12', true], 'restored into Do now');
$('#dl [data-act=del]').click(); await sleep(50); $('#cfyes').click(); await sleep(50);
eq($('#dcn').textContent, '0', 'done deleted');
$('#al .ck').click(); await sleep(400);
eq([$('#dcn').textContent, $('#acn').textContent], ['1', '11'], 'checked off from list');
```
`checks/purge.js` (run with `--seed seed-purge.json`). That file is `seed.json` plus `{ id: 's14', name: 'Old done', dueDate: '2026-12-10', importance: 5, createdAt: '2026-12-01T20:00:00.000Z', updatedAt: '2026-12-13T20:00:00.000Z', completedAt: '2026-12-13T20:00:00.000Z' }`, which was done more than 7 days before 12-21 at any time of day.
```js
eq(stored().items.some(i => i.id === 's14'), false, 'expired item purged and saved on boot');
```
`checks/empty.js` (no seed):
```js
eq($$('.em').map(e => e.textContent), ['Nothing here', 'Nothing here', 'Nothing here', 'Nothing here'], 'empty boxes');
$('#tl').click(); eq($('#al').textContent.trim(), 'No to-dos yet. Tap + to add one.', 'empty list');
```

- [ ] **Step 2: Run the checks and confirm they fail.** Expected: `list.js` and `empty.js` FAIL. `purge.js` may already pass, because Task 4 wired up the purge.
- [ ] **Step 3: Implement** the list view and the Done section.
- [ ] **Step 4: Run all checks and confirm they pass.** Run every check so far. Expected: all exit 0. Screenshot the list tab in light and dark mode and compare it with the mockup.
- [ ] **Step 5: Commit** the changed files with the message `Add list view and done section`.

### Task 7: Settings, export and import (SPEC milestone 5)

**Files:**
- Modify: `index.html`, `styles.css`, `src/ui.js`
- Scratchpad: `checks/settings.js`, `checks/backup.js`

**Interfaces:**
- Consumes: `setSetting`, `replaceState`, `settingsCopy`, `SETTINGS_LIMITS`, `exportJson`, `parseState`, `backupFileName`, `importPrompt` and `confirmCard`/`notice`.

**The Settings sheet** is a `<dialog id="set" class="sh">`. It contains:
- A header with "Settings" and a `#sdone` "Done" button.
- A "Due soon window" stepper: `#wm`, `#wv` (`windowValue`), `#wp`, and the help line `#wh`.
- An "Importance threshold" stepper: `#tm`, `#tv`, `#tp`, and the help line `#th`.
- A "Backup" section with the hint "Your to-dos live only on this phone. Export a copy now and then.", the buttons `#bexp` "Export backup" and `#bimp` "Import backup", and a hidden `<input type="file" id="fimp" accept=".json,application/json">`.
- The footer `.ver`: `` `Quadrant ${app.version.replace(/^quadrant-/, '')}` ``.

Behavior:
- Stepper buttons are disabled at their limits. Each step calls `setSetting`, which re-renders the grid behind the sheet.
- **Export** builds `new File([exportJson(state)], backupFileName(today()), { type: 'application/json' })` synchronously in the click handler. If `navigator.canShare?.({ files: [file] })`, it calls `navigator.share({ files: [file] })` and ignores an `AbortError`. Otherwise it downloads through a temporary `<a download>` element with an object URL.
- **Import:** `#bimp` calls `#fimp.click()`. The `change` handler reads the chosen file with `await file.text()` and then always resets `#fimp.value = ''`.
  - Invalid file: `notice("That file isn't a valid Quadrant backup. Nothing was changed.")`.
  - Valid file: `confirmCard(importPrompt(state.items.length, parsed.items.length), { okLabel: 'Replace', danger: true })`, then `replaceState(parsed)`.

- [ ] **Step 1: Write the checks**

`checks/settings.js` (run with `--seed seed.json`):
```js
$('#gear').click();
eq([$('#set').open, $('#wv').textContent, $('#wh').textContent, $('#tv').textContent, $('#th').textContent, $('.ver').textContent],
   [true, 'Today + 1 day', 'Due in 2 or more days goes to Later.', '6 and up is important', 'Top row: 6–10 · Bottom row: 1–5', 'Quadrant v1'], 'initial');
$('#wp').click(); $('#wp').click();
eq([$('#wv').textContent, $('#cl1').textContent, $('#cl2').textContent], ['Today + 3 days', 'Due soon · today + 3d', 'Later · 4+ days'], 'window 3');
if (!names('#b1').includes('Renew car registration')) throw new Error('window 3 should pull car registration into Do now');
$('#tp').click();
eq([$('#rl1').textContent, $('#rl2').textContent], ['Important · 7–10', 'Less important · 1–6'], 'threshold 7');
if (!names('#b4').includes('Start a guitar practice routine')) throw new Error('threshold 7 should drop guitar to Someday');
eq(stored().settings, { nowWindowDays: 3, importantMin: 7 }, 'settings saved');
for (let i = 0; i < 20; i++) $('#wm').click();
eq([$('#wm').disabled, $('#wv').textContent], [true, 'Today only'], 'window floor');
```
`checks/backup.js` (run with `--seed seed.json`):
```js
const blobs = [], clicks = [];
const origURL = URL.createObjectURL; URL.createObjectURL = b => { blobs.push(b); return origURL.call(URL, b); };
HTMLAnchorElement.prototype.click = function () { clicks.push(this.download); };
Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => false });
$('#gear').click(); $('#bexp').click(); await sleep(50);
eq(clicks, ['quadrant-backup-2026-12-21.json'], 'download name');
eq(JSON.parse(await blobs[0].text()).items.length, 13, 'export contents');
Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true });
Object.defineProperty(navigator, 'share', { configurable: true, value: async () => { throw new DOMException('cancelled', 'AbortError'); } });
$('#bexp').click(); await sleep(100); eq($('#cf').open, false, 'share cancel is silent');
const pick = text => { const dt = new DataTransfer(); dt.items.add(new File([text], 'b.json', { type: 'application/json' })); $('#fimp').files = dt.files; $('#fimp').dispatchEvent(new Event('change', { bubbles: true })); };
pick('{"schemaVersion":1,"items":"nope"}'); await sleep(100);
eq([$('#cf').open, $('#cfT').textContent, stored().items.length], [true, "That file isn't a valid Quadrant backup. Nothing was changed.", 13], 'invalid import');
$('#cfyes').click(); await sleep(50);
const two = JSON.stringify({ schemaVersion: 1, settings: { nowWindowDays: 2, importantMin: 5 }, items: stored().items.slice(0, 2) });
pick(two); await sleep(100);
eq($('#cfT').textContent, 'Replace all 13 current items with 2 items from the backup?', 'import prompt');
$('#cfyes').click(); await sleep(50);
eq([stored().items.length, stored().settings, $('#fimp').value], [2, { nowWindowDays: 2, importantMin: 5 }, ''], 'imported and input cleared');
```

- [ ] **Step 2: Run the checks and confirm they fail.** Expected: both FAIL at their first `eq`.
- [ ] **Step 3: Implement** the settings sheet, export and import.
- [ ] **Step 4: Run all checks and confirm they pass.** Run every check so far. Expected: all exit 0. Screenshot the settings sheet in light and dark mode.
- [ ] **Step 5: Commit** the changed files with the message `Add settings, export and import`.

### Task 8: PWA: manifest, icons, service worker (SPEC milestone 6)

**Files:**
- Create: `manifest.webmanifest`, `scripts/make-icons.mjs`, `icons/apple-touch-icon-180.png`, `icons/icon-192.png`, `icons/icon-512.png`, `sw.js`, `tests/shell.test.mjs`, `tests/icons.test.mjs`
- Modify: `index.html` (add the manifest and `apple-touch-icon` links), `src/main.js` (register the service worker)
- Scratchpad: `checks/sw.js`, `checks/offline.js`

**Interfaces:**
- `sw.js` defines `const CACHE_VERSION = 'quadrant-v1';` and `const SHELL = [ ... ];`. Both are single-quoted literals on their own statements, because the tests parse them.
- `SHELL` is exactly `'./'`, `'index.html'`, `'styles.css'`, `'manifest.webmanifest'`, each file in `src/` and each file in `icons/`.
- `scripts/make-icons.mjs`, run with `node scripts/make-icons.mjs`, writes the three PNGs.
  - Format: opaque RGB (color type 2, bit depth 8). Each row uses filter byte 0 and the data is compressed with `zlib.deflateSync`. CRC-32 is computed from a table.
  - Layout: a `#FFFFFF` background. A 2×2 grid of rounded squares (Q1 top-left `#D93F3F`, Q2 top-right `#2F6FDB`, Q3 bottom-left `#C98A0B`, Q4 bottom-right `#6B7280`). Margin 16% of the size, gap 6%, corner radius 22% of a tile's side.
  - Anti-aliasing: 4×4 supersampling per pixel.

**`sw.js` strategy** (build notes §1):

```js
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE_VERSION).then(c => Promise.all(SHELL.map(u =>
  fetch(new Request(u, { cache: 'reload' })).then(r => { if (!r.ok) throw new Error(`${u}: ${r.status}`); return c.put(u, r); }))))));
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(ks => Promise.all(ks.filter(k => k !== CACHE_VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(caches.open(CACHE_VERSION).then(c => c.match(e.request, { ignoreSearch: e.request.mode === 'navigate' }))
    .then(hit => hit || fetch(e.request)));
});
```
There's no `skipWaiting`. Register from `main.js` with `navigator.serviceWorker?.register('./sw.js')` after boot.

- [ ] **Step 1: Write the failing tests**

`tests/shell.test.mjs`:
```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { APP_VERSION } from '../src/logic.js';
const root = new URL('../', import.meta.url), read = p => readFileSync(new URL(p, root), 'utf8');
const ls = d => readdirSync(new URL(d, root)).filter(f => !f.startsWith('.')).map(f => d + f);
const sw = read('sw.js');
const SHELL = JSON.parse(sw.match(/const SHELL = (\[[\s\S]*?\]);/)[1].replace(/'/g, '"'));
test('CACHE_VERSION matches the version shown in Settings', () => {
  assert.equal(sw.match(/const CACHE_VERSION = '([^']+)';/)[1], APP_VERSION);
});
test('SHELL lists exactly the shipped files, and they exist', () => {
  assert.deepEqual([...SHELL].sort(), ['./', 'index.html', 'styles.css', 'manifest.webmanifest', ...ls('src/'), ...ls('icons/')].sort());
  for (const p of SHELL) if (p !== './') assert.ok(existsSync(new URL(p, root)), p);
});
test('manifest is standalone with relative URLs and both icons', () => {
  const m = JSON.parse(read('manifest.webmanifest'));
  assert.deepEqual([m.name, m.short_name, m.start_url, m.scope, m.display, m.orientation], ['Quadrant', 'Quadrant', './', './', 'standalone', 'portrait']);
  assert.deepEqual(m.icons.map(i => [i.src, i.sizes, i.type]), [['icons/icon-192.png', '192x192', 'image/png'], ['icons/icon-512.png', '512x512', 'image/png']]);
});
test('index.html links are relative and the head matches SPEC §9', () => {
  const h = read('index.html');
  for (const s of ['viewport-fit=cover', '<link rel="manifest" href="manifest.webmanifest">', '<link rel="apple-touch-icon" href="icons/apple-touch-icon-180.png">',
    '<meta name="apple-mobile-web-app-title" content="Quadrant">', '<script type="module" src="src/main.js"></script>']) assert.ok(h.includes(s), s);
  assert.ok(!/(href|src)="\//.test(h), 'no root-relative URLs');
});
```
`tests/icons.test.mjs`: write a `readPng(path)` helper. It parses IHDR (width at bytes 16–19, height at 20–23, color type at byte 25), concatenates the IDAT chunks, calls `inflateSync`, and reads rows of `1 + width * 3` bytes. It returns `{ width, height, colorType, pixel(x, y) }`. Then:
```js
test('icons are opaque RGB PNGs at 180, 192 and 512', () => {
  for (const [f, n] of [['apple-touch-icon-180', 180], ['icon-192', 192], ['icon-512', 512]]) {
    const p = readPng(`icons/${f}.png`); assert.deepEqual([p.width, p.height, p.colorType], [n, n, 2], f);
  }
});
test('icon shows the four quadrant colors in grid order on white', () => {
  const p = readPng('icons/icon-512.png');
  assert.deepEqual(p.pixel(154, 154), [0xd9, 0x3f, 0x3f]);
  assert.deepEqual(p.pixel(358, 154), [0x2f, 0x6f, 0xdb]);
  assert.deepEqual(p.pixel(154, 358), [0xc9, 0x8a, 0x0b]);
  assert.deepEqual(p.pixel(358, 358), [0x6b, 0x72, 0x80]);
  assert.deepEqual(p.pixel(2, 2), [255, 255, 255]);
  assert.deepEqual(p.pixel(256, 256), [255, 255, 255]);
});
```

- [ ] **Step 2: Run the tests and confirm they fail.** Run `npm test`. Expected: the shell and icon tests FAIL because their files are missing.
- [ ] **Step 3: Implement** `scripts/make-icons.mjs`, then run `node scripts/make-icons.mjs`. Then add `manifest.webmanifest` (`background_color` and `theme_color` `#ffffff`), `sw.js`, the `index.html` links and the service worker registration.
- [ ] **Step 4: Run the tests and confirm they pass.** Run `npm test`. Expected: all tests pass. Open `icons/icon-512.png` with the Read tool and check that it looks like the design.
- [ ] **Step 5: Browser checks**

`checks/sw.js` (run with `--seed seed.json --profile <scratch>/swprofile`):
```js
await navigator.serviceWorker.ready; await sleep(300);
eq(await caches.keys(), ['quadrant-v1'], 'one versioned cache');
const c = await caches.open('quadrant-v1');
for (const u of ['./', 'index.html', 'styles.css', 'manifest.webmanifest', 'src/main.js', 'src/logic.js', 'src/store.js', 'src/ui.js', 'icons/icon-512.png'])
  if (!(await c.match(u))) throw new Error('not cached: ' + u);
```
Then stop the background `http.server` task and run `checks/offline.js` with the same `--profile` and no seed:
```js
eq([!!navigator.serviceWorker.controller, $('#b1 .ct').textContent], [true, '3'], 'works offline from cache');
```
Restart the server afterwards. Expected: both checks exit 0, and every earlier check still passes.
- [ ] **Step 6: Commit** the new files, the regenerated PNGs, `index.html` and `src/main.js` with the message `Add manifest, icons and offline service worker`.

### Task 9: README, CLAUDE.md and desktop acceptance walkthrough (SPEC milestone 7, part 1)

**Files:**
- Create: `README.md`, `CLAUDE.md`

**`README.md`** covers:
1. What Quadrant is, in one paragraph.
2. Running it locally: `python3 -m http.server 8000`, then open `http://localhost:8000/?today=YYYY-MM-DD` to test dates. In a normal browser profile the service worker serves cached files, so use DevTools → Application → "Update on reload" or a private window.
3. Running the tests with `npm test`.
4. Deploy: this is already set up by Task 10. Manual fallback: Settings → Pages → Deploy from a branch → `main` → `/ (root)`.
5. Install on iPhone: SPEC §13 steps 3–5 with the real URL `https://ronarbel.github.io/quadrant-todo/`.
6. Updating: bump the version, push, then open the app twice.
7. Backups.

Point to SETUP.md for the original click-by-click guide, and note that its steps 1–4 were replaced by Claude Code using `gh`.

**`CLAUDE.md`** (exact rules):
- Read SPEC.md and `docs/superpowers/specs/2026-12-21-quadrant-build-notes-design.md` before changing behavior. Ask before adding any dependency, build step or feature that isn't in the spec.
- **Any change to a shipped file** (`index.html`, `styles.css`, `manifest.webmanifest`, `sw.js`, `src/*`, `icons/*`) must bump `CACHE_VERSION` in `sw.js` and `APP_VERSION` in `src/logic.js` to the same new value (`quadrant-v2`, `quadrant-v3`, …). A new shipped file must also be added to `SHELL` in `sw.js`. `npm test` enforces both.
- Keep `src/logic.js` and `src/store.js` DOM-free. Run `npm test`, which pins `TZ=America/Los_Angeles`.
- Never use `new Date('YYYY-MM-DD')`. Use `parseLocalDate`. Use `?today=YYYY-MM-DD` to test day changes.
- Git: commits use the repo-local GitHub no-reply email, and no work email or employer references go in the repo. Pages deploys from `main` of `ronarbel/quadrant-todo`. Push only when the owner asks.

- [ ] **Step 1: Write `README.md` and `CLAUDE.md`.**
- [ ] **Step 2: Run the full verification.** Run `npm test` (expected: all tests pass) and every browser check (expected: all exit 0).
- [ ] **Step 3: Take screenshots for visual review.** Use `--size` 390x844, 393x852 and 430x932, light and `--dark`, for the Quadrant view, the List view (Done expanded), the open Add sheet and Settings. Also screenshot `design/mockup.html` at 390x844. Compare them, fix any differences, and rerun the checks after each fix.
- [ ] **Step 4: Write the SPEC §11 checklist.** Mark each item "verified on desktop (which check)" or "needs iPhone". The ones that need the iPhone are the Home Screen icon and standalone launch, Airplane Mode, the notch and home-indicator insets, the keyboard on Add, the share sheet, data surviving a restart, and resume or midnight re-render on the device.
- [ ] **Step 5: Commit** `README.md` and `CLAUDE.md` with the message `Add README and CLAUDE.md`.

### Task 10: Publish to GitHub Pages (SPEC milestone 7, part 2)

**Files:** none. This task covers the remote repo and Pages settings only.

- [ ] **Step 1: Audit before going public.** Run these three commands:
  - `git log --format='%ae %ce' | sort -u`. Expected: only `7448754+ronarbel@users.noreply.github.com`.
  - `git grep -n -i "$(git config --global user.email | sed 's/.*@//; s/\..*//')"`. Expected: no output.
  - `git grep -n -F "$(git config --global user.email)"`. Expected: no output.

  Stop and report if any of them prints something else.
- [ ] **Step 2: Ask the owner for approval.** Ask: "Want me to create the public GitHub repo ronarbel/quadrant-todo, push main to it and turn on GitHub Pages?" Wait for an explicit yes.
- [ ] **Step 3: Create the repo and push.** Run `gh repo create ronarbel/quadrant-todo --public --source=. --remote=origin --push --description "Four-quadrant to-do app (installable web app)"`. Expected: the repo URL is printed and `git status -sb` shows `main...origin/main`.
- [ ] **Step 4: Turn on Pages.** Run `gh api -X POST repos/ronarbel/quadrant-todo/pages -f "source[branch]=main" -f "source[path]=/"`. Expected: JSON with `"html_url": "https://ronarbel.github.io/quadrant-todo/"`.
- [ ] **Step 5: Wait for the build.** Poll `gh api repos/ronarbel/quadrant-todo/pages/builds/latest --jq .status` with Monitor until it reads `built`, giving up after 10 minutes.
- [ ] **Step 6: Check the live site.** Run `curl -s -o /dev/null -w '%{http_code}\n'` on `https://ronarbel.github.io/quadrant-todo/` and on `sw.js`, `src/main.js`, `manifest.webmanifest` and `icons/apple-touch-icon-180.png` under it. Expected: `200` for each. Then run `checks/quadrant.js` and `checks/sw.js` against `https://ronarbel.github.io/quadrant-todo/?today=2026-12-21`. Expected: both exit 0.
- [ ] **Step 7: Hand off to the owner.** Give them the URL, the iPhone install steps from the README, and the "needs iPhone" items from Task 9 Step 4 to walk through.
