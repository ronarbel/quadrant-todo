import test from 'node:test';
import assert from 'node:assert/strict';
import { STORAGE_KEY, emptyState, parseState, loadState, saveState, exportJson, backupFileName } from '../src/store.js';

class MemStorage { constructor(init = {}) { this.m = new Map(Object.entries(init)); } getItem(k) { return this.m.has(k) ? this.m.get(k) : null; } setItem(k, v) { this.m.set(k, String(v)); } }
const NOW = '2026-12-21T20:50:00.000Z';
const item = (o = {}) => ({ id: 'a', name: 'Renew passport', dueDate: '2026-12-23', importance: 8, createdAt: NOW, updatedAt: NOW, completedAt: null, ...o });
const blob = (o = {}) => JSON.stringify({ schemaVersion: 1, settings: { nowWindowDays: 1, importantMin: 6 }, items: [item()], ...o });

test('a missing key starts empty', () => {
  assert.deepEqual(loadState(new MemStorage(), NOW), { state: { schemaVersion: 1, settings: { nowWindowDays: 1, importantMin: 6, doneRetentionDays: 7 }, items: [] }, quarantinedKey: null });
});
test('settings missing importantMin load with the default of 6', () => {
  const s = new MemStorage({ [STORAGE_KEY]: blob({ settings: { nowWindowDays: 3 } }) });
  assert.deepEqual(loadState(s, NOW).state.settings, { nowWindowDays: 3, importantMin: 6, doneRetentionDays: 7 });
});
test('a v1 backup without doneRetentionDays loads with the default of 7', () => {
  assert.equal(parseState(blob()).state.settings.doneRetentionDays, 7);
});
test('doneRetentionDays must be a whole number from 1 to 30', () => {
  const withDays = d => blob({ settings: { nowWindowDays: 1, importantMin: 6, doneRetentionDays: d } });
  for (const d of [1, 12, 30]) assert.equal(parseState(withDays(d)).state?.settings.doneRetentionDays, d, String(d));
  for (const d of [0, 31, 7.5, '7']) assert.equal(parseState(withDays(d)).ok, false, String(d));
});
test('a missing settings object loads the defaults', () => {
  const s = new MemStorage({ [STORAGE_KEY]: JSON.stringify({ schemaVersion: 1, items: [] }) });
  assert.deepEqual(loadState(s, NOW).state.settings, { nowWindowDays: 1, importantMin: 6, doneRetentionDays: 7 });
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
  const state = { schemaVersion: 1, settings: { nowWindowDays: 3, importantMin: 7, doneRetentionDays: 21 }, items: [item(), item({ id: 'b', completedAt: NOW })] };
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
