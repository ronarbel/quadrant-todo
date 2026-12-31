import test from 'node:test';
import assert from 'node:assert/strict';
import { STORAGE_KEY, BEFORE_1TO5_KEY, ABOUT_SEEN_KEY, aboutSeen, markAboutSeen, emptyState, parseState, loadState, saveState, exportJson, backupFileName } from '../src/store.js';
import { quadrantOf } from '../src/logic.js';

class MemStorage { constructor(init = {}) { this.m = new Map(Object.entries(init)); } getItem(k) { return this.m.has(k) ? this.m.get(k) : null; } setItem(k, v) { this.m.set(k, String(v)); } }
const NOW = '2026-12-21T20:50:00.000Z';
const item = (o = {}) => ({ id: 'a', name: 'Renew passport', dueDate: '2026-12-23', importance: 4, createdAt: NOW, updatedAt: NOW, completedAt: null, ...o });
// Version 2 (app v5 on): importance 1–5. Version 1 (app v1–v4): importance 1–10.
const blob = (o = {}) => JSON.stringify({ schemaVersion: 2, settings: { nowWindowDays: 1, importantMin: 4 }, items: [item()], ...o });
const v1blob = (o = {}) => JSON.stringify({ schemaVersion: 1, settings: { nowWindowDays: 1, importantMin: 6 }, items: [item({ importance: 8 })], ...o });

