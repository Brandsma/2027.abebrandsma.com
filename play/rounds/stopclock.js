import { h } from '/shared/ui.js';
import { qHeader } from './common.js';

// The stopwatch runs entirely on the phone. The start time is saved, so a reload doesn't give a free retry.
export default {
  answer(el, state, api) {
    const d = state.question.data;
    const display = h('div.clock', '0.00');
    const btn = h('button.big-round');
    el.append(qHeader(state, null), h('h2.target', `Stop at ${d.target.toFixed(2)}s`), display, btn,
      h('p.muted.small', `The clock disappears after ${d.visibleFor} seconds.`));

    let startedAt = api.draft.get('clock');
    const run = () => {
      if (!display.isConnected || !startedAt) return;
      const t = (Date.now() - startedAt) / 1000;
      if (t < d.visibleFor) display.textContent = t.toFixed(2);
      else {
        display.textContent = '??.??';
        display.classList.add('hidden-time');
      }
      requestAnimationFrame(run);
    };
    const setMode = () => {
      btn.textContent = startedAt ? 'Stop' : 'Start';
      btn.className = `big-round ${startedAt ? 'stop' : 'start'}`;
    };
    btn.addEventListener('click', async () => {
      if (!startedAt) {
        startedAt = Date.now();
        api.draft.set('clock', startedAt);
        setMode();
        requestAnimationFrame(run);
        return;
      }
      const ms = Date.now() - startedAt;
      btn.disabled = true;
      display.textContent = '';
      const res = await api.submit(ms);
      if (!res.ok) btn.disabled = false;
    });
    setMode();
    if (startedAt) requestAnimationFrame(run);
  },
  summary: () => 'Time locked in. See how close you were on the big screen.',
};
