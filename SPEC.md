# Quadrant — a four-quadrant to-do app (MVP spec)

> **For Claude Code:** Build exactly this MVP. No frameworks, no build step, no runtime dependencies. Plain HTML, CSS and ES-module JavaScript, hosted as static files. Ask before adding any dependency or any feature that isn't in this spec. Build in the milestone order in §12, and keep `src/logic.js` free of DOM code so it can be unit-tested with `node --test`.

---

## 1. Summary

Quadrant is a personal to-do app that sorts items into Randy Pausch's four-quadrant TODO grid, which he credited to Covey:

|                    | **Due soon** (left) | **Later** (right) |
|--------------------|---------------------|-------------------|
| **Important** (top) | **1 · Do now**      | **2 · Plan**      |
| **Less important** (bottom) | **3 · Squeeze in** | **4 · Someday** |

Each item has a name, a due date and an importance from 1 to 10. Importance sets the row (the y axis). Days until the due date set the column (the x axis). Each day, items move from right to left as their due dates get closer. The order to work through them is 1 → 2 → 3 → 4. Pausch's advice was to do important-but-not-urgent work (2) before urgent-but-unimportant work (3).

**Platform:** an installable web app (a PWA) that you open from the iPhone Home Screen. It's hosted free on GitHub Pages. It needs no Apple Developer account, no Mac, no App Store and no subscriptions, and it never expires.

---

## 2. Constraints

| Constraint | How the spec meets it |
|---|---|
| Runs on iPhone 14 or later | A PWA installed through Safari → Share → **Add to Home Screen**. It targets iOS 16.4+ Safari/WebKit. |
| Free Apple ID only, no developer account | No native app and no code signing, so the 7-day free-provisioning expiry doesn't apply. |
| No subscriptions or payments | GitHub Pages is free for **public** repos. All data stays on the phone. There's no server and no backend. |
| As lightweight as possible | Four JS modules, one CSS file, zero dependencies and no build step. |

---

## 3. Decisions made in this spec (review before building)

These choices go beyond what was specified. Change them here before handing the spec to Claude Code.

1. **The "Due soon" window is a setting.** The default is **today + tomorrow** (`nowWindowDays = 1`). Anything due in **2 or more days** goes in **Later**. The range is 0–14.
2. **The importance threshold is a setting.** The default is 6: items rated 6–10 are *Important* (top row) and items rated 1–5 are *Less important* (bottom row). The setting is `importantMin`, with a range of 2–10.
3. **The Add/Edit sheet guides your importance rating** (§6.3). It points out that the due date already covers urgency, gives a one-line description of what each value means as you slide, and offers a short guide you can expand. If more than half of your active items are already in the top row, a gentle nudge appears when you rate a new one into the top row too.
4. **Overdue items stay in the Due soon column**, in their row's box. They get a red "Nd late" label. There's no separate overdue box.
5. **Done items** leave the quadrant and move to a Done section in the List view. They can be restored. **They're permanently deleted 7 days after being marked done** (`DONE_RETENTION_DAYS = 7`).
6. **Every row has a check circle (○)** for marking an item done, along with the due date, importance and edit icon you asked for. Without it, completing an item would always take two taps.
7. **Data lives only on the phone**, in `localStorage`. There's no sync. iCloud/CloudKit isn't an option on a free Apple ID, and a server would cost money or upkeep.
8. **Export and Import (JSON) are in Settings.** This is the only backup, because deleting the Home Screen icon deletes the data. It's about 40 lines of code. Cut it if you want an even smaller MVP.
9. **The repo must be public.** GitHub Pages on the Free plan only works with public repos. This is safe because the repo holds only app code and no to-do data.
10. **There's no undo toast.** Restoring from the Done list covers accidental check-offs.

---

## 4. Platform and storage facts that affect the design

- **Storage is per app on iOS.** A Home Screen web app does *not* share `localStorage` with the same site open in a Safari tab. **Install first, then add items only in the Home Screen app.** Items added in a Safari tab won't appear in the installed app.
- **Eviction:** Safari clears storage for sites you haven't visited in 7 days, but Home Screen web apps keep their own usage counter, so normal use keeps the data. The app also calls `navigator.storage.persist()` on launch as a best effort.
- **No background execution.** iOS web apps can't run background jobs. The "daily update" isn't a job: an item's quadrant is computed from today's date every time the app renders (see §7.4).
- **No local notifications** without a push server, which would break the "free, no infrastructure" constraint. Reminders are out of scope.

---

