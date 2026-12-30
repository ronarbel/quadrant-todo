// Drag to reorder the List. A drag starts only on a row's ≡ grip, so
// scrolling and tapping anywhere else behave as before. Rows carry data-id.
// The drag itself only moves things on screen; letting go reports the move
// as (id, beforeId) and the app saves it. A cancelled touch saves nothing.
// Re-rendering the list replaces its rows, so the app calls cancel() first.

const EDGE = 48;      // px from the scroller's top or bottom where auto-scroll starts
const MAX_SPEED = 14; // px per frame at the very edge
const ARM = 10;       // px the finger must move before auto-scroll may start

export function enableReorder(list, { scroller, onMove }) {
  let drag = null;

  function layout(d) {
    // Where the dragged row's middle is now, in the list's own coordinates,
    // kept between the first and last rows so the list can't grow under it.
    const dy = Math.min(d.maxDy, Math.max(d.minDy, d.lastY - d.startY + scroller.scrollTop - d.startScroll));
    const mid = d.mids[d.from] + dy;
    let to = d.from;
    d.mids.forEach((m, i) => { if (i < d.from && mid < m) to--; if (i > d.from && mid > m) to++; });
    d.to = to;
    d.row.style.transform = `translateY(${dy}px) scale(1.02)`;
    d.rows.forEach((r, i) => {
      if (i === d.from) return;
      const shift = i < d.from && i >= to ? d.step : i > d.from && i <= to ? -d.step : 0;
      r.style.transform = shift ? `translateY(${shift}px)` : '';
    });
  }

  function tick() {
    if (!drag) return;
    if (!drag.row.isConnected) return finish(false); // the rows were replaced under the finger
    const box = scroller.getBoundingClientRect(), y = drag.lastY;
    const near = y < box.top + EDGE ? y - box.top - EDGE : y > box.bottom - EDGE ? y - box.bottom + EDGE : 0;
    // Only once the finger has moved: pressing a grip that happens to sit
    // near an edge must not scroll the List (and carry the row along).
    if (near && drag.armed) {
      const before = scroller.scrollTop;
      scroller.scrollTop += Math.max(-MAX_SPEED, Math.min(MAX_SPEED, near * MAX_SPEED / EDGE));
      if (scroller.scrollTop !== before) layout(drag);
    }
    drag.frame = requestAnimationFrame(tick);
  }

  function finish(save) {
    const d = drag;
    if (!d) return;
    drag = null;
    cancelAnimationFrame(d.frame);
    list.classList.remove('dragging');
    d.row.classList.remove('lift');
    for (const r of d.rows) r.style.transform = '';
    if (!save || d.to === d.from) return;
    const beforeId = d.to > d.from ? d.rows[d.to + 1]?.dataset.id ?? null : d.rows[d.to].dataset.id;
    onMove(d.row.dataset.id, beforeId);
  }

  list.addEventListener('pointerdown', e => {
    const grip = e.target.closest('.gr');
    if (!grip || drag || !e.isPrimary || e.button !== 0) return;
    e.preventDefault();
    const row = grip.closest('[data-id]');
    const rows = [...list.querySelectorAll(':scope > [data-id]')];
    const from = rows.indexOf(row);
    if (from < 0) return;
    const scroll = scroller.scrollTop;
    const rects = rows.map(r => r.getBoundingClientRect());
    const gap = parseFloat(getComputedStyle(row).marginBottom) || 0;
    grip.setPointerCapture(e.pointerId);
    drag = {
      row, rows, from, to: from, pointerId: e.pointerId, armed: false, startY: e.clientY, lastY: e.clientY, startScroll: scroll,
      mids: rects.map(r => r.top + scroll + r.height / 2),
      step: rects[from].height + gap,
    };
    // Far enough to pass the first or last row's middle (rows can differ in height), no farther.
    const mids = drag.mids;
    drag.minDy = Math.min(rects[0].top - rects[from].top, mids[0] - mids[from]) - 1;
    drag.maxDy = Math.max(rects.at(-1).bottom - rects[from].bottom, mids.at(-1) - mids[from]) + 1;
    list.classList.add('dragging');
    row.classList.add('lift');
    layout(drag);
    drag.frame = requestAnimationFrame(tick);
  });
  // On the document, so the end of the drag is heard wherever the finger is,
  // and only for the finger that started it (a second finger can't end it).
  const mine = e => drag && e.pointerId === drag.pointerId;
  document.addEventListener('pointermove', e => {
    if (!mine(e)) return;
    drag.lastY = e.clientY;
    if (Math.abs(e.clientY - drag.startY) >= ARM) drag.armed = true;
    layout(drag);
  });
  document.addEventListener('pointerup', e => { if (mine(e)) finish(true); });
  document.addEventListener('pointercancel', e => { if (mine(e)) finish(false); });
  document.addEventListener('lostpointercapture', e => { if (mine(e)) finish(false); }, true); // after pointerup this finds nothing to do

  return { cancel: () => finish(false) };
}
