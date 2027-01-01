import { INKS as C, Kit } from './build.js';
import { poseOf } from './poses.js';
import { clearView, HALF_H, HALF_W, project, rng, route } from './space.js';

// The city itself: a Dutch seaside town on the afternoon of 31 December. The buildings are always the
// same; who is golden changes every game. Everything that moves is a function of time.
//
// Blocks are 24 × 24 with streets of 8 in between; the canal runs from the back to the sea.

const { sin, cos, abs, min, max, PI } = Math;
const X = { C: -102, B: -70, A: -38, D: 12, E: 44, F: 80 };
const Z = [16, -16, -48, -80, -112];
const BRIDGES = [[12, 4], [-20, 4], [-52, 4]];
const ICE = -1.3;
export const PICKS = 3;

const SKIN = ['#f6d3b8', '#eebf98', '#d99e73', '#a86f4a', '#7c4d33', '#f9dcc8'];
const COATS = [C.red, C.blue, C.green, C.pink, '#5c4d7c', '#2e8b8b', C.orange, '#8a4b2d', '#40485f', '#e9edf4', '#7fa7d8', '#d8a41c', '#a02a55', '#23304f'];
const PANTS = ['#2b3350', '#3d4a6b', '#5b5146', '#22252e', '#7a6a58', '#51607f'];
const HAIR = ['#2a1d18', '#5a3822', '#a8672f', '#d9b36a', '#8d8f98', '#171419'];
const HATS = ['beanie', 'beanie', 'beanie', 'bob', 'short', 'short', 'long', 'long', 'cap', 'hood'];

const MUTTERS = [
  'Is late for dinner.', 'Forgot the oliebollen and has to go back.', 'Started the countdown at 9,241.', 'Keeps saying it isn’t cold.',
  'Wants to walk more next year.', 'Is quite sure the car was parked here.', 'Has walked past that church four times.', 'Is on the way to a party that was yesterday.',
  'Is out for a walk.', 'Is looking for the golden people too.', 'Is practising a speech for midnight.', 'Lost a glove somewhere around here.', 'Is going to buy one more rocket.',
  'Has eleven oliebollen in that coat.', 'Is avoiding the family.', 'Would like you to stop zooming in.', 'Has the feeling somebody is watching.', 'Is humming a song from 1987.',
  'Gets mistaken for a golden person a lot.', 'Went out for milk in November.', 'Is walking off lunch.', 'Took a shortcut an hour ago.', 'Is bringing back an empty bottle.', 'Will be asleep by ten.',
];

/** Bridges arch over the canal; everywhere else is level. */
export function groundY(x, z) {
  const d = abs(x + 1) / 10;
  if (d >= 1 || !BRIDGES.some(([c, h]) => abs(z - c) < h + 0.4)) return 0;
  return 1.25 * cos((PI / 2) * d) ** 2;
}

function layout(k) {
  const { r } = k;
  const land = (x0, z0, x1, z1, c, y = 0) => k.flat(x0, z0, x1, z1, c, y);
  // Ground on both sides of the canal.
  land(-140, -150, -7, 47, C.road);
  land(5, -150, 150, 47, C.road);
  land(-7, 40, 5, 47, C.road);
  land(-140, 47, 90, 61, C.sand);
  k.flat(-7, -150, 5, 40, C.ice, ICE);
  k.quad([[-7, ICE, -150], [-7, ICE, 40], [-7, 0, 40], [-7, 0, -150]], C.brick, 1);
  for (let z = -100; z < 40; z += 2.2) k.line([-6.98, -0.65, z], [-6.98, -0.65, z + 1.1]);
  // scratches in the ice
  for (let i = 0; i < 70; i++) {
    const [x, z] = [r.in(-6, 3.5), r.in(-95, 38)];
    k.line([x, ICE + 0.02, z], [x + r.in(-0.6, 0.6), ICE + 0.02, z + r.in(1, 3)]);
  }

  // Quays, blocks and pavements.
  const quay = (x0, x1) => { for (const [a, b] of [[16, 40], [-16, 8], [-48, -24], [-120, -56]]) k.flat(x0, a - 1.6, x1, b + 1.6, C.pave, 0.02, 1); };
  quay(-14, -7);
  quay(5, 12);
  for (const x of Object.values(X)) for (const z of Z) k.flat(x - (x === X.D ? 0 : 1.8), z - 1.8, x + 24 + (x === X.A ? 0 : 1.8), z + 25.8, C.pave, 0.02, 1);
  k.flat(-140, 39.2, 100, 41.8, C.pave, 0.025, 1);
  for (const x of [-42, 40]) for (let z = -17; z < 8; z += 2.6) k.flat(x - 0.09, z, x + 0.09, z + 1.3, C.paper);
  for (const z of [12, -20, -52]) for (let x = -90; x < 80; x += 2.6) if (abs(x + 1) > 11) k.flat(x, z - 0.09, x + 1.3, z + 0.09, C.paper);
  for (const [x, z] of [[-34, 12], [20, 12], [-20, -20], [32, -20], [-60, 12], [24, -52]]) for (let i = 0; i < 7; i++) k.flat(x, z - 2 + i * 0.62, x + 2, z - 1.68 + i * 0.62, C.paper, 0.03);

  for (const [z, h] of BRIDGES) bridge(k, z, h);
  // railings and lamps along the quays
  for (const [a, b] of [[17, 39], [-15, 7], [-47, -25], [-92, -57]]) {
    k.fence([[-7.2, a], [-7.2, b]], C.dark, 0.75);
    for (let z = a + 2; z < b; z += 7) { k.lamp(-8, z); k.lamp(5.8, z + 3); }
    for (let z = a + 5; z < b; z += 8) k.bare(10.6, z, 1.05);
  }

  oldTown(k);
  churchSquare(k);
  funfair(k);
  sportsGround(k);
  shoppingStreet(k);
  park(k);
  offices(k);
  buildingSite(k);
  suburb(k);
  corner(k);
  beach(k);
}

function bridge(k, z, h) {
  const n = 12;
  const at = (i) => { const x = -11 + (20 * i) / n; return [x, groundY(x, z)]; };
  for (let i = 0; i < n; i++) {
    const [[a, ya], [b, yb]] = [at(i), at(i + 1)];
    const strip = (z0, z1, c, up) => k.quad([[a, ya + up, z0], [a, ya + up, z1], [b, yb + up, z1], [b, yb + up, z0]], c);
    strip(z - h, z + h, C.pave, 0.01);
    strip(z - 2.2, z + 2.2, C.road, 0.03);
    // the side facing the viewer, with the arch cut out of it
    if (a >= -7.1 && b <= 5.1) {
      const arch = (x) => ICE + 1.75 * Math.sqrt(max(0, 1 - ((x + 1) / 5.2) ** 2));
      const s = z + h;
      k.quad([[a, min(arch(a), ya), s], [b, min(arch(b), yb), s], [b, yb, s], [a, ya, s]], C.brick);
      k.quad([[a, ICE, s - 0.05], [b, ICE, s - 0.05], [b, arch(b), s - 0.05], [a, arch(a), s - 0.05]], '#26324c');
      k.line([a, arch(a), s + 0.02], [b, arch(b), s + 0.02]);
    }
    for (const s of [z - h, z + h]) {
      k.line([a, ya, s], [b, yb, s]);
      k.line([a, ya + 0.75, s], [b, yb + 0.75, s]);
      k.box(a, ya, s, 0.14, 0.8, 0.14, C.dark);
    }
  }
}

function oldTown(k) {
  // Along the canal, facing the water.
  let z = 17;
  for (const [w, o] of [[4.6, { style: 'step', floors: 3 }], [4.2, { style: 'neck', floors: 3 }], [5, { style: 'bell', floors: 2, shop: { name: 'BIKES', c: C.blue } }], [4.4, { style: 'step', floors: 2 }]]) { k.gable('x', z, -15, w, { depth: 7, ...o }); z += w; }
  // The hotel on the boulevard, with a roof you can party on.
  const h = k.slab(-37, 32, -23.4, 39, 2, '#f0c9c2', { frame: C.paper });
  k.on('z', 39).text(-30.2, 5.05, 7, 0.95, 'HOTEL NOORDZEE', C.red, C.paper, 0.14);
  k.hotelRoof = h;
  k.door(k.on('z', 39), -30.2, C.red);
  for (let i = 0; i < 6; i++) k.box(-35.6 + i * 2.2, h, 38.6, 0.14, 0.7, 0.14, C.dark);
  k.line([-36, h + 0.7, 38.6], [-24, h + 0.7, 38.6]);
  k.box(-35, h, 33.6, 2.6, 1, 0.9, C.wood);
  // Courtyard behind it.
  k.flat(-37, 17, -23, 31, C.snow, 0.03, 1);
  k.cottage(-33.5, 20, 5.5, 4.6, '#8c302b');
  k.tree(-26, 19, 1.1);
  k.tree(-36, 27, 0.9);
  k.rod(-31.5, 0, 26.4, 0.07, 2.2, C.dark);
  k.rod(-25, 0, 26.4, 0.07, 2.2, C.dark);
  k.line([-31.5, 2.15, 26.4], [-25, 2.15, 26.4]);
  ['#d3261c', '#ffffff', '#1d3fa6', '#ffa3bf', '#ffffff', '#0a6847'].forEach((c, i) => k.quad([[-31 + i, 1.2 + (i % 2) * 0.25, 26.4], [-30.3 + i, 1.2 + (i % 2) * 0.25, 26.4], [-30.3 + i, 2.12, 26.4], [-31 + i, 2.12, 26.4]], c, 1));
}