## 5. Data model

All state is stored as one JSON blob in `localStorage` under the key `quadrant-todo`.

```json
{
  "schemaVersion": 1,
  "settings": {
    "nowWindowDays": 1,
    "importantMin": 6
  },
  "items": [
    {
      "id": "3f2b…",
      "name": "Renew passport",
      "dueDate": "2026-12-23",
      "importance": 8,
      "createdAt": "2026-12-21T20:50:00.000Z",
      "updatedAt": "2026-12-21T20:50:00.000Z",
      "completedAt": null
    }
  ]
}
```

| Field | Type | Rules |
|---|---|---|
| `id` | string | `crypto.randomUUID()` |
| `name` | string | Required. Trimmed, 1–100 characters. |
| `dueDate` | string | Required. A **local calendar date** in the form `YYYY-MM-DD`, with no time or time zone. Past dates are allowed; they make the item overdue. |
| `importance` | integer | Required, 1–10. The default for new items is 5. |
| `createdAt`, `updatedAt` | ISO timestamp | Set by the app. |
| `completedAt` | ISO timestamp or `null` | `null` means active. Restoring an item sets it back to `null`. |
| `settings.nowWindowDays` | integer | 0–14, default 1. 0 means today only. Items due in `nowWindowDays + 1` or more days go in Later. |
| `settings.importantMin` | integer | 2–10, default 6. Items rated `importantMin`–10 go in the top row and items rated 1–(`importantMin` − 1) go in the bottom row. |

If a stored blob is missing a settings key (for example, one saved by an earlier build), fill in the default for that key on load.

**Persistence rules**

- Load on boot. If the key is missing, start with `{schemaVersion: 1, settings: {nowWindowDays: 1, importantMin: 6}, items: []}`.
- If the stored JSON is corrupt or fails validation, **do not overwrite it**. Copy it to `quadrant-todo.corrupt-<timestamp>`, start empty, and show a one-time alert.
- Save the whole blob after every change. Wrap the save in try/catch and alert on failure.
- `schemaVersion` exists so future migrations can run in `store.js`. The MVP has no migrations.

---

## 6. Screens

The app has two tabs in a bottom tab bar, **Quadrant** and **List**. The header holds the app title, a **+** button (add item) and a **⚙︎** button (settings). Use `<dialog>` elements for the add, edit and settings sheets.

### 6.1 Quadrant view (home)

- A 2×2 grid fills the space between the header and the tab bar. Each box scrolls on its own if its list overflows.
- Thin axis labels:
  - Above the grid: **"Due soon (today + 1 day)"** on the left and **"Later"** on the right. The left label reflects the current setting, e.g. "Due soon (today)" or "Due soon (today + 3 days)".
  - A vertical label in a narrow left gutter for each row: **"Important · 6–10"** on the top row and **"Less important · 1–5"** on the bottom row. The ranges reflect the importance threshold setting.
- **Box header:** the quadrant number, name and item count, e.g. `1 · Do now  (3)`.
- **Box color:** each box has a tinted background and an accent border in its quadrant color (see §8). An item's color always comes from the box it's in, so items change color as they cross into a new box.
- **Sort within a box:** importance descending, then due date ascending, then `createdAt` ascending.
- **Empty box:** show a muted line such as "Nothing here".

**Item row (compact, because each box is about 190pt wide on an iPhone 14):**

```
[○]  Renew passport (wraps, max 2 lines, then …)
     Tomorrow  [9]                     [✎]
```

The edit icon sits on the second line, so the name gets the full width of the box.

- `○`: marks the item done (sets `completedAt = now`). The row leaves the quadrant immediately.
- Due label: see §7.3.
- Importance: shown as a small numeric badge.
- `✎`: opens the Edit sheet. Tapping the row text also opens Edit.
- Every tap target is at least 44×44pt.

### 6.2 List view

- **Active section** ("Active (n)"): all active items sorted by due date ascending, then importance descending, then `createdAt` ascending.
  - Row: `[○]` · a 10pt color dot for the item's current quadrant · name · long due label (e.g. "Wed, Dec 23 · in 2 days") · importance badge · `[✎]`.
- **Done section** ("Done (n)"), collapsed by default and expanded by tapping the header. Sorted by most recently completed first.
  - Row: name in muted strikethrough · "Done Dec 20 · deletes in 6 days" · a **Restore** button · a **Delete** button (with a confirm prompt).
  - Restore sets `completedAt = null`. The item goes back to whichever quadrant it belongs in today.
