import { avatar, h, playerMap } from '/shared/ui.js';
import { ptsOf, shell } from './common.js';

export default {
  answer(stage, state, ctx) {
    const d = state.question.data;
    const { body, update } = shell(stage, state, ctx, { title: null, answeredLabel: 'stopped' });
    body.append(h('p.kicker', 'Stop the clock at exactly'), h('div.target-big', `${d.target.toFixed(2)}s`), h('p.intro-desc', 'Press Start on your phone whenever you’re ready, then Stop at the right moment. The clock disappears.'));
    return update;
  },

  reveal(stage, state, ctx) {
    const r = state.question.reveal;
    const pm = playerMap(state);
    const { body } = shell(stage, state, ctx, { title: `Target: ${r.target.toFixed(2)}s` });
    const entries = r.entries.filter((e) => pm[e.pid]);
    const maxErr = Math.max(1000, ...entries.map((e) => Math.abs(e.err)));
    body.append(h('div.reveal-list.cols', entries.map((e, i) =>
      h('div.reveal-row.good', { style: { animationDelay: `${0.3 + (entries.length - 1 - i) * 0.2}s` } },
        h('b', `${i + 1}.`), avatar(pm[e.pid]), h('span.name', pm[e.pid].name),
        h('span.clock-time', `${(e.ms / 1000).toFixed(2)}s`),
        h('span.err-bar', h('span', { style: { width: `${(Math.abs(e.err) / maxErr) * 100}%` } })),
        ptsOf(state, e)))));
  },
};