function churchSquare(k) {
  k.flat(-38, -16, -14, 8, '#e3e8f1', 0.03, 1);
  // Church: nave and tower at the back of the square.
  k.box(-32.5, 0, -3, 7, 6, 15, '#c8745a');
  k.roof(-32.5, 6, -3, 7.8, 4.6, 15.5, 'z', '#5d6478');
  k.roof(-32.5, 8.6, -3, 3.9, 2.25, 15.7, 'z', C.snow, { solid: false });
  const side = k.on('x', -29);
  for (let i = 0; i < 4; i++) { side.quad(-8 + i * 3.6, 1.6, 1.3, 3.2, C.paper, 1); side.quad(-8 + i * 3.6, 1.8, 0.9, 2.8, ['#3b6fb5', '#c8442f', '#2f8a6a', '#7a4fa0'][i], 1, 0.05); }
  const front = k.on('z', 4.5);
  front.quad(-32.5, 0, 2.6, 3.3, C.paper, 1);
  front.quad(-32.5, 0, 2, 3, '#6b3a22', 1, 0.05);
  front.quad(-32.5, 4.4, 1.8, 1.8, '#3b6fb5', 1, 0.05);
  k.box(-33.5, 0, -12.8, 5, 15, 5, '#b8624a');
  const clock = (w, u) => { w.quad(u, 11, 2.2, 2.2, C.paper, 1); w.quad(u, 12, 0.14, 0.95, C.ink, 0, 0.06); w.quad(u + 0.32, 12, 0.7, 0.14, C.ink, 0, 0.06); w.quad(u, 7, 1, 2.4, C.glass, 1); };
  clock(k.on('z', -10.3), -33.5);
  clock(k.on('x', -31), -12.8);
  k.rod(-33.5, 15, -12.8, 3.3, 7, '#4b7f79', { r2: 0, seg: 8 });
  k.ball(-33.5, 22.2, -12.8, 0.35, C.yellow);
  // The market.
  k.stall(-25.5, 3.4, C.red, 'OLIEBOLLEN', 5);
  k.stall(-19.6, 3.4, C.green, 'SOUP');
  k.stall(-24.6, -12.4, C.blue, 'HATS');
  k.stall(-18.6, -12.4, C.yellow, 'CHEESE', 3.8);
  for (const [x, z] of [[-19.7, -12.2], [-18.6, -12.2], [-17.5, -12.2]]) k.rod(x, 1.05, z, 0.42, 0.3, '#e0a92b', { solid: false });
  // The tree everyone meets at.
  k.rod(-20.5, 0, -4, 0.35, 1.2, C.wood);
  for (let i = 0; i < 5; i++) k.rod(-20.5, 1 + i * 1.35, -4, 2.7 - i * 0.5, 2.1, C.pine, { r2: 0, seg: 16 });
  for (let i = 0; i < 26; i++) { const a = i * 2.4; const y = 1.4 + i * 0.24; const q = 2.55 - i * 0.092; k.ball(-20.5 + cos(a) * q, y, -4 + sin(a) * q, 0.17, [C.red, C.yellow, C.paper, C.pink][i % 4], { line: 0 }); }
  k.ball(-20.5, 8.6, -4, 0.42, C.yellow);
  // A statue that has fooled people before.
  k.box(-26.6, 0, -6.6, 2.2, 1.5, 2.2, C.steel);
  k.lamp(-15, 6.6);
  k.lamp(-15, -14.6);
  k.bench(-17.6, 6.6, 'z');
}

function funfair(k) {
  k.flat(-70, 16, -46, 40, C.snow, 0.03, 1);
  // Legs of the big wheel (the wheel itself turns, see scenery()).
  for (const s of [-1, 1]) k.line([-62 + s * 3.4, 0, 24 - s * 3.4], [-62, 9.5, 24]).line([-62 + s * 3.4 + 1.2, 0, 24 - s * 3.4 + 1.2], [-61.2, 9.5, 24.8]);
  k.box(-58.5, 0, 27.6, 2, 2.2, 2, C.red, { ry: PI / 4 });
  // carousel
  k.rod(-52, 0, 33, 4.4, 0.35, C.red, { seg: 24 });
  k.rod(-52, 0.35, 33, 0.7, 4, C.paper);
  k.rod(-52, 3.9, 33, 4.7, 0.5, C.yellow, { seg: 24, solid: true });
  k.rod(-52, 4.4, 33, 4.7, 2, C.blue, { r2: 0, seg: 24 });
  k.ball(-52, 6.5, 33, 0.3, C.red);
  k.stall(-65.5, 37, C.pink, 'CANDYFLOSS', 4.4);
  k.stall(-51, 20, C.blue, 'DUCKS', 3.6);
  k.rod(-68, 0, 31, 1.7, 5, C.paper, { r2: 1.1, seg: 16 }); // helter-skelter
  for (let i = 0; i < 4; i++) k.rod(-68, 0.5 + i * 1.1, 31, 1.78 - i * 0.13, 0.5, C.red, { r2: 1.72 - i * 0.13, seg: 16, solid: false });
  k.rod(-68, 5, 31, 1.5, 1.5, C.red, { r2: 0 });
  k.fence([[-70, 39.6], [-46, 39.6]], C.red, 0.7);
  // houses behind the fair
  let x = -70;
  for (const w of [4.8, 4.4, 5, 4.6, 4.8]) { k.gable('z', x, 6, w, { floors: 2, depth: 7 }); x += w + 0.05; }
  for (let i = 0; i < 6; i++) k.tree(-68 + i * 4, -9 - (i % 2) * 3, 1.1);
  for (let i = 0; i < 9; i++) k.tree(r9(i, -100, 20), 20 + ((i * 7) % 18), 1.2);
  for (let i = 0; i < 7; i++) k.tree(-46 - ((i * 5) % 22), -13.6 + (i % 3) * 2.4, 0.9 + (i % 4) * 0.12);
  x = -101;
  for (let i = 0; i < 4; i++) k.gable('z', x + i * 5.6, 6, 5.2, { floors: 2 });
}
const r9 = (i, from, span) => from + ((i * 37) % 100) * span * 0.01;

function sportsGround(k) {
  k.flat(12, 16, 36, 40, C.snow, 0.03, 1);
  k.flat(13.5, 19, 34.5, 36, '#5fa277', 0.04, 1);
  for (let i = 0; i < 7; i += 2) k.flat(13.5 + i * 3, 19, 16.5 + i * 3, 36, '#6cb084', 0.045);
  const L = (a, b, c, d) => k.flat(a, b, c, d, C.paper, 0.06);
  L(14, 19.5, 34, 19.7); L(14, 35.3, 34, 35.5); L(14, 19.5, 14.2, 35.5); L(33.8, 19.5, 34, 35.5); L(23.9, 19.5, 24.1, 35.5);
  for (const [a, b] of [[14, 17], [31, 34]]) { L(a, 24, b, 24.15); L(a, 31, b, 31.15); L(a === 14 ? 17 : 31, 24, a === 14 ? 17.15 : 31.15, 31.15); }
  for (const x of [13.8, 34.2]) {
    const back = x < 20 ? -1 : 1;
    for (const z of [25.4, 29.6]) { k.rod(x, 0, z, 0.08, 2, C.paper, { seg: 6 }); k.line([x, 2, z], [x + back, 0, z]); }
    k.box(x, 2, 27.5, 0.16, 0.16, 4.3, C.paper);
    for (let i = 0; i < 6; i++) k.line([x, 2, 25.8 + i * 0.7], [x + back, 0, 25.8 + i * 0.7]);
  }
  k.box(24, 0, 17.4, 12, 0.35, 1.1, C.wood).box(24, 0, 16.7, 12, 0.75, 0.7, C.wood);
  k.box(35.2, 0, 19.4, 0.2, 3.2, 2.8, C.dark);
  k.on('x', 35.3).text(19.4, 1.7, 2.6, 1.3, '1 – 14', C.dark, C.yellow, 0.02);
}

function shoppingStreet(k) {
  k.flat(12, -16, 36, 8, C.snow, 0.03, 1);
  let x = 13;
  for (const [w, o] of [[5, { shop: { name: 'BAKERY', c: C.red }, style: 'step', floors: 2 }], [4.8, { shop: { name: 'CAFÉ 2026', c: C.green }, style: 'bell', floors: 2 }]]) { k.gable('z', x, 6.4, w, { depth: 6.5, ...o }); x += w; }
  const h = k.slab(23, -0.6, 35, 6.4, 1, '#33548f', { shop: true });
  const w = k.on('z', 6.4);
  k.shopfront(w, 29, 12, { c: C.yellow });
  w.text(29, 2.62, 8, 0.85, 'PARTY SHOP', C.yellow, C.ink, 0.12);
  k.partyRoof = h;
  // Ice rink behind the shops.
  k.flat(14, -14, 27, -5, C.ice, 0.06, 1);
  k.fence([[13.6, -14.4], [27.4, -14.4]], C.red, 0.7);
  k.fence([[13.6, -14.4], [13.6, -4.6], [27.4, -4.6]], C.red, 0.7);
  k.stall(31.6, -12, C.orange, 'SKATES', 4);
  k.bench(31, -5.6);
  k.tree(34.6, -8.6, 1);
  k.lamp(28.4, -14.8);
}