- Empty state: "No to-dos yet. Tap + to add one."

### 6.3 Add / Edit sheet

| Field | Control | Default |
|---|---|---|
| Name | `<input type="text" maxlength="100">`, autofocused on Add | empty |
| Due date | `<input type="date">` (opens the native iOS picker) | today |
| Importance | `<input type="range" min="1" max="10" step="1">` with a large live value readout | 5 |

- **Importance guidance**, directly under the slider. This is the main defense against rating everything as important. The copy:
  - **Anchor line.** It changes as the slider moves and describes consequences only, so it stays accurate whatever the threshold is set to:

    | Value | Anchor text |
    |---|---|
    | 1–2 | Fine if it never happens. |
    | 3–4 | Nice to have. Skipping it costs little. |
    | 5 | Worth doing, but a delay barely matters. |
    | 6–7 | Moves a real goal forward or keeps a commitment. |
    | 8–9 | Real cost to you or someone else if it slips. |
    | 10 | Drop other things for this. |

  - **Callout (always visible):**
    > **Rate the stakes, not the deadline.** The due date already handles urgency. Importance is what happens if this never gets done.
  - **Expandable "How to rate importance"** (a `<details>` element, closed by default). The ranges in brackets come from the threshold setting:
    > **Top row ([6]–10):** it moves a real goal forward, keeps a promise someone is counting on, or costs you money, health or trust if it slips.
    > **Bottom row (1–[5]):** errands, busywork, nice-to-haves and other people's urgent requests. Batch them, hand them off or drop them.
    > **Quick test:** a month from now, will it matter that you did this?
  - **Nudge (conditional).** Show it only when (a) the slider is at or above the threshold, (b) there are at least 4 other active items, and (c) more than half of those other items are already in the top row. Text: *"6 of 11 active to-dos are already in the top row. Does this one belong there too?"* It's informational only and never blocks Save.
- **Live placement preview** under the guidance, e.g. *"Lands in **1 · Do now**"*, shown as a pill in that quadrant's color. It updates as you change the date or importance, which shows how the grid works.
- Buttons: **Cancel** and **Save**. Save is disabled until the name is non-empty after trimming.
- Edit mode adds **Mark done** and **Delete**. Delete asks for confirmation with `confirm("Delete this item?")`.
- All inputs use `font-size: 16px` or larger, so iOS doesn't zoom in on focus.

### 6.4 Settings sheet

- **Due soon window:** "Due soon includes today + [ N ] days", with − and + steppers (0–14, default 1). A helper line reads "Due in N+1 or more days goes to Later." Changes apply immediately and re-render the grid.
- **Importance threshold:** "[ 6 ] and up is Important", with − and + steppers (2–10, default 6). A helper line reads "Top row: 6–10 · Bottom row: 1–5." Changes apply immediately and re-render the grid.
- **Export backup:** builds `quadrant-backup-YYYY-MM-DD.json`. If `navigator.canShare({ files })` is true, use `navigator.share({ files })` to open the iOS share sheet (Save to Files, AirDrop and so on). Otherwise fall back to a downloaded `<a download>` link.
- **Import backup:** a file input that accepts `.json`. Validate the whole file against §5. If it's valid, ask *"Replace all N current items with M items from the backup?"* and replace everything on confirmation. If it's invalid, show an alert and change nothing.
- Footer: the app version, which matches `CACHE_VERSION` in `sw.js`.

---

## 7. Core logic (`src/logic.js`, pure, no DOM)

### 7.1 Dates (the main correctness risk)

Due dates are local calendar dates. **Never call `new Date("YYYY-MM-DD")`.** JavaScript parses that string as UTC midnight, which is the previous evening in Pacific time, so due dates would be off by one day. (Verified: in `America/Los_Angeles`, `new Date('2026-12-21').getDate()` returns `20`.)

Reference implementation, tested in `America/Los_Angeles`, including both DST transitions:

```js
const DAY_MS = 86_400_000;
export const DEFAULT_SETTINGS = { nowWindowDays: 1, importantMin: 6 };
export const DONE_RETENTION_DAYS = 7;

export function toLocalDateString(d) {            // Date -> "YYYY-MM-DD" (local)
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function parseLocalDate(s) {               // "YYYY-MM-DD" -> local midnight
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function daysUntil(dueDate, today) {       // negative = overdue
  // Math.round absorbs 23h/25h DST days
  return Math.round((parseLocalDate(dueDate) - parseLocalDate(today)) / DAY_MS);
}
```

