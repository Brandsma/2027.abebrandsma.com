import { live, timeLeft } from './net.js';

/** Tiny DOM builder: h('div.card#id', { onclick, style }, children...) */
export function h(sel, attrs, ...children) {
  if (attrs === null || typeof attrs !== 'object' || attrs instanceof Node || Array.isArray(attrs)) {
    children.unshift(attrs);
    attrs = {};
  }
  const [, tag = 'div', rest = ''] = sel.match(/^([a-z0-9-]*)(.*)$/i);
  const el = document.createElement(tag || 'div');
  for (const part of rest.match(/[.#][^.#]+/g) || []) {
    if (part[0] === '.') el.classList.add(part.slice(1));
    else el.id = part.slice(1);
  }
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'style' && typeof v === 'object') {
      for (const [prop, val] of Object.entries(v)) {
        if (prop.startsWith('--')) el.style.setProperty(prop, val);
        else el.style[prop] = val;
      }
    }
    else if (k === 'html') el.innerHTML = v;
    else if (k in el && k !== 'list') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  append(el, children);
  return el;
}

function append(el, children) {
  for (const c of children.flat(Infinity)) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}

export const fmt = (n) => Math.round(n ?? 0).toLocaleString('en');

// A player's face is their logo: drawn by themselves or a default one. `face` is what goes inside a circle in the
// player's colour, `faceHtml` the same as a string, `drawLogo` paints a logo on a canvas.
export const face = (p) => (p ? h('img.logo', { src: p.logo, alt: '', decoding: 'sync', draggable: false }) : '?');
export const faceHtml = (p) => `<img class="logo" src="${p.logo}" alt="" decoding="sync">`;

export const avatar = (p, cls = '') =>
  h(`span.avatar${cls ? '.' + cls : ''}`, { style: { '--c': p?.color || '#888' }, title: p?.name }, face(p));

/** A name with a small face in front, for in a line of text. */
export const nameTag = (p) => h('span.name-tag', avatar(p, 'inline'), ` ${p.name}`);

const logos = new Map(); // url -> Image
/** The player's logo as an image, or null while it is loading. */
export function logoImage(p) {
  if (!p?.logo) return null;
  if (!logos.has(p.logo)) logos.set(p.logo, Object.assign(new Image(), { src: p.logo }));
  const img = logos.get(p.logo);
  return img.complete && img.naturalWidth ? img : null;
}

/** Loads the logos of these players; resolves when all of them are there (or failed). */
export const loadLogos = (players) => Promise.all(players.filter((p) => p?.logo).map((p) => logoImage(p) || logos.get(p.logo).decode().catch(() => {})));

/** Paints the logo with a ring in the player's colour, `d` wide. The logo itself is left out while it loads. */
export function drawLogo(g, p, x, y, d) {
  const img = logoImage(p);
  g.fillStyle = p.color;
  g.beginPath();
  g.arc(x, y, d / 2, 0, Math.PI * 2);
  g.fill();
  if (img) g.drawImage(img, x - d * 0.45, y - d * 0.45, d * 0.9, d * 0.9);
}

export const playerChip = (p, extra) => h('span.chip', { style: { '--c': p.color } }, avatar(p), h('span.chip-name', p.name), extra);

export const playerMap = (state) => Object.fromEntries((state.players || []).map((p) => [p.id, p]));

// ---------- look ----------

const GROUNDS = { red: '#d3261c', blue: '#1d3fa6', yellow: '#ffc31f', green: '#0a6847', pink: '#ffa3bf', night: '#10173a', text: '#000000' };
const ROUND_GROUNDS = ['blue', 'yellow', 'green', 'pink'];

/** Every round has its own ground colour, the same on the TV and the phones; red opens and closes. */
export function groundFor(s) {
  // Night falls in the lobby once there can be fireworks: on the TV for the first who is ready, on a phone for its own player.
  if (s.step.kind === 'lobby' && ('me' in s ? s.me?.ready : s.players.some((p) => p.ready))) return 'night';
  if (!s.round || s.step.kind === 'lobby' || s.step.kind === 'final') return 'red';
  if (s.round.type === 'teletekst' && s.question) return 'text';
  if (s.round.ties) return 'green'; // the final race is run on grass
  return ROUND_GROUNDS[s.round.index % ROUND_GROUNDS.length];
}

export function setGround(name) {
  document.body.dataset.ground = name;
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', GROUNDS[name]);
}

/** A drawn firework, one of six shapes. Colours come from --spark (.a) and --on (.b). */
export function burstSvg(n = 0) {
  const ring = (count, fn, off = 0) => Array.from({ length: count }, (_, i) => `<g transform="rotate(${((i + off) * 360) / count})">${fn(i)}</g>`).join('');
  const dot = (r, y) => `<circle cy="${-y}" r="${r}"/>`;
  const drop = (y0, y1, w) => `<path d="M0 ${-y0}L${w} ${-(y1 - w)}A${w} ${w} 0 0 0 ${-w} ${-(y1 - w)}Z"/>`;
  const shard = (y0, y1, w) => `<path d="M0 ${-y1}L${w} ${-y0}L${-w} ${-y0}Z"/>`;
  const dash = (y0, y1, w) => `<rect x="${-w / 2}" y="${-y1}" width="${w}" height="${y1 - y0}"/>`;
  const curl = (y0, y1, w) => `<path d="M0 ${-y0}Q${y1 * 0.42} ${-y1 * 0.62} 0 ${-y1}Q${y1 * 0.42 + w} ${-y1 * 0.6} ${w} ${-y0}Z"/>`;
  const [a, b] = [
    () => [ring(18, () => drop(16, 98, 4)), ring(18, () => drop(26, 66, 2.6), 0.5) + dot(8, 0)],
    () => [ring(14, () => curl(14, 98, 7)), ring(14, () => dot(3.4, 82), 0.72) + dot(9, 0)],
    () => [ring(12, () => dot(6.5, 90)) + ring(12, () => dot(4.6, 48)), ring(12, () => dot(5.4, 70), 0.5) + ring(8, () => dot(3.4, 27)) + dot(9, 0)],
    () => [ring(24, (i) => dash(i % 2 ? 30 : 48, i % 2 ? 74 : 98, 3.6)), ring(24, (i) => (i % 2 ? dot(3, 86) : dash(18, 38, 2.6))) + dot(7, 0)],
    () => [ring(16, (i) => shard(12, i % 2 ? 66 : 98, 6)), dot(20, 0)],
    () => [ring(10, () => shard(20, 98, 8)), ring(10, () => drop(30, 78, 4), 0.5) + dot(12, 0)],
  ][n % 6]();
  return `<svg class="burst" viewBox="-100 -100 200 200" aria-hidden="true"><g class="a" fill="currentColor">${a}</g><g class="b" fill="currentColor">${b}</g></svg>`;
}

export const burst = (n) => h('template', { html: burstSvg(n) }).content.firstChild;

export const OPTION_STYLE = [
  { color: 'var(--opt-0)', shape: '▲' },
  { color: 'var(--opt-1)', shape: '◆' },
  { color: 'var(--opt-2)', shape: '●' },
  { color: 'var(--opt-3)', shape: '■' },
  { color: 'var(--opt-4)', shape: '★' },
  { color: 'var(--opt-5)', shape: '✚' },
];

/** A burning fuse + seconds label that runs until state.deadline, also when the host moves that or pauses. Returns an element that cleans itself up. */
export function timerBar(state, { big = false, onTick } = {}) {
  const el = h(`div.timer${big ? '.big' : ''}`, h('div.fuse', h('div.fuse-cord'), h('div.fuse-tip', burst(4))), h('div.timer-label'));
  if (!state.deadline) el.classList.add('hidden');
  if (!state.deadline && !state.run) return el;
  const label = el.lastChild;
  let raf;
  let lastSec = null;
  const tick = () => {
    if (!el.isConnected && raf) return;
    const { deadline, phaseStartedAt, pausedAt } = live(state);
    el.classList.toggle('hidden', !deadline);
    el.classList.toggle('paused', !!pausedAt);
    const total = deadline - phaseStartedAt;
    const left = deadline ? Math.max(0, Math.min(total, timeLeft(state))) : 0;
    el.style.setProperty('--left', total > 0 ? Math.min(1, left / total) : 0);
    const sec = Math.ceil(left / 1000);
    if (deadline && sec !== lastSec) {
      label.textContent = sec;
      el.classList.toggle('urgent', sec <= 5);
      onTick?.(sec);
      lastSec = sec;
    }
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);
  return el;
}

/** Runs fn every frame while el stays in the document. */
export function animate(el, fn) {
  let started = false;
  const loop = () => {
    if (started && !el.isConnected) return;
    if (el.isConnected) started = true;
    fn();
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

export function confetti(durationMs = 4000) {
  const canvas = h('canvas.confetti');
  document.body.append(canvas);
  const ctx = canvas.getContext('2d');
  const W = (canvas.width = innerWidth * devicePixelRatio);
  const H = (canvas.height = innerHeight * devicePixelRatio);
  const colors = ['#ffc31f', '#ffa3bf', '#1d3fa6', '#0a6847', '#ffffff'];
  const parts = Array.from({ length: 220 }, () => ({
    x: Math.random() * W, y: -Math.random() * H * 0.5, vx: (Math.random() - 0.5) * 6, vy: 3 + Math.random() * 6,
    r: (4 + Math.random() * 6) * devicePixelRatio, a: Math.random() * Math.PI, va: (Math.random() - 0.5) * 0.3,
    c: colors[(Math.random() * colors.length) | 0],
  }));
  const end = performance.now() + durationMs;
  const frame = (t) => {
    ctx.clearRect(0, 0, W, H);
    for (const p of parts) {
      p.x += p.vx; p.y += p.vy; p.a += p.va; p.vy += 0.05;
      if (t < end && p.y > H) { p.y = -20; p.vy = 3 + Math.random() * 4; }
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a); ctx.fillStyle = p.c;
      ctx.fillRect(-p.r, -p.r / 2, p.r * 2, p.r); ctx.restore();
    }
    if (t < end + 3000) requestAnimationFrame(frame);
    else canvas.remove();
  };
  requestAnimationFrame(frame);
}
