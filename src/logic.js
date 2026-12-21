// Pure rules for Quadrant: dates, quadrants, labels, sorting and purging.
// No DOM access here, so `npm test` can run all of it in Node.

export const DAY_MS = 86_400_000;
export const DEFAULT_SETTINGS = { nowWindowDays: 1, importantMin: 6 };
export const SETTINGS_LIMITS = { nowWindowDays: [0, 14], importantMin: [2, 10] };
export const DONE_RETENTION_DAYS = 7;
export const APP_VERSION = 'quadrant-v1'; // must equal CACHE_VERSION in sw.js
export const QUADRANT_NAMES = ['', 'Do now', 'Plan', 'Squeeze in', 'Someday'];

// ---- Dates ---------------------------------------------------------------
// Due dates are local calendar dates ("YYYY-MM-DD"). Never parse them with
// new Date("YYYY-MM-DD"): that means UTC midnight, the previous day in the US.

export function toLocalDateString(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function parseLocalDate(s) {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(s, n) {
  const d = parseLocalDate(s);
  d.setDate(d.getDate() + n);
  return toLocalDateString(d);
}

export function daysUntil(dueDate, today) {
  // Math.round absorbs 23- and 25-hour DST days.
  return Math.round((parseLocalDate(dueDate) - parseLocalDate(today)) / DAY_MS);
}

export function isValidDateString(s) {
  return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && toLocalDateString(parseLocalDate(s)) === s;
}

// ---- Quadrants -----------------------------------------------------------

export function quadrantOf(item, today, { nowWindowDays, importantMin }) {
  const soon = daysUntil(item.dueDate, today) <= nowWindowDays; // overdue counts as soon
  const important = item.importance >= importantMin;
  if (important) return soon ? 1 : 2;
  return soon ? 3 : 4;
}

// ---- Clock ---------------------------------------------------------------
// `?today=YYYY-MM-DD` is a dev override: it shifts "today" and "now" by the
// same number of days for this session. It is never stored.

export function createClock(search, nowFn = () => new Date()) {
  const override = new URLSearchParams(search).get('today');
  const overridden = isValidDateString(override);
  const offsetDays = overridden ? daysUntil(override, toLocalDateString(nowFn())) : 0;
  return {
    overridden,
    now: () => new Date(nowFn().getTime() + offsetDays * DAY_MS),
    today: () => addDays(toLocalDateString(nowFn()), offsetDays),
  };
}
