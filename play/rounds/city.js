import { burst, h, timerBar } from '/shared/ui.js';
import { serverNow } from '/shared/net.js';
import { cityTime, figure, wanted } from '/shared/city/figure.js';

// All That Glitters on the phone: a magnifying glass on the city that is on the TV. Drag to look around,
// pinch to zoom, tap whoever is golden.

const load = () => import('/shared/city/view.js');
// Fetch the 3D code while everyone is still in the lobby, so the round starts at once.
setTimeout(() => load().catch(() => {}), 6000);

const [W, H] = [160, 80]; // the city in metres, as seen on screen
const ZOOM = { min: 9, start: 16, max: 28 }; // metres across the phone
const MAP = { w: 128, h: 64 };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export default {
  hunt(el, state, api) {
    const d = state.question.data;
    const finds = new Map(d.mine || []); // which golden one -> ms
    const canvas = h('canvas.ct-canvas', { 'aria-label': 'The city. Drag to look around, tap a golden person.' });
    const map = h('canvas.ct-map', { width: MAP.w * 2, height: MAP.h * 2, 'aria-label': 'Map of the city; tap to jump' });
    const zoom = (k) => () => zoomBy(k, canvas.clientWidth / 2, canvas.clientHeight / 2);
    const tip = h('p.ct-tip', 'Drag to look around, pinch to zoom, tap the gold');
    const message = h('div.ct-message', { role: 'status' });
    const count = h('b.ct-count');
    const cover = h('div.ct-cover', figure(), h('h2', 'Three people in this city are solid gold'), h('p', 'You have the same city on your phone as on the big screen. Find them and tap them.'), count);
    const marks = h('div.ct-marks');
    const cards = wanted(d);
    const area = h('div.ct-area', canvas, marks, tip, map,
      h('div.ct-zoom', h('button', { type: 'button', 'aria-label': 'Zoom in', onclick: zoom(0.75) }, '+'), h('button', { type: 'button', 'aria-label': 'Zoom out', onclick: zoom(1.33) }, '−')),
      message, cover);
    el.append(timerBar({ phaseStartedAt: d.startAt, deadline: d.endAt }), cards.el, area);

    const saved = api.draft.get('look');
    const eye = { w: ZOOM.start, x: 0, y: 0, vx: 0, vy: 0, ...(saved || { x: (Math.random() - 0.5) * 110, y: (Math.random() - 0.5) * 40 }) };
    const seen = new Uint8Array(64 * 32);
    for (const i of api.draft.get('seen', [])) seen[i] = 1;
    let city = null;
    let picture = null; // the whole city, small, for the map
    let clues = null;
    let raf = 0;
    let gone = false;
    let sent = false;
    let bubble = null;
    let messageTimer = 0;

    const playing = () => city && !sent && serverNow() >= d.startAt && serverNow() < d.endAt;
    const now = () => cityTime(serverNow(), d.startAt);

    function keepInside() {
      eye.w = clamp(eye.w, ZOOM.min, ZOOM.max);
      const tall = (eye.w * canvas.clientHeight) / (canvas.clientWidth || 1);
      const [mx, my] = [Math.max(0, (W - eye.w) / 2), Math.max(0, (H - tall) / 2)];
      if (Math.abs(eye.x) > mx) { eye.x = clamp(eye.x, -mx, mx); eye.vx = 0; }
      if (Math.abs(eye.y) > my) { eye.y = clamp(eye.y, -my, my); eye.vy = 0; }
      return tall;
    }
    const perPx = () => eye.w / (canvas.clientWidth || 1);
    /** Zooms so that the place under your fingers stays put. */
    function zoomBy(k, px, py) {
      const before = perPx();
      eye.w = clamp(eye.w * k, ZOOM.min, ZOOM.max);
      const change = before - perPx();
      eye.x += (px - canvas.clientWidth / 2) * change;
      eye.y -= (py - canvas.clientHeight / 2) * change;
    }

    // ---------- touch ----------
    const fingers = new Map();
    let tap = null;
    let lastMove = 0;
    const local = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    canvas.addEventListener('pointerdown', (e) => {
      canvas.setPointerCapture(e.pointerId);
      fingers.set(e.pointerId, local(e));
      eye.vx = eye.vy = 0;
      tap = fingers.size === 1 ? { at: local(e), t: performance.now() } : null;
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!fingers.has(e.pointerId)) return;
      const old = fingers.get(e.pointerId);
      const to = local(e);
      if (tap && Math.hypot(to[0] - tap.at[0], to[1] - tap.at[1]) > 10) tap = null;
      if (fingers.size === 1) {
        if (tap) return; // still a tap, as far as we know
        const [dx, dy] = [(old[0] - to[0]) * perPx(), (to[1] - old[1]) * perPx()];
        const t = performance.now();
        const dt = clamp(t - lastMove, 4, 60);
        lastMove = t;
        eye.x += dx;
        eye.y += dy;
        eye.vx = eye.vx * 0.6 + (dx / dt) * 0.4;
        eye.vy = eye.vy * 0.6 + (dy / dt) * 0.4;
        tip.classList.add('gone');
      } else if (fingers.size === 2) {
        const other = [...fingers].find(([id]) => id !== e.pointerId)[1];
        const span = (p) => Math.max(20, Math.hypot(p[0] - other[0], p[1] - other[1]));
        eye.x += ((old[0] - to[0]) / 2) * perPx();
        eye.y += ((to[1] - old[1]) / 2) * perPx();
        zoomBy(span(old) / span(to), (to[0] + other[0]) / 2, (to[1] + other[1]) / 2);
      }
      fingers.set(e.pointerId, to);
    });
    const up = (e) => {
      if (!fingers.delete(e.pointerId)) return;
      if (performance.now() - lastMove > 80) eye.vx = eye.vy = 0; // held still before letting go
      if (tap && e.type === 'pointerup' && performance.now() - tap.t < 500) poke(...tap.at);
      tap = null;
    };
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('wheel', (e) => { e.preventDefault(); zoomBy(Math.exp(e.deltaY * 0.0015), ...local(e)); }, { passive: false });
    const jump = (e) => {
      if (e.type === 'pointermove' && !e.buttons) return;
      const r = map.getBoundingClientRect();
      eye.x = ((e.clientX - r.left) / r.width - 0.5) * W;
      eye.y = (0.5 - (e.clientY - r.top) / r.height) * H;
      eye.vx = eye.vy = 0;
    };
    map.addEventListener('pointerdown', (e) => { map.setPointerCapture(e.pointerId); jump(e); });
    map.addEventListener('pointermove', jump);

    function poke(px, py) {
      if (!playing()) return;
      const who = city.pick(px, py);
      if (!who) return;
      if (who.gold >= 0) return finds.has(who.gold) ? undefined : found(who, px, py);
      bubble?.el.remove();
      bubble = { el: h('div.ct-bubble', who.line), id: who.id, until: performance.now() + 2600 };
      marks.append(bubble.el);
      navigator.vibrate?.(8);
    }

    function found(who, px, py) {
      finds.set(who.gold, Math.max(0, Math.round(serverNow() - d.startAt)));
      navigator.vibrate?.([40, 40, 120]);
      const pop = h('div.ct-pop', { style: { left: `${px}px`, top: `${py}px` } }, burst(2));
      marks.append(pop);
      setTimeout(() => pop.remove(), 900);
      flag(who.gold);
      const left = 3 - finds.size;
      say(left ? `Gold! ${left} to go` : 'All three!');
      api.emit('pad', { view: look(), finds: [...finds] });
      if (!left) finish();
    }

    async function finish() {
      sent = true;
      await new Promise((r) => setTimeout(r, 1100)); // enjoy it for a moment
      if (gone) return;
      const res = await api.submit({ finds: [...finds] });
      if (!res.ok) sent = false;
    }

    function say(text) {
      message.textContent = text;
      message.classList.remove('show');
      void message.offsetWidth; // restart the animation
      message.classList.add('show');
      clearTimeout(messageTimer);
      messageTimer = setTimeout(() => message.classList.remove('show'), 1500);
    }

    const flags = new Map();
    function flag(g) {
      if (flags.has(g)) return;
      const f = h('div.ct-flag', 'Found');
      flags.set(g, f);
      marks.append(f);
    }

    /** Keeps a label above a person's head. */
    function pin(label, id, t) {
      const [x, y] = city.toScreen(...city.spot(id, t));
      label.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
      return x;
    }

    // ---------- drawing ----------
    const look = () => [eye.x, eye.y, eye.w, city?.view.h ?? eye.w * 1.5].map((v) => Math.round(v * 10) / 10);
    const ink = map.getContext('2d');
    function drawMap() {
      const [mw, mh] = [map.width, map.height];
      if (picture) ink.drawImage(picture, 0, 0, mw, mh);
      // Whatever you haven't looked at yet is dimmed.
      ink.fillStyle = 'rgb(16 23 58 / 0.62)';
      const [cw, ch] = [mw / 64, mh / 32];
      for (let i = 0; i < seen.length; i++) if (!seen[i]) ink.fillRect(Math.floor((i % 64) * cw), Math.floor(Math.floor(i / 64) * ch), Math.ceil(cw), Math.ceil(ch));
      const [x, y] = [(eye.x / W + 0.5) * mw, (0.5 - eye.y / H) * mh];
      const [w, t] = [(eye.w / W) * mw, (city.view.h / H) * mh];
      ink.lineWidth = 7;
      ink.strokeStyle = '#17130f';
      ink.strokeRect(x - w / 2, y - t / 2, w, t);
      ink.lineWidth = 3.5;
      ink.strokeStyle = '#fff';
      ink.strokeRect(x - w / 2, y - t / 2, w, t);
    }

    let last = performance.now();
    let mapAt = 0;
    function frame(stamp) {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(60, stamp - last);
      last = stamp;
      if (!fingers.size && (eye.vx || eye.vy)) { // keeps gliding after a flick
        eye.x += eye.vx * dt;
        eye.y += eye.vy * dt;
        const drag = Math.exp(-dt / 260);
        eye.vx *= drag;
        eye.vy *= drag;
        if (Math.hypot(eye.vx, eye.vy) < 0.0004) eye.vx = eye.vy = 0;
      }
      const tall = keepInside();
      const t = now();
      city.look(eye.x, eye.y, eye.w);
      city.render(t);
      for (const [g, f] of flags) pin(f, city.gold[g].id, t);
      if (bubble) {
        const x = pin(bubble.el, bubble.id, t);
        const half = bubble.el.offsetWidth / 2 + 6; // stay on the screen near the edges
        bubble.el.style.marginLeft = `${clamp(x, half, Math.max(half, canvas.clientWidth - half)) - x}px`;
        if (performance.now() > bubble.until) { bubble.el.remove(); bubble = null; }
      }
      if (stamp - mapAt > 120) {
        mapAt = stamp;
        if (serverNow() >= d.startAt) {
          for (let i = 0; i < seen.length; i++) {
            const [x, y] = [((i % 64) + 0.5) * (W / 64) - W / 2, H / 2 - (Math.floor(i / 64) + 0.5) * (H / 32)];
            if (Math.abs(x - eye.x) < eye.w / 2 && Math.abs(y - eye.y) < tall / 2) seen[i] = 1;
          }
        }
        drawMap();
      }
    }

    // ---------- clock and connection ----------
    let lastSent = '';
    let sentAt = 0;
    const tick = setInterval(() => {
      const t = serverNow();
      cards.update(t, clues, [...finds.keys()]);
      const waiting = t < d.startAt || !city;
      cover.classList.toggle('hidden', !waiting);
      const text = t < d.startAt ? String(Math.ceil((d.startAt - t) / 1000)) : 'Unfolding the city…';
      if (count.textContent !== text) count.textContent = text;
      if (!city || t < d.startAt) return;
      const view = look();
      if (view.join() === lastSent && t - sentAt < 1500) return;
      lastSent = view.join();
      sentAt = t;
      api.emitVolatile('pad', { view, finds: [...finds] });
    }, 180);
    const saver = setInterval(() => {
      api.draft.set('look', { x: eye.x, y: eye.y, w: eye.w });
      api.draft.set('seen', [...seen.keys()].filter((i) => seen[i]));
    }, 1500);

    load().then(({ openCity }) => openCity(canvas, { seed: d.seed, phone: true })).then((c) => {
      if (gone) return c.dispose();
      city = c;
      clues = c.gold.map((a) => a.clue);
      picture = c.snapshot(MAP.w * 2, MAP.h * 2, now());
      for (const g of finds.keys()) flag(g);
      if (finds.size === 3) finish(); // reloaded just before the answer went out
      raf = requestAnimationFrame(frame);
    }).catch((err) => {
      console.error(err);
      cover.replaceChildren(h('h2', 'This phone can’t draw the city'), h('p', 'Look for the gold on the big screen, or over somebody’s shoulder.'));
      cover.classList.add('stuck');
    });

    return {
      update: (s) => (state = s),
      cleanup: () => {
        gone = true;
        cancelAnimationFrame(raf);
        clearInterval(tick);
        clearInterval(saver);
        clearTimeout(messageTimer);
        city?.dispose();
      },
    };
  },

  done(el, s) {
    const finds = s.me.answer?.finds || [];
    const ms = finds.at(-1)?.[1];
    el.className = 'round-city';
    el.append(h('div.center.stack.ct-done',
      h('div.ct-trio', [0, 1, 2].map((g) => h('div.ct-card', { class: finds.some((f) => f[0] === g) ? 'ct-card found' : 'ct-card' }, figure()))),
      h('h2', finds.length === 3 ? `All three in ${(ms / 1000).toFixed(1)} seconds` : `${finds.length} of 3 found`),
      h('p', 'Don’t give it away, the others are still looking.'),
      timerBar({ phaseStartedAt: s.question.data.startAt, deadline: s.question.data.endAt }),
    ));
  },
};
