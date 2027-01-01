import { h, timerBar } from '/shared/ui.js';
import { serverNow } from '/shared/net.js';
import { ALL_ON, BUTTONS, LIGHTS, makePanel, SWITCHES } from '/shared/panel.js';

// Survives leaving the screen for a moment (editing your name).
let kept = { run: null, log: '', n: 0, duds: 0 };
const WHIRL_MS = 1100;

const TICKS = Array.from({ length: 13 }, (_, i) => `<path d="M0 -${i % 3 ? 82 : 78}V-90" transform="rotate(${-62 + (i * 124) / 12})" stroke="${i > 9 ? '#b3201a' : '#1b1c1a'}" stroke-width="${i % 3 ? 1.5 : 3}"/>`).join('');
const bulbs = (lit) => h('div.bulbs', Array.from({ length: LIGHTS }, (_, i) => h(`span.bulb${(lit >> i) & 1 ? '.on' : ''}`, h('i'), h('small', i + 1))));

export default {
  play(el, state, api) {
    const d = state.question.data;
    const run = state.phaseStartedAt;
    if (kept.run !== run) kept = { run, log: '', n: 0, duds: 0, ...d.mine };
    const me = kept;
    const panel = makePanel(d.seed, d.moves);
    let st = panel.replay(me.log);
    let submitted = false;
    let whirlUntil = 0;

    const row = bulbs(st.l);
    const needle = h('i.cb-needle');
    const gauge = h('div.cb-gauge', { role: 'img', 'aria-label': 'How close you are', html: `<svg viewBox="-100 -100 200 100" aria-hidden="true">${TICKS}</svg>` }, h('span', 'cold'), h('span', 'hot'), needle);
    const message = h('div.cb-message', { role: 'status' });
    const control = (c, cls, label, ...inside) => h(`button.${cls}`, { type: 'button', 'aria-label': label, onclick: () => press(c) }, ...inside);
    const switches = SWITCHES.map((c) => control(c, 'cb-switch', `Switch ${c}`, h('i'), h('small', c)));
    const buttons = BUTTONS.map((c) => control(c, 'cb-push', `Button ${c}`, h('i'), h('small', c)));
    const box = h('div.cb-box',
      row,
      gauge,
      h('div.cb-row', switches),
      h('div.cb-row', buttons),
      h('div.cb-foot', h('span', 'Get all the lights on'), h('button.cb-reset', { type: 'button', onclick: reset }, 'Start again')),
      message,
    );
    el.append(timerBar({ phaseStartedAt: d.startAt, deadline: d.endAt }), box);

    const playing = () => !submitted && serverNow() >= d.startAt && serverNow() < d.endAt;
    const send = () => api.emit('pad', { log: me.log, n: me.n, duds: me.duds });

    function show() {
      [...row.children].forEach((b, i) => b.classList.toggle('on', !!((st.l >> i) & 1)));
      SWITCHES.forEach((c, i) => switches[i].classList.toggle('up', me.log.split(c).length % 2 === 0));
      const close = 1 - Math.min(1, panel.distance(st) / Math.min(panel.farthest, d.moves + 2));
      gauge.style.setProperty('--at', `${-62 + close * 124}deg`);
    }

    function press(c) {
      if (!playing()) return;
      st = panel.press(st, c);
      me.log += c;
      me.n++;
      navigator.vibrate?.(10);
      if (c === panel.dud) {
        // It does nothing, but with conviction.
        me.duds++;
        whirlUntil = performance.now() + WHIRL_MS;
        gauge.classList.add('whirl');
        box.classList.add('buzz');
        navigator.vibrate?.([30, 30, 30, 30, 90]);
        setTimeout(() => {
          if (performance.now() < whirlUntil - 20) return;
          gauge.classList.remove('whirl');
          box.classList.remove('buzz');
        }, WHIRL_MS);
      }
      show();
      send();
      if (st.l === ALL_ON) {
        submitted = true;
        navigator.vibrate?.([60, 40, 160]);
        api.submit({ log: me.log, n: me.n, duds: me.duds }).then((res) => (submitted = res.ok));
      }
    }

    function reset() {
      if (!playing()) return;
      me.log = '';
      st = panel.start;
      show();
      send();
    }

    show();
    if (me.log) send();
    const tick = setInterval(() => {
      const now = serverNow();
      const text = now < d.startAt ? String(Math.ceil((d.startAt - now) / 1000)) : now >= d.endAt && !submitted ? 'Power cut!' : '';
      if (message.textContent !== text) message.textContent = text;
      box.classList.toggle('dead', now >= d.endAt);
    }, 100);
    return { update: (s) => (state = s), cleanup: () => clearInterval(tick) };
  },

  done(el, s) {
    const ms = s.question.data.times?.[s.me.id];
    el.className = 'round-panel';
    el.append(h('div.cb-box.cb-done', bulbs(ALL_ON), h('h2', 'Lights on!'), h('p', `${ms === undefined ? '' : `${(ms / 1000).toFixed(1)} seconds, `}${s.me.answer.n} presses`)));
  },
};
