import { h } from '/shared/ui.js';
import { qHeader } from './common.js';

const SIZE = 600;
const COLORS = ['#111111', '#e03131', '#1971c2', '#2f9e44', '#f08c00', '#ffd43b', '#7048e8', '#8b5a2b', '#ffffff'];

export default {
  draw(el, state, api) {
    let strokes = api.draft.get('strokes', []);
    let color = COLORS[0];
    let width = 8;
    const canvas = h('canvas.draw-canvas', { width: SIZE, height: SIZE });
    const ctx = canvas.getContext('2d');
    ctx.lineCap = ctx.lineJoin = 'round';

    const drawStroke = (s, from = 0) => {
      ctx.strokeStyle = s.c;
      ctx.lineWidth = s.w;
      ctx.beginPath();
      const p0 = s.p[Math.max(0, from - 1)];
      ctx.moveTo(p0[0], p0[1]);
      if (s.p.length === 1) ctx.lineTo(p0[0] + 0.1, p0[1]);
      for (let i = Math.max(1, from); i < s.p.length; i++) ctx.lineTo(s.p[i][0], s.p[i][1]);
      ctx.stroke();
    };
    const redraw = () => {
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, SIZE, SIZE);
      strokes.forEach((s) => drawStroke(s));
    };
    const save = () => api.draft.set('strokes', strokes);
    const pos = (e) => {
      const r = canvas.getBoundingClientRect();
      return [Math.round(((e.clientX - r.left) / r.width) * SIZE), Math.round(((e.clientY - r.top) / r.height) * SIZE)];
    };

    let cur = null;
    let finger = null; // one at a time: a second finger or the palm of a hand doesn't draw
    canvas.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (cur) return;
      finger = e.pointerId;
      canvas.setPointerCapture(e.pointerId);
      cur = { c: color, w: color === '#ffffff' ? width * 3 : width, p: [pos(e)] };
      strokes.push(cur);
      drawStroke(cur);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!cur || e.pointerId !== finger) return;
      const n = cur.p.length;
      const more = e.getCoalescedEvents?.() || [];
      for (const ev of more.length ? more : [e]) cur.p.push(pos(ev));
      drawStroke(cur, n);
    });
    const end = (e) => {
      if (!cur || e.pointerId !== finger) return;
      save();
      cur = null;
    };
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(t, end);

    const swatches = h('div.swatches', COLORS.map((c) => h('button.swatch', {
      style: { background: c }, class: c === color ? 'swatch sel' : 'swatch', 'aria-label': c === '#ffffff' ? 'Eraser' : c,
      onclick: (e) => {
        color = c;
        swatches.querySelectorAll('.swatch').forEach((b) => b.classList.toggle('sel', b === e.currentTarget));
      },
    }, c === '#ffffff' ? '⌫' : '')));
    const sizeBtn = h('button.btn.ghost.tool', { onclick: () => {
      width = width === 8 ? 20 : width === 20 ? 3 : 8;
      sizeBtn.textContent = width === 3 ? 'Thin' : width === 8 ? 'Medium' : 'Thick';
    } }, 'Medium');
    const tools = h('div.tools',
      sizeBtn,
      h('button.btn.ghost.tool', { onclick: () => { strokes.pop(); redraw(); save(); } }, '↶ Undo'),
      h('button.btn.ghost.tool', { onclick: () => { if (confirm('Clear your drawing?')) { strokes = []; redraw(); save(); } } }, 'Clear'),
    );
    const btn = h('button.btn.primary.big', { onclick: async () => {
      if (!strokes.length && !confirm('Submit an empty canvas?')) return;
      btn.disabled = true;
      const res = await api.submit(canvas.toDataURL('image/png'));
      if (!res.ok) btn.disabled = false;
    } }, 'Submit drawing');

    el.append(qHeader(state), h('div.canvas-wrap', canvas), swatches, tools, btn);
    redraw();
    api.lastCall(canvas, () => (strokes.length ? canvas.toDataURL('image/png') : null), 900); // a picture takes a moment to send
  },

  vote(el, state, api) {
    const list = state.question.data.drawings;
    let selected = null;
    const btn = h('button.btn.primary.big', { disabled: true }, 'Tap your favourite');
    const grid = h('div.gallery', list.map((d) => h('button.thumb', {
      disabled: d.mine,
      onclick: (e) => {
        selected = d;
        grid.querySelectorAll('.thumb').forEach((b) => b.classList.toggle('sel', b === e.currentTarget));
        btn.disabled = false;
        btn.textContent = `Vote for #${d.n}`;
      },
    }, h('img', { src: d.url, alt: `Drawing ${d.n}`, loading: 'lazy' }), h('span.num', d.mine ? 'yours' : `#${d.n}`))));
    btn.addEventListener('click', async () => {
      if (!selected) return;
      btn.disabled = true;
      const res = await api.submit(selected.id);
      if (!res.ok) btn.disabled = false;
    });
    el.append(qHeader(state, 'Vote for the best drawing'), grid, btn);
    api.lastCall(grid, () => selected?.id);
  },

  summary: (s) => (s.question.phase === 'draw' ? 'Masterpiece submitted' : 'Vote cast'),
  watchText: (s) => (s.question.phase === 'vote' ? 'Nothing to vote on. Watch the big screen' : 'Eyes on the big screen'),
};
