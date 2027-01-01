import { avatar, h } from '/shared/ui.js';
import { PALETTE } from './defaults.js';
import { SYMBOLS } from './symbols.js';

// The logo editor: a round canvas with one shared palette. A logo is a background colour and a list
// of items, drawn in order: strokes { c, w, p: [[x, y], …] } and symbols { id, c, x, y, s, r }.
// Colours are indexes into PALETTE, positions are on a 512 × 512 square around the circle.
const [BLACK, WHITE] = [0, 1];
const SIZE = 512;
const SHARP = 768; // canvas pixels
const EXPORT = 384;
const BRUSHES = [{ name: 'Thin', w: 10 }, { name: 'Medium', w: 24 }, { name: 'Thick', w: 56 }];
const MAX_UNDO = 80;
const RESIZE = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><path d="M5 12V5h7M19 12v7h-7M5 5l14 14"/></svg>';
// Where new symbols land, so a second one doesn't cover the first.
const SPOTS = [[256, 256, 300], [256, 120, 190], [370, 350, 180], [140, 350, 180], [256, 400, 180]];

const byId = Object.fromEntries(SYMBOLS.map((s) => [s.id, s]));
const paths = {};
const pathOf = (id) => (paths[id] ||= new Path2D(byId[id].path));
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const blank = () => ({ bg: WHITE, items: [] });

