import * as planck from '/vendor/planck/planck.mjs';
import { h, timerBar } from '/shared/ui.js';
import { serverNow } from '/shared/net.js';
import { cm, FLOOR_W, SETS, SETTLE_MS, Tower, VIEW_W } from '/shared/tower.js';
import { drawBlocks, drawBoards, drawEdge } from '/shared/wood.js';

// Put a finger on a block and drag: the block hangs from the spot you touched. Two fingers can hold
// one block to turn it. Fingers that start next to the blocks move the view: one slides, two zoom.
const SEND_MS = 120;
const FLOOR_PX = 72; // room under the floor for the hint and the zoom buttons
const REACH_PX = 20; // how far beside a block a finger still catches it
const PINCH_MS = 140; // two fingers landing this close together mean "zoom"
const LENS_R = 76; // the magnifying glass: radius, distance from the finger, pixels per unit
const LENS_GAP = 44;
const LENS_SCALE = 48;
const INK = '#17130f';
const EDGE_PX = 34; // holding a block this close to the side slides the view along

// Survives leaving the screen for a moment (editing your name).
let kept = { run: null, tower: null };

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const ordinal = (n) => `${n}${{ one: 'st', two: 'nd', few: 'rd', other: 'th' }[new Intl.PluralRules('en', { type: 'ordinal' }).select(n)]}`;