function park(k) {
  k.flat(12, -48, 36, -24, C.snow, 0.03, 1);
  // sledging hill
  k.ball(18.5, -0.4, -40.5, 6.4, C.paper, { sy: 0.62, solid: true });
  k.disc(29, -40, 4.4, C.ice, 0.05); // pond
  k.disc(27.6, -41, 0.5, '#234b6e', 0.07);
  k.disc(30.8, -39, 0.45, '#234b6e', 0.07);
  k.flat(14, -28.6, 35, -27, C.pave, 0.04, 1);
  k.flat(24, -47.8, 25.4, -28.6, C.pave, 0.04, 1);
  for (const [x, z, s] of [[13.4, -46.6, 1.2], [25.8, -46.8, 1.1], [34.7, -46.4, 1.3], [35, -42, 1], [34.8, -34.6, 1.1], [13.2, -33, 0.9], [22.8, -46.6, 1]]) k.tree(x, z, s);
  k.snowman(22.9, -31);
  k.snowman(33.4, -30.6);
  k.bench(17, -29.4);
  k.bench(28, -29.4);
  // snow forts for the snowball fight
  for (const [x, z] of [[27.4, -33.4], [32.4, -35.8]]) for (let i = 0; i < 4; i++) k.box(x + i * 0.62 - 1, 0, z, 0.6, 0.55 + (i % 2) * 0.25, 0.5, C.paper);
}

function offices(k) {
  k.flat(12, -80, 36, -56, '#e3e8f1', 0.03, 1);
  k.slab(13, -79, 20.5, -71, 5, '#7fa0c4', { wide: true });
  k.slab(23, -79, 32, -72.4, 4, '#d9d2e6', { wide: true });
  k.slab(27.6, -69, 35, -62, 2, '#2f8a8a', { wide: true });
  k.on('z', -62).text(31.3, 4.9, 5, 0.7, 'TAX OFFICE', C.ink, C.paper, 0.14);
  k.disc(20, -63.4, 2.4, C.steel, 0.3);
  k.rod(20, 0, -63.4, 2.4, 0.3, C.steel, { seg: 20 });
  k.disc(20, -63.4, 2, C.ice, 0.34);
  k.rod(20, 0.3, -63.4, 0.35, 1.5, C.ice, { r2: 0.6 });
  for (const [x, z] of [[14, -58.6], [14, -67], [25, -58.4]]) k.bare(x, z);
  let x = 13;
  for (const w of [4.8, 5.2, 4.6, 5]) { k.gable('z', x, -89, w, { floors: 2 }); x += w; }
  // The far bank, west of the canal.
  let z = -47.4;
  for (const w of [4.6, 5, 4.4, 4.8, 4.4]) { k.gable('x', z, -15, w, { depth: 7, floors: k.r.pick([2, 3]) }); z += w; }
  z = -80;
  for (const w of [4.6, 5, 4.4, 4.8, 4.4]) { k.gable('x', z, -15, w, { depth: 7 }); z += w; }
  for (let i = 0; i < 5; i++) k.gable('z', -44 + i * 4.2, -25, 4.1, { depth: 6, floors: 2 });
  for (let i = 0; i < 10; i++) k.tree(r9(i, -66, 20), -28 - ((i * 7) % 14), 1.2);
}

function buildingSite(k) {
  // the edge of town behind it
  k.flat(44, -80, 68, -56, C.snow, 0.03, 1);
  for (const [x, z, s] of [[46, -58.4, 1.1], [48.6, -61, 1.3], [46.4, -64.6, 1.2], [50.6, -58.2, 0.9], [46, -69, 1.2]]) k.tree(x, z, s);
  k.snowman(47.6, -56.9);
  k.flat(44, -16, 68, 8, '#c9b594', 0.03, 1);
  k.fence([[44.4, 7.6], [55, 7.6]], C.orange, 0.8);
  k.fence([[60, 7.6], [67.6, 7.6], [67.6, -15.6]], C.orange, 0.8);
  // The concrete frame: open floors, so you can look in from the front.
  for (let f = 0; f < 3; f++) {
    for (const x of [46, 50.3, 54.6]) for (const z of [-14.5, -10, -5.5]) if (f < 2 || x < 53) k.box(x, f * 2.9, z, 0.4, 2.7, 0.4, C.steel, { solid: false });
    const w = f < 2 ? 9.6 : 5.4;
    k.box(45.5 + w / 2, f * 2.9 + 2.7, -10, w, 0.22, 10, '#c4ccd9', { solid: true });
  }
  k.siteFloor = 5.82;
  k.rod(62.5, 0, -11, 0.45, 15, C.yellow, { seg: 4 }); // crane mast; the jib turns
  for (let i = 0; i < 9; i++) k.line([62.18, i * 1.65, -10.68], [62.82, (i + 1) * 1.65, -10.68]);
  k.box(62.5, 0, -11, 2.4, 0.7, 2.4, C.steel);
  for (let i = 0; i < 3; i++) k.box(58.5, i * 0.36, -2.2, 4.4 - i * 0.6, 0.32, 1.4, C.wood);
  for (const i of [0, 1, 2]) k.rod(64 + i * 0.95, 0, -4.4, 0.45, 0.9, [C.red, C.blue, C.red][i], { solid: false });
  k.box(48, 0, 3.6, 1.5, 2.5, 1.5, C.blue).box(48, 2.5, 3.6, 1.7, 0.2, 1.7, C.paper); // the only toilet
  k.on('x', 48.75).quad(3.6, 0.15, 1, 2.1, '#7fa7d8', 1);
  k.ball(60.8, 0.1, 2.6, 1.9, '#b39a70', { sy: 0.6 });
}

function suburb(k) {
  k.flat(44, -48, 68, -24, C.snow, 0.03, 1);
  [['#d9b27c', 48.6, -42.6], ['#9fb9a0', 58.4, -42.6], ['#e3a2ae', 48.6, -31.6], ['#7fa0c4', 58.4, -31.6]].forEach(([c, x, z], i) => {
    k.cottage(x, z, 6.4, 5, c, i === 1 ? 2 : 1);
    k.fence([[x - 4.2, z + 5.6], [x - 1.2, z + 5.6]], C.paper, 0.6);
    k.fence([[x + 0.4, z + 5.6], [x + 4.6, z + 5.6]], C.paper, 0.6);
  });
  for (const [x, z] of [[53.5, -45.6], [63.6, -46], [53.6, -34.6], [66.6, -26.4]]) k.tree(x, z, 0.95);
  k.disc(65.2, -40.6, 1.5, C.dark, 0.75); // trampoline
  k.rod(65.2, 0, -40.6, 1.5, 0.7, C.blue, { seg: 16, solid: false });
  k.rod(64.8, 0, -31.4, 1.35, 0.8, C.wood, { seg: 16, solid: false }); // hot tub
  k.disc(64.8, -31.4, 1.15, '#8fd0dc', 0.83);
  // rails and platform
  k.flat(69, -90, 79, 40, '#8f8576', 0.03, 1);
  for (let z = -70; z < 14; z += 1) k.box(75.5, 0.03, z, 2.6, 0.08, 0.3, C.wood, { line: 0 });
  for (const x of [74.7, 76.3]) k.box(x, 0.1, -25, 0.12, 0.12, 130, C.steel);
  k.box(71, 0, -20, 3.2, 0.7, 34, C.pave);
  k.flat(72, -37, 72.4, -3, C.paper, 0.72);
  k.platform = 0.7;
  k.box(70.4, 0.7, -22, 0.2, 2.7, 7, C.glass);
  k.box(71, 3.4, -22, 2.4, 0.2, 7.6, C.red);
  k.on('x', 70.52).text(-14, 2, 4, 0.8, 'NEXT TRAIN: 2027', C.blue, C.paper);
  k.rod(70.4, 0.7, -14, 0.08, 1.4, C.dark);
  // fields and the windmill
  k.flat(79, -100, 150, 40, C.snow, 0.02, 1);
  k.rod(84, 0, -23, 2.4, 5.6, '#6b4430', { r2: 1.7, seg: 8 });
  k.rod(84, 5.6, -23, 1.8, 1.4, '#3d4a4a', { r2: 0.5, seg: 8 });
  for (let i = 0; i < 8; i++) k.tree(82 + (i % 3) * 3, -14 + i * 3, 1.1);
}

function corner(k) {
  k.flat(44, 16, 68, 40, C.snow, 0.03, 1);
  k.box(50, 0, 19.5, 5, 2.7, 2.6, C.red).box(50, 2.7, 19.5, 5.2, 0.2, 2.8, C.snow); // fireworks for sale from a container
  k.on('z', 20.8).quad(50, 0.9, 3.4, 1.3, C.ink, 1);
  k.on('z', 20.8).text(50, 2.0, 4.8, 0.7, 'FIREWORKS', C.yellow, C.ink, 0.1);
  for (let i = 0; i < 6; i++) k.tree(46 + i * 3.4, 28 + (i % 2) * 3, 1);
  for (let i = 0; i < 9; i++) k.flat(57 + (i % 3) * 2.8, 18 + Math.floor(i / 3) * 5, 57.1 + (i % 3) * 2.8, 22 + Math.floor(i / 3) * 5, C.paper);
}