test('a missing key starts empty, at version 2', () => {
  assert.deepEqual(loadState(new MemStorage(), NOW), { state: { schemaVersion: 2, settings: { nowWindowDays: 1, importantMin: 4, doneRetentionDays: 7 }, items: [] }, quarantinedKey: null });
});
test('settings missing importantMin load with the default of 4', () => {
  const s = new MemStorage({ [STORAGE_KEY]: blob({ settings: { nowWindowDays: 3 } }) });
  assert.deepEqual(loadState(s, NOW).state.settings, { nowWindowDays: 3, importantMin: 4, doneRetentionDays: 7 });
});
test('a version-1 blob missing importantMin uses the old default of 6, then converts', () => {
  const r = parseState(v1blob({ settings: { nowWindowDays: 3 }, items: [item({ importance: 6 }), item({ id: 'b', importance: 5 })] }));
  assert.deepEqual(r.state.settings, { nowWindowDays: 3, importantMin: 4, doneRetentionDays: 7 });
  assert.deepEqual(r.state.items.map(i => i.importance), [4, 3]);
});
test('a v1 backup without doneRetentionDays loads with the default of 7', () => {
  assert.equal(parseState(v1blob()).state.settings.doneRetentionDays, 7);
});
test('doneRetentionDays must be a whole number from 1 to 30', () => {
  const withDays = d => blob({ settings: { nowWindowDays: 1, importantMin: 4, doneRetentionDays: d } });
  for (const d of [1, 12, 30]) assert.equal(parseState(withDays(d)).state?.settings.doneRetentionDays, d, String(d));
  for (const d of [0, 31, 7.5, '7']) assert.equal(parseState(withDays(d)).ok, false, String(d));
});
test('a missing settings object loads the defaults', () => {
  for (const schemaVersion of [1, 2]) {
    const s = new MemStorage({ [STORAGE_KEY]: JSON.stringify({ schemaVersion, items: [] }) });
    assert.deepEqual(loadState(s, NOW).state.settings, { nowWindowDays: 1, importantMin: 4, doneRetentionDays: 7 }, `version ${schemaVersion}`);
  }
});
test('corrupt JSON is copied aside byte for byte before anything replaces it', () => {
  const s = new MemStorage({ [STORAGE_KEY]: '{not json' });
  const { state, quarantinedKey } = loadState(s, NOW);
  assert.equal(quarantinedKey, 'quadrant-todo.corrupt-2026-12-21T20:50:00.000Z');
  assert.equal(s.getItem(quarantinedKey), '{not json');
  assert.deepEqual(state, emptyState());
});
// Review fix: SPEC §5 asks for a one-time alert, and repeat launches must not pile up copies.
test('the quarantine happens once: the next launch loads cleanly', () => {
  const s = new MemStorage({ [STORAGE_KEY]: '{not json' });
  loadState(s, NOW);
  assert.deepEqual(loadState(s, '2026-12-22T08:00:00.000Z'), { state: emptyState(), quarantinedKey: null });
  assert.equal([...s.m.keys()].filter(k => k.includes('.corrupt-')).length, 1);
});
test('a full storage during quarantine does not crash the load', () => {
  const full = { getItem: () => '{not json', setItem() { throw new Error('QuotaExceededError'); } };
  assert.deepEqual(loadState(full, NOW).state, emptyState());
});
test('every item the sheet can save loads back', () => {
  const name = 'a'.repeat(98) + '\u{1F600}'; // 100 code units
  assert.equal(parseState(blob({ items: [item({ name })] })).ok, true);
});
test('data that fails validation is quarantined too', () => {
  for (const bad of [v1blob({ items: [item({ importance: 11 })] }), blob({ items: [item({ importance: 6 })] })]) {
    const s = new MemStorage({ [STORAGE_KEY]: bad });
    assert.notEqual(loadState(s, NOW).quarantinedKey, null, bad);
  }
});
test('parseState rejects invalid blobs', () => {
  const bad = ['null', '[]', blob({ schemaVersion: 3 }), blob({ schemaVersion: 0 }), blob({ items: 'nope' }),
    blob({ settings: { nowWindowDays: 15, importantMin: 4 } }), blob({ settings: { nowWindowDays: 1, importantMin: 1 } }),
    blob({ settings: { nowWindowDays: 1, importantMin: 6 } }), blob({ items: [item({ importance: 6 })] }),
    v1blob({ settings: { nowWindowDays: 1, importantMin: 11 } }), v1blob({ items: [item({ importance: 11 })] }),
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
  const state = { schemaVersion: 2, settings: { nowWindowDays: 3, importantMin: 5, doneRetentionDays: 21 }, items: [item(), item({ id: 'b', completedAt: NOW })] };
  assert.deepEqual(parseState(exportJson(state)), { ok: true, state });
});
test('backupFileName', () => assert.equal(backupFileName('2026-12-21'), 'quadrant-backup-2026-12-21.json'));

// The List shows items in the order they are stored, so loading must keep it.
test('parseState keeps items in their stored order', () => {
  const order = ['m', 'c', 'z', 'a', 'q'];
  const parsed = parseState(blob({ items: order.map(id => item({ id })) }));
  assert.deepEqual(parsed.state.items.map(i => i.id), order);
  assert.deepEqual(parseState(exportJson(parsed.state)).state.items.map(i => i.id), order);
});

// ---- Converting version 1 (importance 1–10) to version 2 (1–5) ----
const T = '2026-12-21';
const v1items = [
  item({ id: 'p', importance: 10, dueDate: '2026-12-21' }), item({ id: 'q', importance: 6, dueDate: '2026-12-30', name: '  Trim me  ' }),
  item({ id: 'r', importance: 5, dueDate: '2026-12-19', completedAt: '2026-12-20T10:00:00.000Z' }), item({ id: 's', importance: 1, dueDate: '2027-02-01' }),
  item({ id: 't', importance: 8, dueDate: '2026-12-22', createdAt: '2026-11-01T00:00:00.000Z', updatedAt: '2026-12-01T00:00:00.000Z' }),
  item({ id: 'u', importance: 3, dueDate: '2026-12-22' }), item({ id: 'v', importance: 7, dueDate: '2027-01-15' }), item({ id: 'w', importance: 9, dueDate: '2026-12-25' }),
];
const v1settings = { nowWindowDays: 2, importantMin: 6, doneRetentionDays: 14 };
const v1text = JSON.stringify({ schemaVersion: 1, settings: v1settings, items: v1items });

test('a version-1 blob converts importance and nothing else', () => {
  const r = parseState(v1text);
  assert.equal(r.ok, true);
  assert.equal(r.state.schemaVersion, 2);
  assert.deepEqual(r.state.settings, { ...v1settings, importantMin: 4 });
  assert.deepEqual(r.state.items.map(i => i.importance), [5, 4, 3, 1, 4, 2, 4, 5]);
  assert.deepEqual(r.state.items.map(({ importance, ...rest }) => rest), v1items.map(({ importance, ...rest }) => ({ ...rest, name: rest.name.trim() })), 'every other field and the order unchanged');
});
test('converting keeps every item in its quadrant', () => {
  for (const oldMin of [2, 6, 8, 10]) {
    const r = parseState(JSON.stringify({ schemaVersion: 1, settings: { ...v1settings, importantMin: oldMin }, items: v1items }));
    const before = v1items.map(i => quadrantOf(i, T, { ...v1settings, importantMin: oldMin }));
    const after = r.state.items.map(i => quadrantOf(i, T, r.state.settings));
    assert.deepEqual(after, before, `old threshold ${oldMin}`);
  }
});
test('a converted backup can be saved and loaded again as version 2', () => {
  const r = parseState(v1text);
  assert.deepEqual(parseState(exportJson(r.state)).state, r.state);
});
test('the first v5 launch keeps a copy of the original, then saves version 2', () => {
  const s = new MemStorage({ [STORAGE_KEY]: v1text });
  const { state, quarantinedKey } = loadState(s, NOW);
  assert.equal(quarantinedKey, null);
  assert.equal(s.getItem(BEFORE_1TO5_KEY), v1text, 'original kept byte for byte');
  assert.equal(BEFORE_1TO5_KEY, 'quadrant-todo.before-1to5');
  assert.deepEqual(JSON.parse(s.getItem(STORAGE_KEY)), state, 'converted data saved');
  assert.equal(state.schemaVersion, 2);
});
test('the copy of the original is never overwritten', () => {
  const s = new MemStorage({ [STORAGE_KEY]: v1text, [BEFORE_1TO5_KEY]: 'the first copy' });
  loadState(s, NOW);
  assert.equal(s.getItem(BEFORE_1TO5_KEY), 'the first copy');
  const again = new MemStorage({ [STORAGE_KEY]: v1text });
  loadState(again, NOW);
  const saved = again.getItem(STORAGE_KEY);
  loadState(again, '2026-12-22T08:00:00.000Z');
  assert.equal(again.getItem(BEFORE_1TO5_KEY), v1text);
  assert.equal(again.getItem(STORAGE_KEY), saved, 'a later launch loads version 2 as it is');
});
test('if the copy cannot be written, the original stays and still loads converted', () => {
  const writes = [];
  const full = { getItem: k => (k === STORAGE_KEY ? v1text : null), setItem(k) { writes.push(k); throw new Error('QuotaExceededError'); } };
  const { state, quarantinedKey } = loadState(full, NOW);
  assert.equal(quarantinedKey, null);
  assert.deepEqual(writes, [BEFORE_1TO5_KEY], 'tried the copy first and stopped there');
  assert.deepEqual(state, parseState(v1text).state);
});

// The header shows "Start here" until the About page has been opened once.
test('About counts as unseen until it is marked, then stays seen', () => {
  const s = new MemStorage({ [STORAGE_KEY]: blob() });
  assert.equal(ABOUT_SEEN_KEY, 'quadrant-todo.about-seen');
  assert.equal(aboutSeen(s), false);
  assert.equal(markAboutSeen(s), true);
  assert.equal(aboutSeen(s), true);
  assert.equal(s.getItem(STORAGE_KEY), blob(), 'the to-dos are not touched');
  assert.deepEqual([...s.m.keys()].sort(), [STORAGE_KEY, ABOUT_SEEN_KEY]);
});
test('About seen is not part of the to-dos or backups', () => {
  const s = new MemStorage({ [STORAGE_KEY]: blob() });
  markAboutSeen(s);
  const { state } = loadState(s, NOW);
  assert.ok(!exportJson(state).includes('about'));
});
test('a storage that throws never breaks the About flag', () => {
  const broken = { getItem() { throw new Error('SecurityError'); }, setItem() { throw new Error('QuotaExceededError'); } };
  assert.equal(aboutSeen(broken), false);
  assert.equal(markAboutSeen(broken), false);
});