export default {
  build(el, state, api) {
    const d = state.question.data;
    const me = state.me;
    const run = state.phaseStartedAt;
    const tower = kept.run === run ? kept.tower : new Tower(planck, d.mine, d.blocks);
    kept = { run, tower };

    const heightEl = h('b.tw-height');
    const placeEl = h('span.tw-place', 'Highest tower wins');
    const canvas = h('canvas.tw-canvas');
    const message = h('div.tw-message', { role: 'status' });
    const hint = h('div.tw-hint', 'Drag a block by any spot. Pinch to zoom.');
    const zoomBtn = (label, name, f) => h('button', { type: 'button', 'aria-label': name, onclick: () => (glide = { f: f ** (1 / 8), left: 8 }) }, label);
    const area = h('div.tw-area', canvas, message, hint, h('div.tw-zoom', zoomBtn('−', 'Zoom out', 1 / 1.4), zoomBtn('+', 'Zoom in', 1.4)));
    el.append(h('div.tw-top', heightEl, placeEl), timerBar({ phaseStartedAt: d.startAt, deadline: d.endAt }), area);

    // ---------- the view ----------

    let [w, hh] = [0, 0];
    let zoom = 1; // 1 = all blocks fit
    let view = { x: 0, up: 0 }; // world x in the middle, and how far the floor has been scrolled down
    let glide = null;
    const scale = () => (w / VIEW_W) * zoom;
    const toWorld = (px, py) => ({ x: (px - w / 2) / scale() + view.x, y: (hh - FLOOR_PX - py) / scale() + view.up });
    const keepInside = () => {
      if (!w || !hh) return; // not measured yet
      zoom = clamp(zoom, VIEW_W / FLOOR_W, 3.2);
      const side = Math.max(0, FLOOR_W / 2 - w / scale() / 2);
      view.x = clamp(view.x, -side, side);
      // Never higher than a bit above the tower, so nobody gets lost in empty space.
      view.up = clamp(view.up, 0, Math.max(0, tower.height + 6 - (hh - FLOOR_PX) / scale()));
    };
    /** Zooms so that the world point `at` ends up under screen point px, py. */
    const zoomTo = (z, px, py, at) => {
      if (!w || !hh) return;
      zoom = clamp(z, VIEW_W / FLOOR_W, 3.2);
      view.x = at.x - (px - w / 2) / scale();
      view.up = at.y - (hh - FLOOR_PX - py) / scale();
      keepInside();
    };

    // ---------- fingers ----------

    const playing = () => !tower.stopped && serverNow() >= d.startAt && serverNow() < d.endAt;
    const fingers = new Map(); // pointerId -> { x, y, at, holds }
    let pinch = null;
    const spot = (e) => {
      const r = canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const free = () => [...fingers.values()].filter((f) => !f.holds);
    const startPinch = () => {
      const [a, b] = free();
      pinch = a && b ? { dist: Math.hypot(a.x - b.x, a.y - b.y) || 1, zoom, at: toWorld((a.x + b.x) / 2, (a.y + b.y) / 2) } : null;
    };
    canvas.addEventListener('pointerdown', (e) => {
      canvas.setPointerCapture(e.pointerId);
      const f = { ...spot(e), at: performance.now(), moved: false };
      const p = toWorld(f.x, f.y);
      f.holds = playing() && tower.grab(e.pointerId, p.x, p.y, REACH_PX / scale());
      if (f.holds) navigator.vibrate?.(8);
      else {
        // The first finger of a pinch may have landed on a block by accident.
        for (const [id, o] of fingers) {
          if (!o.holds || o.moved || f.at - o.at > PINCH_MS) continue;
          tower.release(id);
          o.holds = false;
        }
      }
      fingers.set(e.pointerId, f);
      startPinch();
    });
    canvas.addEventListener('pointermove', (e) => {
      const f = fingers.get(e.pointerId);
      if (!f) return;
      const p = spot(e);
      const [dx, dy] = [p.x - f.x, p.y - f.y];
      Object.assign(f, p);
      if (Math.hypot(dx, dy) > 2) f.moved = true;
      if (f.holds) return; // the loop moves the hand
      const [a, b] = free();
      if (pinch && b) zoomTo((pinch.zoom * Math.hypot(a.x - b.x, a.y - b.y)) / pinch.dist, (a.x + b.x) / 2, (a.y + b.y) / 2, pinch.at);
      else {
        view.x -= dx / scale();
        view.up += dy / scale();
        keepInside();
      }
    });
    const lift = (e) => {
      const f = fingers.get(e.pointerId);
      if (!f) return;
      if (f.holds) {
        tower.release(e.pointerId);
        if (f.moved) hint.classList.add('gone');
      }
      fingers.delete(e.pointerId);
      startPinch();
    };
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(t, lift);
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      const p = spot(e);
      zoomTo(zoom * Math.exp(-e.deltaY * 0.002), p.x, p.y, toWorld(p.x, p.y));
    }, { passive: false });
    const stopMenu = (e) => e.preventDefault();
    el.addEventListener('contextmenu', stopMenu);

    /** Every frame: hands follow their fingers, also while the view slides underneath. */
    function moveHands() {
      for (const [id, f] of fingers) {
        if (!f.holds) continue;
        if (f.moved) {
          const s = scale();
          if (f.x < EDGE_PX) view.x -= (EDGE_PX - f.x) / s / 5;
          if (f.x > w - EDGE_PX) view.x += (f.x - w + EDGE_PX) / s / 5;
          if (f.y < EDGE_PX) view.up += (EDGE_PX - f.y) / s / 5;
          if (f.y > hh - EDGE_PX) view.up -= (f.y - hh + EDGE_PX) / s / 5;
          keepInside();
        }
        const p = toWorld(f.x, f.y);
        tower.move(id, p.x, p.y);
      }
    }

    // ---------- standing ----------

    let heights = {};
    const offLive = api.on('live', (f) => f.h && (heights = f.h));
    function showPlace() {
      const mine = cm(tower.height);
      const others = Object.entries(heights).filter(([pid]) => pid !== me.id).map(([pid, v]) => ({ pid, h: cm(v) })).sort((a, b) => b.h - a.h);
      if (!others.length || Math.max(mine, others[0].h) <= cm(SETS[d.blocks].h) + 2) return;
      const place = others.filter((o) => o.h > mine).length + 1;
      const leader = state.players.find((p) => p.id === others[0].pid);
      placeEl.textContent = place > 1 ? `${ordinal(place)}, ${others[0].h - mine} cm behind ${leader?.name ?? 'the leader'}`
        : mine === others[0].h ? 'Shared 1st' : `1st, ${mine - others[0].h} cm ahead`;
    }

    // ---------- drawing ----------

    function draw() {
      const dpr = Math.min(3, devicePixelRatio || 1);
      if (w !== area.clientWidth || hh !== area.clientHeight) {
        [w, hh] = [area.clientWidth, area.clientHeight];
        canvas.width = w * dpr;
        canvas.height = hh * dpr;
      }
      const g = canvas.getContext('2d');
      const s = scale();
      const blocks = tower.pack();
      paint(g, dpr, { x: 0, y: 0, w, h: hh }, s, w / 2 - view.x * s, hh - FLOOR_PX + view.up * s, blocks);
      const finger = [...fingers].findLast(([id, f]) => f.holds && tower.hands.has(id));
      if (finger) drawLens(g, dpr, finger[1], tower.hands.get(finger[0]), blocks);
    }

    /** Paints the scene in `r` (pixels), with world x = 0 at `ox` and the floor at `floor`. */
    function paint(g, dpr, r, s, ox, floor, blocks) {
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawBoards(g, r.x, r.y, r.w, r.h, s, ox - r.x, floor - r.y);
      // ruler
      g.font = '700 12px "Archivo Variable", sans-serif';
      g.textBaseline = 'middle';
      for (let y = 5; floor - y * s > r.y - 20; y += 5) {
        const py = floor - y * s;
        g.fillStyle = 'rgb(70 42 14 / 0.3)';
        g.fillRect(r.x, py, r.w, 1.5);
        g.fillStyle = '#4c351f';
        g.fillText(`${y * 10}`, r.x + 8, py - 9);
      }
      drawEdge(g, r.x, floor, r.w, hh);
      g.setTransform(dpr * s, 0, 0, -dpr * s, dpr * ox, dpr * floor);
      const hands = [...tower.hands.values()];
      drawBlocks(g, blocks, hands.map((x) => x.block.id));
      for (const { joint } of hands) {
        const p = joint.getAnchorB();
        g.beginPath();
        g.arc(p.x, p.y, 7 / s, 0, 7);
        g.lineWidth = 3 / s;
        g.strokeStyle = '#fff';
        g.stroke();
      }
    }

    /** A magnifying glass above the finger (beside it near the top), showing what the finger covers. */
    function drawLens(g, dpr, f, hand, blocks) {
      const R = LENS_R;
      let x = f.x;
      let y = f.y - LENS_GAP - R;
      if (y < R + 6) {
        y = R + 6;
        // Slide aside just far enough to stay clear of the fingertip.
        const aside = Math.sqrt(Math.max(0, (R + LENS_GAP) ** 2 - (f.y - y) ** 2));
        x += f.x > w / 2 ? -aside : aside;
      }
      x = clamp(x, R + 6, w - R - 6);
      const s = Math.max(scale() * 1.25, LENS_SCALE);
      // Halfway between the grip and the middle of the block, so a hanging end stays in sight.
      const grip = hand.joint.getAnchorB();
      const mid = hand.block.body.getWorldCenter();
      const at = { x: (grip.x + mid.x) / 2, y: (grip.y + mid.y) / 2 };
      g.save();
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.beginPath();
      g.arc(x, y, R, 0, 7);
      g.clip();
      paint(g, dpr, { x: x - R, y: y - R, w: R * 2, h: R * 2 }, s, x - at.x * s, y + at.y * s, blocks);
      g.restore();
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      for (const [width, color] of [[8, INK], [4, '#fff']]) {
        g.beginPath();
        g.arc(x, y, R, 0, 7);
        g.lineWidth = width;
        g.strokeStyle = color;
        g.stroke();
      }
    }

    // ---------- loop ----------

    let falls = tower.falls[0];
    let fallUntil = 0;
    let last = performance.now();
    let sentAt = 0;
    let sent = '';
    let submitted = false;
    let raf = 0;
    const loop = (t) => {
      raf = requestAnimationFrame(loop);
      const now = serverNow();
      if (now >= d.endAt) tower.stop();
      if (glide) {
        zoomTo(zoom * glide.f, w / 2, hh - FLOOR_PX, toWorld(w / 2, hh - FLOOR_PX));
        if (--glide.left <= 0) glide = null;
      }
      keepInside(); // also when the tower has just become shorter
      moveHands();
      tower.advance(Math.min(100, t - last));
      last = t;
      draw();
      heightEl.textContent = `${cm(tower.height)} cm`;
      showPlace();

      if (tower.falls[0] !== falls) {
        falls = tower.falls[0];
        fallUntil = now + 1300;
        navigator.vibrate?.([80, 50, 160]);
      }
      const text = now < d.startAt ? String(Math.ceil((d.startAt - now) / 1000))
        : now < d.startAt + 700 ? 'Build!'
        : now >= d.endAt + SETTLE_MS ? 'Done!'
        : now >= d.endAt + 1500 ? `Will it stand? ${Math.ceil((d.endAt + SETTLE_MS - now) / 1000)}`
        : now >= d.endAt ? 'Hands off!'
        : now < fallUntil ? `−${cm(tower.falls[1])} cm` : '';
      if (message.textContent !== text) {
        message.textContent = text;
        message.classList.toggle('fall', text.startsWith('−'));
        message.classList.toggle('long', text.length > 12);
      }

      if (t - sentAt > SEND_MS && !submitted) {
        sentAt = t;
        const snap = tower.snapshot();
        const json = JSON.stringify(snap);
        if (json !== sent) api.emitVolatile('pad', snap);
        sent = json;
      }
      if (now > d.endAt + SETTLE_MS && !submitted) {
        submitted = true;
        api.submit(tower.snapshot());
      }
    };
    raf = requestAnimationFrame(loop);

    return {
      update: (s) => (state = s),
      cleanup: () => {
        cancelAnimationFrame(raf);
        offLive();
        for (const id of fingers.keys()) tower.release(id);
        el.removeEventListener('contextmenu', stopMenu);
      },
    };
  },

  summary: (s) => `Your tower is ${cm(s.me.answer.h)} cm high`,
};
