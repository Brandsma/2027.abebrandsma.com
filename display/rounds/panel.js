import { avatar, h, playerMap, timerBar } from '/shared/ui.js';
import { serverNow } from '/shared/net.js';
import { ALL_ON, LIGHTS, makePanel, SWITCHES } from '/shared/panel.js';
import { pts } from './common.js';

const seconds = (ms) => `${(ms / 1000).toFixed(1)} s`;

export default {
  // A wall of boxes, one per player, showing their lights live.
  play(stage, state, ctx) {
    const d = state.question.data;
    const start = makePanel(d.seed, d.moves).start.l;
    const wall = h('div.cb-wall');
    const count = h('div.big-countdown');
    let lastSec = null;
    const timer = timerBar({ phaseStartedAt: d.startAt, deadline: d.endAt }, {
      big: true,
      onTick: (sec) => {
        if (sec <= 5 && sec > 0 && lastSec !== null) ctx.sfx.tick();
        if (sec === 0 && lastSec > 0) ctx.sfx.timeUp();
        lastSec = sec;
      },
    });
    stage.append(h('div.tw-hud', h('div.tw-lead', d.q), timer), h('div.cb-stage', wall, count));

    const boxes = new Map(); // pid -> { el, bulbs, note }
    let lights = {};
    let times = d.times;
    let zapped = 0;
    function light(pid) {
      const b = boxes.get(pid);
      if (!b) return;
      const lit = pid in times ? ALL_ON : lights[pid] ?? start;
      b.bulbs.forEach((x, i) => x.classList.toggle('on', !!((lit >> i) & 1)));
      const place = Object.entries(times).sort((x, y) => x[1] - y[1]).findIndex(([id]) => id === pid) + 1;
      b.el.classList.toggle('solved', place > 0);
      b.el.classList.toggle('first', place === 1);
      b.note.textContent = place ? `#${place}, ${seconds(times[pid])}` : '';
    }
    function update(s) {
      state = s;
      const fresh = Object.keys(s.question.data.times).filter((pid) => !(pid in times));
      if (fresh.length) (Object.keys(times).length ? ctx.sfx.answer : ctx.sfx.win)();
      times = s.question.data.times;
      const show = s.players.filter((p) => p.online || p.id in times || p.id in lights);
      for (const [pid, b] of boxes) if (!show.some((p) => p.id === pid)) { b.el.remove(); boxes.delete(pid); }
      for (const p of show) {
        if (boxes.has(p.id)) continue;
        const bulbs = Array.from({ length: LIGHTS }, () => h('span.bulb', h('i')));
        const note = h('b.cb-note');
        const el = h('div.cb-unit', h('div.cb-name', avatar(p), h('span', p.name), note), h('div.bulbs', bulbs));
        boxes.set(p.id, { el, bulbs, note });
        wall.append(el);
      }
      const n = show.length;
      wall.style.setProperty('--cols', n <= 4 ? 2 : n <= 12 ? 3 : 4);
      wall.classList.toggle('roomy', n <= 9);
      for (const pid of boxes.keys()) light(pid);
    }
    update(state);

    const onLive = (e) => {
      const f = e.detail;
      if (!f.lights) return;
      const old = lights;
      lights = f.lights;
      for (const pid of Object.keys(lights)) if (lights[pid] !== old[pid]) light(pid);
      for (const [kind, pid] of f.ev || []) {
        const b = boxes.get(pid);
        if (kind !== 'dud' || !b) continue;
        b.el.classList.remove('buzz');
        void b.el.offsetWidth; // restart the animation
        b.el.classList.add('buzz');
        if (performance.now() - zapped > 350) {
          zapped = performance.now();
          ctx.sfx.zap();
        }
      }
    };
    ctx.bus.addEventListener('live', onLive);

    let shown = null;
    const tick = setInterval(() => {
      const now = serverNow();
      const text = now < d.startAt ? String(Math.ceil((d.startAt - now) / 1000)) : now < d.startAt + 900 ? 'Go!' : '';
      if (text === shown) return;
      if (now < d.startAt) ctx.sfx.tick();
      else if (text) ctx.sfx.go();
      shown = text;
      count.textContent = text;
      count.className = 'big-countdown tw-count';
      void count.offsetWidth;
      if (text) count.classList.add('show');
    }, 100);
    return {
      update,
      cleanup: () => {
        clearInterval(tick);
        ctx.bus.removeEventListener('live', onLive);
      },
    };
  },

  reveal(stage, state) {
    const pm = playerMap(state);
    const { points } = state.question;
    const { entries: all, manual, solution } = state.question.reveal;
    const entries = all.filter((e) => pm[e.pid]);
    const first = entries.find((e) => e.ms !== null);
    const useless = [...entries].sort((a, b) => b.duds - a.duds)[0];
    const cap = (c) => h(`span.cb-cap${SWITCHES.includes(c) ? '.sw' : ''}`, c);
    stage.append(
      h('h1.tw-title', first ? `${pm[first.pid].name} got the lights on in ${seconds(first.ms)}` : 'Nobody got all the lights on'),
      h('div.cb-reveal',
        h('div.cb-manual',
          h('h2', 'What it all did'),
          h('dl', manual.map(([c, text]) => h('div', h('dt', cap(c)), h('dd', text)))),
          h('p', 'Shortest way: ', solution.map(cap)),
        ),
        h('div.cb-results',
          h(`div.reveal-list${entries.length > 10 ? '.cols' : ''}`, entries.map((e, i) => h('div.reveal-row',
            h('b', e.ms === null ? '' : `${i + 1}.`), avatar(pm[e.pid]), h('span.name', pm[e.pid].name),
            h('span', e.ms === null ? `${e.lights} of ${LIGHTS} lights` : seconds(e.ms)), pts(points[e.pid] ?? 0)))),
          useless?.duds > 1 ? h('p.cb-useless', `${pm[useless.pid].name} pressed the button that does nothing ${useless.duds} times.`) : null,
        ),
      ),
    );
  },
};
