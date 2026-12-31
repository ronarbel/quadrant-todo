# Quadrant MVP: build notes (amendments to SPEC.md)

SPEC.md is the full design. This file records the changes and calls agreed on 2026-12-21, before building. Where this file and SPEC.md disagree, this file wins.

## Intent

A personal iPhone to-do app that sorts items into Pausch's four-quadrant grid by importance and due date and re-sorts them every day. It's for the owner's own use, costs nothing, and keeps data on the phone. See SPEC.md §1–2.

## Approaches

- **Chosen: plain HTML, CSS and ES-module JavaScript, with no build step** (SPEC.md as written).
- Rejected: a framework or bundler, because it adds dependencies and a build step, which goes against "as lightweight as possible".
- Rejected: a native app, because a free Apple ID means 7-day provisioning, which SPEC.md §2 rules out.

## Hosting and identity

- Public repo `ronarbel/quadrant-todo` on the owner's personal account, served by GitHub Pages from `main` at `/ (root)`. The app URL is `https://ronarbel.github.io/quadrant-todo/`.
- Commits use the repo-local email `7448754+ronarbel@users.noreply.github.com`. No work email and no work references in the repo.
- Claude creates the repo, pushes and enables Pages with `gh`, replacing SETUP.md §1, §3 and §4. Claude asks the owner before the first push, because that push makes the code public.
- The local folder is `~/scratch/quadrant`. The folder name doesn't matter, only the repo name does.

## Changes to SPEC.md

1. **Atomic updates (replaces the SPEC.md §9 `fetch` strategy).**
   - `install` precaches the full app shell into `CACHE_VERSION`, fetching each file with `{cache: 'reload'}` to skip GitHub Pages' 10-minute HTTP cache.
   - `fetch` serves same-origin GETs cache-first from the current version's cache, falling back to the network.
   - New code arrives only when `CACHE_VERSION` changes, and the whole set switches over at once.
   - No `skipWaiting`, so the update routine stays "open the app twice".
   - `activate` still deletes old caches and calls `clients.claim()`.
2. **CACHE_VERSION guard.**
   - A repo `CLAUDE.md` tells future Claude sessions to bump `CACHE_VERSION` whenever a shipped file changes.
   - A unit test fails if the app version shown in Settings doesn't match `CACHE_VERSION` in `sw.js`.
3. **Spec vs mockup: the spec decides behavior, the mockup decides look and wording.** Concretely:
   - Column labels use the mockup's wording: "**Due soon** · today + 1d" (or "· today") and "**Later** · 2+ days".
   - Delete and import confirmations use an in-app confirm card styled like the mockup, not `window.confirm()`. Error notices use the same card with a single OK button.
   - The Done section starts **collapsed** (spec), and keeps the mockup's footnote "Done items delete themselves 7 days after you check them off."
   - The header order, gear icon, slider end labels ("1 · trivial", "10 · critical"), relative date line under the date field, quadrant-tinted importance field and list-row layout (color dot in the sub-line) all follow the mockup.
4. **Save requires a due date as well as a name.** The iOS date picker can clear the field.
5. **Tests set their own time zone.** `npm test` runs `TZ=America/Los_Angeles node --test tests/`, so the results don't depend on the machine.
6. **`?today=` shifts the clock too.** "Now" moves by the same number of days, so purge and "deletes in N days" can be tested. Anything done in an override session is saved for real, which is fine on a desktop browser.
7. **Dark mode uses `@media (prefers-color-scheme: dark)` custom properties**, not the mockup's `light-dark()`, which needs a newer iOS than the 16.4 target.

## Changes agreed on 2026-12-26 (v2)

8. **"Update ready" bar (amends change 1).**
   - The page watches for a new service worker that has finished installing and is waiting. It checks on every launch and every time the app comes back to the foreground, because iOS resumes Home Screen apps without reloading them.
   - When one is waiting, a blue **Update ready · Tap to restart** bar appears above the tab bar. It never shows on the very first install.
   - Tapping it sends `skip-waiting` to the waiting worker, which has already cached the whole new version. The page reloads once the new worker takes control, so the switch is still all at once.
   - If you never tap it, nothing changes from before: the new version takes over on the next cold start.
   - `skipWaiting` is called only from that message handler.