function beach(k) {
  k.quad([[-140, 0.03, 61], [-140, 0.03, 160], [100, 0.03, 160], [100, 0.03, 61]], C.sea);
  for (let j = 0; j < 9; j++) for (let i = 0; i < 26; i++) {
    const x = -78 + i * 4.6 + (j % 2) * 2.1;
    const z = 63.5 + j * 4;
    k.line([x, 0.05, z], [x + 0.6, 0.05, z + 0.3], [x + 1.3, 0.05, z], [x + 1.9, 0.05, z + 0.3]);
  }
  k.quad([[-140, 0.045, 60.4], [-140, 0.045, 61.6], [100, 0.045, 61.6], [100, 0.045, 60.4]], C.paper);
  // Lighthouse, club tent, lifeguard, beach huts.
  for (let i = 0; i < 5; i++) k.rod(-54, i * 2.2, 51, 2 - i * 0.2, 2.2, i % 2 ? C.paper : C.red, { r2: 1.8 - i * 0.2, seg: 18 });
  k.rod(-54, 11, 51, 1.4, 0.25, C.dark);
  k.rod(-54, 11.25, 51, 0.75, 1.3, '#ffe3a1', { seg: 10 });
  k.rod(-54, 12.55, 51, 1.05, 0.9, C.red, { r2: 0 });
  [C.blue, C.pink, C.green, C.yellow, C.red].forEach((c, i) => {
    const x = -46 + i * 2.6;
    k.box(x, 0, 50, 2, 2.1, 1.8, C.paper).roof(x, 2.1, 50, 2.3, 0.9, 2.1, 'z', c);
    k.on('z', 50.9).quad(x, 0, 1, 1.8, c, 1);
  });
  k.stall(-8, 44.6, C.blue, 'HERRING', 4.2);
  k.box(-22, 0, 47.6, 0.2, 3.2, 0.2, C.wood).box(-10, 0, 47.6, 0.2, 3.2, 0.2, C.wood);
  k.on('z', 47.6).text(-16, 2.3, 12, 1, 'NEW YEAR’S DIVE: REHEARSAL', C.orange, C.paper);
  k.rod(8, 0, 53, 0.09, 1.9, C.wood).box(8, 1.9, 53, 1.5, 0.15, 1.5, C.wood).box(8, 2.05, 52.3, 1.5, 0.9, 0.12, C.red);
  for (const s of [-0.6, 0.6]) k.line([8 + s, 1.9, 53.7], [8 + s * 1.4, 0, 54.4]);
  for (const x of [-34, -30.5, 14, 18]) k.lamp(x, 41.4);
  // sand castle, grander than the real thing
  for (const [x, z, h] of [[-29, 55, 1], [-27.4, 55, 1.4], [-28.2, 56.4, 0.9]]) k.rod(x, 0, z, 0.5, h, '#d9bd7c', { solid: false }).rod(x, h, z, 0.55, 0.6, '#d9bd7c', { r2: 0, solid: false });
}

// ---------------------------------------------------------------------------------------------------

