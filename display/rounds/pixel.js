import { avatar, h, playerMap } from '/shared/ui.js';
import { elapsed } from '/shared/net.js';
import { ptsOf, shell } from './common.js';

const LEVELS = [80, 56, 40, 28, 20, 14, 10, 7, 5];
const SRC = 600;

/** Draws the source (image or emoji) once onto an offscreen canvas. */
function loadSource(d) {
  return new Promise((resolve) => {
    const c = document.createElement('canvas');
    if (d.emoji) {
      c.width = c.height = SRC;
      const x = c.getContext('2d');
      x.font = `${SRC * 0.8}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      x.fillText(d.emoji, SRC / 2, SRC * 0.55);
      return resolve(c);
    }
    const img = new Image();
    img.onload = () => {
      const scale = SRC / Math.max(img.naturalWidth || SRC, img.naturalHeight || SRC);
      c.width = Math.round((img.naturalWidth || SRC) * scale);
      c.height = Math.round((img.naturalHeight || SRC) * scale);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      resolve(c);
    };
    img.onerror = () => resolve(null);
    img.src = d.image;
  });
}

function pixelate(target, src, block) {
  const small = document.createElement('canvas');
  small.width = Math.max(1, Math.ceil(src.width / block));
  small.height = Math.max(1, Math.ceil(src.height / block));
  const sx = small.getContext('2d');
  sx.drawImage(src, 0, 0, small.width, small.height);
  target.width = src.width;
  target.height = src.height;
  const tx = target.getContext('2d');
  tx.imageSmoothingEnabled = false;
  tx.drawImage(small, 0, 0, target.width, target.height);
}

export default {
  answer(stage, state, ctx) {
    const d = state.question.data;
    const { body, update } = shell(stage, state, ctx, { answeredLabel: 'locked in' });
    const canvas = h('canvas.pixel-canvas');
    const worth = h('div.pixel-worth');
    body.append(h('div.pixel-wrap', canvas), worth);
    loadSource(d).then((src) => {
      if (!src) return body.append(h('p.error', 'Image missing'));
      let level = -1;
      const loop = () => {
        if (!canvas.isConnected) return;
        const frac = Math.min(0.999, Math.max(0, elapsed(state) / d.duration));
        const l = Math.floor(frac * LEVELS.length);
        if (l !== level) {
          level = l;
          pixelate(canvas, src, LEVELS[l]);
        }
        worth.textContent = `Worth ${Math.round(d.maxPoints - (d.maxPoints - d.minPoints) * frac)} points`;
        requestAnimationFrame(loop);
      };
      loop();
    });
    return update;
  },

  reveal(stage, state, ctx) {
    const r = state.question.reveal;
    const { body } = shell(stage, state, ctx);
    const canvas = h('canvas.pixel-canvas.sharp');
    const list = h('div.reveal-list.cols');
    body.append(h('div.pixel-reveal', h('div.pixel-wrap', canvas), h('div', h('p.kicker', 'It was'), h('h1.answer-big', r.answer), list)));
    loadSource(r).then((src) => src && pixelate(canvas, src, 1));
    const upd = (s) => {
      const pm = playerMap(s);
      list.replaceChildren(...s.question.reveal.entries.filter((e) => pm[e.pid]).map((e) =>
        h('div.reveal-row', { class: `reveal-row ${e.correct ? 'good' : 'bad'}` }, avatar(pm[e.pid]), h('span.name', pm[e.pid].name), h('span.muted.guess', `“${e.text}”`), ptsOf(s, e))));
    };
    upd(state);
    return upd;
  },
};