function drawItem(g, it) {
  g.fillStyle = g.strokeStyle = PALETTE[it.c].hex;
  if (it.id) {
    g.save();
    g.translate(it.x, it.y);
    g.rotate(it.r);
    g.scale(it.s / SIZE, it.s / SIZE);
    g.translate(-SIZE / 2, -SIZE / 2);
    g.fill(pathOf(it.id));
    g.restore();
    return;
  }
  const p = it.p;
  g.lineCap = g.lineJoin = 'round';
  g.lineWidth = it.w;
  g.beginPath();
  g.moveTo(p[0][0], p[0][1]);
  for (let i = 1; i < p.length - 1; i++) g.quadraticCurveTo(p[i][0], p[i][1], (p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2);
  const end = p.at(-1);
  g.lineTo(end[0] + (p.length === 1 ? 0.1 : 0), end[1]);
  g.stroke();
}

function drawLogo(g, px, doc) {
  g.setTransform(px / SIZE, 0, 0, px / SIZE, 0, 0);
  g.fillStyle = PALETTE[doc.bg].hex;
  g.fillRect(0, 0, SIZE, SIZE);
  for (const it of doc.items) drawItem(g, it);
}

function toPng(doc) {
  const canvas = h('canvas', { width: EXPORT, height: EXPORT });
  const g = canvas.getContext('2d');
  g.arc(EXPORT / 2, EXPORT / 2, EXPORT / 2, 0, Math.PI * 2);
  g.clip();
  drawLogo(g, EXPORT, doc);
  return canvas.toDataURL('image/png');
}

/** A saved logo may come from an older version of the editor: leave out what we can't draw. */
function readDoc(saved) {
  if (!saved || !PALETTE[saved.bg] || !Array.isArray(saved.items)) return blank();
  return { bg: saved.bg, items: saved.items.filter((it) => PALETTE[it.c] && (it.id ? byId[it.id] : it.p?.length)) };
}

/**
 * Fills `el` with the editor. `saved` is the logo to start from, `onChange(doc)` keeps the work in
 * progress and `onDone(png)` hands in the result; it returns false if that failed.
 */
export function logoEditor(el, { me, saved, onChange, onDone, onCancel }) {
  let doc = readDoc(saved);
  const history = [];
  let tool = 'draw';
  let brush = BRUSHES[1];
  let color = doc.bg === BLACK ? WHITE : BLACK; // for the brush and for new symbols
  let selected = null; // index in doc.items
  let touched = false;

  const canvas = h('canvas.lg-canvas', { width: SHARP, height: SHARP });
  const g = canvas.getContext('2d');
  const small = h('canvas', { width: 128, height: 128 });
  const sg = small.getContext('2d');
  const hint = h('p.lg-hint', 'Draw here with your finger');
  const grip = h('button.lg-handle', { 'aria-label': 'Drag to resize and turn', html: RESIZE });
  const bin = h('button.lg-handle.bin', { 'aria-label': 'Remove this symbol', onclick: () => removeSelected() }, '✕');
  const frame = h('div.lg-frame');
  const disc = h('div.lg-disc', { style: { '--c': me.color } }, h('div.lg-round', canvas, hint), h('div.lg-over', frame, grip, bin));
  const undoBtn = h('button.btn.lg-corner.left', { onclick: () => undo() }, 'Undo');
  const clearBtn = h('button.btn.lg-corner.right', { onclick: () => edit(() => { doc = blank(); selected = null; if (color === WHITE) color = BLACK; }) }, 'Clear');

  // ---------- changes ----------

  const snapshot = () => JSON.stringify(doc);
  function commit(before) {
    if (before === snapshot()) return;
    history.push(before);
    if (history.length > MAX_UNDO) history.shift();
    touched = true;
    onChange(doc);
  }
  function edit(fn) {
    const before = snapshot();
    fn();
    commit(before);
    refresh();
  }
  function undo() {
    if (!history.length) return;
    doc = JSON.parse(history.pop());
    selected = null;
    if (color === doc.bg) color = doc.bg === BLACK ? WHITE : BLACK;
    touched = true;
    onChange(doc);
    refresh();
  }
  function removeSelected() {
    if (selected !== null) edit(() => { doc.items.splice(selected, 1); selected = null; });
  }

  function pickColor(c) {
    if (tool === 'background') {
      return edit(() => {
        // Anything in the new background colour would vanish, so it takes the old one.
        for (const it of doc.items) if (it.c === c) it.c = doc.bg;
        if (color === c) color = c === BLACK ? WHITE : BLACK;
        doc.bg = c;
      });
    }
    color = c;
    if (tool === 'symbols' && selected !== null) return edit(() => (doc.items[selected].c = c));
    refresh();
  }

  function addSymbol(id) {
    edit(() => {
      const free = SPOTS.find(([x, y]) => !doc.items.some((it) => it.id && Math.hypot(it.x - x, it.y - y) < 40));
      const [x, y, s] = free || SPOTS[0];
      const c = color === doc.bg ? (doc.bg === BLACK ? WHITE : BLACK) : color;
      doc.items.push({ id, c, x, y, s, r: 0 });
      selected = doc.items.length - 1;
    });
  }

  // ---------- drawing on the screen ----------

  function paint() {
    drawLogo(g, SHARP, doc);
    paintAround();
  }
  function paintAround() {
    sg.imageSmoothingQuality = 'high';
    sg.drawImage(canvas, 0, 0, 128, 128);
    const it = selected === null ? null : doc.items[selected];
    for (const e of [frame, grip, bin]) e.classList.toggle('hidden', !it);
    if (!it) return;
    const pct = (v) => `${(v / SIZE) * 100}%`;
    Object.assign(frame.style, { left: pct(it.x), top: pct(it.y), width: pct(it.s), height: pct(it.s), transform: `translate(-50%, -50%) rotate(${it.r}rad)` });
    // The buttons sit on two corners of the symbol, but never outside the square around the circle.
    for (const [btn, side] of [[grip, 1], [bin, -1]]) {
      const [dx, dy] = [(side * it.s) / 2, (side * it.s) / 2];
      btn.style.left = pct(clamp(it.x + dx * Math.cos(it.r) - dy * Math.sin(it.r), 20, SIZE - 20));
      btn.style.top = pct(clamp(it.y + dx * Math.sin(it.r) + dy * Math.cos(it.r), 20, SIZE - 20));
    }
  }

  // ---------- fingers ----------

  const at = (e) => {
    const r = canvas.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * SIZE, ((e.clientY - r.top) / r.height) * SIZE];
  };
  const fingers = new Map();
  let stroke = null;
  let under = null; // everything below the stroke being drawn
  let hold = null; // symbol being moved: { before, from: the symbol, start: the fingers }

  /** Position, size and angle of one or two fingers. */
  const pose = () => {
    const [a, b] = [...fingers.values()];
    if (!b) return { x: a[0], y: a[1], d: 0, r: 0 };
    return { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, d: Math.max(20, Math.hypot(b[0] - a[0], b[1] - a[1])), r: Math.atan2(b[1] - a[1], b[0] - a[0]) };
  };
  const grab = () => (hold = { before: hold?.before ?? snapshot(), from: { ...doc.items[selected] }, start: pose() });

  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (tool === 'draw' && stroke) return; // one finger draws
    canvas.setPointerCapture(e.pointerId);
    fingers.set(e.pointerId, at(e));
    if (tool === 'draw') {
      stroke = { before: snapshot(), id: e.pointerId, it: { c: color, w: brush.w, p: [at(e).map(Math.round)] } };
      under = h('canvas', { width: SHARP, height: SHARP });
      under.getContext('2d').drawImage(canvas, 0, 0);
      doc.items.push(stroke.it);
      hint.classList.add('hidden');
      drawItem(g, stroke.it);
    } else if (tool === 'symbols') {
      if (fingers.size === 1) {
        const [x, y] = at(e);
        const hit = doc.items.findLastIndex((it) => it.id && Math.hypot(it.x - x, it.y - y) < Math.max(40, it.s * 0.48));
        selected = hit < 0 ? null : hit;
        refresh();
      }
      if (selected !== null && fingers.size <= 2) grab();
    }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!fingers.has(e.pointerId)) return;
    if (stroke) {
      if (e.pointerId !== stroke.id) return;
      const more = e.getCoalescedEvents?.() || [];
      for (const ev of more.length ? more : [e]) {
        const p = at(ev).map(Math.round);
        const prev = stroke.it.p.at(-1);
        if (Math.hypot(p[0] - prev[0], p[1] - prev[1]) >= 3) stroke.it.p.push(p);
      }
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.drawImage(under, 0, 0);
      g.setTransform(SHARP / SIZE, 0, 0, SHARP / SIZE, 0, 0);
      drawItem(g, stroke.it);
      return paintAround();
    }
    fingers.set(e.pointerId, at(e));
    if (!hold) return;
    const now = pose();
    const { from, start } = hold;
    move(doc.items[selected], from, now.x - start.x, now.y - start.y, start.d ? now.d / start.d : 1, now.r - start.r);
    paint();
  });
  const lift = (e) => {
    if (!fingers.delete(e.pointerId)) return;
    if (stroke?.id === e.pointerId) {
      commit(stroke.before);
      stroke = under = null;
      refresh();
    } else if (hold && fingers.size) grab(); // the other finger carries on
    else if (hold) {
      commit(hold.before);
      hold = null;
      refresh();
    }
  };
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(type, lift);

  function move(it, from, dx, dy, k, turn) {
    it.x = Math.round(clamp(from.x + dx, 20, SIZE - 20));
    it.y = Math.round(clamp(from.y + dy, 20, SIZE - 20));
    it.s = Math.round(clamp(from.s * k, 70, 900));
    let r = from.r + turn;
    const quarter = Math.round(r / (Math.PI / 2)) * (Math.PI / 2);
    if (Math.abs(r - quarter) < 0.07) r = quarter; // snaps upright
    it.r = r;
  }

  // The grip resizes and turns with a single finger.
  let pull = null;
  const fromCentre = (e, it) => {
    const [x, y] = at(e);
    return { d: Math.max(15, Math.hypot(x - it.x, y - it.y)), r: Math.atan2(y - it.y, x - it.x) };
  };
  grip.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (hold || selected === null) return;
    grip.setPointerCapture(e.pointerId);
    const from = { ...doc.items[selected] };
    pull = { before: snapshot(), from, start: fromCentre(e, from) };
  });
  grip.addEventListener('pointermove', (e) => {
    if (!pull) return;
    const now = fromCentre(e, pull.from);
    move(doc.items[selected], pull.from, 0, 0, now.d / pull.start.d, now.r - pull.start.r);
    paint();
  });
  const letGo = () => {
    if (!pull) return;
    commit(pull.before);
    pull = null;
    refresh();
  };
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) grip.addEventListener(type, letGo);

  // ---------- tools ----------

  const TOOLS = [['draw', 'Draw'], ['symbols', 'Symbols'], ['background', 'Background']];
  const tabs = h('div.lg-tabs', TOOLS.map(([id, label]) => h('button', { 'data-id': id, onclick: () => {
    tool = id;
    selected = null;
    refresh();
  } }, label)));
  const swatches = h('div.lg-colors', PALETTE.map((p, i) => h('button', { style: { '--c': p.hex }, 'aria-label': p.name, onclick: () => pickColor(i) })));
  const brushes = h('div.lg-brushes', BRUSHES.map((b) => h('button', { 'aria-label': `${b.name} brush`, onclick: () => { brush = b; refresh(); } },
    h('i', { style: { width: `${8 + b.w * 0.42}px`, height: `${8 + b.w * 0.42}px` } }))));
  const symbols = h('div.lg-symbols', SYMBOLS.map((s) => h('button', {
    'aria-label': s.label, title: `${s.label}, by ${s.by}`, onclick: () => addSymbol(s.id),
    html: `<svg viewBox="0 0 512 512" aria-hidden="true"><path fill="currentColor" d="${s.path}"/></svg>`,
  })));
  // A mouse wheel only goes up and down, the row goes sideways.
  symbols.addEventListener('wheel', (e) => {
    if (e.ctrlKey || Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return;
    e.preventDefault();
    symbols.scrollLeft += e.deltaY * (e.deltaMode === 1 ? 30 : 1);
  }, { passive: false });
  const tip = h('p.lg-tip');
  const options = h('div.lg-options', brushes, symbols, tip);
  const done = h('button.btn.primary.big', { onclick: async () => {
    done.disabled = true;
    if ((await onDone(toPng(doc))) === false) done.disabled = false;
  } }, 'Use this logo');

  function refresh() {
    paint();
    const mark = (list, on) => [...list.children].forEach((b, i) => {
      b.classList.toggle('sel', on(b, i));
      b.setAttribute('aria-pressed', on(b, i));
    });
    mark(tabs, (b) => b.dataset.id === tool);
    const active = tool === 'background' ? doc.bg : tool === 'symbols' && selected !== null ? doc.items[selected].c : color;
    mark(swatches, (b, i) => i === active);
    mark(brushes, (b, i) => BRUSHES[i] === brush);
    brushes.classList.toggle('hidden', tool !== 'draw');
    symbols.classList.toggle('hidden', tool !== 'symbols');
    tip.classList.toggle('hidden', tool === 'draw');
    tip.textContent = tool === 'background' ? 'Pick a colour for the whole circle.'
      : selected !== null ? 'Drag to move. Pull the corner to resize and turn.'
        : doc.items.some((it) => it.id) ? 'Tap a symbol in your logo to change it.' : 'Tap a symbol to add it. You can add more than one.';
    hint.classList.toggle('hidden', tool !== 'draw' || doc.items.length > 0 || doc.bg !== WHITE);
    undoBtn.disabled = !history.length;
    clearBtn.disabled = !doc.items.length && doc.bg === WHITE;
    done.disabled = !doc.items.length;
  }

  const face = avatar(me);
  face.classList.add('drawn');
  face.replaceChildren(small);
  el.append(h('div.lg',
    h('div.lg-top', h('span', 'In the game you look like this:'), h('span.chip', { style: { '--c': me.color } }, face, h('span.chip-name', me.name))),
    h('div.lg-stage', disc, undoBtn, clearBtn),
    tabs, swatches, options,
    h('div.lg-actions', h('button.btn.ghost', { onclick: onCancel }, 'Cancel'), done),
  ));
  refresh();

  return {
    /** The logo as a PNG if there is new work in it, for when the quiz moves on. */
    unsaved: () => (touched && doc.items.length ? toPng(doc) : null),
  };
}
