import { OPTION_STYLE, h } from '/shared/ui.js';
import { qHeader } from './common.js';

const LABELS = { style: 'Style', artist: 'Artist', title: 'Song name' };

/** A button for each answer; the first tap counts. */
function optionButtons(el, state, api, options) {
  const grid = h('div.options', { class: `options n${options.length}` });
  options.forEach((text, i) => {
    grid.append(h('button.opt', {
      style: { '--opt': OPTION_STYLE[i].color },
      onclick: async () => {
        grid.querySelectorAll('button').forEach((b) => (b.disabled = true));
        grid.children[i].classList.add('picked');
        const res = await api.submit(i);
        if (!res.ok) grid.querySelectorAll('button').forEach((b) => (b.disabled = false));
      },
    }, h('span.shape', OPTION_STYLE[i].shape), h('span.opt-text', text)));
  });
  el.append(grid);
}

/** A text box for each field with one button; what is typed survives reloads. */
function textBoxes(el, api, fields) {
  const inputs = fields.map((name, i) => h('input.text', {
    id: `song-${name}`, maxLength: 60, value: api.draft.get(name, ''), autocomplete: 'off', autocapitalize: 'words', spellcheck: false,
    enterKeyHint: i === fields.length - 1 ? 'send' : 'next',
    oninput: (e) => api.draft.set(name, e.target.value),
    onkeydown: (e) => {
      if (e.key !== 'Enter') return;
      const empty = inputs.find((x) => !x.value.trim());
      if (empty && empty !== e.target) empty.focus();
      else send();
    },
  }));
  const read = () => Object.fromEntries(fields.map((f, i) => [f, inputs[i].value.trim()]));
  const send = async () => {
    if (btn.disabled) return;
    const value = read();
    if (!Object.values(value).some(Boolean)) return inputs[0].focus();
    btn.disabled = true;
    const res = await api.submit(value);
    if (!res.ok) btn.disabled = false;
  };
  const btn = h('button.btn.primary.big', { onclick: send }, 'Send');
  el.append(h('div.text-answer.song-answer', fields.map((f, i) => h('label', h('span.label', LABELS[f]), inputs[i])), btn));
  setTimeout(() => inputs[0].focus(), 50);
  api.lastCall(btn, () => (Object.values(read()).some(Boolean) ? read() : null));
}

export default {
  answer(el, state, api) {
    const { options, fields, lyrics } = state.question.data;
    el.append(qHeader(state));
    if (lyrics) el.append(h('p.song-lyrics', `“${lyrics}”`));
    if (options) return optionButtons(el, state, api, options);
    el.append(h('p.hint', `Each is worth ${fields.length === 3 ? 'a third of' : 'half'} the points. Not sure? Send what you know.`));
    textBoxes(el, api, fields);
  },
  summary(s) {
    const { answer } = s.me;
    const { options } = s.question.data;
    if (options) return `You picked “${options[answer]}”`;
    return `You said ${Object.values(answer).filter(Boolean).map((v) => `“${v}”`).join(', ')}`;
  },
};
