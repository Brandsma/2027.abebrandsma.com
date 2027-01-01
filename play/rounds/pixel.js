import { h } from '/shared/ui.js';
import { elapsed } from '/shared/net.js';
import { qHeader } from './common.js';

/** A text box with a submit button; the draft survives reloads. */
function textAnswer(el, state, api, { placeholder, button, extra } = {}) {
  const input = h('input.text', { placeholder, maxLength: 60, value: api.draft.get('text', ''), autocomplete: 'off', autocapitalize: 'sentences', enterKeyHint: 'send' });
  const send = async () => {
    if (!input.value.trim()) return input.focus();
    btn.disabled = true;
    const res = await api.submit(input.value.trim());
    if (!res.ok) btn.disabled = false;
  };
  const btn = h('button.btn.primary.big', { onclick: send }, button || 'Submit');
  input.addEventListener('input', () => api.draft.set('text', input.value));
  input.addEventListener('keydown', (e) => e.key === 'Enter' && send());
  el.append(h('div.text-answer', input, extra, btn));
  setTimeout(() => input.focus(), 50);
  api.lastCall(input, () => input.value.trim() || null);
  return { input, btn };
}

export default {
  answer(el, state, api) {
    const d = state.question.data;
    const worth = h('span.worth');
    el.append(qHeader(state), h('p.hint', 'Look at the big screen. You get one guess, and guessing earlier is worth more.'));
    textAnswer(el, state, api, { placeholder: 'Your guess', button: 'Lock in', extra: h('p.worth-line', 'Worth now: ', worth) });
    const tick = () => {
      if (!el.isConnected || !worth.isConnected) return;
      const frac = Math.min(1, Math.max(0, elapsed(state) / d.duration));
      worth.textContent = `${Math.round(d.maxPoints - (d.maxPoints - d.minPoints) * frac)} pts`;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  },
  summary: (s) => `Locked in: “${s.me.answer}”`,
};
