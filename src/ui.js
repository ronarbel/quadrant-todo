// Rendering and interaction. Reads state through `app` and changes it only
// through `app.actions`. Item names always go in with textContent.

import { QUADRANT_NAMES, quadrantOf, sortForBox, compactDueLabel, axisLabels, formatHeaderDate } from './logic.js';

const TICK = '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
const PEN = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/></svg>';
const FADE_MS = 240;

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
  let tab = 'q';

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
    const { items, settings } = app.getState();
    const today = app.today();
    const groups = { 1: [], 2: [], 3: [], 4: [] };
    for (const i of items) if (!i.completedAt) groups[quadrantOf(i, today, settings)].push(i);
    for (const q of [1, 2, 3, 4]) {
      const box = $(`b${q}`), list = sortForBox(groups[q]);
      box.querySelector('.ct').textContent = list.length;
      box.querySelector('.ls').replaceChildren(...(list.length
        ? list.map(i => boxRow(i, today))
        : [el('p', { class: 'em', text: 'Nothing here' })]));
    }
    const ax = axisLabels(settings);
    setAxis('cl1', 'Due soon', ax.soon);
    setAxis('cl2', 'Later', ax.later);
    setAxis('rl1', 'Important', ax.top);
    setAxis('rl2', 'Less important', ax.bottom);
  }

  // ---- Shell ----
  function renderTabs() {
    $('vq').hidden = tab !== 'q';
    $('vl').hidden = tab === 'q';
    $('tq').setAttribute('aria-selected', tab === 'q');
    $('tl').setAttribute('aria-selected', tab !== 'q');
  }

  function render() {
    $('today').textContent = formatHeaderDate(app.today());
    renderQuadrant();
    renderTabs();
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
    if (b.dataset.act === 'done') completeWithFade(row, row.dataset.id);
  });
  $('tq').addEventListener('click', () => { tab = 'q'; renderTabs(); });
  $('tl').addEventListener('click', () => { tab = 'l'; renderTabs(); });

  const notice = message => { alert(message); return Promise.resolve(); };

  return { render, notice };
}

