# Quadrant

A personal to-do app that sorts each item into a four-box grid by importance and due date: **1 · Do now**, **2 · Plan**, **3 · Squeeze in** and **4 · Someday**. Items move from right to left on their own as their due dates get closer. It's an installable web app for iPhone, hosted free on GitHub Pages. Your to-dos never leave your phone.

There are three views: **Quadrant** (the 2×2 grid), **Cards** (one quadrant at a time, swiped from 1 to 4) and **List** (your own order: drag the ≡ grip to rearrange). The ⓘ button (it says "Start here" until you first open it) opens a short About page: why it was made, the four quadrants, and links to the original sources.

The full spec is in [SPEC.md](SPEC.md), with build-time changes in [the build notes](docs/superpowers/specs/2026-12-21-quadrant-build-notes-design.md). [SETUP.md](SETUP.md) is the original click-by-click guide. Its steps 1–4 (repo, build, GitHub and Pages) were done by Claude Code instead.

**App URL:** https://ronarbel.github.io/quadrant-todo/

## Install on your iPhone

1. Open the app URL in **Safari**.
2. Tap **Share** (in iOS 26, tap **•••** next to the address bar first), then **Add to Home Screen**. Keep **Open as Web App** on and tap **Add**.
3. **Open Quadrant from the Home Screen icon, and add to-dos only there.** Safari tabs keep separate storage, so anything you add in a Safari tab won't show up in the app.
4. To check that it works offline, open the app once, turn on Airplane Mode, close the app and reopen it.

## Back up your to-dos

Your to-dos live only on the phone. **Deleting the Home Screen icon deletes them.** Every now and then, go to Settings → **Export backup** → *Save to Files*. To restore, use Settings → **Import backup**.

Don't rename the repo or change the GitHub username. The installed app points at this exact URL.

## Updating the app

1. Change the code and bump the version: `CACHE_VERSION` in `sw.js` and `APP_VERSION` in `src/logic.js` must match (`quadrant-v2`, `quadrant-v3`, …). `npm test` fails if they don't.
2. Push to `main`. GitHub Pages redeploys in a minute or two.
3. On the phone, open Quadrant (or switch back to it). Once the new version has downloaded, a blue **Update ready · Tap to restart** bar appears above the tabs. Tap it. If you don't, the update takes over the next time the app starts from scratch, for example after you swipe it away in the app switcher.
4. Settings shows the version at the bottom, so you can check which one you're on.

The update bar first appears in v2, so going from v1 to v2 still takes the old routine: swipe the app away, open it, wait a few seconds, then swipe it away and open it again.

## Working on it locally

- **Run it:** `python3 -m http.server 8000`, then open http://localhost:8000/.
- **Test a different day:** add `?today=YYYY-MM-DD`, for example http://localhost:8000/?today=2026-12-23. This only works on `localhost`, and anything you change in that session is saved for real in that browser.
- **Stale files:** once the service worker is installed, the browser serves cached files. Use DevTools → Application → Service workers → *Update on reload*, or a private window, while editing.
- **Tests:** `npm test` runs the unit tests in `tests/` with no dependencies, pinned to `TZ=America/Los_Angeles`.
- **Icons:** `node scripts/make-icons.mjs` regenerates `icons/*.png`.

## Deploy settings

GitHub Pages serves this repo from **Settings → Pages → Deploy from a branch → `main` / `(root)`**. The repo has to stay public for Pages to work on the free plan. It holds only app code, never your to-dos.
