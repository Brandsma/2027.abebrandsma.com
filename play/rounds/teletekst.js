import { fmt, h } from '/shared/ui.js';
import { elapsed, timeLeft } from '/shared/net.js';
import { KEYS, PAGES } from '/shared/teletekst/pages.js';

/** Runs fn a few times a second for as long as el is on the page. */
function every(el, fn) {
  fn();
  const timer = setInterval(() => (el.isConnected ? fn() : clearInterval(timer)), 200);
}

function header(state) {
  const { page } = state.question.data;
  return h('div', { class: `tt-head paper-${PAGES[page].paper}` }, h('span', `${page} ${page === 702 ? '' : PAGES[page].name}`), h('span', `${state.question.number}/${state.question.count}`));
}

/** The timer needs the current deadline, which moves when the host adds time. */
function timer(get) {
  const bar = h('i');
  const label = h('b');
  const el = h('div.tt-timer', h('div.tt-bar', bar), label);
  const tick = () => {
    const s = get();
    if (!s.deadline) return;
    const left = Math.max(0, timeLeft(s));
    bar.style.width = `${Math.min(100, (left / (s.deadline - s.phaseStartedAt)) * 100)}%`;
    label.textContent = Math.ceil(left / 1000);
    el.classList.toggle('urgent', left <= 5000);
  };
  tick();
  return { el, start: () => every(el, tick) };
}

/** What the TV shows, for anyone who can't see it well. */
function clue(state) {
  const d = state.question.data;
  if (d.show) return h('div.tt-clue', h('p', h('span.tt-c-text', d.show[0]), ` ${d.show[1]}`));
  if (!d.captions) return null;
  const el = h('div.tt-clue', { 'aria-live': 'polite' });
  let shown = -1;
  const upd = () => {
    const list = d.captions.filter((c) => c.at <= elapsed(state));
    if (list.length === shown) return;
    shown = list.length;
    el.replaceChildren(...(shown ? list.map((c, i) => h('p', { class: i === shown - 1 ? 'new' : '' }, c.text)) : [h('p', 'Waiting for sound…')]));
  };
  setTimeout(() => every(el, upd));
  upd();
  return el;
}

function keys(el, state, api) {
  const box = h('div.tt-keys', state.question.data.options.map((text, i) => h('button', {
    class: `tt-key tt-${KEYS[i].ink}`,
    onclick: async (e) => {
      const all = [...box.children];
      all.forEach((b) => (b.disabled = true));
      e.currentTarget.classList.add('picked');
      const res = await api.submit(i);
      if (!res.ok) all.forEach((b) => { b.disabled = false; b.classList.remove('picked'); });
    },
  }, h('span.tt-tall', KEYS[i].letter), h('span', text))));
  el.append(box);
}

function form(el, api) {
  const input = h('input.tt-input', { placeholder: 'Film title, one try', 'aria-label': 'Film title. You get one try.', maxLength: 60, value: api.draft.get('text', ''), autocomplete: 'off', autocapitalize: 'words', spellcheck: false, enterKeyHint: 'send' });
  const send = async () => {
    if (!input.value.trim()) return input.focus();
    btn.disabled = true;
    const res = await api.submit(input.value.trim());
    if (!res.ok) btn.disabled = false;
  };
  const btn = h('button.tt-key.tt-g', { onclick: send }, h('span.tt-tall', '>'), h('span', 'Send'));
  input.addEventListener('input', () => api.draft.set('text', input.value));
  input.addEventListener('keydown', (e) => e.key === 'Enter' && send());
  el.append(h('div.tt-form', input, btn));
  api.lastCall(input, () => input.value.trim() || null);
}

export default {
  answer(el, initial, api) {
    let state = initial;
    el.classList.add('tt');
    const t = timer(() => state);
    const d = state.question.data;
    el.append(header(state), t.el, h('p.tt-q.tt-tall', d.q));
    if (d.options) keys(el, state, api);
    else if (d.captions) {
      // Captions keep coming in, so they go below the text box: it must not move while someone types.
      form(el, api);
      el.append(clue(state));
    } else {
      el.append(clue(state));
      form(el, api);
    }
    t.start();
    return (s) => (state = s);
  },

  done(el, initial) {
    let state = initial;
    el.classList.add('tt');
    const d = initial.question.data;
    const t = timer(() => state);
    const count = h('p.tt-c-text');
    const upd = (s) => {
      state = s;
      count.textContent = `${s.question.answered.length} of ${s.players.length} answered`;
    };
    const { answer } = initial.me;
    el.append(header(state), t.el, h('div.tt-result', h('p.tt-tall.tt-q', 'Sent'), h('p', d.options ? `${KEYS[answer].letter}: ${d.options[answer]}` : `“${answer}”`), count));
    t.start();
    upd(initial);
    return upd;
  },

  result(el, initial) {
    el.classList.add('tt');
    const box = h('div.tt-result');
    el.append(header(initial), box);
    const upd = (s) => {
      const r = s.me.result;
      if (!r) return box.replaceChildren(h('p.tt-tall', 'Look at the TV'));
      box.replaceChildren(...[
        h('p', { class: `tt-tall verdict tt-${r.tone === 'good' ? 'g' : 'r'}` }, r.headline),
        h('p', r.detail),
        h('p.tt-tall.score-now', `+${fmt(r.points)}`),
        s.me.boosted && r.points > 0 ? h('p', `incl. ×${s.round.boost.multiplier} comeback boost`) : null,
        h('p.tt-c-text', `You’re #${s.me.rank} of ${s.me.playerCount}`),
      ].filter(Boolean));
    };
    upd(initial);
    return upd;
  },
};
