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
