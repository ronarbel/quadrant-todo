// Rendering and interaction. Reads state through `app` and changes it only
// through `app.actions`. Item names always go in with textContent.

import {
  QUADRANT_NAMES, quadrantOf, sortForBox, sortDone, compactDueLabel, longDueLabel, doneLabel,
  axisLabels, formatHeaderDate, anchorText, nudgeText, isValidDateString, SETTINGS_LIMITS, settingsCopy, importPrompt,
  validateItemFields, clampName, stepRetention, shortenRetentionPrompt, purgeExpiredDone, cardSubtitle, DEFAULT_IMPORTANCE,
} from './logic.js';
import { exportJson, parseState, backupFileName } from './store.js';
import { enableReorder } from './drag.js';

const TICK = '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
const GRIP = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M5 8h14M5 12h14M5 16h14"/></svg>';
const PEN = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/></svg>';
const FADE_MS = 240;
const SHEET_MS = 280;

const $ = id => document.getElementById(id);
const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// Small element builder. `html` is only ever given the static SVG strings above.
function el(tag, props = {}, ...children) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k === 'html') e.innerHTML = v;
    else e.setAttribute(k, v);
  }
  e.append(...children);
  return e;
}

export function initUI(app) {
  let tab = 'q'; // 'q' Quadrant, 'c' Cards, 'l' List. The app always opens on Quadrant.

  function activeByQuadrant() {
    const { items, settings } = app.getState();
    const today = app.today();
    const groups = { 1: [], 2: [], 3: [], 4: [] };
    for (const i of items) if (!i.completedAt) groups[quadrantOf(i, today, settings)].push(i);
    return groups;
  }

  // ---- Quadrant view ----
  function boxRow(item, today) {
    const due = compactDueLabel(item.dueDate, today);
    return el('div', { class: 'it', 'data-id': item.id },
      el('button', { type: 'button', class: 'ck', 'data-act': 'done', 'aria-label': `Mark ${item.name} done`, html: TICK }),
      el('div', { class: 'tx' },
        el('div', { class: 'nm', 'data-act': 'edit', text: item.name }),
        el('div', { class: 'mt' },
          el('span', { class: due.late ? 'late' : '', text: due.text }),
          el('span', { class: 'imp', 'aria-label': `Importance ${item.importance}`, text: String(item.importance) }),
          el('button', { type: 'button', class: 'ed', 'data-act': 'edit', 'aria-label': `Edit ${item.name}`, html: PEN }))));
  }

  const setAxis = (id, bold, rest) => $(id).replaceChildren(el('b', { text: bold }), ` · ${rest}`);

  function renderQuadrant() {
    const { settings } = app.getState();
    const today = app.today();
    const groups = activeByQuadrant();
    for (const q of [1, 2, 3, 4]) {
      const box = $(`b${q}`), list = sortForBox(groups[q]);
      box.querySelector('.ct').textContent = list.length;
      box.querySelector('.ls').replaceChildren(...(list.length
        ? list.map(i => boxRow(i, today))
        : [el('p', { class: 'em', text: 'Nothing here' })]));
    }
    const ax = axisLabels(settings);
    setAxis('cl1', 'Due soon', ax.soon);
    setAxis('cl2', 'Due later', ax.later);
    setAxis('rl1', 'Important', ax.top);
    setAxis('rl2', 'Less important', ax.bottom);
  }

  // ---- List view (also the row style of the Cards view) ----
  let doneOpen = false;

  function listRow(item, today, settings, { grip = false } = {}) {
    const due = longDueLabel(item.dueDate, today);
    const row = el('div', { class: `lr q${quadrantOf(item, today, settings)}`, 'data-id': item.id },
      el('button', { type: 'button', class: 'ck', 'data-act': 'done', 'aria-label': `Mark ${item.name} done`, html: TICK }),
      el('div', { class: 'lt' },
        el('div', { class: 'nm', 'data-act': 'edit', text: item.name }),
        el('div', { class: 'sub' }, el('i', { class: 'dot', 'aria-hidden': 'true' }), el('span', { class: due.late ? 'late' : '', text: due.text }))),
      el('span', { class: 'imp', 'aria-label': `Importance ${item.importance}`, text: String(item.importance) }),
      el('button', { type: 'button', class: 'ed', 'data-act': 'edit', 'aria-label': `Edit ${item.name}`, html: PEN }));
    if (grip) row.append(el('button', { type: 'button', class: 'gr', tabindex: '-1', 'aria-label': `Drag to reorder ${item.name}`, html: GRIP }));
    return row;
  }

  function doneRow(item, now, retentionDays) {
    return el('div', { class: 'lr dn', 'data-id': item.id },
      el('div', { class: 'lt' }, el('div', { class: 'nm', text: item.name }), el('div', { class: 'sub', text: doneLabel(item.completedAt, now, retentionDays) })),
      el('button', { type: 'button', class: 'tbtn', 'data-act': 'restore', 'aria-label': `Restore ${item.name}`, text: 'Restore' }),
      el('button', { type: 'button', class: 'tbtn red', 'data-act': 'del', 'aria-label': `Delete ${item.name}`, text: 'Delete' }));
  }

  function renderList() {
    reorder.cancel(); // the rows are about to be replaced, so a drag on them can't finish
    const { items, settings } = app.getState();
    const today = app.today(), now = app.now();
    const active = items.filter(i => !i.completedAt); // the List keeps your order: the order of the items array
    const done = sortDone(items.filter(i => i.completedAt));
    $('acn').textContent = active.length;
    $('dcn').textContent = done.length;
    $('al').replaceChildren(...(active.length
      ? active.map(i => listRow(i, today, settings, { grip: true }))
      : [el('p', { class: 'empty', text: 'No to-dos yet. Tap + to add one.' })]));
    $('dtog').setAttribute('aria-expanded', doneOpen);
    $('dl').hidden = !doneOpen;
    $('dl').replaceChildren(...(done.length
      ? done.map(i => doneRow(i, now, settings.doneRetentionDays))
      : [el('p', { class: 'empty', text: 'Nothing done yet.' })]));
    $('dfoot').textContent = settingsCopy(settings).retentionHelp;
  }

  $('dtog').addEventListener('click', () => { doneOpen = !doneOpen; renderList(); });
  const reorder = enableReorder($('al'), { scroller: $('vl'), onMove: (id, beforeId) => app.actions.moveItem(id, beforeId) });

  // ---- Cards view: one quadrant per card, swiped sideways ----
  const cards = $('cards'), dots = [...$('dots').children];

  function renderCards() {
    const { settings } = app.getState();
    const today = app.today();
    const groups = activeByQuadrant();
    for (const q of [1, 2, 3, 4]) {
      const card = $(`c${q}`), list = sortForBox(groups[q]);
      card.querySelector('.ct').textContent = list.length;
      card.querySelector('.csub').textContent = cardSubtitle(q, settings);
      card.querySelector('.cls').replaceChildren(...(list.length
        ? list.map(i => listRow(i, today, settings))
        : [el('p', { class: 'em', text: 'Nothing here' })]));
    }
  }

  const currentCard = () => (cards.clientWidth ? Math.round(cards.scrollLeft / cards.clientWidth) : 0);
  function updateDots() {
    const n = currentCard();
    dots.forEach((d, i) => d.setAttribute('aria-current', i === n));
  }
  let dotFrame = 0;
  cards.addEventListener('scroll', () => {
    cancelAnimationFrame(dotFrame);
    dotFrame = requestAnimationFrame(updateDots);
  }, { passive: true });
  dots.forEach((d, i) => d.addEventListener('click', () => {
    cards.scrollTo({ left: i * cards.clientWidth, behavior: reduceMotion() ? 'auto' : 'smooth' });
  }));

  async function deleteWithConfirm(id) {
    if (await confirmCard('Delete this to-do?', { okLabel: 'Delete', danger: true })) app.actions.deleteItem(id);
  }

  // ---- Settings ----
  const setDialog = $('set');
  $('set').querySelector('.ver').textContent = `Quadrant ${app.version.replace(/^quadrant-/, '')}`;

  function renderSettings() {
    const { settings } = app.getState();
    const copy = settingsCopy(settings);
    $('wv').textContent = copy.windowValue;
    $('wh').textContent = copy.windowHelp;
    $('tv').textContent = copy.thresholdValue;
    $('th').textContent = copy.thresholdHelp;
    $('kv').textContent = copy.retentionValue;
    $('kh').textContent = copy.retentionHelp;
    const [wLo, wHi] = SETTINGS_LIMITS.nowWindowDays, [tLo, tHi] = SETTINGS_LIMITS.importantMin, [kLo, kHi] = SETTINGS_LIMITS.doneRetentionDays;
    $('wm').disabled = settings.nowWindowDays <= wLo;
    $('wp').disabled = settings.nowWindowDays >= wHi;
    $('tm').disabled = settings.importantMin <= tLo;
    $('tp').disabled = settings.importantMin >= tHi;
    $('km').disabled = settings.doneRetentionDays <= kLo;
    $('kp').disabled = settings.doneRetentionDays >= kHi;
  }

  // Shortening the window can delete done items on the spot, so ask first
  // (like iOS does for "Keep Messages"). Lengthening it never deletes anything.
  async function stepKeepDone(dir) {
    const { items, settings } = app.getState();
    const next = stepRetention(settings.doneRetentionDays, dir);
    const lost = items.length - purgeExpiredDone(items, app.now(), next).length;
    if (lost && !(await confirmCard(shortenRetentionPrompt(lost, next), { okLabel: 'Delete', danger: true }))) return;
    app.actions.setSetting('doneRetentionDays', next);
  }

  const step = (key, delta) => () => app.actions.setSetting(key, app.getState().settings[key] + delta);
  $('wm').addEventListener('click', step('nowWindowDays', -1));
  $('wp').addEventListener('click', step('nowWindowDays', 1));
  $('tm').addEventListener('click', step('importantMin', -1));
  $('tp').addEventListener('click', step('importantMin', 1));
  $('km').addEventListener('click', () => stepKeepDone(-1));
  $('kp').addEventListener('click', () => stepKeepDone(1));
  $('gear').addEventListener('click', () => { renderSettings(); openDialog(setDialog); });
  $('sdone').addEventListener('click', () => closeDialog(setDialog));
  setDialog.addEventListener('cancel', e => { e.preventDefault(); closeDialog(setDialog); });
  setDialog.addEventListener('click', e => { if (e.target === setDialog) closeDialog(setDialog); });

  // ---- About ----
  const aboutDialog = $('about');
  const info = $('info');
  const showStart = on => {
    info.classList.toggle('start', on);
    info.setAttribute('aria-label', on ? 'Start here: About Quadrant' : 'About Quadrant');
  };
  showStart(!app.aboutSeen());
  info.addEventListener('click', () => {
    openDialog(aboutDialog);
    aboutDialog.querySelector('.sbd').scrollTop = 0;
    if (info.classList.contains('start')) app.markAboutSeen();
  });
  // Once the page has been read, the button turns back into the ⓘ.
  aboutDialog.addEventListener('close', () => showStart(false));
  $('adone').addEventListener('click', () => closeDialog(aboutDialog));
  aboutDialog.addEventListener('cancel', e => { e.preventDefault(); closeDialog(aboutDialog); });
  aboutDialog.addEventListener('click', e => { if (e.target === aboutDialog) closeDialog(aboutDialog); });

  // Export: the File is built synchronously so iOS still counts the tap
  // as the user gesture that navigator.share needs.
  $('bexp').addEventListener('click', () => {
    const file = new File([exportJson(app.getState())], backupFileName(app.today()), { type: 'application/json' });
    if (navigator.canShare?.({ files: [file] })) {
      navigator.share({ files: [file] }).catch(e => {
        if (e.name !== 'AbortError') notice("Couldn't share the backup. Try again.");
      });
      return;
    }
    const url = URL.createObjectURL(file);
    const a = el('a', { href: url, download: file.name });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  $('bimp').addEventListener('click', () => $('fimp').click());
  $('fimp').addEventListener('change', async () => {
    const input = $('fimp');
    const file = input.files[0];
    if (!file) return;
    let text = '';
    try { text = await file.text(); } finally { input.value = ''; } // so picking the same file again still fires
    const parsed = parseState(text);
    if (!parsed.ok) {
      await notice("That file isn't a valid Quadrant backup. Nothing was changed.");
      return;
    }
    const prompt = importPrompt(app.getState().items.length, parsed.state.items.length);
    if (await confirmCard(prompt, { okLabel: 'Replace', danger: true })) app.actions.replaceState(parsed.state);
  });

  // ---- Shell ----
  const TABS = { q: ['vq', 'tq'], c: ['vc', 'tc'], l: ['vl', 'tl'] };
  function renderTabs() {
    for (const [k, [view, button]] of Object.entries(TABS)) {
      $(view).hidden = tab !== k;
      $(button).setAttribute('aria-selected', tab === k);
    }
  }
  // Cards always start on 1 · Do now when you go to them. Resuming the app
  // or a re-render doesn't touch the scroll position, so you stay put then.
  function showTab(next) {
    const was = tab;
    tab = next;
    renderTabs();
    if (next !== 'c') return;
    if (was === 'c') cards.scrollTo({ left: 0, behavior: reduceMotion() ? 'auto' : 'smooth' });
    else cards.scrollLeft = 0;
    updateDots();
  }

  // ---- Dialog helpers: sheets slide up and down, the confirm card doesn't ----
  // inPlace: no slide up; the sheet appears where it ends up.
  function openDialog(d, { inPlace = false } = {}) {
    clearTimeout(d.closeTimer);
    d.classList.toggle('inplace', inPlace);
    if (!d.open) d.showModal();
    void d.offsetHeight; // start the slide from off-screen
    d.classList.add('on');
  }
  function closeDialog(d) {
    d.classList.remove('on', 'inplace'); // every sheet slides down to close
    clearTimeout(d.closeTimer);
    d.closeTimer = setTimeout(() => { if (d.open) d.close(); }, reduceMotion() ? 0 : SHEET_MS);
  }

  const cf = $('cf');
  let settle = null;
  function finishConfirm(value) {
    const s = settle;
    settle = null;
    if (cf.open) cf.close();
    s?.(value);
  }
  function confirmCard(message, { okLabel = 'OK', danger = false, cancel = true } = {}) {
    if (settle) finishConfirm(false);
    $('cfT').textContent = message;
    $('cfyes').textContent = okLabel;
    $('cfyes').className = danger ? 'red' : '';
    $('cfno').hidden = !cancel;
    cf.showModal();
    return new Promise(resolve => { settle = resolve; });
  }
  const notice = message => confirmCard(message, { cancel: false }).then(() => {});
  $('cfyes').addEventListener('click', () => finishConfirm(true));
  $('cfno').addEventListener('click', () => finishConfirm(false));
  cf.addEventListener('cancel', e => { e.preventDefault(); finishConfirm(false); });

  // ---- Add/Edit sheet ----
  const sheet = $('sheet');
  let draft = null; // { id } while the sheet is open; id is null when adding
  const findItem = id => app.getState().items.find(i => i.id === id);
  const tiles = [...$('tiles').querySelectorAll('input[name=imp]')];
  const tileValue = () => Number(tiles.find(t => t.checked)?.value ?? DEFAULT_IMPORTANCE);
  const setTile = v => tiles.forEach(t => { t.checked = Number(t.value) === v; });

  function openSheet(item) {
    draft = { id: item ? item.id : null };
    $('shT').textContent = item ? 'Edit to-do' : 'New to-do';
    $('fn').value = item ? item.name : '';
    $('fd').value = item ? item.dueDate : app.today();
    setTile(item ? item.importance : DEFAULT_IMPORTANCE);
    $('eact').hidden = !item;
    $('gdet').open = false;
    updateSheet();
    // iOS only raises the keyboard if focus happens inside the tap itself, so
    // New to-do can't wait for a slide to finish. It appears in place instead:
    // focusing a field that is still off-screen mid-slide makes iOS scroll the
    // screen down to it, and the sheet then opens scrolled down.
    openDialog(sheet, { inPlace: !item });
    sheet.querySelector('.sbd').scrollTop = 0; // always open at the top
    if (!item) $('fn').focus({ preventScroll: true });
  }
  // Backstop: if raising the keyboard still scrolled the screen while Name has
  // focus, scroll back so the sheet's header and Name stay in view.
  window.visualViewport?.addEventListener('resize', () => {
    if (sheet.open && document.activeElement === $('fn') && (window.scrollY || window.visualViewport.offsetTop)) window.scrollTo(0, 0);
  });
  function closeSheet() {
    draft = null;
    closeDialog(sheet);
  }

  function updateSheet() {
    if (!draft) return;
    const { items, settings } = app.getState();
    const today = app.today();
    const due = $('fd').value, importance = tileValue();
    $('anc').textContent = anchorText(importance);
    const q = quadrantOf({ dueDate: due || today, importance }, today, settings);
    $('ifld').className = `fld q${q}`;
    $('pill').className = `pill q${q}`;
    $('pill').replaceChildren(el('i', { class: 'n', text: String(q) }), el('span', { text: QUADRANT_NAMES[q] }));
    const ax = axisLabels(settings);
    document.querySelectorAll('.thr').forEach(e => { e.textContent = ax.top; });
    document.querySelectorAll('.thl').forEach(e => { e.textContent = ax.bottom; });
    const rel = isValidDateString(due) ? longDueLabel(due, today) : null;
    $('frel').textContent = rel ? rel.text : '';
    $('frel').classList.toggle('late', !!rel?.late);
    const nudge = nudgeText(items, { editingId: draft.id, importance, settings });
    $('nudge').hidden = !nudge;
    $('nudge').textContent = nudge || '';
    $('ssave').disabled = validateItemFields({ name: $('fn').value, dueDate: due, importance }) !== null;
  }

  // Clamp before anything else reads the value: browsers disagree on how
  // maxlength counts emoji, and the loader counts code units.
  $('fn').addEventListener('input', () => {
    const v = $('fn').value, c = clampName(v);
    if (c !== v) $('fn').value = c;
  });
  // Return closes the keyboard; saving is the Save button's job.
  $('fn').addEventListener('keydown', e => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    $('fn').blur();
  });
  for (const id of ['fn', 'fd']) {
    $(id).addEventListener('input', updateSheet);
    $(id).addEventListener('change', updateSheet);
  }
  $('tiles').addEventListener('change', updateSheet);
  $('sheetForm').addEventListener('submit', e => {
    e.preventDefault();
    if (!draft || $('ssave').disabled) return;
    const fields = { name: $('fn').value.trim(), dueDate: $('fd').value, importance: tileValue() };
    const { id } = draft;
    closeSheet();
    if (id) app.actions.updateItem(id, fields);
    else app.actions.addItem(fields);
  });
  $('scan').addEventListener('click', closeSheet);
  sheet.addEventListener('cancel', e => { e.preventDefault(); closeSheet(); });
  sheet.addEventListener('click', e => { if (e.target === sheet) closeSheet(); }); // backdrop tap
  $('bdone').addEventListener('click', () => {
    const { id } = draft;
    closeSheet();
    app.actions.completeItem(id);
  });
  $('bdel').addEventListener('click', async () => {
    const { id } = draft;
    if (!(await confirmCard('Delete this to-do?', { okLabel: 'Delete', danger: true }))) return;
    closeSheet();
    app.actions.deleteItem(id);
  });
  $('add').addEventListener('click', () => openSheet(null));

  function render() {
    $('today').textContent = formatHeaderDate(app.today());
    renderQuadrant();
    renderCards();
    renderList();
    renderSettings();
    renderTabs();
    updateSheet(); // keeps what was typed; refreshes the preview
  }

  function completeWithFade(row, id) {
    if (row.classList.contains('out')) return; // a second tap during the fade
    row.classList.add('out');
    row.querySelector('.ck')?.classList.add('on');
    setTimeout(() => app.actions.completeItem(id), reduceMotion() ? 0 : FADE_MS);
  }

  document.addEventListener('click', e => {
    const b = e.target.closest('[data-act]');
    const row = b?.closest('[data-id]');
    if (!row) return;
    const id = row.dataset.id;
    if (b.dataset.act === 'done') completeWithFade(row, id);
    else if (b.dataset.act === 'edit' && findItem(id)) openSheet(findItem(id));
    else if (b.dataset.act === 'restore') app.actions.restoreItem(id);
    else if (b.dataset.act === 'del') deleteWithConfirm(id);
  });
  $('tq').addEventListener('click', () => showTab('q'));
  $('tc').addEventListener('click', () => showTab('c'));
  $('tl').addEventListener('click', () => showTab('l'));

  // Shown when a new version is downloaded and waiting. Safe to call twice.
  function showUpdate(onTap) {
    $('upd').onclick = onTap;
    $('upd').hidden = false;
  }

  return { render, notice, showUpdate };
}