### 7.2 Quadrant assignment

```js
export function quadrantOf(item, today, { nowWindowDays, importantMin }) { // active items only
  const soon = daysUntil(item.dueDate, today) <= nowWindowDays; // overdue counts as soon
  const important = item.importance >= importantMin;
  if (important) return soon ? 1 : 2;
  return soon ? 3 : 4;
}
```

| Today = Dec 21, window = 1, threshold = 6 | Importance | Quadrant |
|---|---|---|
| Due Dec 21 (today) | 8 | 1 · Do now |
| Due Dec 22 (tomorrow) | 6 | 1 · Do now |
| Due Dec 23 (in 2 days) | 6 | 2 · Plan |
| Due Dec 23 (in 2 days) | 5 | 4 · Someday |
| Due Dec 19 (2 days late) | 3 | 3 · Squeeze in |
| Due Dec 30 | 9 | 2 · Plan |

### 7.3 Labels

| Days until due (`d`) | Compact label (quadrant row) | Long label (list row) |
|---|---|---|
| `d < 0` | `{-d}d late` (red) | `Fri, Dec 19 · {-d} days late` (red) |
| `d = 0` | `Today` | `Today` |
| `d = 1` | `Tmrw` ("Tomorrow" doesn't fit next to the badge in a 390pt-wide grid) | `Tomorrow` |
| `2 ≤ d ≤ 6` | weekday, e.g. `Wed` | `Wed, Dec 23 · in {d} days` |
| `d ≥ 7` | `Dec 28` | `Mon, Dec 28 · in {d} days` |

Format dates with `Intl.DateTimeFormat` using the device locale. Use "1 day" (singular) where it applies.

### 7.4 The daily update

Nothing is stored per quadrant. On every render, the app computes `today = toLocalDateString(new Date())` (or the dev override below) and assigns each item's quadrant again. Re-render and purge (§7.5) on:

1. App boot.
2. `visibilitychange` when the page becomes `visible`, and on `pageshow`. iOS often resumes a suspended web app without reloading it.
3. A timer set to the next local midnight plus 1 second. Re-arm it after it fires, and again after each resume, because timers drift or pause while the app is suspended.

**Dev override:** if the URL has `?today=YYYY-MM-DD`, use that date as "today" for this session only and never store it. This lets you test day rollovers in a desktop browser.

### 7.5 Auto-deleting done items

```js
export function purgeExpiredDone(items, now = new Date()) {
  const cutoff = now.getTime() - DONE_RETENTION_DAYS * DAY_MS;
  return items.filter(i => !i.completedAt || Date.parse(i.completedAt) > cutoff);
}
```

- Run it at the same moments as §7.4, and save if anything was removed.
- An item done at exactly 7×24h ago is removed. One done 1 second more recently is kept (verified).
- The "deletes in N days" label is `Math.max(1, Math.ceil((completedAt + 7d − now) / 1 day))`.

### 7.6 Sorting

- `sortForBox`: importance descending → `dueDate` ascending → `createdAt` ascending.
- `sortForList` (active): `dueDate` ascending → importance descending → `createdAt` ascending.
- `sortDone`: `completedAt` descending.

---

## 8. Visual design

**Visual reference:** `design/mockup.html` is a clickable, single-file mockup with in-memory sample data. Match its layout, spacing, colors, copy and interactions. Don't copy its code structure, which is a throwaway prototype. Build the real app from the module layout in §10.

- **Type scale (compact):**

  | Element | Size and weight |
  |---|---|
  | App title | 26px, 800 |
  | Header date | 13px |
  | Box header | 13px, 700 |
  | Item name in a box | 13px, 600 |
  | Item meta (due label, importance badge, count) | 12px |
  | Column and row axis labels | 12px |
  | List-view item name | 14px |
  | List-view sub-line | 12px |
  | Tab labels | 11px |
  | Form inputs | 16px or larger, so iOS doesn't zoom |

- **Compact spacing:** 6px grid gap, 4px between item rows, about 6px row padding, 19px check circles and number pills, and 14px box corner radius. Check circles and edit icons keep a 44pt tap target through an invisible `::after` hit area.
- Use the system font stack (`-apple-system, system-ui, sans-serif`). Support light and dark mode with CSS custom properties and `prefers-color-scheme`.
- Quadrant colors. The accent is used for borders, color dots, check circles and header pills. Text keeps the default foreground color for contrast.

| Quadrant | Accent | Light tint | Dark tint |
|---|---|---|---|
| 1 · Do now | `#D93F3F` red | `#FDECEC` | `#3A1C1C` |
| 2 · Plan | `#2F6FDB` blue | `#EAF1FD` | `#17243D` |
| 3 · Squeeze in | `#C98A0B` amber | `#FDF5E3` | `#352A12` |
| 4 · Someday | `#6B7280` slate | `#F1F2F4` | `#24262B` |

- The overdue label uses the Q1 red in both themes.
- Respect safe areas with `env(safe-area-inset-top/bottom/left/right)` padding on the header and tab bar.
- Lock the layout to portrait. A landscape grid is out of scope, but the layout shouldn't break if the phone rotates.
- Keep motion minimal: a short fade or slide when a row leaves a box. Respect `prefers-reduced-motion`.

---

## 9. PWA setup

**`index.html` head**

```html
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#ffffff" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#111111" media="(prefers-color-scheme: dark)">
<meta name="apple-mobile-web-app-title" content="Quadrant">
<meta name="apple-mobile-web-app-status-bar-style" content="default">
<link rel="manifest" href="manifest.webmanifest">
<link rel="apple-touch-icon" href="icons/apple-touch-icon-180.png">
```

**`manifest.webmanifest`**: `name` "Quadrant", `short_name` "Quadrant", `start_url` "./", `scope` "./", `display` "standalone", `orientation` "portrait", `background_color` and `theme_color`, and PNG icons at 192 and 512. **Use relative URLs throughout**, because GitHub Pages serves a project site under `/<repo-name>/`.

**Icons:** PNG only. iOS ignores SVG in `apple-touch-icon`. Generate them with `scripts/make-icons.mjs`, which uses only Node built-ins (`zlib` for PNG encoding). The design is a 2×2 grid of the four accent colors with rounded gaps. Output sizes are 180, 192 and 512. Commit the PNGs.

**`sw.js`** (at the repo root, so its scope covers the whole app):
- Use `const CACHE_VERSION = 'quadrant-v1'`. **Bump it whenever any shipped file changes.**
- `install`: precache the app shell (`./`, `index.html`, `styles.css`, `src/*.js`, `manifest.webmanifest`, `icons/*`).
- `activate`: delete caches whose names don't match `CACHE_VERSION`, then call `clients.claim()`.
- `fetch`: use stale-while-revalidate for same-origin GET requests. Serve from cache, refresh the cache in the background, and pick up the new version on the next launch. Don't force a reload mid-session, because that could lose an open form.
- The app works fully offline after the first load.

---

## 10. File structure

```
quadrant-todo/
├── index.html
├── styles.css
├── manifest.webmanifest
├── sw.js
├── .nojekyll                 # serve files as-is on GitHub Pages
├── package.json              # {"type":"module","private":true,"scripts":{"test":"node --test tests/"}} — zero deps
├── src/
│   ├── main.js               # boot, SW registration, event wiring, refresh/purge triggers, midnight timer
│   ├── logic.js              # pure: dates, quadrantOf, labels, sorting, purge (no DOM)
│   ├── store.js              # load/validate/save, corrupt-data quarantine, export/import
│   └── ui.js                 # render quadrant + list, sheets, settings
├── icons/
│   ├── apple-touch-icon-180.png
│   ├── icon-192.png
│   └── icon-512.png
├── scripts/
│   └── make-icons.mjs
├── tests/
│   └── logic.test.mjs
├── design/
│   └── mockup.html           # visual reference only; not shipped or cached by sw.js
└── README.md                 # deploy + install steps from §13
```

---

## 11. Acceptance criteria

**Quadrant**
- [ ] With the default settings, an item due today or tomorrow appears in the left column, and an item due in 2 or more days appears in the right column.
- [ ] With the default settings, importance 6–10 puts an item in the top row and 1–5 in the bottom row.
- [ ] Each box shows its own color, its number and name, and its item count. Items are sorted by importance with the highest first.
- [ ] Each row shows a check circle, the name, the due label, the importance and an edit icon.
- [ ] Overdue items show a red "Nd late" label in the Due soon column.
- [ ] Given today = Dec 21, an item due Dec 23 at importance 7 sits in **2 · Plan**. If you change the date to Dec 22 (via `?today=2026-12-22` or by waiting a day) and reopen the app, it sits in **1 · Do now**. No action is needed.
- [ ] If the app stays open across midnight, it re-renders within a few seconds of midnight. If it's resumed from the background on a new day, it re-renders right away.

**Items**
- [ ] You can add an item with a name, a due date and an importance of 1–10. The item can't be saved with an empty name.
- [ ] Editing any field moves the item to its new quadrant as soon as you tap Save.
- [ ] The placement preview in the sheet matches where the item actually lands.
- [ ] The anchor line changes as the slider moves. The "Rate the stakes" callout is always visible, and "How to rate importance" expands and shows ranges that match the current threshold.
- [ ] The top-row nudge appears only under the conditions in §6.3 and never blocks Save.
- [ ] Delete removes the item after a confirmation.

**List and Done**
- [ ] The List view shows all active items by due date, each with a color dot for its current quadrant.
- [ ] Marking an item done, from either view, moves it to the Done section with "deletes in N days".
- [ ] Restore puts the item back in the quadrant it belongs to today.
- [ ] A done item is permanently removed once 7 days have passed since it was completed (checked on launch, resume or midnight).

**Settings and data**
- [ ] Changing the Due soon window re-buckets items immediately and updates the column label.
- [ ] Changing the importance threshold re-buckets items immediately and updates the row labels and the guidance ranges.
- [ ] Both settings survive a relaunch.
- [ ] Data survives force-quitting the app and restarting the phone.
- [ ] Export makes a JSON file through the share sheet. Importing that file into an emptied app restores every item and the settings.
- [ ] Importing an invalid file changes nothing and shows an error.

**PWA**
- [ ] Add to Home Screen gives the custom icon and opens full screen, with no Safari chrome.
- [ ] The app opens and works in Airplane Mode after the first launch.
- [ ] The layout respects the notch or Dynamic Island and the home indicator on iPhone 14, 14 Pro and Pro Max widths (390, 393 and 430pt).

**Unit tests (`node --test`, run under `TZ=America/Los_Angeles`)**
- [ ] `daysUntil` is correct across 2026-11-01 (fall back) and 2027-03-14 (spring forward).
- [ ] At 11:30 pm local, `toLocalDateString` still returns today.
- [ ] `quadrantOf` matches every row of the table in §7.2, plus `nowWindowDays` = 0 and 3 and `importantMin` = 2, 8 and 10.
- [ ] A settings blob missing `importantMin` loads with the default of 6.
- [ ] `purgeExpiredDone` handles the exact boundary (7d removed, 7d − 1s kept).
- [ ] The labels and all three sort orders behave as specified.

---

## 12. Build order (milestones)

1. **Logic:** `src/logic.js` and `tests/logic.test.mjs`, with all tests passing.
2. **Store:** `src/store.js` (load, validate, save, quarantine corrupt data).
3. **Quadrant view and Add/Edit sheet:** the usable core of the app.
4. **List view and Done section** with restore, delete and auto-purge.
5. **Settings:** the window stepper, then export and import.
6. **PWA:** the manifest, the icon script and PNGs, `sw.js`, and safe-area polish.
7. **README and deploy.** Walk through the acceptance criteria in a desktop browser using `?today=`, then on the iPhone.

Run it locally with any static server on `localhost`, e.g. `python3 -m http.server`. Service workers work on `localhost` without HTTPS.

---

## 13. Deploy and install (README content)

The full click-by-click guide is in `SETUP.md`. The short version for the README:

1. Create a **public** GitHub repo named `quadrant-todo` and push the code.
2. In the repo, go to **Settings → Pages → Build and deployment**: Source **Deploy from a branch**, Branch **main**, folder **/ (root)**, then **Save**.
3. Wait about a minute, then open `https://<your-username>.github.io/quadrant-todo/` in **Safari** on the iPhone.
4. Tap **Share → Add to Home Screen**, keep **Open as Web App** on (iOS 26), then tap **Add**.
5. **Open Quadrant from the Home Screen icon, and add items only there.** Items added in a Safari tab are stored separately and won't appear in the app.
6. To update the app: push changes with `CACHE_VERSION` bumped, then open the app twice. The first launch downloads the update and the second launch uses it.
7. Back up now and then with Settings → Export. Deleting the Home Screen icon deletes all of your to-dos.

---

## 14. Out of scope for the MVP

Notifications and reminders · sync across devices, iCloud or accounts · recurring items · due times (dates only) · notes, tags or projects · search or filters · dragging items between boxes (placement comes only from date and importance) · undo toast · landscape layout · iPad or desktop layouts · analytics.

**Candidates for after the MVP:** a manual "pin to quadrant" override · recurring items · a weekly review screen · a cheap free-tier sync option, such as a JSON file in a private GitHub Gist.
