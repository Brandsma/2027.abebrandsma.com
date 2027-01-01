// Jockeys' silks, saddle cloths and coats for the final race. Like the real ones they have to be told apart from the
// other side of the track, so: flat colours and one bold pattern.
import { h } from '/shared/ui.js';

const [RED, BLUE, YELLOW, GREEN, PINK, WHITE, BLACK, SKY, ORANGE, PURPLE] =
  ['#d3261c', '#1d3fa6', '#ffc31f', '#0a8a5a', '#ffa3bf', '#ffffff', '#17130f', '#7cc7ee', '#f0701a', '#6f3aa3'];

// [pattern, main colour, second colour, cap, coat]
const LOOKS = [
  ['stars', BLUE, YELLOW, YELLOW, 'black'],
  ['hoops', RED, WHITE, RED, 'bay'],
  ['spots', YELLOW, RED, RED, 'grey'],
  ['sash', PINK, BLACK, BLACK, 'chestnut'],
  ['chevrons', WHITE, BLUE, BLUE, 'dark'],
  ['quarters', ORANGE, SKY, SKY, 'palomino'],
  ['diamonds', PURPLE, YELLOW, PURPLE, 'bay'],
  ['stripes', BLACK, YELLOW, YELLOW, 'grey'],
  ['cross', WHITE, RED, WHITE, 'chestnut'],
  ['checks', SKY, BLUE, WHITE, 'black'],
  ['halves', RED, YELLOW, YELLOW, 'palomino'],
  ['hoops', PINK, PURPLE, PINK, 'dark'],
];
export const COATS = {
  bay: { body: '#8a4522', far: '#5f2d15', points: '#211510', hair: '#211510' },
  chestnut: { body: '#b8591f', far: '#833c13', points: '#b8591f', hair: '#d98a3e' },
  dark: { body: '#51301f', far: '#352016', points: '#1d1410', hair: '#1d1410' },
  black: { body: '#2f2a2b', far: '#1b1819', points: '#1b1819', hair: '#121011' },
  grey: { body: '#d5d3cd', far: '#a09d97', points: '#6f6c69', hair: '#f6f4ef' },
  palomino: { body: '#dba64f', far: '#aa7a30', points: '#dba64f', hair: '#fff3d6' },
};
const PATTERNS = ['hoops', 'spots', 'sash', 'stars', 'quarters', 'chevrons', 'stripes'];
const INKS = [RED, BLUE, YELLOW, GREEN, WHITE, PINK, PURPLE];

/** How horse `i` and its jockey look. After the first dozen the looks are combined from the same ingredients. */
export function lookOf(i) {
  const [pattern, main, second, cap, coat] = LOOKS[i]
    ?? [PATTERNS[i % 7], INKS[(i * 3) % 7], INKS[(i * 3 + 2 + (i % 3)) % 7], INKS[(i * 5 + 1) % 7], Object.keys(COATS)[i % 6]];
  return { pattern, main, second, cap, coat: COATS[coat] };
}

function star(g, x, y, r) {
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    const d = i % 2 ? r * 0.42 : r;
    g.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
  }
  g.fill();
}

/** Fills the box around (0, 0), `w` by `t`, with the pattern. Clip to the garment first. */
export function paintSilks(g, { pattern, main, second }, w, t) {
  const [l, top] = [-w / 2, -t / 2];
  g.fillStyle = main;
  g.fillRect(l, top, w, t);
  g.fillStyle = g.strokeStyle = second;
  const grid = (nx, ny, fn) => {
    for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) fn(l + ((x + 0.5) * w) / nx, top + ((y + 0.5) * t) / ny, x, y);
  };
  switch (pattern) {
    case 'hoops': for (let i = 0; i < 3; i++) g.fillRect(l, top + t * (0.1 + i * 0.32), w, t * 0.16); break;
    case 'stripes': for (let i = 0; i < 4; i++) g.fillRect(l + w * (0.06 + i * 0.25), top, w * 0.125, t); break;
    case 'spots': grid(4, 3, (x, y, i, j) => { g.beginPath(); g.arc(x + (j % 2 ? w / 8 : 0), y, Math.min(w, t) * 0.11, 0, 7); g.fill(); }); break;
    case 'stars': grid(3, 2, (x, y, i, j) => star(g, x + (j % 2 ? w / 7 : -w / 14), y, Math.min(w, t) * 0.19)); break;
    case 'halves': g.fillRect(0, top, w / 2, t); break;
    case 'quarters': g.fillRect(0, top, w / 2, t / 2); g.fillRect(l, 0, w / 2, t / 2); break;
    case 'checks': grid(6, 5, (x, y, i, j) => (i + j) % 2 && g.fillRect(x - w / 12, y - t / 10, w / 6, t / 5)); break;
    case 'diamonds': grid(3, 2, (x, y) => { g.beginPath(); g.moveTo(x, y - t * 0.22); g.lineTo(x + w * 0.14, y); g.lineTo(x, y + t * 0.22); g.lineTo(x - w * 0.14, y); g.fill(); }); break;
    default: {
      g.lineWidth = Math.min(w, t) * 0.2;
      g.beginPath();
      if (pattern === 'sash' || pattern === 'cross') { g.moveTo(l, top); g.lineTo(-l, -top); }
      if (pattern === 'cross') { g.moveTo(-l, top); g.lineTo(l, -top); }
      if (pattern === 'chevrons') for (const y of [-0.45, 0, 0.45]) { g.moveTo(l, top * 0.3 + y * t - t * 0.05); g.lineTo(0, y * t + t * 0.17); g.lineTo(-l, top * 0.3 + y * t - t * 0.05); }
      g.stroke();
    }
  }
}

/** The jacket and cap as printed in a racecard. */
export function jacket(i, size = 120) {
  const c = h('canvas.silks', { width: size * 2, height: size * 2 });
  const g = c.getContext('2d');
  const look = lookOf(i);
  g.scale(size / 50, size / 50);
  g.translate(50, 50);
  g.lineJoin = 'round';
  const body = new Path2D('M-13 -22L13 -22L20 -18L21 40L-21 40L-20 -18Z');
  const sleeves = new Path2D('M-19 -18C-30 -12 -38 8 -42 28L-31 33L-20 8ZM19 -18C30 -12 38 8 42 28L31 33L20 8Z');
  const cap = new Path2D('M-12 -30C-12 -50 12 -50 12 -30L21 -27L21 -25L-12 -26Z');
  g.fillStyle = look.main;
  g.fill(sleeves);
  g.save();
  g.clip(body);
  g.translate(0, 9);
  paintSilks(g, look, 42, 62);
  g.restore();
  g.fillStyle = look.cap;
  g.fill(cap);
  g.strokeStyle = '#17130f';
  g.lineWidth = 2;
  for (const p of [sleeves, body, cap]) g.stroke(p);
  return c;
}

/** The number a horse carries, as on its saddle cloth. */
export const cloth = (i) => h('span.cloth', String(i + 1));
