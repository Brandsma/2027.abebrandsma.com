import { KINDS } from './tower.js';

// The look of the tower round: plain wooden toy blocks on a maple floor. Every block is painted once
// (grain, worn edges, a soft shadow) and then only moved and turned.
const PX = 90; // sprite pixels per unit
const PAD = 0.3; // room around a block for its shadow
const TONES = {
  pale: ['#ecd09a', '#c79f5f'], honey: ['#d9ae74', '#a87840'], rosy: ['#cda07c', '#98694a'], dark: ['#80603f', '#4c351f'],
};
const BLOCK_TONES = ['rosy', 'honey', 'pale', 'dark', 'dark', 'pale', 'dark', 'pale', 'rosy', null, 'pale', 'honey'];
const WILD_TONES = ['pale', 'rosy', 'dark', 'honey', null, 'pale', 'dark', 'rosy', null, 'honey', 'rosy']; // ids from 100
const toneOf = (id) => TONES[(id < 100 ? BLOCK_TONES[id] : WILD_TONES[id - 100]) || 'honey'];
const END_GRAIN = new Set([2, 5]); // cubes that show their year rings

function random(seed) {
  let s = seed * 7919 + 17;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.ceil(w);
  c.height = Math.ceil(h);
  return c;
}

/** Long wavy lines along x, over an area centred on 0,0. */
function grain(g, rnd, w, h, color, density = 11) {
  g.strokeStyle = color;
  for (let y = -h / 2; y < h / 2; y += (0.5 + rnd()) / density) {
    g.globalAlpha = 0.08 + rnd() * 0.3;
    g.lineWidth = 0.012 + rnd() * 0.035;
    const [bend, phase] = [0.01 + rnd() * 0.035, rnd() * 6];
    g.beginPath();
    for (let x = -w / 2; x <= w / 2 + 0.1; x += 0.15) g.lineTo(x, y + Math.sin(x * 1.3 + phase) * bend);
    g.stroke();
  }
  g.globalAlpha = 1;
}

function rings(g, rnd, color) {
  const [cx, cy] = [-0.9 + rnd() * 0.3, -1];
  g.strokeStyle = color;
  for (let r = 0.3; r < 2.8; r += 0.06 + rnd() * 0.09) {
    g.globalAlpha = 0.15 + rnd() * 0.35;
    g.lineWidth = 0.02 + rnd() * 0.035;
    g.beginPath();
    g.arc(cx, cy, r, 0, 7);
    g.stroke();
  }
  g.globalAlpha = 1;
}

const sprites = new Map();
function sprite(id, kind) {
  const key = `${id}:${kind}`;
  if (sprites.has(key)) return sprites.get(key);
  const k = KINDS[kind];
  const points = k.outline || k.parts[0];
  const half = Math.max(...points.flat().map(Math.abs)) + PAD;
  const make = () => {
    const c = canvas(half * 2 * PX, half * 2 * PX);
    const g = c.getContext('2d');
    g.setTransform(PX, 0, 0, -PX, half * PX, half * PX);
    g.lineJoin = 'round';
    return [c, g];
  };
  const path = new Path2D();
  for (const [x, y] of points) path.lineTo(x, y);
  path.closePath();

  const [shadow, sg] = make();
  sg.filter = `blur(${0.07 * PX}px)`; // Safari ignores this and gets a crisp shadow
  sg.fillStyle = 'rgb(60 36 14 / 0.42)';
  sg.fill(path);

  const [face, g] = make();
  const rnd = random(id + 3);
  g.save();
  g.clip(path);
  if (k.name === 'ice') {
    g.fillStyle = 'rgb(196 232 245 / 0.86)';
    g.fill(path);
    g.strokeStyle = 'rgb(255 255 255 / 0.9)';
    for (const [x, w] of [[-0.45, 0.13], [-0.15, 0.06], [0.45, 0.05]]) {
      g.lineWidth = w;
      g.beginPath();
      g.moveTo(x - 0.3, -0.35);
      g.lineTo(x + 0.25, 0.35);
      g.stroke();
    }
    g.lineWidth = 0.12;
    g.strokeStyle = 'rgb(90 160 190 / 0.6)';
    g.stroke(path);
  } else if (k.name === 'iron') {
    g.fillStyle = '#4b4f55';
    g.fill(path);
    for (const [w, color] of [[0.3, '#5d636b'], [0.12, '#26292d']]) {
      g.lineWidth = w;
      g.strokeStyle = color;
      g.stroke(path);
    }
    // A cast-iron weight with its ring.
    g.lineWidth = 0.09;
    g.strokeStyle = '#a9b0b8';
    g.beginPath();
    g.arc(0, 0, 0.22, 0, 7);
    g.stroke();
  } else {
    const [base, dark] = toneOf(id);
    g.fillStyle = base;
    g.fill(path);
    const upright = k.name === 'column' || k.name === 'stick';
    if (upright) g.rotate(Math.PI / 2); // the grain runs along the block
    if (END_GRAIN.has(id)) rings(g, rnd, dark);
    else grain(g, rnd, half * 2, half * 2, dark);
    if (upright) g.rotate(-Math.PI / 2);
    // Rounded, worn edges: dark at the very rim, a light line just inside it.
    for (const [w, a, color] of [[0.3, 0.13, dark], [0.17, 0.25, '#fff3d6'], [0.09, 0.75, dark]]) {
      g.globalAlpha = a;
      g.lineWidth = w;
      g.strokeStyle = color;
      g.stroke(path);
    }
  }
  g.restore();
  const s = { face, shadow, half };
  sprites.set(key, s);
  return s;
}

