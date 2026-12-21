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

## Left to the builder

The exact sheet animation with `<dialog>`, the icon rendering details (an opaque background, because iOS turns transparency black), the status-bar style, validation details for imports (such as duplicate ids and unknown fields) and anything else not covered here or in SPEC.md. Check these on the device in milestone 7.
