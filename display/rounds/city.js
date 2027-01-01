import { avatar, h, playerMap, timerBar } from '/shared/ui.js';
import { serverNow } from '/shared/net.js';
import { cityTime, figure, wanted } from '/shared/city/figure.js';
import { pts } from './common.js';

// All That Glitters on the TV: the whole city at once, with a frame for the bit each phone is looking at.
// After the hunt the camera flies down to the three golden people.

const load = () => import('/shared/city/view.js');
const [W, H] = [160, 80];
const ease = (k) => (k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2);
const seconds = (ms) => `${(ms / 1000).toFixed(1)} s`;

/** Runs draw(city, t) every frame once the city is there; returns the clean-up. */
function show(canvas, d, onReady, draw) {
  let raf = 0;
  let city = null;
  let gone = false;
  load().then(({ openCity }) => openCity(canvas, { seed: d.seed })).then((c) => {
    if (gone) return c.dispose();
    city = c;
    onReady?.(c);
    const frame = () => {
      raf = requestAnimationFrame(frame);
      const t = cityTime(serverNow(), d.startAt);
      draw(c, t);
      c.render(t);
    };
    frame();
  }).catch((err) => {
    console.error(err);
    canvas.replaceWith(h('div.ct-nogl', 'This screen can’t show the city in 3D, but you can still search on your phone.'));
  });
  return () => {
    gone = true;
    cancelAnimationFrame(raf);
    city?.dispose();
  };
}
/** Metres across the canvas that show the whole city. */
const whole = (c) => Math.max(W, (H * c.view.cssW) / c.view.cssH);

