// Pure rules for Quadrant: dates, quadrants, labels, sorting and purging.
// No DOM access here, so `npm test` can run all of it in Node.

export const DAY_MS = 86_400_000;
// Importance is 1–5 (it was 1–10 up to app v4; see convertImportance).
export const IMPORTANCE_MAX = 5;
export const DEFAULT_IMPORTANCE = 3;
export const DEFAULT_SETTINGS = { nowWindowDays: 1, importantMin: 4, doneRetentionDays: 7 };
export const SETTINGS_LIMITS = { nowWindowDays: [0, 14], importantMin: [2, IMPORTANCE_MAX], doneRetentionDays: [1, 30] };
// The Settings stepper for "Keep done items" moves along these values.
// 30 days keeps storage small: even 30 check-offs a day is ~900 done items,
// about a tenth of Safari's 5 MB storage limit.
export const RETENTION_STEPS = [1, 2, 3, 5, 7, 10, 14, 21, 30];
export const APP_VERSION = 'quadrant-v6'; // must equal CACHE_VERSION in sw.js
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

// ---- Item fields ---------------------------------------------------------
// One rule for what a saveable item is, shared by the sheet, the actions and
// the loader, so the app can never save something it then refuses to load.

export const NAME_MAX = 100; // UTF-16 code units, which is what String#length counts

// maxImportance is only ever 10 when reading data saved before v5.
export function validateItemFields({ name, dueDate, importance }, maxImportance = IMPORTANCE_MAX) {
  const trimmed = typeof name === 'string' ? name.trim() : '';
  if (trimmed.length < 1 || trimmed.length > NAME_MAX) return `name must be 1–${NAME_MAX} characters`;
  if (!isValidDateString(dueDate)) return 'bad dueDate';
  if (!Number.isInteger(importance) || importance < 1 || importance > maxImportance) return `importance must be 1–${maxImportance}`;
  return null;
}

// A 1–10 rating saved before v5, on the 1–5 scale: halved and rounded, but
// never across the threshold the owner had (oldMin). Important items land on
// 4–5 and the rest on 1–3, so with a threshold of 4 every item keeps its row.
export function convertImportance(old, oldMin) {
  const half = Math.round(old / 2);
  return old >= oldMin ? Math.max(half, 4) : Math.min(half, 3);
}

