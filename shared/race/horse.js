// A galloping racehorse with a jockey, drawn from flat shapes. All measures are hundredths of a horse length: the nose
// is at (0, y), the tail around x = -100 and the ground at y = 0.
import { animate, h, logoImage } from '/shared/ui.js';
import { lookOf, paintSilks } from './silks.js';

const STRIDE = 2.7; // lengths

// Angles of the bones of a leg through one stride, in degrees: 0 hangs straight down, positive is forward. The hoof is
// on the ground from 0 to about 0.25, then the leg folds up and reaches out again.
const FRONT = [ // time, forearm, cannon, hoof
  [0, 34, 30, 50], [0.12, 0, -2, 40], [0.25, -34, -42, -30], [0.4, -24, -112, -150], [0.6, 34, -88, -130],
  [0.8, 66, -6, -30], [0.92, 54, 42, 40], [1, 34, 30, 50],
];
const HIND = [ // time, thigh, gaskin, cannon, hoof
  [0, 58, 4, 34, 60], [0.12, 34, -28, 4, 40], [0.25, 4, -56, -34, -20], [0.4, 8, -74, -66, -100], [0.6, 48, -58, -16, -60],
  [0.82, 70, -8, 40, 20], [1, 58, 4, 34, 60],
];
const STAND = { front: [2, -1, 40], hind: [30, -28, 2, 40] };
// Footfalls of a gallop: hind, hind, front, front, and then all four are in the air, folded under the body.
const LEGS = [
  { frames: HIND, stand: STAND.hind, at: 0, x: -76, y: -50, far: true }, { frames: FRONT, stand: STAND.front, at: 0.34, x: -34, y: -47, far: true },
  { frames: HIND, stand: STAND.hind, at: 0.12, x: -74, y: -50 }, { frames: FRONT, stand: STAND.front, at: 0.48, x: -32, y: -47 },
];
const BONES = { 3: { length: [21, 19, 6], width: [9, 4.6, 4, 5.6] }, 4: { length: [15, 18, 18, 6], width: [17, 11, 5, 4.2, 5.8] } };

const mix = (a, b, k) => a + (b - a) * k;
const rad = (d) => (d * Math.PI) / 180;

function angles({ frames, stand, at }, phase, run) {
  const u = (((phase - at) % 1) + 1) % 1;
  const i = frames.findIndex((f) => f[0] > u);
  const [a, b] = [frames[i - 1], frames[i]];
  const k = (1 - Math.cos((Math.PI * (u - a[0])) / (b[0] - a[0]))) / 2;
  return stand.map((s, n) => mix(s, mix(a[n + 1], b[n + 1], mix(k, (u - a[0]) / (b[0] - a[0]), 0.6)), run));
}

/** Joints of a leg, hip or elbow first. */
function joints(leg, phase, run) {
  const list = angles(leg, phase, run);
  const { length } = BONES[list.length];
  let [x, y] = [leg.x, leg.y];
  return [[x, y], ...list.map((a, i) => [(x += Math.sin(rad(a)) * length[i]), (y += Math.cos(rad(a)) * length[i])])];
}

/** A tapering bone with round ends. */
function bone(p, [x1, y1], [x2, y2], w1, w2) {
  const a = Math.atan2(y2 - y1, x2 - x1);
  p.moveTo(x1 + (Math.sin(a) * w1) / 2, y1 - (Math.cos(a) * w1) / 2);
  p.arc(x1, y1, w1 / 2, a - Math.PI / 2, a + Math.PI / 2, true);
  p.arc(x2, y2, w2 / 2, a + Math.PI / 2, a - Math.PI / 2, true);
  p.closePath();
}

const BODY = new Path2D(
  'M-86 -57C-83 -65 -75 -67 -67 -65C-59 -62 -54 -61 -47 -65C-39 -69 -30 -79 -19 -85L-17.5 -91L-13.5 -84.5' +
  'C-10 -81 -5 -74 -0.5 -69.5C1 -67 0 -64 -2.5 -63.5C-5 -63 -6.5 -64 -8.5 -66C-12 -67 -15 -69 -17.5 -69' +
  'C-21 -64 -23 -58 -24.5 -51C-25.5 -45 -29 -39 -36 -37C-48 -34.5 -58 -38 -66 -43C-72 -40 -82 -42 -86 -57Z');
const MANE = new Path2D('M-17 -87C-26 -84 -36 -78 -46 -67C-42 -67 -40 -66 -38 -64C-32 -70 -25 -77 -16 -81Z');
const BRIDLE = new Path2D('M-13.5 -84L-12 -68.5M-6.5 -75.5L-7.5 -65.5M-7 -67C-16 -66 -24 -68 -31 -70');
const CLOTH = new Path2D('M-69 -64.5L-47 -65L-46 -47L-68 -46Z');
const BREECHES = new Path2D('M-60 -81C-54 -84 -50 -81 -47 -76L-40 -68L-45 -63L-52 -71L-59 -73Z');
const BOOT = new Path2D('M-41 -68L-45 -63L-53 -57L-47 -53L-45.5 -56L-39 -62Z');
const JACKET = new Path2D('M-61 -80C-58 -90 -46 -96 -34 -95C-29 -94 -28 -89 -31 -85C-39 -81 -48 -78 -56 -74Z');
const SLEEVE = new Path2D('M-37 -92C-31 -92 -29 -87 -31 -82L-29 -73L-33 -72L-39 -82Z');