9. **Done retention is a setting (replaces SPEC.md's `DONE_RETENTION_DAYS = 7`).**
   - It's stored as `settings.doneRetentionDays`, an integer from 1 to 30 with a default of 7. A stored blob or backup without it gets 7 on load, as SPEC.md §5 already says for missing settings keys.
   - In Settings, **Keep done items** is a stepper over 1, 2, 3, 5, 7, 10, 14, 21 and 30 days. A value between those steps, such as 12 from a backup, moves to the nearest step in the direction tapped.
   - Done-row labels ("deletes in N days") and the Done footnote follow the setting.
   - Shortening the window asks first if any done items would be deleted ("Delete N done items now?"). Cancel keeps the old value. Lengthening it never asks. This matches iOS's own "Keep Messages" setting.
   - **Why 30 days is the ceiling:** storage. The purge runs on every launch, resume and midnight, so stored data never grows past the window. At 30 check-offs a day, a 30-day window holds about 900 done items, around 0.5 MB or a tenth of Safari's 5 MB per-site limit. A full year at that pace would be about 3.5–4.6 MB, close enough to the limit that saves could fail. With 960 items the app still opens the Done list in about 50 ms in desktop Chrome.

## Changes agreed on 2026-12-29 (v4)

10. **Three views.**
    - The tab bar is **Quadrant · Cards · List**, and the header (title, date, settings and +) is the same in each.
    - The app always opens on Quadrant, as before. The last view used is not remembered.
11. **The List is in your own order (replaces SPEC.md §6.2's sort and §7.6 `sortForList`).**
    - Active items show in the order of the stored `items` array. New items are appended, so they land at the bottom. Existing items show in the order they were added. A restored item goes back to its old place, and an imported backup keeps its own order.
    - Each active row ends with a ≡ grip. Pressing and dragging the grip moves the row, and the other rows slide aside. The List scrolls when you drag near its top or bottom edge. Letting go saves the order; a cancelled touch saves nothing.
    - A drag starts only on the grip, so tapping a name still opens Edit and scrolling works from anywhere else.
    - There's no new field and no schema change. v3 reads v4's data unchanged, and v4 reads v3's.
    - The order is the List's alone. The grid boxes and the cards keep SPEC.md's `sortForBox` (most important first). Dragging never changes an item's quadrant (SPEC.md §14 still rules out moving items between boxes).
12. **Cards view.**
    - There are four full-width cards, one per quadrant, in the order 1 · Do now, 2 · Plan, 3 · Squeeze in, 4 · Someday. You swipe sideways between them, and they snap one card at a time. They don't wrap from 4 back to 1.
    - Each card has a large header (number, name and count) and a subtitle in place of the grid's axis labels, such as "Important 6–10 · Due today + 1d". It follows both settings.
    - Rows use the List's row style (long due label, importance, ✎) without the color dot or grip, and they're sorted like the grid boxes. An empty card says "Nothing here".
    - Page dots under the card show which card is showing, and tapping one jumps to that card.
    - Going to the Cards tab always starts on card 1. Resuming the app or any re-render keeps the current card.

## Changes agreed on 2026-12-30 (v5)

13. **Importance is 1–5, picked from five tiles (replaces SPEC.md §3.2, §5's importance rules and §6.3's slider and anchor table).**
    - Items are rated 1–5. New items start at 3.
    - The Importance threshold setting stays. Its range is now 2–5 and its default is 4, so "4 and up is important" and the rows read "Important · 4–5" and "Less important · 1–3".
    - In the sheet, five tiles in a row replace the slider and the big number. They're native radio buttons, so arrow keys and VoiceOver work. The picked tile takes the color of the quadrant the item would land in.
    - There's one anchor line per tile, shown under the tiles:
      1. Fine if it never happens.
      2. Nice to have. Skipping it costs little.
      3. Worth doing, but a delay barely matters.
      4. Moves a real goal forward or keeps a commitment.
      5. Real cost to you or someone else if it slips.
    - The end labels read "1 · trivial" and "5 · critical". The callout, the "How to rate importance" text, the nudge and the "Lands in" pill are unchanged.
14. **Stored data moves to `schemaVersion` 2.**
    - Version 1 data (app v1–v4, and their backup files) still loads. It's checked against the old rules (importance 1–10, threshold 2–10) and converted on the way in.
    - Each rating becomes `Math.round(old / 2)`, raised to at least 4 if it was at or above the old threshold, or capped at 3 if it wasn't. The threshold becomes 4, so every item keeps its row and quadrant. With the old default of 6: 1–2 → 1, 3–4 → 2, 5 → 3, 6–8 → 4, 9–10 → 5.
    - Nothing else changes: ids, names, dates, timestamps, the done state, the order and the other settings.
    - On the first v5 launch, the original text is copied once to `quadrant-todo.before-1to5` before the converted data is saved. The copy is never overwritten. If storage is too full for the copy, the launch replaces nothing, but the next save in that session writes the converted data without a copy. No item is lost either way; only the safety copy is missing. That takes about 2.5 MB of data.
    - Exports are version 2. App v4 and earlier can't read them, so going back to v4 would need a reverse conversion.
15. **New to-do opens at the top.**
    - The cause: iOS raises the keyboard only if focus happens inside the tap. Name was being focused while the sheet was still off-screen, mid-slide, so iOS scrolled the screen down to it.
    - Now the New to-do sheet appears in place at once and fully visible (no fade: iOS hides the cursor in a transparent field), and Name is focused with `preventScroll`. The Edit sheet still slides up. Every sheet slides down to close, and the sheet's own scroll is reset to the top each time it opens.
    - Backstop: if the keyboard still scrolls the page while Name has focus, the page scrolls back to the top.

16. **Each new version downloads under a version-specific URL.** The install fetches every file as `<file>?v=<CACHE_VERSION>` and stores it under its plain name. GitHub Pages' CDN can keep serving an old file for minutes after a push, even to `cache: 'reload'`, and an old `store.js` next to the new `logic.js` would set the saved list aside. A versioned URL is one the CDN has never cached. The install also refuses a `logic.js` that doesn't carry its own version, and tries again later.

## Changes agreed on 2026-12-30 (v6)

17. **An About sheet, opened from an ⓘ button just left of Settings.** It never opens by itself. It has the owner's welcome, "Why I made this" in the owner's exact words, and "Resources" (first called "Where the idea comes from") with three links that open outside the app:
    - Randy Pausch, "Time Management," University of Virginia, November 27, 2007: Carnegie Mellon's video on YouTube.
    - Dwight D. Eisenhower's address in Evanston, Illinois, August 19, 1954, where he quotes a former college president: "I have two kinds of problems, the urgent and the important…" (The American Presidency Project).
    - Stephen R. Covey, *The 7 Habits of Highly Effective People* (1989), which made the idea four quadrants. Pausch credits Covey for the grid (FranklinCovey's Habit 3 page).
    - No "how it works" or "how to use it" text: the owner wants the app itself to be clear enough without it.
    - Until the About page has been opened once, the ⓘ reads "Start here" in a soft blue box, so a new person sees it right away. Opening the page sets `quadrant-todo.about-seen`, a flag kept apart from the to-dos and backups. When the sheet closes, the button becomes the ⓘ for good. The box is sized so "Wednesday, September 30" stays on one line on a 375pt iPhone.
    - The welcome is "Welcome!" with "We're so glad to have you." below it in italic serif (New York on the iPhone).
    - "The four quadrants", between the story and the sources, is drawn in HTML in the app's colors and layout, with box 2 filled in. It is not FranklinCovey's image: theirs is copyrighted artwork, wouldn't follow dark mode, and VoiceOver can't read it. The quadrant names and example lists are FranklinCovey's, word for word, as the owner asked, along with their ringing-phone passage. One line credits them: "From FranklinCovey's Habit 3".
    - Covey's entry quotes FranklinCovey's "managing the compass" passage, the way Eisenhower's entry quotes him. Both passages are FranklinCovey's own wording, not quotes from Covey, so they're credited to FranklinCovey.
18. **The right column is "Due later"** (was "Later", SPEC.md §1). The Settings help line follows: "Due in 2 or more days goes to Due later."
19. **In the Home Screen app, the header starts 30px below the status-bar inset (was 6px).** iOS frosts a band under the status bar that fades out about 27pt below it, and it blurred the title and buttons. Measured from the owner's iPhone screenshot in December 2026; Safari keeps the old spacing.

## Left to the builder

The exact sheet animation with `<dialog>`, the icon rendering details (an opaque background, because iOS turns transparency black), the status-bar style, validation details for imports (such as duplicate ids and unknown fields) and anything else not covered here or in SPEC.md. Check these on the device in milestone 7.
