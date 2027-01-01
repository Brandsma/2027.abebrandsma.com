import { avatar, burst, h, playerMap } from '/shared/ui.js';
import { shell } from './common.js';

const INKS = 4; // paper colours, see .cutout in display.css
const SIZES = [1, 0.7, 1.15, 0.8, 1, 0.65]; // how much room each picture gets, from left to right
const NAME_ROOM = 9.5; // rem, so that a narrow tower still has room for its name
const OVERLAP = 0.12; // share of its width that a picture shares with its neighbours

/** A cut-out picture: a colour `photo`, or else a printed one, black dots on paper that gets its colour here. */
function cutout({ image, photo }, ink) {
  const img = h('img', { src: photo || image, alt: '' });
  const el = h('div.cutout', photo ? {} : { class: `cutout printed ink-${ink % INKS}`, style: { '--img': `url("${image}")` } }, img);
  img.addEventListener('load', () => el.style.setProperty('--shape', img.naturalWidth / img.naturalHeight));
  return el;
}

const loaded = (el) => Promise.all([...el.querySelectorAll('img')].map((img) => img.decode().catch(() => {})));

/** Makes a strip as narrow as its text, also when that takes several lines. */
function shrink(strip) {
  strip.style.width = '';
  const text = document.createRange();
  text.selectNodeContents(strip);
  const { paddingLeft, paddingRight } = getComputedStyle(strip);
  strip.style.width = `${Math.ceil(text.getBoundingClientRect().width + parseFloat(paddingLeft) + parseFloat(paddingRight)) + 1}px`;
}

/** All pictures side by side in one heap, as large as the space allows, with their names on strips of paper. */
function collage(items) {
  const parts = items.map((it, i) => ({ el: cutout(it, i), name: h('span.strip-name', it.label) }));
  const el = h('div.collage', burst(4), parts.map((p) => p.el), parts.map((p) => p.name));
  const layout = () => {
    const [W, H] = [el.clientWidth, el.clientHeight];
    const shapes = parts.map((p) => {
      const img = p.el.firstChild;
      return img.naturalWidth ? img.naturalWidth / img.naturalHeight : 1;
    });
    const room = NAME_ROOM * parseFloat(getComputedStyle(document.documentElement).fontSize);
    const heights = (area) => shapes.map((s, i) => Math.min(H, Math.sqrt((area * SIZES[i % SIZES.length]) / s)));
    const slots = (hs) => hs.map((x, i) => Math.max(room, x * shapes[i] * (1 - OVERLAP)));
    const span = (hs) => slots(hs).reduce((a, b) => a + b, 0);
    let [lo, hi] = [0, H * H * 4];
    for (let i = 0; i < 30; i++) {
      const mid = (lo + hi) / 2;
      if (span(heights(mid)) < W) lo = mid;
      else hi = mid;
    }
    const hs = heights(lo);
    const gap = Math.max(0, W - span(hs)) / parts.length;
    const widths = slots(hs).map((s) => s + gap);
    let x = 0;
    parts.forEach((p, i) => {
      const w = hs[i] * shapes[i];
      const lift = i % 2 ? (H - hs[i]) * 0.55 : 0;
      const middle = Math.max(w / 2, Math.min(W - w / 2, x + widths[i] / 2));
      Object.assign(p.el.style, { left: `${middle - w / 2}px`, bottom: `${lift}px`, width: `${w}px`, height: `${hs[i]}px` });
      Object.assign(p.name.style, { left: `${middle}px`, bottom: `${lift + H * 0.03}px`, maxWidth: `${widths[i] * 0.97}px` });
      shrink(p.name);
      x += widths[i];
    });
    el.classList.add('ready');
  };
  loaded(el).then(() => new ResizeObserver(layout).observe(el));
  return el;
}

const cards = (d) => h('div.tl-cards', d.items.map((it) => h('div.tl-card', it.label)));
const things = (d) => (d.items.every((it) => it.image) ? [collage(d.items)] : [cards(d)]);

export default {
  answer(stage, state, ctx) {
    const { body, update } = shell(stage, state, ctx, { hint: state.question.data.hint });
    body.append(...things(state.question.data));
    return update;
  },

  /** The same pictures, always printed, one by one in the right order on a line. */
  reveal(stage, state, ctx) {
    const r = state.question.reveal;
    const pm = playerMap(state);
    const { body } = shell(stage, state, ctx);
    const colour = Object.fromEntries(state.question.data.items.map((it, i) => [it.id, i]));
    const at = (i) => ({ animationDelay: `${0.4 + i * 0.7}s` });
    body.append(h('div.tl-line', { style: { '--n': r.items.length } }, r.items.map((it, i) =>
      h('div.tl-stop', { style: at(i) },
        h('div.tl-pic', it.image ? cutout(it, colour[it.id]) : null),
        h('b.tl-value', it.value ?? i + 1),
        h('span.tl-label', it.label)))));
    const perfect = r.perfect.filter((id) => pm[id]);
    body.append(h('div.fastest.delayed', { style: at(r.items.length) },
      perfect.length ? [h('span', 'All in the right order:'), perfect.map((id) => h('span.chip', avatar(pm[id]), pm[id].name))] : h('span', 'Nobody got the whole order right.')));
    if (r.note) body.append(h('p.explain', r.note));
  },
};
