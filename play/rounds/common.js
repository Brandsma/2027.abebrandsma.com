import { h, timerBar } from '/shared/ui.js';

export const qHeader = (state, text = state.question.data.q) =>
  h('div.qhead',
    h('small.qnum', state.question.count > 1 ? `${state.round.title}, ${state.question.number} of ${state.question.count}` : state.round.title),
    text ? h('p.qtext', text) : null,
    timerBar(state),
  );