// Cuts a name to NAME_MAX code units without leaving half of an emoji behind.
// (Browsers disagree on how `maxlength` counts emoji, so the field is clamped too.)
export function clampName(s) {
  if (s.length <= NAME_MAX) return s;
  const cut = s.slice(0, NAME_MAX);
  const last = cut.charCodeAt(cut.length - 1);
  return last >= 0xd800 && last <= 0xdbff ? cut.slice(0, -1) : cut;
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
// same number of days for this session. It is never stored. It only works on
// a local dev server, so a link to the live site can't purge done items early.

export const devOverrideAllowed = hostname => hostname === 'localhost' || hostname === '127.0.0.1';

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

// ---- Labels --------------------------------------------------------------

const fmt = (dateStr, opts, locale) => new Intl.DateTimeFormat(locale, opts).format(parseLocalDate(dateStr));
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const range = (a, b) => (a === b ? String(a) : `${a}–${b}`);

export function compactDueLabel(dueDate, today, locale) {
  const d = daysUntil(dueDate, today);
  if (d < 0) return { text: `${-d}d late`, late: true };
  if (d === 0) return { text: 'Today', late: false };
  if (d === 1) return { text: 'Tmrw', late: false };
  const opts = d <= 6 ? { weekday: 'short' } : { month: 'short', day: 'numeric' };
  return { text: fmt(dueDate, opts, locale), late: false };
}

export function longDueLabel(dueDate, today, locale) {
  const d = daysUntil(dueDate, today);
  if (d === 0) return { text: 'Today', late: false };
  if (d === 1) return { text: 'Tomorrow', late: false };
  const base = fmt(dueDate, { weekday: 'short', month: 'short', day: 'numeric' }, locale);
  if (d < 0) return { text: `${base} · ${plural(-d, 'day')} late`, late: true };
  return { text: `${base} · in ${plural(d, 'day')}`, late: false };
}

export function formatHeaderDate(today, locale) {
  return fmt(today, { weekday: 'long', month: 'long', day: 'numeric' }, locale);
}

// ---- Importance guidance -------------------------------------------------

// One line per tile, 1 to 5.
const ANCHORS = [
  'Fine if it never happens.',
  'Nice to have. Skipping it costs little.',
  'Worth doing, but a delay barely matters.',
  'Moves a real goal forward or keeps a commitment.',
  'Real cost to you or someone else if it slips.',
];

export function anchorText(importance) {
  return ANCHORS[importance - 1];
}

export function nudgeText(items, { editingId, importance, settings }) {
  const others = items.filter(i => !i.completedAt && i.id !== editingId);
  const top = others.filter(i => i.importance >= settings.importantMin).length;
  if (importance < settings.importantMin || others.length < 4 || top / others.length <= 0.5) return null;
  return `${top} of ${others.length} active to-dos are already in the top row. Does this one belong there too?`;
}

// ---- Axis and settings copy ----------------------------------------------

export function axisLabels({ nowWindowDays: w, importantMin: t }) {
  return {
    soon: w === 0 ? 'today' : `today + ${w}d`,
    later: `${w + 1}+ days`,
    top: range(t, IMPORTANCE_MAX),
    bottom: range(1, t - 1),
  };
}

export function settingsCopy({ nowWindowDays: w, importantMin: t, doneRetentionDays: k }) {
  const { top, bottom } = axisLabels({ nowWindowDays: w, importantMin: t });
  return {
    windowValue: w === 0 ? 'Today only' : `Today + ${plural(w, 'day')}`,
    windowHelp: `Due in ${w + 1} or more days goes to Due later.`,
    thresholdValue: `${t} and up is important`,
    thresholdHelp: `Top row: ${top} · Bottom row: ${bottom}`,
    retentionValue: plural(k, 'day'),
    retentionHelp: `Done items delete themselves ${plural(k, 'day')} after you check them off.`,
  };
}

// The subtitle on each card in the Cards view, in place of the grid's axis labels.
export function cardSubtitle(q, settings) {
  const ax = axisLabels(settings);
  const row = q <= 2 ? `Important ${ax.top}` : `Less important ${ax.bottom}`;
  const col = q % 2 === 1 ? `Due ${ax.soon}` : `Due in ${ax.later}`;
  return `${row} · ${col}`;
}

export function stepRetention(days, dir) {
  const next = dir > 0 ? RETENTION_STEPS.find(s => s > days) : RETENTION_STEPS.findLast(s => s < days);
  return next ?? days;
}

export function shortenRetentionPrompt(count, days) {
  const they = count === 1 ? 'It was' : 'They were';
  return `Delete ${plural(count, 'done item')} now? ${they} checked off more than ${plural(days, 'day')} ago.`;
}

export function importPrompt(currentCount, backupCount) {
  return `Replace all ${plural(currentCount, 'current item')} with ${plural(backupCount, 'item')} from the backup?`;
}

// ---- Sorting -------------------------------------------------------------

const byImportanceDesc = (a, b) => b.importance - a.importance;
const byDueAsc = (a, b) => a.dueDate.localeCompare(b.dueDate);
const byCreatedAsc = (a, b) => a.createdAt.localeCompare(b.createdAt);

export const sortForBox = items => [...items].sort((a, b) => byImportanceDesc(a, b) || byDueAsc(a, b) || byCreatedAsc(a, b));
export const sortDone = items => [...items].sort((a, b) => Date.parse(b.completedAt) - Date.parse(a.completedAt));

// ---- List order ----------------------------------------------------------
// The List shows active items in the order of the items array (new ones are
// appended), so dragging a row is a move within that array. Returns a new
// array holding the same item objects; anything it can't do leaves the order alone.

export function moveBefore(items, id, beforeId) {
  const from = items.findIndex(i => i.id === id);
  if (from < 0 || id === beforeId) return [...items];
  if (beforeId !== null && !items.some(i => i.id === beforeId)) return [...items];
  const rest = items.filter((_, n) => n !== from);
  const to = beforeId === null ? rest.length : rest.findIndex(i => i.id === beforeId);
  return [...rest.slice(0, to), items[from], ...rest.slice(to)];
}

// ---- Done items ----------------------------------------------------------

const DEFAULT_RETENTION = DEFAULT_SETTINGS.doneRetentionDays;

export function purgeExpiredDone(items, now = new Date(), retentionDays = DEFAULT_RETENTION) {
  const cutoff = now.getTime() - retentionDays * DAY_MS;
  return items.filter(i => !i.completedAt || Date.parse(i.completedAt) > cutoff);
}

export function daysUntilDelete(completedAt, now, retentionDays = DEFAULT_RETENTION) {
  return Math.max(1, Math.ceil((Date.parse(completedAt) + retentionDays * DAY_MS - now.getTime()) / DAY_MS));
}

export function doneLabel(completedAt, now, retentionDays = DEFAULT_RETENTION, locale = undefined) {
  const day = new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric' }).format(new Date(completedAt));
  return `Done ${day} · deletes in ${plural(daysUntilDelete(completedAt, now, retentionDays), 'day')}`;
}

// ---- Midnight ------------------------------------------------------------

export function msUntilNextLocalMidnight(now) {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1) - now;
}
