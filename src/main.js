// Boot: owns the state, the clock and the refresh triggers.

import {
  APP_VERSION, SETTINGS_LIMITS, createClock, devOverrideAllowed, msUntilNextLocalMidnight, purgeExpiredDone, validateItemFields,
} from './logic.js';
import { loadState, saveState } from './store.js';
import { initUI } from './ui.js';

const clock = createClock(devOverrideAllowed(location.hostname) ? location.search : '');
let { state, quarantinedKey } = loadState(localStorage, new Date().toISOString());
let ui;

const stamp = () => clock.now().toISOString();
const find = id => state.items.find(i => i.id === id);
const clamp = (v, [lo, hi]) => Math.min(hi, Math.max(lo, v));

function persist() {
  if (!saveState(state, localStorage)) ui.notice("Couldn't save your change. Try again, and export a backup soon.");
}
function commit() {
  persist();
  ui.render();
}

const actions = {
  // Never store fields the loader would reject (that would wipe the list on the next launch).
  addItem({ name, dueDate, importance }) {
    if (validateItemFields({ name, dueDate, importance })) return;
    const now = stamp();
    state.items.push({ id: crypto.randomUUID(), name: name.trim(), dueDate, importance, createdAt: now, updatedAt: now, completedAt: null });
    commit();
  },
  updateItem(id, { name, dueDate, importance }) {
    const it = find(id);
    if (!it || validateItemFields({ name, dueDate, importance })) return;
    Object.assign(it, { name: name.trim(), dueDate, importance, updatedAt: stamp() });
    commit();
  },
  completeItem(id) {
    const it = find(id);
    if (!it || it.completedAt) return;
    it.completedAt = it.updatedAt = stamp();
    commit();
  },
  restoreItem(id) {
    const it = find(id);
    if (!it || !it.completedAt) return;
    it.completedAt = null;
    it.updatedAt = stamp();
    commit();
  },
  deleteItem(id) {
    state.items = state.items.filter(i => i.id !== id);
    commit();
  },
  setSetting(key, value) {
    state.settings[key] = clamp(value, SETTINGS_LIMITS[key]);
    commit();
  },
  replaceState(next) {
    state = next;
    commit();
  },
};

// Quadrants are recomputed from today's date on every render. Refresh on
// boot, on resume and just after each local midnight.
let midnightTimer;
function refresh() {
  const kept = purgeExpiredDone(state.items, clock.now());
  if (kept.length !== state.items.length) {
    state.items = kept;
    persist();
  }
  ui.render();
  clearTimeout(midnightTimer);
  midnightTimer = setTimeout(refresh, msUntilNextLocalMidnight(new Date()) + 1000);
}

ui = initUI({ getState: () => state, today: clock.today, now: clock.now, version: APP_VERSION, actions });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refresh(); });
addEventListener('pageshow', refresh);
refresh();
navigator.storage?.persist?.();
navigator.serviceWorker?.register('./sw.js');
if (quarantinedKey) ui.notice("Your saved to-dos couldn't be read, so Quadrant started fresh. The unreadable copy is kept on this phone.");