/** Everyone in town. `clue` marks people who may turn golden. */
function people(k) {
  const { r } = k;
  const all = [];
  const add = (o) => {
    const hat = o.hat || r.pick(HATS);
    const a = {
      id: all.length, act: 'stand', phase: r.in(0, 60), size: r.in(0.94, 1.06), body: r.chance(0.3) ? 'long' : 'coat',
      skin: r.pick(SKIN), coat: r.pick(COATS), pants: r.pick(PANTS), hair: r.pick(HAIR), hat, hatc: r.pick(COATS), scarf: r.chance(0.4) ? r.pick(COATS) : null, ...o,
    };
    a.line ||= r.pick(MUTTERS);
    all.push(a);
    return a;
  };
  const kid = (o) => add({ size: r.in(0.62, 0.72), ...o });
  const walk = (points, speed, off, o = {}, opts) => {
    const way = route(points, opts);
    return { act: 'walk', move: (t) => { const d = off + t * speed; const p = way.locate(d); return { ...p, y: groundY(p.x, p.z), d, v: speed }; }, ...o };
  };
  const follow = (way, speed, off, o) => ({ act: 'walk', move: (t) => { const d = off + t * speed; const p = way.locate(d); return { ...p, y: groundY(p.x, p.z), d, v: speed }; }, ...o });
  /** Facing the viewer, roughly. */
  const EYE = PI / 4;

  // ── pavements ──
  const ring = (x, z, m) => [[x - m, z - m], [x + 24 + m, z - m], [x + 24 + m, z + 24 + m], [x - m, z + 24 + m]];
  const carry = () => r.pick([null, null, null, ['bag', 'l'], ['bag', 'r'], ['parcel', 'grip'], ['umbrella', 'grip'], ['baguette', 'r'], ['balloon', 'grip'], ['sparkler', 'r'], ['case', 'l']]);
  const strollers = (points, n, len) => {
    for (let i = 0; i < n; i++) {
      const back = i % 2 === 1;
      const pts = back ? [...points].reverse() : points;
      const s = back ? 0.35 : -0.35;
      const shifted = pts.map(([x, z]) => [x + s, z + s]);
      const p = carry();
      add(walk(shifted, r.in(0.85, 1.5), (i / n) * len + r.in(0, 4), { prop: p && [...p, r.pick(COATS)], act: p?.[1] === 'grip' ? 'carry' : 'walk' }));
    }
  };
  for (const [x, z, n] of [[X.B, Z[0], 9], [X.B, Z[1], 8], [X.E, Z[1], 10], [X.E, Z[2], 10], [X.E, Z[0], 7]]) strollers(ring(x, z, 0.9), n, 103);
  strollers([[-39, 15.2], [-13.4, 15.2], [-13.4, 41], [-39, 41]], 11, 102);
  strollers([[-39, -16.9], [-13.2, -16.9], [-13.2, 8.8], [-39, 8.8]], 9, 102);
  strollers([[11, -16.9], [37, -16.9], [37, 8.8], [11, 8.8]], 12, 102);
  strollers([[11, 15.1], [37, 15.1], [37, 40.8], [11, 40.8]], 9, 102);
  strollers([[11, -48.9], [37, -48.9], [37, -23.1], [11, -23.1]], 10, 102);
  strollers([[11, -80.9], [37, -80.9], [37, -55.1], [11, -55.1]], 9, 102);
  for (const z of [9.3, 14.7, -17.3, -22.7, -49.4, -54.7]) strollers([[-13, z], [11, z], [11, z + 0.5], [-13, z + 0.5]], 4, 49); // over the bridges
  for (let i = 0; i < 16; i++) add(walk([[-60, 43.6 + (i % 4) * 0.8], [34, 43.6 + (i % 4) * 0.8]], r.in(0.8, 1.4), i * 12, { act: 'walk' }, { closed: false }));

  // ── the canal: skaters ──
  [[28, 9], [-4, 9], [-36, 9], [-72, 12]].forEach(([cz, rz], s) => {
    for (let i = 0; i < 9; i++) {
      const [rx, w, dir] = [r.in(1.8, 3.6), r.in(0.2, 0.34), i % 4 === 3 ? 1 : 1];
      const off = (i / 9) * PI * 2;
      const wob = i === 4;
      const speed = wob ? 0.1 : w;
      add({
        act: wob ? 'wobble' : 'skate', y: ICE + 0.02,
        move: (t) => { const a = off + t * speed * dir; const [dx, dz] = [-sin(a) * rx, cos(a) * rz]; return { x: -1.4 + cos(a) * rx, z: cz + sin(a) * rz, ry: Math.atan2(dx, dz), d: a * 8, v: 2 }; },
        line: wob ? 'Is on skates for the first time.' : r.pick(['Almost made the Olympics in 1998.', 'Hopes nobody saw that fall.', 'Is skating to work in the wrong direction.', 'Is racing somebody who doesn’t know it.']),
        clue: i === 1 && s < 3 ? 'Skating on the canal' : wob && s === 1 ? 'Wobbling on the ice' : undefined, zone: 'ice',
      });
    }
  });
  add({ act: 'lie', x: 1.5, y: ICE + 0.05, z: -9, ry: 0.4, line: 'Fell over and can’t be bothered to get up.', clue: 'Lying flat on the ice', zone: 'ice' });

  // ── church square ──
  for (let i = 0; i < 9; i++) add({ act: i % 3 ? 'stand' : 'phone', x: -24.6 + i * 1.02, z: 5.6 + sin(i) * 0.12, ry: -PI / 2, line: r.pick(['Has been in the queue since eleven o’clock.', 'Came for one oliebol and will probably buy twenty.', 'Is annoyed because somebody jumped the queue.']), clue: i === 6 ? 'Queueing for oliebollen' : undefined, zone: 'square' });
  add({ act: 'hold', x: -25.8, z: 2.9, ry: 0, hat: 'chef', coat: C.paper, line: 'Has fried 3,000 oliebollen today.' });
  add({ act: 'hold', x: -19.6, z: 2.9, ry: 0, hat: 'chef', coat: C.paper, line: 'Sells pea soup so thick that the spoon stays upright.' });
  add({ act: 'talk', x: -18.6, z: -12.9, ry: 0, line: 'Has been selling cheese here for forty years.' });
  add({ act: 'wave', x: -24.6, z: -12.9, ry: 0, hat: 'tophat', line: 'Sells hats, except this one.' });
  for (let i = 0; i < 9; i++) { // conga round the Christmas tree
    const way = route(Array.from({ length: 20 }, (_, j) => [-20.5 + cos(j * PI / 10) * 4, -4 + sin(j * PI / 10) * 4]));
    add(follow(way, 1.1, -i * 0.95, { act: 'conga', hat: i % 2 ? 'party' : 'beanie', line: i ? 'Can’t find a way out of the conga line.' : 'Started the conga and has no idea where it’s going.', clue: i === 8 ? 'Last in a conga line' : undefined, zone: 'square' }));
  }
  const band = [['trumpet', 'trumpet'], ['trumpet', 'tuba'], ['drum', 'drum'], ['trumpet', 'trumpet'], ['trumpet', 'tuba']];
  band.forEach(([act, prop], i) => add({ act, sync: 0, x: -27.6 + (i % 3) * 1.4, z: -1.4 + Math.floor(i / 3) * 1.4 - (i % 3) * 0.4, ry: EYE, coat: C.red, pants: C.ink, hat: 'cap', hatc: C.red, body: 'coat', prop: [prop, prop === 'drum' ? 'body' : 'grip', C.yellow], line: 'Only knows this one song.', clue: i === 4 ? 'Playing in the brass band' : undefined, zone: 'square' }));
  add({ act: 'conduct', sync: 0, x: -25.2, z: 1.2, ry: PI + EYE, coat: C.ink, hat: 'short', line: 'Hasn’t noticed that the band stopped following.' });
  add({ act: 'photo', x: -24.6, z: -5.2, ry: -2.2, line: 'Could swear that statue just moved.' });
  add({ act: 'doze', x: -18.1, z: 6.65, coat: C.red, hat: 'santa', hatc: C.red, line: 'Is off work until next December.' });
  add({ act: 'read', x: -17.1, z: 6.65, prop: ['paper', 'grip', C.paper], line: 'Is getting upset about yesterday’s paper.', clue: 'Reading the paper', zone: 'square' });
  // a wedding at the church door
  add({ act: 'hug', x: -32.9, z: 6.4, ry: PI / 2, coat: C.ink, hat: 'tophat', hatc: C.ink, line: 'Got married four minutes ago.' });
  add({ act: 'hug', x: -32.1, z: 6.4, ry: -PI / 2, coat: C.paper, body: 'gown', hat: 'veil', hatc: C.paper, line: 'Picked a wedding date that’s easy to remember.' });
  for (let i = 0; i < 6; i++) add({ act: i % 2 ? 'cheer' : 'throw', x: -35.4 + (i % 2) * 6 + (i % 3) * 0.4, z: 6 + Math.floor(i / 2) * 0.9, ry: i % 2 ? -PI / 2 : PI / 2, line: 'Says it’s the wind, not tears.' });
  // the burglar and the policeman, for ever round the block
  const block = route([[-39.6, -17.4], [-13.8, -17.4], [-13.8, 9.3], [-39.6, 9.3]]);
  add(follow(block, 3.1, 8, { act: 'run', coat: 'stripes', pants: C.ink, hat: 'beanie', hatc: C.ink, prop: ['sack', 'r', C.wood], line: 'Stole 200 oliebollen.' }));
  add(follow(block, 3.1, 4.6, { act: 'run', coat: C.blue, pants: C.ink, hat: 'police', hatc: C.blue, line: 'Has chased this burglar round the block three times.' }));

  // ── old town and hotel ──
  for (let i = 0; i < 8; i++) add({ act: i % 4 === 3 ? 'drink' : 'dance', beat: 4.4, x: -33.5 + (i % 4) * 2.4, z: 34.4 + Math.floor(i / 4) * 2, y: k.hotelRoof, ry: EYE, hat: r.pick(['party', 'party', 'short', 'long']), line: r.pick(['Has been partying since noon.', 'Started dancing during the soundcheck.', 'Won’t let anybody else choose the music.']), clue: i === 5 ? 'Dancing on a hotel roof' : undefined, zone: 'hotel' });
  add({ act: 'hold', x: -35, z: 33, y: k.hotelRoof, coat: C.ink, hat: 'short', prop: ['tray', 'grip', C.steel], line: 'Is the waiter and the DJ tonight.' });
  kid({ act: 'angel', x: -27.6, z: 29.2, y: 0.05, ry: 0.6, line: 'Is on the third attempt at a snow angel.', clue: 'Making a snow angel', zone: 'court' });
  add({ act: 'cheer', x: -24.4, z: 28.4, ry: -1, line: 'Hung the washing out and now it’s frozen.' });
  add({ act: 'shovel', x: -29.4, z: 20.4, ry: 1.2, prop: ['spade', 'grip', C.wood], line: 'Has cleared this path five times today.' });
  for (const [x, z, line] of [[-12.2, 20, 'Ran out of blue halfway through the canal.'], [-12.2, -30, 'Wishes the skaters would sit still for the painting.']]) add({ act: 'throw', x, z, ry: PI / 2, prop: ['brush', 'r', C.red], hat: 'beret', hatc: C.ink, line });

  // ── on the bridges ──
  add({ act: 'kneel', x: -2.6, z: 15.2, y: groundY(-2.6, 15.2), ry: PI / 2, line: 'Is looking for a contact lens.' });
  add({ act: 'shock', x: -1.2, z: 15.2, y: groundY(-1.2, 15.2), ry: -PI / 2, line: 'Thinks this is a proposal.' });
  add({ act: 'photo', x: 1.2, z: -16.7, y: groundY(1.2, -16.7), ry: 0.3, line: 'Has 400 photos of this bridge.', clue: 'Taking photos on a bridge', zone: 'bridge' });
  add({ act: 'fish', x: -3.4, z: -48.4, y: groundY(-3.4, -48.4) + 0.75, ry: 0, prop: ['rod', 'grip', C.wood], line: 'Hasn’t noticed that the canal is frozen.', clue: 'Fishing off a bridge', zone: 'bridge' });

  // ── funfair ──
  for (let i = 0; i < 6; i++) { const w = (t) => t * 0.55 + (i * PI) / 3; add({ act: 'ride', y: 1.15, move: (t) => ({ x: -52 + cos(w(t)) * 3.4, z: 33 + sin(w(t)) * 3.4, y: 0.25 + sin(t * 2.2 + i * 2) * 0.22, ry: -w(t), d: 0, v: 1 }), line: r.pick(['Is feeling sick after eleven rides.', 'Is much too tall for this ride.']) }); }
  for (let i = 0; i < 7; i++) add({ act: i === 3 ? 'phone' : 'stand', x: -57.6 + i * 0.95, z: 29.8 + i * 0.2, ry: -PI / 2 - 0.2, line: 'Is queueing for the big wheel despite a fear of heights.', clue: i === 6 ? 'Waiting for the big wheel' : undefined, zone: 'fair' });
  for (let i = 0; i < 3; i++) kid({ act: 'cheer', x: -66.8 + i * 1.3, z: 39.1 - 0.3, ry: PI, prop: ['floss', 'r', C.pink], line: 'Is having candyfloss for dinner.' });
  add({ act: 'throw', x: -51.4, z: 22.6, ry: PI, line: 'Has spent €40 to win a €2 duck.', clue: 'Hooking ducks at the fair', zone: 'fair' });
  add({ act: 'dance', x: -57, z: 36.4, coat: C.green, hat: 'dino', hatc: C.green, body: 'dino', pants: C.green, line: 'Gets paid to be a dinosaur.' });
  for (let i = 0; i < 12; i++) add(walk([[-69, 28.5], [-57.5, 38.3], [-47.2, 38.3], [-47, 24], [-56, 18], [-68, 18]], r.in(0.6, 1), i * 6, { prop: r.chance(0.4) ? ['balloon', 'grip', r.pick([C.red, C.yellow, C.pink, C.blue])] : null }));

  // ── football ──
  const ball = (t) => [24 + sin(t * 0.62) * 8.4 + sin(t * 1.7) * 1.1, 27.5 + sin(t * 0.91 + 1) * 5.6];
  for (let i = 0; i < 10; i++) {
    const red = i < 5;
    const home = [red ? 17 + (i % 3) * 3.4 : 31 - (i % 3) * 3.4, 22 + ((i % 5) * 11) / 4];
    const at = (t) => { const [bx, bz] = ball(t - 0.35 - i * 0.05); const g = 0.35 + (i % 5) * 0.09; return [home[0] + (bx - home[0]) * g + sin(t * 0.8 + i * 2) * 1.1, home[1] + (bz - home[1]) * g + cos(t * 0.7 + i) * 1.1]; };
    add({ act: 'play', coat: red ? C.red : C.paper, pants: red ? C.paper : C.blue, body: 'coat', scarf: null, hat: r.pick(['short', 'short', 'long', 'bob']), dist: 0,
      move: (t) => { const [a, b, c] = [at(t - 0.2), at(t), at(t + 0.2)]; const v = Math.hypot(c[0] - a[0], c[1] - a[1]) / 0.4; return { x: b[0], z: b[1], ry: Math.atan2(c[0] - a[0], c[1] - a[1]), d: t * 4.6, v }; },
      line: red ? 'Wants extra time at 14–1 down.' : 'Is winning 14–1 and still celebrating every goal.', clue: i === 3 || i === 7 ? 'Playing football' : undefined, zone: 'football' });
  }
  for (const [x, s] of [[14.6, 1], [33.4, -1]]) add({ act: 'keeper', coat: '#e07b1f', pants: C.ink, move: (t) => ({ x, z: 27.5 + max(-1.7, min(1.7, (ball(t)[1] - 27.5) * 0.4)), ry: s * PI / 2, d: 0, v: 0 }), line: s > 0 ? 'Has let in fourteen goals so far.' : 'Hasn’t touched the ball in half an hour.', clue: s < 0 ? 'Guarding a goal' : undefined, zone: 'football' });
  add({ act: 'trumpet', move: (t) => { const [x, z] = ball(t - 1.2); return { x: x * 0.5 + 12, z: 20.6 + (z - 27) * 0.1, ry: 0, d: 0, v: 0 }; }, coat: C.ink, pants: C.ink, hat: 'short', line: 'Is the referee and lost count at nine.' });
  for (let i = 0; i < 10; i++) add({ act: i % 3 === 1 ? 'cheer' : 'sit', x: 18.9 + i * 1.12, z: i % 3 === 1 ? 18.3 : 17.35, y: i % 3 === 1 ? 0 : -0.1, ry: 0, scarf: i % 2 ? C.red : C.blue, line: r.pick(['Is cheering for the wrong team.', 'Is only here for the hot chocolate.', 'Is sure that wasn’t offside.']) });

  // ── shopping street and rink ──
  for (let i = 0; i < 7; i++) add({ act: i === 2 ? 'drink' : i === 5 ? 'wave' : 'dance', beat: 5, x: 25 + (i % 4) * 2.5, z: 2 + Math.floor(i / 4) * 2, y: k.partyRoof, ry: EYE, hat: r.pick(['party', 'long', 'short']), line: 'Is still at last year’s office party.', clue: i === 5 ? 'Waving from a shop roof' : undefined, zone: 'shops' });
  for (let i = 0; i < 9; i++) { const [rx, rz, w] = [r.in(3, 5.4), r.in(1.8, 3.4), r.in(0.3, 0.5)]; add({ act: i % 4 === 2 ? 'wobble' : 'skate', size: i % 3 ? 1 : 0.68, y: 0.08, move: (t) => { const a = i * 0.7 + t * w; return { x: 20.5 + cos(a) * rx, z: -9.5 + sin(a) * rz, ry: Math.atan2(-sin(a) * rx, cos(a) * rz), d: a * 6, v: 2 }; }, line: 'Lost count of the laps a while ago.', clue: i === 4 ? 'Doing laps of the ice rink' : undefined, zone: 'shops' }); }
  add({ act: 'hug', x: 30.5, z: -8.6, ry: PI / 2, line: 'Haven’t seen each other since breakfast.' });
  add({ act: 'hug', x: 31.3, z: -8.6, ry: -PI / 2, line: 'Is waiting for the other one to let go.' });
  add({ act: 'sit', x: 31.4, z: -5.5, y: 0, line: 'Has been waiting outside this shop since 2019.' });
  // two movers and one sofa
  const sofa = route([[13, 9.4], [36, 9.4]], { closed: false });
  add({ act: 'carry', move: (t) => { const p = sofa.locate(t * 0.55); return { x: p.x - 1.25, z: 9.5, y: 0, ry: PI / 2, d: t * 0.55, v: 0.55 }; }, line: '“To the left. No, my left!”' });
  add({ act: 'carry', move: (t) => { const p = sofa.locate(t * 0.55); return { x: p.x + 1.25, z: 9.5, y: 0, ry: -PI / 2, d: -t * 0.55, v: 0.55 }; }, line: '“Your left or my left?”' });

  // ── park ──
  for (let i = 0; i < 6; i++) add({ act: 'yoga', sync: i === 4 ? 8 : 0, x: 14.4 + (i % 3) * 1.9, z: -33.4 + Math.floor(i / 3) * 1.9, ry: EYE, hat: r.pick(['short', 'long', 'bob']), scarf: null, line: i === 4 ? 'Is one pose behind the rest of the class.' : 'Is doing outdoor yoga at −2 °C.', clue: i === 4 || i === 1 ? 'Doing yoga in the snow' : undefined, zone: 'park' });
  for (let i = 0; i < 4; i++) { // sledging: down the hill, then a walk back up round the side
    add({ act: 'sled', size: i % 2 ? 0.7 : 1, ...sledRun(i * 3.1), line: 'Just found out that sledges have no brakes.', clue: i === 1 ? 'Sledging down the hill' : undefined, zone: 'park' });
  }
  add({ act: 'fish', x: 27.6, z: -42.1, y: 0, ry: 0, prop: ['rod', 'grip', C.wood], line: 'Hasn’t caught anything since 2024.' });
  add({ act: 'fish', x: 30.8, z: -40.1, y: 0, ry: 0, prop: ['rod', 'grip', C.wood], line: 'Caught a boot and is hoping for the other one.', clue: 'Fishing through a hole in the ice', zone: 'park' });
  for (const [x, z, ry, n] of [[27.4, -34.4, 1.1, 0], [28.5, -34.4, 1.0, 1], [32, -36.7, -2, 2], [33.2, -36.7, -2.2, 3], [30.2, -32.2, 2, 4]]) kid({ act: 'throw', wait: n * 0.7, x, z, ry, line: r.pick(['Has been saving up snowballs all morning.', 'Wants to make peace after one more snowball.']) });
  add({ act: 'throw', x: 27.2, z: -30.2, ry: 0.5, prop: ['bag', 'l', C.paper], line: 'Is finding out that ducks like oliebollen.', clue: 'Feeding the ducks', zone: 'park' });
  add({ act: 'talk', x: 17, z: -29.3, line: 'Is explaining bitcoin.' , ry: 1.2 });
  add({ act: 'doze', x: 16.2, z: -29.35, line: 'Is having bitcoin explained to them.' });
  const dogs = route([[14, -27.8], [35, -27.8], [35, -26.3], [14, -26.3]]);
  add({ ...follow(dogs, 1.1, 0, { act: 'walk' }), prop: ['bag', 'l', C.dark], line: 'Is walking five dogs for the neighbours.', clue: 'Out with a lot of dogs', zone: 'park' });

  // ── offices ──
  for (let i = 0; i < 8; i++) { // a very small protest
    const way = route(Array.from({ length: 16 }, (_, j) => [20 + cos(j * PI / 8) * 3.9, -63.4 + sin(j * PI / 8) * 3.9]));
    add(follow(way, 0.7, i * 3, { act: 'protest', prop: [i % 2 ? 'signA' : 'signB', 'up', C.paper], line: r.pick(['Is protesting against winter.', 'Doesn’t know what the protest is about.', 'Wants the old year back.']), clue: i === 2 ? 'Holding up a protest sign' : undefined, zone: 'office' }));
  }
  add({ act: 'hold', x: 25.6, z: -71, y: 4.4, ry: 0, prop: ['sponge', 'r', C.yellow], line: 'Waves at everybody on the third floor.', clue: 'Cleaning office windows', zone: 'office' });
  for (let i = 0; i < 4; i++) add({ act: i % 2 ? 'talk' : 'phone', x: 24.8 + i * 1.2, z: -60 + (i % 2) * 0.9, ry: i % 2 ? -1.2 : 0.8, coat: C.ink, prop: ['case', 'l', C.wood], hat: 'short', line: 'Is in a meeting that could last until next year.' });

  // ── building site ──
  const site = { hat: 'helmet', hatc: C.yellow, coat: C.orange, body: 'coat', zone: 'site' };
  add({ ...site, act: 'sit', x: 47.6, z: -5.2, y: 5.8, ry: 0, line: 'Is having a second lunch up here.', clue: 'Having lunch very high up' });
  add({ ...site, act: 'drink', x: 49, z: -5.2, y: 5.8, ry: 0, line: 'Has been on a tea break since Tuesday.' });
  add({ ...site, act: 'shovel', x: 62.6, z: 2.6, ry: -PI / 2, prop: ['spade', 'grip', C.wood], line: 'Just hit another pipe.', clue: 'Digging on a building site' });
  for (let i = 0; i < 4; i++) add({ ...site, act: 'stand', x: 63.8 + (i % 2) * 1.3, z: 0.8 + i * 1.1, ry: -PI / 2, line: 'Is helping by watching somebody else dig.' });
  for (let i = 0; i < 6; i++) add({ ...site, act: i ? 'stand' : 'shock', x: 50 + i * 1.1, z: 4.1, ry: -PI / 2, line: 'Shouldn’t have had that second coffee.', clue: i === 5 ? 'Queueing for the toilet' : undefined });
  add({ ...site, ...walk([[52, -0.6], [64.5, -0.6], [64.5, 1.2], [52, 1.2]], 0.9, 0, { act: 'carry', prop: ['plank', 'grip', C.wood] }), line: 'Is swinging that plank around a bit too much.' });

  // ── suburb ──
  kid({ act: 'bounce', x: 65.2, z: -40.6, y: 0.75, ry: EYE, line: 'Can almost see the sea from up there.', clue: 'Bouncing on a trampoline', zone: 'suburb' });
  for (let i = 0; i < 3; i++) add({ act: 'soak', x: 64.8 + cos(i * 2.1 + 0.8) * 0.75, z: -31.4 + sin(i * 2.1 + 0.8) * 0.75, y: 0.35, ry: 1.2 - i * 2, coat: r.pick(SKIN), hat: ['tophat', 'beanie', 'bob'][i], scarf: null, line: 'Has been in this hot tub since August.', clue: i === 0 ? 'Sitting in a hot tub' : undefined, zone: 'suburb' });
  // carbide shooting: milk churns that go bang
  add({ act: 'cheer', x: 54.4, z: -26, ry: 1.6, line: 'Has been shooting milk churns all day.' });
  add({ act: 'shock', x: 53.4, z: -26.8, ry: 1.6, line: 'Said it was perfectly safe.', clue: 'Covering their ears', zone: 'suburb' });
  kid({ act: 'throw', x: 49.8, z: -37.2, ry: 0.8, line: 'Is aiming at the neighbour.' });
  add({ act: 'shovel', x: 60.6, z: -37.4, ry: -1, prop: ['spade', 'grip', C.wood], line: 'Is shovelling all the snow onto the neighbour’s side.' });
  for (let i = 0; i < 5; i++) add({ act: 'sing', sync: 0, x: 45.6 + i * 1.0, z: -23.7, ry: PI * 0.95, prop: ['book', 'grip', C.paper], line: 'Is still singing Christmas carols.' });

  // ── station ──
  for (let i = 0; i < 9; i++) add({ act: ['phone', 'stand', 'read', 'sit'][i % 4 === 2 ? 1 : i % 3], x: 71.6, z: -34 + i * 3.4, y: k.platform, ry: PI / 2, prop: i % 2 ? ['case', 'l', r.pick(COATS)] : null, line: 'Can’t believe the train is on time.', clue: i === 6 ? 'Waiting for a train' : undefined, zone: 'station' });

  // ── fireworks for sale ──
  for (let i = 0; i < 8; i++) add({ act: i % 3 === 1 ? 'talk' : 'stand', x: 50 + sin(i * 0.9) * 0.4, z: 22.6 + i * 1, ry: PI, prop: i > 5 ? ['bag', 'l', C.red] : null, line: 'Wanted to spend €50 and is now at €310.', clue: i === 4 ? 'Queueing for fireworks' : undefined, zone: 'corner' });

  // ── beach ──
  for (let i = 0; i < 15; i++) { // run in, scream, run out
    const x = -26 + i * 1.7;
    const own = r.in(0, 7);
    add({ act: 'run', coat: r.pick(SKIN), pants: r.pick([C.red, C.blue, C.pink, C.green]), hat: 'beanie', hatc: C.orange, scarf: null, body: 'coat',
      move: (t) => {
        const c = (t + own) % 16;
        const far = 11 + (i % 4);
        const d = c < 4 ? (c / 4) * far : c < 6 ? far : c < 9 ? far * (1 - (c - 6) / 3) : 0;
        const wet = max(0, 49.6 + d - 61);
        return { x: x + sin(d * 0.6 + i) * 0.3, z: 49.6 + d, y: -min(1.1, wet * 0.45) + (c > 9 ? abs(sin(t * 6 + i)) * 0.12 : 0), ry: c < 5.6 ? 0 : c < 9 ? PI : 0.4, d: c < 9 ? d : 0, v: 1 };
      },
      line: r.pick(['Didn’t think it would be this cold.', 'Only did it for the free hat.', 'Can’t feel any toes.']), clue: i === 4 || i === 10 ? 'Running into the sea' : undefined, zone: 'beach' });
  }
  add({ act: 'wave', x: 8, z: 53, y: 2.05, ry: 0, coat: C.red, line: 'Is the lifeguard and hopes nobody needs help.' });
  add({ act: 'photo', x: -36, z: 53, ry: 0.7, line: 'Is two hours early for the sunset.' });
  add({ act: 'hold', x: -40, z: 55.6, ry: 0.9, prop: ['string', 'grip', C.ink], line: 'Is being pulled along by a kite.', clue: 'Flying a kite', zone: 'beach' });
  kid({ act: 'shovel', x: -29.4, z: 57.4, ry: 2.6, prop: ['spade', 'grip', C.red], line: 'Is still waiting for a permit for this sandcastle.' });
  add({ act: 'lie', x: 12.5, z: 50.4, y: 0.12, ry: 0.5, coat: r.pick(SKIN), pants: C.pink, hat: 'short', scarf: null, line: 'Is sunbathing and has blue lips.', clue: 'Sunbathing in December', zone: 'beach' });
  for (let i = 0; i < 5; i++) add({ act: 'talk', x: -9.6 + i * 0.9, z: 47.4 + (i % 2) * 0.5, ry: PI, line: 'Is eating a herring by the tail.' });
  add({ act: 'hold', x: -8, z: 44.1, ry: 0, hat: 'chef', coat: C.paper, line: 'Sells herring and is allergic to it.' });
  add({ act: 'walk', coat: C.ink, hat: 'diver', hatc: C.ink, body: 'coat', pants: C.ink, move: (t) => { const p = route([[-44, 58.6], [-32, 58.6]], { closed: false }).locate(t * 0.5); return { ...p, d: t * 0.5, v: 0.5 }; }, line: 'Is looking for somewhere deeper.' });

  // ── odd ones out ──
  add({ act: 'wave', x: 40, z: -34, ry: EYE, coat: C.paper, pants: C.paper, hat: 'astronaut', hatc: C.paper, scarf: null, line: 'Was supposed to land on the moon.' });
  add(walk([[38.8, -46], [38.8, -25.6], [41.4, -25.6], [41.4, -46]], 1.6, 0, { act: 'pedal', y: 0.75, coat: 'stripes', hat: 'tophat', line: 'Could only afford one wheel.' }));
  add({ act: 'stand', x: -11.4, z: 0, ry: PI / 2, coat: C.paper, pants: C.paper, body: 'gown', hat: 'ghost', hatc: C.paper, scarf: null, line: 'Is two months late for Halloween.' });
  return all;
}

