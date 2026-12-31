// Persistence: load, validate, save, quarantine and export.
// Storage is passed in (localStorage in the app, a fake in tests), so this
// module never touches `window`.

import { DEFAULT_SETTINGS, SETTINGS_LIMITS, validateItemFields, convertImportance } from './logic.js';

export const STORAGE_KEY = 'quadrant-todo';
// The data exactly as it was before the 1–10 to 1–5 conversion. Written once.
export const BEFORE_1TO5_KEY = `${STORAGE_KEY}.before-1to5`;

// Version 2 (app v5 on) rates importance 1–5. Version 1 (app v1–v4, and their
// backup files) rated it 1–10 with a threshold of 2–10; it still loads, and is
// converted on the way in. Keep that path: old backups need it.
const SCHEMA_VERSION = 2;
const V1 = { defaults: { ...DEFAULT_SETTINGS, importantMin: 6 }, limits: { ...SETTINGS_LIMITS, importantMin: [2, 10] }, maxImportance: 10 };
const V2 = { defaults: DEFAULT_SETTINGS, limits: SETTINGS_LIMITS, maxImportance: undefined };

export function emptyState() {
  return { schemaVersion: SCHEMA_VERSION, settings: { ...DEFAULT_SETTINGS }, items: [] };
}

const isObject = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const isTimestamp = v => typeof v === 'string' && !Number.isNaN(Date.parse(v));
const inRange = (v, [lo, hi]) => Number.isInteger(v) && v >= lo && v <= hi;

function parseSettings(raw, { defaults, limits }) {
  if (raw === undefined) return { ...defaults };
  if (!isObject(raw)) throw new Error('settings must be an object');
  const settings = {};
  for (const key of Object.keys(defaults)) {
    const v = raw[key] === undefined ? defaults[key] : raw[key];
    if (!inRange(v, limits[key])) throw new Error(`settings.${key} is out of range`);
    settings[key] = v;
  }
  return settings;
}

function parseItem(raw, n, maxImportance) {
  const fail = why => { throw new Error(`item ${n}: ${why}`); };
  if (!isObject(raw)) fail('not an object');
  const { id, name, dueDate, importance, createdAt, updatedAt, completedAt } = raw;
  if (typeof id !== 'string' || id === '') fail('bad id');
  const problem = validateItemFields({ name, dueDate, importance }, maxImportance);
  if (problem) fail(problem);
  if (!isTimestamp(createdAt) || !isTimestamp(updatedAt)) fail('bad timestamps');
  if (completedAt !== null && !isTimestamp(completedAt)) fail('bad completedAt');
  return { id, name: name.trim(), dueDate, importance, createdAt, updatedAt, completedAt };
}

export function parseState(json) {
  try {
    const raw = JSON.parse(json);
    if (!isObject(raw)) throw new Error('not an object');
    if (raw.schemaVersion !== 1 && raw.schemaVersion !== SCHEMA_VERSION) throw new Error('unknown schemaVersion');
    if (!Array.isArray(raw.items)) throw new Error('items must be an array');
    const rules = raw.schemaVersion === 1 ? V1 : V2;
    const settings = parseSettings(raw.settings, rules);
    const items = raw.items.map((r, n) => parseItem(r, n, rules.maxImportance));
    if (new Set(items.map(i => i.id)).size !== items.length) throw new Error('duplicate ids');
    if (rules === V1) return { ok: true, converted: true, state: fromVersion1(settings, items) };
    return { ok: true, state: { schemaVersion: SCHEMA_VERSION, settings, items } };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

// Only importance changes: each rating moves to 1–5 without leaving its row,
// and the threshold becomes 4 to match. Ids, names, dates, timestamps, the
// done state, the order and the other settings stay exactly as they were.
function fromVersion1(settings, items) {
  return {
    schemaVersion: SCHEMA_VERSION,
    settings: { ...settings, importantMin: DEFAULT_SETTINGS.importantMin },
    items: items.map(i => ({ ...i, importance: convertImportance(i.importance, settings.importantMin) })),
  };
}

export function loadState(storage, nowIso) {
  const raw = storage.getItem(STORAGE_KEY);
  if (raw === null) return { state: emptyState(), quarantinedKey: null };
  const parsed = parseState(raw);
  if (parsed.ok) {
    if (parsed.converted) keepOriginalThenSave(storage, raw, parsed.state);
    return { state: parsed.state, quarantinedKey: null };
  }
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

// Copy the version-1 text aside first (once, never overwritten). Only once
// that copy exists, save the converted data. If storage is full, nothing is
// replaced: the original stays and converts again on the next launch.
function keepOriginalThenSave(storage, raw, state) {
  try {
    if (storage.getItem(BEFORE_1TO5_KEY) === null) storage.setItem(BEFORE_1TO5_KEY, raw);
    storage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch { /* leave the original in place */ }
}

export function saveState(state, storage) {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

// Only remembers that the About page has been opened, so the header's
// "Start here" can become the ⓘ. Kept apart from the to-dos and backups.
export const ABOUT_SEEN_KEY = `${STORAGE_KEY}.about-seen`;
export function aboutSeen(storage) {
  try { return storage.getItem(ABOUT_SEEN_KEY) !== null; } catch { return false; }
}
export function markAboutSeen(storage) {
  try { storage.setItem(ABOUT_SEEN_KEY, '1'); return true; } catch { return false; }
}

export const exportJson = state => JSON.stringify(state, null, 2);
export const backupFileName = today => `quadrant-backup-${today}.json`;
