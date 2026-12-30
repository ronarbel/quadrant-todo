# Quadrant: notes for Claude

- Read `SPEC.md` and `docs/superpowers/specs/2026-12-21-quadrant-build-notes-design.md` before changing behavior. The build notes win where the two differ. Ask before adding any dependency, build step or feature that isn't in the spec.
- **Any change to a shipped file** (`index.html`, `styles.css`, `manifest.webmanifest`, `sw.js`, `src/*` or `icons/*`) must bump `CACHE_VERSION` in `sw.js` and `APP_VERSION` in `src/logic.js` to the same new value (`quadrant-v2`, `quadrant-v3`, …). A new shipped file must also be added to `SHELL` in `sw.js`. `npm test` enforces both. Keep the `skip-waiting` message handler in `sw.js`: the "Update ready" bar depends on it, and a test checks for it.
- Keep `src/logic.js` and `src/store.js` free of DOM code. Run `npm test`, which pins `TZ=America/Los_Angeles`.
- Never use `new Date('YYYY-MM-DD')`. Use `parseLocalDate`. To test day changes, open `http://localhost:8000/?today=YYYY-MM-DD`; the override only works on localhost.
- Item names go into the page with `textContent`, never `innerHTML`.
- Importance is 1–5 (`schemaVersion` 2). Keep the version-1 conversion in `store.js` (1–10 ratings, `convertImportance`), because old backups and the `quadrant-todo.before-1to5` copy need it.
- The List's order is the order of `state.items`: new items are appended and a drag moves one entry (`moveBefore`). Filter `state.items`, but never sort it or rebuild it in a different order. Views that need another order (the grid, the cards) sort a copy.
- Git: commits use the repo-local GitHub no-reply email. Keep any work email or employer reference out of the repo. GitHub Pages deploys from `main` of `ronarbel/quadrant-todo`, which is public. Push only when the owner asks.