const hill = (x, z) => { const q = 1 - ((x - 18.5) ** 2 + (z + 40.5) ** 2) / 6.4 ** 2; return q > 0 ? -0.4 + 6.4 * 0.62 * Math.sqrt(q) : 0; };
function sledRun(off) {
  // 12.4 s a round: 3.4 s down, the rest pulling the sled back to the top.
  const down = (k) => [18.5 + k * 6.2, -40.5 + k * 9.2 * (0.6 + 0.4 * k)];
  const up = route([[24.7, -31.3], [15, -33.6], [12.9, -38], [14.5, -43], [18.5, -40.5]], { closed: false });
  const half = up.length / 2;
  return {
    move: (t) => {
      const c = (t + off) % 12.4;
      if (c < 3.4) { const k = (c / 3.4) ** 1.5; const [x, z] = down(k); return { x, z, y: max(0, hill(x, z)) + 0.1, ry: 0.55, d: 0, v: 5, down: 1 }; }
      const d = ((c - 3.4) / 9) * half;
      const p = up.locate(min(half - 0.6, max(0.6, d)));
      return { ...p, y: max(0, hill(p.x, p.z)), d, v: 1.5, up: 1 };
    },
  };
}

/** Everything that moves and isn't a person: { m: model, c: colour, at(t) → place }. */
function scenery(k, crowd) {
  const { r } = k;
  const out = [];
  const add = (m, at, c, o) => out.push({ m, at, c, ...o });
  // Two rings of traffic in opposite directions, so nobody ever crashes.
  const cars = ['taxi', 'car', 'van', 'car', 'car', 'bus', 'car', 'taxi', 'car', 'van'];
  for (const [m, dir] of [[1.15, 1], [-1.15, -1]]) {
    const pts = [[-42 - m, 12 + m], [40 + m, 12 + m], [40 + m, -20 - m], [-42 - m, -20 - m]];
    const way = route(dir > 0 ? pts : pts.reverse());
    cars.forEach((kind, i) => add(kind, (t) => { const p = way.locate((i / cars.length) * way.length + t * 5.2, 1.3); return { ...p, y: groundY(p.x, p.z), rx: slope(p) }; }, kind === 'taxi' ? C.yellow : kind === 'bus' ? C.red : r.pick([C.blue, C.red, C.paper, '#2e8b8b', '#5c4d7c', C.green])));
  }
  for (const [z, dir, n] of [[-53.15, -1, 4], [-50.85, 1, 4]]) for (let i = 0; i < n; i++) add(i % 2 ? 'car' : 'van', (t) => { const x = -90 + ((i * 45 + t * 6) % 180); const q = dir > 0 ? x : -x; return { x: q, z, y: groundY(q, z), ry: (dir * PI) / 2, rx: slope({ x: q, z, ry: (dir * PI) / 2 }) }; }, r.pick([C.red, C.blue, C.paper, C.pink]));
  for (const [x, z, ry] of [[57, 20, 0], [59.8, 20, PI], [62.6, 25, 0], [57, 30, 0], [46.6, -21.4, PI / 2], [52, -21.4, PI / 2], [-50, 13.6, PI / 2], [-62, 13.6, PI / 2], [40, -40, 0.2]]) add('car', () => ({ x, z, y: 0, ry }), r.pick([C.red, C.blue, C.paper, C.green, '#5c4d7c']));
  // Train: passes every 36 seconds.
  for (let i = 0; i < 4; i++) add(i ? 'carriage' : 'loco', (t) => ({ x: 75.5, z: 70 - ((t % 36) * 11) + i * 9.6, y: 0.2, ry: PI }), C.yellow);
  add('wheel', (t) => ({ x: -61.4, y: 9.5, z: 24.6, ry: PI / 4, rz: t * 0.16 }), C.red);
  for (let i = 0; i < 10; i++) add('cabin', (t) => { const a = t * 0.16 + (i * PI) / 5; return { x: -61.4 + cos(a) * 7.4 * Math.SQRT1_2, y: 9.5 + sin(a) * 7.4, z: 24.6 - cos(a) * 7.4 * Math.SQRT1_2, ry: PI / 4 }; }, [C.red, C.yellow, C.blue, C.pink, C.green][i % 5]);
  for (let i = 0; i < 6; i++) add('horse', (t) => { const w = t * 0.55 + (i * PI) / 3; return { x: -52 + cos(w) * 3.4, z: 33 + sin(w) * 3.4, y: 0.75 + sin(t * 2.2 + i * 2) * 0.22, ry: -w }; }, [C.paper, C.pink, '#8a4b2d'][i % 3]);
  add('jib', (t) => ({ x: 62.5, y: 15, z: -11, ry: sin(t * 0.12) * 1.3 + 0.8 }), C.yellow);
  add('sails', (t) => ({ x: 85.5, y: 6.2, z: -21.5, ry: PI / 4, rz: t * 0.7 }), C.paper);
  add('rider', () => ({ x: -26.6, y: 1.5, z: -6.6, ry: PI / 4 }), '#c9971f'); // the statue
  add('sofa', (t) => { const p = route([[13, 9.4], [36, 9.4]], { closed: false }).locate(t * 0.55); return { x: p.x, y: 0.85, z: 9.5, ry: 0 }; }, C.red);
  add('ball', (t) => ({ x: 24 + sin(t * 0.62) * 8.4 + sin(t * 1.7) * 1.1, y: 0.25 + abs(sin(t * 2.7)) * 0.7, z: 27.5 + sin(t * 0.91 + 1) * 5.6, ry: 0, rx: t * 6 }), C.paper);
  add('kite', (t) => ({ x: -41.5 + sin(t * 0.8) * 1.6, y: 6.5 + sin(t * 1.3) * 0.8, z: 60 + cos(t * 0.8), ry: 0.6, rz: sin(t * 0.8) * 0.4 }), C.pink);
  add('gondola', () => ({ x: 25.6, y: 4.3, z: -71.2, ry: 0 }), C.blue);
  add('unicycle', (t) => { const p = crowd.find((a) => a.act === 'pedal').move(t); return { x: p.x, y: 0, z: p.z, ry: p.ry, rx: 0 }; }, C.red);
  // Sleds follow their owner.
  for (const a of crowd.filter((p) => p.act === 'sled')) add('sled', (t) => { const p = a.move(t); return { x: p.x - (p.up ? sin(p.ry) * 1.1 : 0), y: p.y + 0.02, z: p.z - (p.up ? cos(p.ry) * 1.1 : 0), ry: p.ry, rx: p.down ? 0.3 : 0 }; }, C.red);
  // Bikes, parked wherever there was room.
  const park = (x, z, n, dx, dz, ry) => { for (let i = 0; i < n; i++) { const lean = r.in(-0.14, 0.14); const [bx, bz] = [x + dx * i, z + dz * i]; add('bike', () => ({ x: bx, y: 0, z: bz, ry: ry + lean, rz: lean }), r.pick([C.ink, C.ink, C.red, C.blue, C.green, C.pink])); } };
  park(6.3, 17, 9, 0, 0.8, PI / 2);
  park(6.3, -14, 6, 0, 0.8, PI / 2);
  park(-9, -6, 7, 0, 0.8, PI / 2);
  park(-9, -40, 6, 0, 0.8, PI / 2);
  park(-16, -9.6, 5, 0, 0.8, PI / 2);
  park(26, -57.4, 9, 0.8, 0, 0);
  park(66.8, -14, 11, 0, 0.8, PI / 2);
  park(-12, 42.6, 8, 0.8, 0, 0);
  // Animals.
  const dogs = route([[14, -27.8], [35, -27.8], [35, -26.3], [14, -26.3]]);
  for (let i = 0; i < 5; i++) add('dog', (t) => { const p = dogs.locate(t * 1.1 + 1 + (i % 3) * 0.55 + sin(t * 1.3 + i * 2) * 0.35); return { ...p, x: p.x, z: p.z + ((i % 3) - 1) * 0.4, y: abs(sin(t * 9 + i)) * 0.08 }; }, ['#8a4b2d', C.ink, C.paper, '#c99a5b', '#5b5146'][i]);
  for (let i = 0; i < 7; i++) add('duck', (t) => ({ x: 27.6 + (i % 4) * 0.8 + sin(t * 0.5 + i) * 0.2, y: 0.04, z: -36.6 + (i % 3) * 0.7, ry: sin(t * 0.4 + i * 2) * 2 }), i % 3 ? '#8a5a3a' : C.paper);
  for (let i = 0; i < 14; i++) { const [cx, cz, q, w] = [r.in(-45, 5), r.in(48, 72), r.in(3, 8), r.in(0.25, 0.5)]; add('gull', (t) => { const a = t * w + i; return { x: cx + cos(a) * q, y: 6 + sin(t * 0.6 + i) * 1.2, z: cz + sin(a) * q, ry: -a, rz: 0.25, flap: sin(t * 7 + i * 3) }; }, C.paper); }
  add('boat', (t) => ({ x: -34 + sin(t * 0.05) * 6, y: 0 + sin(t) * 0.1, z: 72, ry: PI / 2, rz: sin(t * 0.9) * 0.06 }), C.red);
  add('boat', (t) => ({ x: -8 - sin(t * 0.04) * 6, y: sin(t + 2) * 0.1, z: 78, ry: PI / 2, rz: sin(t * 0.8) * 0.06 }), C.blue);
  // The milk churn goes off every nine seconds.
  add('churn', () => ({ x: 56.4, y: 0.1, z: -26, ry: PI / 2, rx: -0.35 }), C.steel);
  add('lid', (t) => { const c = t % 9; return c < 1.6 ? { x: 57.4 + c * 5, y: 0.9 + c * 5 - c * c * 3.4, z: -26, ry: 0, rx: c * 9 } : { x: 57.2, y: 0.75, z: -26, ry: 0, rx: 1.3 }; }, C.red);
  for (const [x, y, z] of k.smoke || []) for (let i = 0; i < 3; i++) add('puff', (t) => { const c = ((t * 0.28 + i / 3 + x * 0.1) % 1 + 1) % 1; return { x: x + c * 1.4, y: y + c * 2.4, z: z - c * 0.9, ry: 0, s: 0.35 + sin(c * PI) * 0.75 }; }, C.paper);
  for (let i = 0; i < 5; i++) add('puff', (t) => { const c = t % 9; return c < 1.8 ? { x: 57.6 + c * (1 + i * 0.5), y: 0.9 + i * 0.12 + c * 0.6, z: -26 + (i - 2) * 0.3 * c, ry: 0, s: sin(min(1, c / 1.8) * PI) * 1.4 } : { x: 57, y: -9, z: -26, ry: 0, s: 0.01 }; }, C.paper);
  return out;
}

