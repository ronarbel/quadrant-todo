// Persistence: load, validate, save, quarantine and export.
// Storage is passed in (localStorage in the app, a fake in tests), so this
// module never touches `window`.

import { DEFAULT_SETTINGS, SETTINGS_LIMITS, validateItemFields } from './logic.js';

export const STORAGE_KEY = 'quadrant-todo';

export function emptyState() {
  return { schemaVersion: 1, settings: { ...DEFAULT_SETTINGS }, items: [] };
}

const isObject = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const isTimestamp = v => typeof v === 'string' && !Number.isNaN(Date.parse(v));
const inRange = (v, [lo, hi]) => Number.isInteger(v) && v >= lo && v <= hi;

function parseSettings(raw) {
  if (raw === undefined) return { ...DEFAULT_SETTINGS };
  if (!isObject(raw)) throw new Error('settings must be an object');
  const settings = {};
  for (const key of Object.keys(DEFAULT_SETTINGS)) {
    const v = raw[key] === undefined ? DEFAULT_SETTINGS[key] : raw[key];
    if (!inRange(v, SETTINGS_LIMITS[key])) throw new Error(`settings.${key} is out of range`);
    settings[key] = v;
  }
  return settings;
}

function parseItem(raw, n) {
  const fail = why => { throw new Error(`item ${n}: ${why}`); };
  if (!isObject(raw)) fail('not an object');
  const { id, name, dueDate, importance, createdAt, updatedAt, completedAt } = raw;
  if (typeof id !== 'string' || id === '') fail('bad id');
  const problem = validateItemFields({ name, dueDate, importance });
  if (problem) fail(problem);
  if (!isTimestamp(createdAt) || !isTimestamp(updatedAt)) fail('bad timestamps');
  if (completedAt !== null && !isTimestamp(completedAt)) fail('bad completedAt');
  return { id, name: name.trim(), dueDate, importance, createdAt, updatedAt, completedAt };
}

export function parseState(json) {
  try {
    const raw = JSON.parse(json);
    if (!isObject(raw)) throw new Error('not an object');
    if (raw.schemaVersion !== 1) throw new Error('unknown schemaVersion');
    if (!Array.isArray(raw.items)) throw new Error('items must be an array');
    const settings = parseSettings(raw.settings);
    const items = raw.items.map(parseItem);
    if (new Set(items.map(i => i.id)).size !== items.length) throw new Error('duplicate ids');
    return { ok: true, state: { schemaVersion: 1, settings, items } };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

export function loadState(storage, nowIso) {
  const raw = storage.getItem(STORAGE_KEY);
  if (raw === null) return { state: emptyState(), quarantinedKey: null };
  const parsed = parseState(raw);
  if (parsed.ok) return { state: parsed.state, quarantinedKey: null };
  // Copy the unreadable data aside first. Only once that copy exists, replace
  // the main key with an empty state, so the alert shows once and repeat
  // launches don't pile up copies. If storage is full, leave everything as is.
  const quarantinedKey = `${STORAGE_KEY}.corrupt-${nowIso}`;
  try {
    storage.setItem(quarantinedKey, raw);
    storage.setItem(STORAGE_KEY, JSON.stringify(emptyState()));
  } catch { /* nothing more we can safely do */ }
  return { state: emptyState(), quarantinedKey };
}

export function saveState(state, storage) {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export const exportJson = state => JSON.stringify(state, null, 2);
export const backupFileName = today => `quadrant-backup-${today}.json`;
