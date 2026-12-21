# Quadrant setup: from GitHub repo to iPhone

**Time:** about 45 minutes, most of it Claude Code building. **Cost:** $0.
**No terminal typing.** GitHub Desktop handles git with buttons, and Claude Code runs any commands itself (you just approve them).

**You need:**
- A **personal** GitHub account (free). Use your own, not a work organization.
- A computer with **Claude Code** and **GitHub Desktop** (free, from desktop.github.com).
- Your iPhone with **Safari**.
- `SPEC.md` and `mockup.html` from our chat.

---

## 1. Create the project folder (5 min)

1. Install GitHub Desktop and sign in with your personal GitHub account.
   - Mac: **GitHub Desktop → Settings → Accounts**
   - Windows: **File → Options → Accounts**
2. Choose **File → New Repository…**
   - **Name:** `quadrant-todo`
   - **Local path:** anywhere you like (the default `Documents/GitHub` is fine)
   - Leave **Initialize this repository with a README** unchecked, and leave **Git ignore** and **License** set to *None*.
   - Click **Create Repository**.
3. In Finder or Explorer, open the new `quadrant-todo` folder and:
   - put `SPEC.md` at the top level
   - make a folder named `design` and put `mockup.html` in it

```
quadrant-todo/
├── SPEC.md
└── design/
    └── mockup.html
```

---

## 2. Build it with Claude Code (20–40 min)

1. Open Claude Code in the `quadrant-todo` folder.
2. Paste this prompt:

```
Read SPEC.md and build the Quadrant MVP exactly as specified, using design/mockup.html as the visual reference. Work through the milestones in §12 in order. Run the unit tests with TZ=America/Los_Angeles after milestone 1 and again at the end. Make a git commit after each milestone. Don't add any dependencies. When you're done, start a local static server and give me the URL, then list anything in §11 you couldn't verify.
```

3. Approve commands as Claude Code asks. It will run the tests, generate the icons and start a local server.
4. **Check it on your computer.** Open the `localhost` URL it gives you and compare the result with the mockup. To test the daily shift, add `?today=` with a date two days ahead to the end of the URL, for example `http://localhost:8000/?today=2026-12-23`, and confirm that items move left.

If something looks off, tell Claude Code what you see. It's much easier to fix things now than after the app is on your phone.

---

## 3. Put the code on GitHub (5 min)

1. Switch to GitHub Desktop. Claude Code's commits appear under the **History** tab.
2. Click **Publish repository** (top bar).
3. In the dialog:
   - **Name:** `quadrant-todo`
   - **Uncheck "Keep this code private."** GitHub Pages only works with public repos on the free plan. Your to-dos are never in the repo; they stay on your phone.
   - Click **Publish repository**.
4. Choose **Repository → View on GitHub** to open it in your browser.

---

## 4. Turn on GitHub Pages (3 min)

1. On the repo's GitHub page, click **Settings** (top tabs), then **Pages** (left sidebar, under *Code and automation*).
2. Under **Build and deployment**:
   - **Source:** *Deploy from a branch*
   - **Branch:** `main`, folder `/ (root)`
   - Click **Save**.
3. Wait 1–2 minutes, then refresh the page. A banner should say **"Your site is live at https://YOUR-USERNAME.github.io/quadrant-todo/"**. You can watch progress in the **Actions** tab, where a run called *pages build and deployment* turns green when it's done.
4. Open that URL on your computer to confirm the app loads.

---

## 5. Install it on your iPhone (2 min)

1. Get the URL onto your phone without typing it: AirDrop it, or text or email it to yourself. **Open it in Safari.**
2. Tap **Share**. In iOS 26's default Safari layout, tap **•••** next to the address bar first, then **Share**.
3. Scroll down and tap **Add to Home Screen**.
4. Make sure **Open as Web App** is **on** (it's on by default in iOS 26), keep the name *Quadrant*, and tap **Add**.
5. **Open Quadrant from the new Home Screen icon.** It should fill the screen with no Safari address bar.
6. **Close the Safari tab you used. From now on, add to-dos only in the Home Screen app.** Safari and the Home Screen app keep separate storage, so anything you add in Safari won't appear in the app.
7. Test offline: with the app open once, turn on Airplane Mode, swipe the app closed and reopen it. It should still work.

---

## 6. Make changes later

1. Ask Claude Code for the change, and **always end the request with "bump CACHE_VERSION."** For example: *"Make the Squeeze in color teal. Bump CACHE_VERSION."*
2. In GitHub Desktop, commit if Claude Code didn't, then click **Push origin**.
3. Wait 1–2 minutes for the green check in GitHub's **Actions** tab.
4. On the iPhone, open Quadrant, swipe it closed and open it again. The first launch downloads the update and the second launch shows it.

---

## 7. Keep your data safe

- **Back up now and then:** Settings → **Export backup** → *Save to Files*. Do this before any reinstall too.
- **Deleting the Home Screen icon deletes all your to-dos.** To reinstall: export, delete the icon, add it again from Safari, then **Import backup**.
- **Don't rename the repo or change your GitHub username.** The installed app points at that exact URL. If you have to change either, export first, then reinstall and import.

---

## Troubleshooting

| What you see | What to do |
|---|---|
| The Pages URL shows **404** | Wait 2 minutes. Check that Settings → Pages is set to `main` and `/ (root)`, and that `index.html` sits at the top level of the repo, not in a subfolder. |
| The Pages settings only offer an **upgrade** | The repo is private. Go to Settings → General → *Danger Zone* → **Change visibility** → Public. |
| The Home Screen icon is a letter or a screenshot, not the 2×2 grid | The icon files are missing or at the wrong path. Ask Claude Code to check `icons/apple-touch-icon-180.png` and the `<link rel="apple-touch-icon">` tag, then push. Export a backup, delete the icon and add it again. |
| The app opens with Safari's toolbars | *Open as Web App* was off. Export a backup, delete the icon and add it again with the toggle on. |
| My to-dos are gone | You probably added them in a Safari tab rather than the Home Screen app, or the icon was deleted. Import your latest backup. |
| A change doesn't show up | Check that CACHE_VERSION was bumped and the Actions run is green. Then fully close and reopen the app twice. |
| Due dates are off by one day | Tell Claude Code: "Due dates are off by one day. Check §7.1 of SPEC.md: never use `new Date('YYYY-MM-DD')`." |
