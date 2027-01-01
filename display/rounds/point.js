import { avatar, burst, burstSvg, fmt, h, playerMap } from '/shared/ui.js';
import { polar, rocketSvg, showTimes, windWords } from '/shared/point/rocket.js';
import { paintMap, paintStreets, project } from './point-map.js';
import { ptsOf, shell } from './common.js';

// Around the corner a whole number of kilometres says too little.
const dist = (km) => (km < 10 ? km.toFixed(1) : fmt(km));
const calm = matchMedia('(prefers-reduced-motion: reduce)');

const BOTTLE = `<path d="M-9 0H9V26C9 40 21 46 21 66V136Q21 142 15 142H-15Q-21 142-21 136V66C-21 46-9 40-9 26Z" fill="#0b3d2b" stroke="#17130f" stroke-width="2.5"/>
  <path d="M-11-2H11V7H-11Z" fill="#ffc31f" stroke="#17130f" stroke-width="2.5"/><path d="M-21 78H21V116H-21Z" fill="#fff" stroke="#17130f" stroke-width="2.5"/>
  <text y="103" text-anchor="middle">2027</text>`;

/**
 * Spreads the logos along the ring so that they don't cover each other: each stays as near as it can to its own
 * direction. Returns the directions in the order of `list`.
 */
function spread(list, room) {
  const at = [...list];
  const order = at.map((_, i) => i).sort((a, b) => at[a] - at[b]);
  const gap = Math.min(room, 360 / Math.max(1, at.length));
  for (let pass = 0; pass < 200; pass++) {
    let moved = 0;
    order.forEach((a, k) => {
      if (order.length < 2) return;
      const b = order[(k + 1) % order.length];
      const between = at[b] - at[a] + (k === order.length - 1 ? 360 : 0);
      if (between >= gap - 0.01) return;
      at[a] -= (gap - between) / 2;
      at[b] += (gap - between) / 2;
      moved++;
    });
    if (!moved) break;
  }
  return at;
}

/** Where the map goes on the TV: the party at (cx, cy) and the target R away from it. */
function layout(stage, anyone) {
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
  const { clientWidth: W, clientHeight: H } = stage;
  const [left, right] = [24 * rem, anyone ? 28 * rem : 4 * rem];
  const R = Math.max(8 * rem, Math.min(H / 2 - 6.6 * rem, (W - left - right) / 2 - 4.4 * rem));
  return { rem, W, H, left, right, cx: left + (W - left - right) / 2, cy: H / 2, R };
}

let ahead = null; // the map for the reveal, drawn while everybody is still aiming: { key, canvas, done }

/** The map as a canvas and a promise for when it is on there. With `early` it is made ahead of time and may take longer. */
function mapFor({ map, from, km }, { W, H, cx, cy, R }, { early = false, stale } = {}) {
  const sea = getComputedStyle(document.body).getPropertyValue('--ground').trim();
  const spec = { map, from, width: W, height: H, cx, cy, kmPerPx: km / R, land: '#ffffff', sea, line: '#17130f' };
  const key = JSON.stringify([spec, devicePixelRatio]);
  if (ahead?.key === key && (early || ahead.done)) return { canvas: ahead.canvas, ready: Promise.resolve() };
  const canvas = h('canvas.pt-map');
  const mine = { key, canvas, done: false };
  if (early) ahead = mine;
  const ready = (map ? paintStreets : paintMap)(canvas, { ...spec, ...(early && { patience: 20_000 }), stale: early ? () => ahead !== mine : stale })
    .then((complete) => { mine.done = complete; });
  return { canvas, ready };
}