/** Draws packed blocks [id, kind, x, y, angle] on a canvas whose y axis has been flipped to point up. */
export function drawBlocks(g, blocks, heldIds = []) {
  const put = (img, half, x, y, a) => {
    g.save();
    g.translate(x, y);
    g.rotate(a);
    g.scale(1, -1);
    g.drawImage(img, -half, -half, half * 2, half * 2);
    g.restore();
  };
  for (const [id, kind, x, y, a] of blocks) {
    const s = sprite(id, kind);
    const lift = heldIds.includes(id) ? 0.3 : 0.1; // a lifted block is closer to you
    put(s.shadow, s.half, x + lift, y - lift, a);
  }
  for (const [id, kind, x, y, a] of blocks) put(sprite(id, kind).face, sprite(id, kind).half, x, y, a);
}

let boards = null;
/** Fills a rectangle (in pixels) with floorboards; `unit` is the size of one world unit in pixels. */
export function drawBoards(g, x, y, w, h, unit, ox = 0, oy = 0) {
  const T = 12; // units per tile
  if (!boards) {
    boards = canvas(T * 50, T * 50);
    const b = boards.getContext('2d');
    b.scale(50, 50);
    const rnd = random(5);
    for (let row = 0; row < 6; row++) {
      const split = 2 + rnd() * 8;
      for (const [x0, x1] of [[0, split], [split, T]]) {
        b.save();
        b.beginPath();
        b.rect(x0, row * 2, x1 - x0, 2);
        b.clip();
        b.fillStyle = ['#ecd6a6', '#e8cf9b', '#f0dcb0', '#e5ca95'][Math.floor(rnd() * 4)];
        b.fillRect(x0, row * 2, x1 - x0, 2);
        b.translate((x0 + x1) / 2, row * 2 + 1);
        grain(b, rnd, T, 2, '#c69f62', 6);
        b.restore();
        b.fillStyle = 'rgb(140 98 48 / 0.45)';
        b.fillRect(x0, row * 2, 0.035, 2);
      }
      b.fillStyle = 'rgb(140 98 48 / 0.45)';
      b.fillRect(0, row * 2, T, 0.035);
    }
  }
  const size = T * unit;
  const mod = (v) => ((v % size) + size) % size;
  g.save();
  g.beginPath();
  g.rect(x, y, w, h);
  g.clip();
  for (let px = x + mod(ox) - size; px < x + w; px += size) {
    for (let py = y + mod(oy) - size; py < y + h; py += size) g.drawImage(boards, px, py, size + 1, size + 1);
  }
  g.restore();
}

/** The front edge of the floor the blocks stand on. */
export function drawEdge(g, x, y, w, h) {
  g.fillStyle = '#6f4e2e';
  g.fillRect(x, y, w, h);
  g.fillStyle = '#a87d4c';
  g.fillRect(x, y, w, Math.max(3, Math.min(8, h * 0.12)));
}