export default {
  hunt(stage, state, ctx) {
    const d = state.question.data;
    const canvas = h('canvas.ct-canvas');
    const frames = h('div.ct-frames');
    const feed = h('div.ct-feed');
    const count = h('div.big-countdown');
    const cards = wanted(d);
    let lastSec = null;
    const timer = timerBar({ phaseStartedAt: d.startAt, deadline: d.endAt }, {
      big: true,
      onTick: (sec) => {
        if (sec <= 5 && sec > 0 && lastSec !== null) ctx.sfx.tick();
        if (sec === 0 && lastSec > 0) ctx.sfx.timeUp();
        lastSec = sec;
      },
    });
    stage.append(h('div.ct-hud', h('h1.ct-title', d.q), cards.el, timer), h('div.ct-stage', canvas, frames, feed, count));

    let views = {};
    let found = null; // pid -> how many, a few seconds late so nobody gives their spot away
    let clues = null;
    const boxes = new Map();

    function drawFrames(c) {
      const pm = ctx.players();
      const many = Object.keys(views).length > 8;
      frames.classList.toggle('many', many);
      for (const [pid, b] of boxes) if (!views[pid] || !pm[pid] || found?.[pid] === 3) { b.el.remove(); boxes.delete(pid); }
      for (const [pid, to] of Object.entries(views)) {
        const p = pm[pid];
        if (!p || found?.[pid] === 3) continue;
        let b = boxes.get(pid);
        if (!b) {
          const dots = h('span.ct-dots', [0, 1, 2].map(() => h('i')));
          b = { at: [...to], dots, el: h('div.ct-frame', { style: { '--c': p.color } }, h('div.ct-tab', avatar(p), dots)) };
          boxes.set(pid, b);
          frames.append(b.el);
        }
        b.at = b.at.map((v, i) => v + (to[i] - v) * 0.16);
        const [x, y, w, tall] = b.at;
        const [sx, sy] = c.toScreen(x - w / 2, y + tall / 2);
        b.el.style.transform = `translate(${sx}px, ${sy}px)`;
        b.el.style.width = `${w * c.view.scale}px`;
        b.el.style.height = `${tall * c.view.scale}px`;
        [...b.dots.children].forEach((dot, i) => dot.classList.toggle('on', i < (found?.[pid] || 0)));
      }
    }

    const stop = show(canvas, d, (c) => (clues = c.gold.map((a) => a.clue)), (c) => {
      // The countdown starts down in the market square and rises until the whole city is in view.
      const k = ease(Math.min(1, Math.max(0, (serverNow() - state.phaseStartedAt - 400) / (d.startAt - state.phaseStartedAt - 700))));
      const full = whole(c);
      c.look(-12 * (1 - k), 14 * (1 - k), 34 * (full / 34) ** k);
      if (serverNow() >= d.startAt) drawFrames(c);
    });

    let place = 0;
    function placeOf(pid) {
      const p = ctx.players()[pid];
      place++;
      if (p) feed.append(h('div.ct-finisher', h('b', `${place}.`), avatar(p), h('span', p.name)));
    }
    const onLive = (e) => {
      const f = e.detail;
      if (!f.views) return;
      views = f.views;
      const old = found;
      found = f.found;
      for (const [pid, n] of Object.entries(found)) {
        if (n === (old?.[pid] || 0)) continue;
        if (n === 3) placeOf(pid);
        if (old) (n === 3 && place === 1 ? ctx.sfx.win : ctx.sfx.answer)();
      }
    };
    ctx.bus.addEventListener('live', onLive);

    let shown = null;
    const tick = setInterval(() => {
      const now = serverNow();
      cards.update(now, clues);
      const text = now < d.startAt ? String(Math.ceil((d.startAt - now) / 1000)) : now < d.startAt + 900 ? 'Go!' : '';
      if (text === shown) return;
      if (now < d.startAt) ctx.sfx.tick();
      else if (text) ctx.sfx.go();
      shown = text;
      count.textContent = text;
      count.className = 'big-countdown ct-counter';
      void count.offsetWidth; // restart the animation
      if (text) count.classList.add('show');
    }, 100);

    return {
      update: (s) => (state = s),
      cleanup: () => {
        clearInterval(tick);
        ctx.bus.removeEventListener('live', onLive);
        stop();
      },
    };
  },

  reveal(stage, state, ctx) {
    const d = state.question.data;
    const pm = playerMap(state);
    const { points } = state.question;
    const { gold, entries } = state.question.reveal;
    const list = entries.filter((e) => pm[e.pid]);
    const first = list.filter((e) => e.ms !== null).sort((a, b) => a.ms - b.ms)[0];
    const canvas = h('canvas.ct-canvas');
    const caption = h('div.ct-caption');
    stage.append(
      h('h1.tw-title', first ? `${pm[first.pid].name} found all three in ${seconds(first.ms)}` : gold.some((g) => g.length) ? 'Nobody found all three' : 'Nobody found any of them'),
      h('div.ct-reveal',
        h('div.ct-stage', canvas, caption),
        h('div.ct-results', { class: list.length > 11 ? 'ct-results small' : 'ct-results' }, list.map((e, i) => h('div.reveal-row',
          h('b', `${i + 1}.`), avatar(pm[e.pid]), h('span.name', pm[e.pid].name),
          h('span.ct-trio.mini', [0, 1, 2].map((g) => h('span', { class: e.finds.some((f) => f[0] === g) ? 'ct-card found' : 'ct-card' }, figure()))), pts(points[e.pid] ?? 0)))),
      ),
    );

    const STAY = 5200;
    const FLY = 2200;
    const began = performance.now();
    let shown = -1;
    function tell(i, c) {
      shown = i;
      const by = gold[i].filter((x) => pm[x.pid]);
      caption.replaceChildren(...[
        h('b', c.gold[i].clue),
        by.length ? h('span', 'First seen by ', avatar(pm[by[0].pid]), ` ${pm[by[0].pid].name}, ${seconds(by[0].ms)}`) : h('span', 'Nobody saw this one'),
        by.length > 1 ? h('span', `Found by ${by.length} of ${list.length}`) : null,
      ].filter(Boolean));
      caption.classList.remove('show');
      void caption.offsetWidth; // restart the animation
      caption.classList.add('show');
      ctx.sfx.whoosh();
    }
    const stop = show(canvas, d, null, (c, t) => {
      const spot = (i) => { const [x, y] = c.spot(c.gold[i].id, t); return [x, y - 1.2]; };
      const at = Math.max(0, performance.now() - began - 300);
      const leg = Math.floor(at / (STAY + FLY));
      const k = Math.min(1, (at % (STAY + FLY)) / FLY);
      const i = leg % 3;
      const [x1, y1] = spot(i);
      const [x0, y0] = leg ? spot((leg + 2) % 3) : [0, 0];
      const e = ease(k);
      const [near, far] = [15, leg ? 70 : whole(c)];
      // From one to the next in an arc: up, across, down.
      const width = leg ? near * (far / near) ** Math.sin(Math.PI * e) : far * (near / far) ** e;
      c.look(x0 + (x1 - x0) * e, y0 + (y1 - y0) * e, width);
      if (k > 0.8 && shown !== i) tell(i, c);
      if (k < 0.3 && leg) caption.classList.remove('show');
      if (k < 0.3 && leg) shown = -1;
    });
    return { update: () => {}, cleanup: stop };
  },
};
