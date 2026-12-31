// Boot: owns the state, the clock and the refresh triggers.

import {
  APP_VERSION, SETTINGS_LIMITS, createClock, devOverrideAllowed, msUntilNextLocalMidnight, purgeExpiredDone, validateItemFields, moveBefore,
} from './logic.js';
import { loadState, saveState, aboutSeen, markAboutSeen } from './store.js';
import { initUI } from './ui.js';

const clock = createClock(devOverrideAllowed(location.hostname) ? location.search : '');
let { state, quarantinedKey } = loadState(localStorage, new Date().toISOString());
let ui;

const stamp = () => clock.now().toISOString();
const find = id => state.items.find(i => i.id === id);
const clamp = (v, [lo, hi]) => Math.min(hi, Math.max(lo, v));
const purged = () => purgeExpiredDone(state.items, clock.now(), state.settings.doneRetentionDays);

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
  // A drag in the List. Only the order changes; if the item count somehow
  // would, nothing is saved.
  moveItem(id, beforeId) {
    const next = moveBefore(state.items, id, beforeId);
    if (next.length !== state.items.length) return;
    state.items = next;
    commit();
  },
  deleteItem(id) {
    state.items = state.items.filter(i => i.id !== id);
    commit();
  },
  setSetting(key, value) {
    state.settings[key] = clamp(value, SETTINGS_LIMITS[key]);
    if (key === 'doneRetentionDays') state.items = purged(); // Settings already asked if this deletes anything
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
  const kept = purged();
  if (kept.length !== state.items.length) {
    state.items = kept;
    persist();
  }
  ui.render();
  clearTimeout(midnightTimer);
  midnightTimer = setTimeout(refresh, msUntilNextLocalMidnight(new Date()) + 1000);
}

ui = initUI({
  getState: () => state, today: clock.today, now: clock.now, version: APP_VERSION, actions,
  aboutSeen: () => aboutSeen(localStorage), markAboutSeen: () => markAboutSeen(localStorage),
});
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refresh(); });
addEventListener('pageshow', refresh);
refresh();
navigator.storage?.persist?.();
watchForUpdates().catch(() => {}); // no service worker (or offline): the app still works
if (quarantinedKey) ui.notice("Your saved to-dos couldn't be read, so Quadrant started fresh. The unreadable copy is kept on this phone.");

// Updates: a new version downloads in the background and waits (see sw.js).
// When one is ready, the banner offers to switch now. Without a tap, it takes
// over the next time the app starts from scratch.
async function watchForUpdates() {
  const sw = navigator.serviceWorker;
  if (!sw) return;
  const reg = await sw.register('./sw.js');
  let restarting = false;
  // Reload only for a switch the banner asked for. The very first install
  // also changes the controller, and that must not reload the page.
  sw.addEventListener('controllerchange', () => { if (restarting) location.reload(); });
  const offer = () => {
    if (!reg.waiting || !sw.controller) return; // nothing waiting, or this is the first install
    ui.showUpdate(() => {
      restarting = true;
      if (reg.waiting) reg.waiting.postMessage('skip-waiting');
      else location.reload();
    });
  };
  reg.addEventListener('updatefound', () => {
    const next = reg.installing;
    next?.addEventListener('statechange', () => { if (next.state === 'installed') offer(); });
  });
  offer();
  // iOS resumes a Home Screen app without reloading it, so look for updates on resume too.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') reg.update().catch(() => {});
  });
}