function tail(run, sway) {
  const p = new Path2D();
  const [x, y] = [mix(-92, -112, run), mix(-28, -55 + sway, run)];
  p.moveTo(-84, -62);
  p.bezierCurveTo(-94, -66, mix(-93, -102, run), -62, x, y);
  p.bezierCurveTo(mix(-90, -102, run), mix(-36, -50, run) + sway / 2, mix(-86, -93, run), -52, -83, -53);
  p.closePath();
  return p;
}

/**
 * Draws horse number `i` with its nose at (x, y = the ground), one length being `size` pixels.
 * `at` is the distance covered in lengths and drives the legs, `run` goes from 0 (standing) to 1 (galloping).
 * The rider's logo is their helmet. `edge` is a line around everything, so horses don't merge in a crowd.
 */
export function drawHorse(g, i, { x, y, size, at = 0, run = 1, player, edge, shadow }) {
  const look = lookOf(i);
  const { coat } = look;
  const phase = at / STRIDE;
  const beat = phase * Math.PI * 2;
  const lift = run * (1.6 + 2.2 * Math.cos(beat - 5.3)); // highest while all feet are off the ground
  const pitch = run * 0.035 * Math.sin(beat - 0.6);
  g.save();
  g.translate(x, y);
  g.scale(size / 100, size / 100);
  g.lineJoin = g.lineCap = 'round';
  if (shadow) {
    g.fillStyle = shadow;
    g.beginPath();
    g.ellipse(-52, 1, 46, 3.6, 0, 0, 7);
    g.fill();
  }
  g.translate(0, -lift);

  const parts = []; // [path, colour]
  const addLeg = (leg) => {
    const pts = joints(leg, phase, run);
    const { width } = BONES[pts.length - 1];
    const upper = new Path2D();
    const lower = new Path2D();
    const n = pts.length - 1;
    for (let k = 0; k < n; k++) bone(k < n - 2 ? upper : lower, pts[k], pts[k + 1], width[k], width[k + 1]);
    parts.push([lower, leg.far ? coat.far : coat.points], [upper, leg.far ? coat.far : coat.body]);
  };
  LEGS.filter((l) => l.far).forEach(addLeg);
  parts.push([tail(run, 5 * Math.sin(beat)), coat.hair]);
  const near = LEGS.filter((l) => !l.far);
  near.forEach(addLeg);
  parts.push([BODY, coat.body], [MANE, coat.hair]);

  const tilt = () => {
    g.translate(-50, -55);
    g.rotate(pitch);
    g.translate(50, 55);
  };
  const [hx, hy] = [-26, -101 + run * Math.sin(beat - 1)];
  if (edge) {
    g.save();
    g.strokeStyle = edge;
    g.lineWidth = 3.4;
    tilt();
    for (const [p] of parts) g.stroke(p);
    for (const p of [JACKET, BREECHES, BOOT]) g.stroke(p);
    g.beginPath();
    g.arc(hx, hy, 10, 0, 7);
    g.stroke();
    g.restore();
  }
  tilt();
  for (const [p, color] of parts) {
    g.fillStyle = color;
    g.fill(p);
  }
  g.fillStyle = '#17130f';
  g.beginPath();
  g.arc(-11, -77.5, 1.3, 0, 7);
  g.fill();
  g.strokeStyle = look.second;
  g.lineWidth = 1.5;
  g.stroke(BRIDLE);

  g.fillStyle = '#ffffff';
  g.fill(CLOTH);
  g.fillStyle = '#17130f';
  g.font = '12px "Bowlby One"';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(i + 1, -60.5, -55, 13);

  g.fillStyle = '#ffffff';
  g.fill(BREECHES);
  g.fillStyle = '#17130f';
  g.fill(BOOT);
  g.save();
  g.clip(JACKET);
  g.translate(-45, -85);
  g.rotate(-0.35);
  paintSilks(g, look, 36, 22);
  g.restore();
  g.fillStyle = look.main;
  g.fill(SLEEVE);
  g.strokeStyle = 'rgb(23 19 15 / 0.35)';
  g.lineWidth = 0.8;
  g.stroke(SLEEVE);

  g.fillStyle = player?.color || look.cap;
  g.beginPath();
  g.arc(hx, hy, 10, 0, 7);
  g.fill();
  const img = player && logoImage(player);
  if (img) g.drawImage(img, hx - 9, hy - 9, 18, 18);
  g.restore();
}

/**
 * A canvas (class .gallop, sized with CSS) with one or more horses that gallop on the spot, far side first.
 * Each is { horse, player, x, y }, with x and y in lengths from the usual spot. `pose()` gives { at, run }.
 */
export function gallop(horses, pose = () => ({ at: performance.now() / 200, run: 1 })) {
  const canvas = h('canvas.gallop');
  const g = canvas.getContext('2d');
  const room = 1 + 2 * Math.max(...horses.map((o) => Math.abs(o.x || 0)));
  const rise = Math.max(...horses.map((o) => o.y || 0));
  animate(canvas, () => {
    const dpr = Math.min(2, devicePixelRatio || 1);
    const [w, hgt] = [Math.round(canvas.clientWidth * dpr), Math.round(canvas.clientHeight * dpr)];
    if (canvas.width !== w || canvas.height !== hgt) Object.assign(canvas, { width: w, height: hgt });
    g.clearRect(0, 0, w, hgt);
    const size = Math.min((w * 0.84) / room, (hgt * 0.96) / (1.2 + rise));
    horses.forEach(({ horse, player, x = 0, y = 0 }, i) => {
      const { at, run } = pose();
      drawHorse(g, horse, { x: w / 2 + (0.54 + x) * size, y: hgt * 0.96 - y * size, size, at: at + i * 0.9, run, player, shadow: '#07543a', edge: horses.length > 1 && '#0a6847' });
    });
  });
  return canvas;
}