export default {
  /** Everyone's rocket stands in a bottle and leaves when its player fires. */
  answer(stage, state, ctx) {
    const { body, update } = shell(stage, state, ctx, { answeredLabel: 'fired' });
    if (state.question.data.q.length > 30) stage.classList.add('pt-long');
    const row = h('div.pt-bottles');
    body.append(h('p.intro-desc', `From ${state.question.data.from}: lay your phone flat, aim the rocket and flick it away.`));
    stage.append(row);
    const slots = new Map();
    const upd = (s) => {
      update(s);
      const pm = playerMap(s);
      for (const [id, el] of slots) if (!pm[id]) { el.remove(); slots.delete(id); }
      for (const p of s.players) {
        const fired = s.question.answered.includes(p.id);
        let el = slots.get(p.id);
        if (!el || el.dataset.logo !== p.logo) {
          const next = h('div.pt-slot', { 'data-logo': p.logo, html: `<svg viewBox="-30 -112 60 256"><g class="pt-rocket"><g transform="translate(0 -106)">${rocketSvg(p)}</g></g>${BOTTLE}</svg>` }, h('span', p.name));
          if (fired) next.classList.add('gone');
          if (el) el.replaceWith(next); else row.append(next);
          slots.set(p.id, (el = next));
        }
        el.classList.toggle('offline', !p.online);
        if (!fired || el.classList.contains('gone')) continue;
        el.classList.add('gone');
        const box = el.getBoundingClientRect();
        ctx.sfx.launch(((box.left + box.width / 2) / innerWidth) * 2 - 1);
        if (!calm.matches) {
          el.querySelector('.pt-rocket').animate([
            { transform: 'none', visibility: 'visible' }, { transform: 'translateY(4px)', offset: 0.15, easing: 'cubic-bezier(0.6, 0, 1, 0.7)' },
            { transform: 'translateY(-900px)', visibility: 'visible' },
          ], { duration: 900 });
        }
      }
    };
    upd(state);
    const { view } = state.question.data;
    if (view) mapFor(view, layout(stage, true), { early: true }).ready.catch(() => {}); // then the reveal tries again
    return { update: upd, cleanup: () => stage.classList.remove('pt-long') };
  },

  /** The map seen from above: all rockets fly the real distance in the direction they were pointed. */
  reveal(stage, state, ctx) {
    const r = state.question.reveal;
    const pm = playerMap(state);
    const entries = r.entries.filter((e) => pm[e.pid]);
    const flights = entries.toReversed(); // the furthest off goes first
    const times = showTimes(r.entries.length);

    let canvas = h('canvas.pt-map');
    const layer = h('div.pt-layer');
    const title = h('h1.q-title', 'Where did everyone point?');
    const story = h('p.pt-story', `Every rocket flies ${dist(r.km)} km, exactly as far as ${r.label}.`);
    const list = h(`ol.pt-list${entries.length > 10 ? '.many' : ''}`,
      entries.map((e) => h('li',
        avatar(pm[e.pid]), h('span.name', pm[e.pid].name),
        h('span.where', e.place), h('span.off', `${e.off}° off`), ptsOf(state, e))));
    stage.append(canvas, layer,
      h('div.pt-plate', h('p.kicker', `${state.round.title}, ${state.question.number} of ${state.question.count}`), title, story),
      entries.length ? h('div.pt-results', list) : null,
      h('small.pt-credit', `Map: ${r.credit}`));

    let alive = true;
    let raf;
    let started = null; // the show keeps going when the window changes size
    let answered = false;

    let builds = 0;
    function build() {
      const spot = layout(stage, entries.length > 0);
      const { rem, W, H, left, right, cx, cy, R } = spot;
      const px = (n) => n.toFixed(1);
      const toMap = (deg, dist) => { const [x, y] = polar(deg, dist); return [cx + x, cy + y]; };

      const id = ++builds;
      const stale = () => !alive || id !== builds;
      const { canvas: next, ready } = mapFor(r, spot, { stale });
      next.classList.remove('in');
      canvas.replaceWith(next);
      canvas = next;
      // The names of the towns come with the map, and also if there is no map.
      ready.catch((err) => console.warn(`[map] ${err.message}`)).then(() => {
        if (stale()) return;
        void next.offsetWidth; // or it doesn't fade in
        next.classList.add('in');
        layer.classList.add('mapped');
      });

      // Logos stand just outside the ring, each tied to the spot where its rocket came down.
      const face = (entries.length > 12 ? 2.5 : 3) * rem;
      const ring = R + face * 0.95;
      const spots = spread(flights.map((e) => e.heading), ((face * 1.08) / ring) * (180 / Math.PI));
      const [tx, ty] = toMap(r.bearing, R);

      // Town names where there is room for them; the answer is not among them.
      const taken = [[tx, ty, 6 * rem, 2 * rem], [cx, cy, 4 * rem, 2 * rem], ...spots.map((a) => [...toMap(a, ring), face * 0.8, face * 0.7])];
      const towns = r.towns.filter((t) => t.name !== r.label).map((t) => {
        const [e, s] = project(r.from, t);
        return { name: t.name, x: cx + (e / r.km) * R, y: cy + (s / r.km) * R, half: (t.name.length * 0.3 + 0.6) * rem };
      }).filter((t) => {
        if (t.x < left || t.x + 2 * t.half > W - right || t.y < rem || t.y > H - rem) return false;
        if (taken.some(([x, y, w, hh]) => Math.abs(t.x + t.half - x) < w + t.half && Math.abs(t.y - y) < hh + 0.7 * rem)) return false;
        taken.push([t.x + t.half, t.y, t.half, 0.7 * rem]);
        return true;
      });

      layer.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
        <g class="pt-towns">${towns.map((t) => `<circle cx="${px(t.x)}" cy="${px(t.y)}" r="${px(rem * 0.2)}"/><text x="${px(t.x + rem * 0.5)}" y="${px(t.y)}">${t.name}</text>`).join('')}</g>
        <circle class="pt-ring" cx="${px(cx)}" cy="${px(cy)}" r="${px(R)}"/>
        <g class="pt-right"><path class="case"/><path class="core"/></g>
        ${flights.map((e, i) => `<g data-i="${i}" style="--c:${pm[e.pid].color}"><path class="case"/><path class="core"/><path class="tie"/></g>`).join('')}
      </svg>`;
      layer.append(h('div.pt-home', { style: { left: `${cx}px`, top: `${cy}px` } }, r.map ? 'We’re here' : r.from.label));
      const rockets = flights.map((e) => h('div.pt-fly', { html: `<svg viewBox="-20 0 40 200">${rocketSvg(pm[e.pid])}</svg>` }));
      const golden = h('div.pt-fly.gold', { html: `<svg viewBox="-20 0 40 200">${rocketSvg({ color: '#ffc31f' })}</svg>` });
      const faces = flights.map((e, i) => {
        const [x, y] = toMap(spots[i], ring);
        return h('div.pt-face', { style: { left: `${x}px`, top: `${y}px`, fontSize: `${face / 2}px` } }, avatar(pm[e.pid]));
      });
      const pops = flights.map((e, i) => {
        const [x, y] = toMap(e.heading, R);
        return h('div.pt-pop', { style: { left: `${x}px`, top: `${y}px`, '--c': pm[e.pid].color }, html: burstSvg(i) });
      });
      const [lx, ly] = toMap(r.bearing, R * 0.58); // on the line itself, where no logos can be
      const goal = h('div.pt-goal', { style: { left: `${tx}px`, top: `${ty}px` } }, burst(4));
      const sign = h('div.pt-sign', { style: { left: `${lx}px`, top: `${ly}px` } }, r.sign);
      layer.append(...pops, ...faces, ...rockets, goal, golden, sign);

      const groups = [...layer.querySelectorAll('g[data-i]')];
      const gold = layer.querySelector('.pt-right');
      const trail = (g, deg, k) => {
        const [x, y] = toMap(deg, R * k);
        for (const path of g.querySelectorAll('.case, .core')) path.setAttribute('d', `M${px(cx)} ${px(cy)}L${px(x)} ${px(y)}`);
        return [x, y];
      };
      const place = (el, deg, k) => {
        const [x, y] = toMap(deg, R * k);
        el.style.transform = `translate(${x}px, ${y}px) rotate(${deg}deg)`;
        el.style.visibility = k > 0 && k < 1 ? 'visible' : 'hidden';
      };
      groups.forEach((g, i) => {
        const [x, y] = toMap(flights[i].heading, R);
        const [fx, fy] = toMap(spots[i], ring);
        g.querySelector('.tie').setAttribute('d', `M${px(x)} ${px(y)}L${px(fx)} ${px(fy)}`);
      });
      const ease = (t) => 1 - (1 - t) ** 2.2;

      /** Puts everything where it belongs `ms` after the start. */
      return (ms, quiet) => {
        flights.forEach((e, i) => {
          const t = Math.min(1, Math.max(0, (ms - times.first - i * times.gap) / times.fly));
          const el = groups[i];
          const was = Number(el.dataset.t || 0);
          if (t === was) return;
          el.dataset.t = t;
          trail(el, e.heading, ease(t));
          place(rockets[i], e.heading, t < 1 ? ease(t) : 1);
          const side = polar(e.heading, 0.8)[0];
          if (!was && !quiet) ctx.sfx.launch(side);
          if (t < 1) return;
          for (const x of [el, faces[i], pops[i]]) x.classList.add('down');
          if (!quiet) ctx.sfx.firework({ power: 0.2, side, gain: 0.6 });
        });
        const t = Math.min(1, Math.max(0, (ms - times.answer) / times.fly));
        const was = Number(gold.dataset.t || 0);
        if (t === was) return;
        gold.dataset.t = t;
        trail(gold, r.bearing, ease(t));
        place(golden, r.bearing, t < 1 ? ease(t) : 1);
        if (!was && !quiet) ctx.sfx.launch(0);
        if (t < 1) return;
        for (const x of [goal, sign]) x.classList.add('down');
        layer.classList.add('done');
        if (!answered) {
          answered = true;
          title.textContent = `${r.label} is ${windWords(r.target)}`;
          story.textContent = [`${dist(r.km)} km away, at ${r.target}°.`, r.note].filter(Boolean).join(' ');
          stage.classList.add('answered');
          if (!quiet) ctx.sfx.firework({ power: 1, side: polar(r.bearing, 0.8)[0], glitter: 2 });
        }
      };
    }

    let draw = null;
    const frame = (now) => {
      if (!alive) return;
      started ??= now;
      const ms = calm.matches ? times.done : now - started;
      draw(ms, calm.matches);
      if (ms < times.done) raf = requestAnimationFrame(frame);
    };
    const start = () => {
      if (!alive) return;
      const late = draw && started !== null;
      draw = build();
      if (late) draw(calm.matches ? times.done : performance.now() - started, true);
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(frame);
    };
    start();
    let settle;
    const resized = () => { clearTimeout(settle); settle = setTimeout(start, 200); };
    addEventListener('resize', resized);
    return {
      cleanup: () => {
        alive = false;
        cancelAnimationFrame(raf);
        clearTimeout(settle);
        removeEventListener('resize', resized);
      },
    };
  },
};
