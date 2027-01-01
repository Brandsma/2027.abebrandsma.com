import { avatar, h, playerMap } from '/shared/ui.js';
import { media, ptsOf, readScreen, shell } from './common.js';

const votes = (n) => `${n} vote${n === 1 ? '' : 's'}`;

/**
 * Lays out square pictures in the number of columns that makes them as large as the box allows, whether there is
 * one or twenty of them. `under` is the room in rem for a caption below each, `max` the largest size in rem.
 */
function fitSquares(box, { under = 0, max = Infinity } = {}) {
  const layout = () => {
    const n = box.children.length;
    const [W, H] = [box.clientWidth, box.clientHeight];
    if (!n || !W || !H) return;
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    const gap = parseFloat(getComputedStyle(box).columnGap) || 0;
    let [size, cols] = [0, 1];
    for (let c = 1; c <= n; c++) {
      const rows = Math.ceil(n / c);
      const s = Math.min((W - gap * (c - 1)) / c, (H - gap * (rows - 1)) / rows - under * rem, max * rem);
      if (s > size) [size, cols] = [s, c];
    }
    box.style.setProperty('--size', `${Math.floor(size)}px`);
    box.style.setProperty('--cols', cols);
  };
  new ResizeObserver(layout).observe(box);
  return box;
}

export default {
  /** The photo to remember, for questions that have one. */
  read(stage, state, ctx) {
    return readScreen(stage, state, ctx, { idle: false, extra: h('div.media-wrap', media(state.question.data)) });
  },

  draw(stage, state, ctx) {
    const { body, update } = shell(stage, state, ctx, { answeredLabel: 'finished', idle: true });
    body.append(h('p.intro-desc', 'Draw it on your phone, and don’t look it up.'));
    return update;
  },

  vote(stage, state, ctx) {
    const d = state.question.data;
    const { body, update } = shell(stage, state, ctx, { title: `Vote: ${d.q}`, answeredLabel: 'voted' });
    if (!d.drawings.length) body.append(h('p.intro-desc', 'No drawings this time.'));
    body.append(fitSquares(h('div.gallery-big', d.drawings.map((dr) =>
      h('div.frame', h('img', { src: dr.url, alt: '' }), h('span.num', `#${dr.n}`))))));
    return update;
  },

  reveal(stage, state, ctx) {
    const r = state.question.reveal;
    const pm = playerMap(state);
    const { body } = shell(stage, state, ctx);
    const list = r.drawings.filter((d) => pm[d.pid]);
    const [top, ...rest] = list;
    if (!top) return body.append(h('p.intro-desc', 'No drawings this time.'));
    body.append(h('div.draw-reveal',
      h('div.winner-frame',
        h('div.frame.big', h('img', { src: top.url, alt: '' })),
        h('div.winner-caption', avatar(pm[top.pid]), h('b', pm[top.pid].name), h('span', votes(top.votes)), ptsOf(state, top)),
      ),
      fitSquares(h('div.gallery-rest', rest.map((d) => h('div.frame.small',
        h('img', { src: d.url, alt: '' }),
        h('div.caption', avatar(pm[d.pid]), h('span', pm[d.pid].name), h('span.muted', { title: votes(d.votes) }, rest.length > 6 ? `♥ ${d.votes}` : votes(d.votes)))))), { under: 2.3, max: 20 }),
      r.reference ? h('div.reference', h('p.kicker', 'The real thing'), h('img', { src: r.reference, alt: '' })) : null,
    ));
  },
};