const slope = (p) => {
  const e = 0.4;
  return -Math.atan2(groundY(p.x + sin(p.ry) * e, p.z + cos(p.ry) * e) - groundY(p.x - sin(p.ry) * e, p.z - cos(p.ry) * e), 2 * e);
};

// ---------------------------------------------------------------------------------------------------

/** Could anything ever be in front of this person? Checked along a minute of whatever they are doing. */
export function alwaysVisible(a, solid) {
  for (let t = 0; t < 72; t += 0.75) {
    const p = poseOf(a, t);
    const [sx, sy] = project(p.x, p.y + 1, p.z);
    if (abs(sx) > HALF_W - 4 || abs(sy) > HALF_H - 3) return false;
    const lying = p.lie || p.sit;
    for (const y of lying ? [0.5, 1.1] : [0.35, 1.2, 2.1]) for (const s of [-0.35, 0.35]) {
      if (y + p.y < 0.15 && a.zone === 'beach') continue; // feet in the sea are fine
      if (!clearView(p.x + s, p.y + y, p.z - s, solid)) return false;
    }
  }
  return true;
}

let base = null;
/** The buildings and the crowd (the same every time). */
export function city() {
  if (base) return base;
  const kit = new Kit(2027);
  layout(kit);
  const crowd = people(kit);
  base = { shapes: kit.shapes, solid: kit.solid, crowd, things: scenery(kit, crowd) };
  base.candidates = crowd.filter((a) => a.clue && alwaysVisible(a, kit.solid));
  return base;
}

/** Three golden people for this game: well apart, and each doing something else. */
export function goldenOnes(seed) {
  const { candidates } = city();
  const r = rng(seed);
  const spot = (a) => { const p = poseOf(a, 0); return project(p.x, p.y, p.z); };
  for (let tries = 0; ; tries++) {
    const set = [];
    while (set.length < PICKS) { const a = r.pick(candidates); if (!set.includes(a)) set.push(a); }
    const far = set.every((a, i) => set.slice(i + 1).every((b) => { const [p, q] = [spot(a), spot(b)]; return a.zone !== b.zone && Math.hypot(p[0] - q[0], (p[1] - q[1]) * 1.4) > 34; }));
    if (far || tries > 400) return set;
  }
}
