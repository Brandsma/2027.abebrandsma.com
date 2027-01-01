import { h } from '/shared/ui.js';
import { qHeader } from './common.js';

const ROW = 64;
const LEAST = 46; // a row can shrink to this on a small phone
const GAP = 8;

export default {
  answer(el, state, api) {
    const d = state.question.data;
    const ids = d.items.map((it) => it.id);
    let order = api.draft.get('order', ids);
    if (order.length !== ids.length || !ids.every((id) => order.includes(id))) order = ids;
    const byId = Object.fromEntries(d.items.map((it) => [it.id, it]));

    let step = ROW + GAP;
    let moved = api.draft.get('moved', false);
    const list = h('div.sort-list');
    const rows = {};
    const move = (id, delta) => {
      const i = order.indexOf(id);
      const j = Math.max(0, Math.min(order.length - 1, i + delta));
      if (i === j) return;
      order.splice(i, 1);
      order.splice(j, 0, id);
      changed();
      layout();
    };
    for (const id of ids) {
      const row = h('div.sort-row',
        h('span.grip', '⠿'),
        byId[id].thumb ? h('img.sort-thumb', { src: byId[id].thumb, alt: '', draggable: false }) : null,
        h('span.sort-label', byId[id].label),
        h('button.arrow', { onclick: () => move(id, -1), 'aria-label': 'Move up' }, '▲'),
        h('button.arrow', { onclick: () => move(id, +1), 'aria-label': 'Move down' }, '▼'),
      );
      rows[id] = row;
      list.append(row);
      // Drag anywhere on the row except the arrow buttons.
      row.addEventListener('pointerdown', (e) => {
        if (e.target.closest('button') || row.classList.contains('dragging')) return;
        if (list.classList.contains('scrolls') && !e.target.closest('.grip, .sort-thumb')) return; // that scrolls the page
        e.preventDefault();
        row.setPointerCapture(e.pointerId);
        const startY = e.clientY;
        const startIndex = order.indexOf(id);
        row.classList.add('dragging');
        const onMove = (ev) => {
          const dy = ev.clientY - startY;
          const target = Math.max(0, Math.min(order.length - 1, startIndex + Math.round(dy / step)));
          if (target !== order.indexOf(id)) {
            order.splice(order.indexOf(id), 1);
            order.splice(target, 0, id);
            changed();
            layout(id);
          }
          row.style.transform = `translateY(${startIndex * step + dy}px)`;
        };
        const onUp = () => {
          row.classList.remove('dragging');
          row.removeEventListener('pointermove', onMove);
          row.removeEventListener('pointerup', onUp);
          row.removeEventListener('pointercancel', onUp);
          layout();
        };
        row.addEventListener('pointermove', onMove);
        row.addEventListener('pointerup', onUp);
        row.addEventListener('pointercancel', onUp);
      });
    }
    function changed() {
      moved = true;
      api.draft.set('moved', true);
    }
    function layout(skip) {
      order.forEach((id, i) => {
        rows[id].querySelector('.sort-label').dataset.pos = i + 1;
        if (id !== skip) rows[id].style.transform = `translateY(${i * step}px)`;
      });
      api.draft.set('order', order);
    }
    const btn = h('button.btn.primary.big', { onclick: async () => {
      btn.disabled = true;
      const res = await api.submit(order);
      if (!res.ok) btn.disabled = false;
    } }, 'Lock in order');
    el.append(qHeader(state), h('p.hint', `${d.hint || 'First at the top'}. Drag, or use the arrows.`), list, btn);

    // Make the rows as high as fits. If it still doesn't, the rows scroll and only the grip drags.
    const fit = () => {
      const size = (row) => {
        step = row + GAP;
        list.style.setProperty('--row', `${row}px`);
        list.style.height = `${ids.length * step - GAP}px`;
      };
      size(ROW);
      const over = el.scrollHeight - el.clientHeight;
      if (over > 0) size(Math.max(LEAST, ROW - Math.ceil(over / ids.length)));
      list.classList.toggle('scrolls', el.scrollHeight - el.clientHeight > 1);
      layout();
    };
    fit();
    addEventListener('resize', fit);
    api.lastCall(list, () => (moved ? order : null));
    return { cleanup: () => removeEventListener('resize', fit) };
  },
  summary: () => 'Order locked in',
};
