import * as THREE from '/vendor/three/three.module.js';
import { INKS as C } from './build.js';

// Everything that moves: people in loose parts (so they can swing their arms), cars, dogs, a Ferris wheel.
// Colour 'tint' is filled in per person or per car. Models face +z.

const T = 'tint';
const M = new THREE.Matrix4();
const { PI } = Math;

/** Merges shapes into one geometry with colours, a tint mask and soft outward directions for the ink line. */
export function merge(parts) {
  const geos = parts.map(([geo, color, at = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1]]) => {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    M.compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(...scale));
    return { g: g.applyMatrix4(M), color };
  });
  const n = geos.reduce((s, { g }) => s + g.attributes.position.count, 0);
  const [pos, nor, col, out] = Array.from({ length: 4 }, () => new Float32Array(n * 3));
  const tint = new Float32Array(n);
  const paint = new THREE.Color();
  let i = 0;
  for (const { g, color } of geos) {
    const count = g.attributes.position.count;
    pos.set(g.attributes.position.array, i * 3);
    nor.set(g.attributes.normal.array, i * 3);
    out.set(outward(g), i * 3);
    // 'tint' or ['tint', 0.6] for a darker shade of the same colour
    const [name, shade] = Array.isArray(color) ? color : [color, 1];
    paint.set(name === T ? '#ffffff' : name).multiplyScalar(shade);
    for (let v = i; v < i + count; v++) { col.set([paint.r, paint.g, paint.b], v * 3); tint[v] = name === T ? 1 : 0; }
    i += count;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('out3', new THREE.BufferAttribute(out, 3));
  geo.setAttribute('tint', new THREE.BufferAttribute(tint, 1));
  return geo;
}

/** Averaged normals of corners that share a place, so the outline doesn't tear at sharp edges. */
function outward(g) {
  const p = g.attributes.position;
  const nrm = g.attributes.normal;
  const sums = new Map();
  const key = (i) => `${Math.round(p.getX(i) * 400)},${Math.round(p.getY(i) * 400)},${Math.round(p.getZ(i) * 400)}`;
  for (let i = 0; i < p.count; i++) {
    const k = key(i);
    if (!sums.has(k)) sums.set(k, { v: [0, 0, 0], seen: new Set() });
    const s = sums.get(k);
    const d = [nrm.getX(i), nrm.getY(i), nrm.getZ(i)];
    const tag = d.map((x) => x.toFixed(1)).join();
    if (s.seen.has(tag)) continue;
    s.seen.add(tag);
    d.forEach((x, j) => (s.v[j] += x));
  }
  const res = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const { v } = sums.get(key(i));
    const l = Math.hypot(...v) || 1;
    res.set([v[0] / l, v[1] / l, v[2] / l], i * 3);
  }
  return res;
}

const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const rod = (r, h, r2 = r, seg = 10) => new THREE.CylinderGeometry(r2, r, h, seg);
const ball = (r, seg = 12) => new THREE.SphereGeometry(r, seg, Math.ceil(seg * 0.7));
const pill = (r, h) => new THREE.CapsuleGeometry(r, h, 3, 9);
const ring = (r, tube, arc = PI * 2) => new THREE.TorusGeometry(r, tube, 6, 24, arc);
const lathe = (pts) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 12);

// ---------- people ----------
// Feet at 0, hips at 0.95, shoulders at 1.6, neck at 1.7. Limbs hang down from their joint.
export const JOINT = { hip: [0.15, 0.95], arm: [0.33, 1.56], neck: 1.68, hand: 0.68 };

const coat = (hem, r) => lathe([[0, hem], [r, hem], [r * 0.97, hem + 0.12], [0.31, 1.3], [0.27, 1.6], [0.13, 1.74], [0, 1.76]]);
const cap = (r, y, from = 0.5) => [new THREE.SphereGeometry(r, 14, 8, 0, PI * 2, 0, PI * from), T, [0, y, -0.02]];
const HAIR = ['hair', 1]; // hats that are really hair take the hair colour
export const PEOPLE = {
  leg: [[rod(0.13, 0.8, 0.16), T, [0, -0.42, 0]], [box(0.24, 0.17, 0.4), '#2a2430', [0, -0.86, 0.06]]],
  coat: [[coat(0.86, 0.36), T], [box(0.05, 0.7, 0.03), [T, 0.5], [0, 1.2, 0.32], [-0.09, 0, 0]]],
  long: [[coat(0.45, 0.44), T], [box(0.05, 1, 0.03), [T, 0.5], [0, 1.05, 0.37], [-0.12, 0, 0]]],
  gown: [[coat(0.08, 0.6), T]],
  stripes: [[coat(0.86, 0.36), C.paper], ...[0.95, 1.18, 1.41].map((y, i) => [rod(0.37 - i * 0.035, 0.11, 0.36 - i * 0.035, 14), '#1b1f33', [0, y, 0]])],
  dino: [[coat(0.6, 0.46), T], [rod(0.3, 1.3, 0.03), T, [0, 0.62, -0.75], [-1.9, 0, 0]], ...[0.8, 1.15, 1.5].map((y, i) => [rod(0.14, 0.3, 0, 4), C.yellow, [0, y, -0.42 + i * 0.06], [-1.4, 0, 0]])],
  arm: [[pill(0.105, 0.44), T, [0, -0.27, 0]], [ball(0.125), [T, 0.45], [0, -0.63, 0]]],
  scarf: [[ring(0.2, 0.085), T, [0, 1.72, 0], [PI / 2, 0, 0]], [box(0.15, 0.5, 0.07), T, [0.13, 1.45, 0.3], [-0.1, 0, 0.08]]],
  head: [[ball(0.33, 16), T, [0, 0.3, 0]], [ball(0.07, 8), [T, 0.86], [0, 0.26, 0.33]]],
  face: [[ball(0.042, 6), C.ink, [-0.12, 0.35, 0.3]], [ball(0.042, 6), C.ink, [0.12, 0.35, 0.3]]],
};
export const HATS = {
  short: [HAIR, [cap(0.365, 0.33)]],
  bob: [HAIR, [cap(0.37, 0.33), [ball(0.17), T, [0, 0.72, -0.12]]]],
  long: [HAIR, [cap(0.37, 0.33), [box(0.62, 0.56, 0.22), T, [0, 0.12, -0.22]]]],
  beanie: [null, [cap(0.375, 0.36), [ring(0.33, 0.065), T, [0, 0.4, 0], [PI / 2, 0, 0]], [ball(0.12), C.paper, [0, 0.8, 0]]]],
  cap: [null, [cap(0.37, 0.36), [box(0.42, 0.05, 0.3), T, [0, 0.42, 0.42]]]],
  hood: [null, [cap(0.41, 0.3, 0.55), [ring(0.33, 0.085), C.paper, [0, 0.32, 0.12], [0.2, 0, 0]]]],
  tophat: [null, [[rod(0.48, 0.05, 0.48, 16), C.ink, [0, 0.52, 0]], [rod(0.29, 0.55, 0.32, 14), C.ink, [0, 0.8, 0]], [rod(0.3, 0.1, 0.3, 14), C.red, [0, 0.6, 0]]]],
  party: [null, [cap(0.35, 0.32), [rod(0.24, 0.62, 0), T, [0, 0.85, 0]], [ball(0.09, 8), C.yellow, [0, 1.17, 0]]]],
  santa: [null, [cap(0.36, 0.36), [rod(0.3, 0.6, 0.04), T, [0, 0.8, -0.12], [-0.5, 0, 0]], [ring(0.33, 0.08), C.paper, [0, 0.42, 0], [PI / 2, 0, 0]], [ball(0.12), C.paper, [0, 1.02, -0.3]]]],
  police: [null, [[rod(0.36, 0.2, 0.42, 14), T, [0, 0.58, 0]], [box(0.44, 0.05, 0.28), C.ink, [0, 0.49, 0.38]], [ball(0.07, 6), C.yellow, [0, 0.6, 0.41]]]],
  helmet: [null, [cap(0.4, 0.36), [rod(0.47, 0.05, 0.47, 16), T, [0, 0.38, 0.05]]]],
  chef: [null, [[rod(0.3, 0.32, 0.3, 14), C.paper, [0, 0.62, 0]], [ball(0.38), C.paper, [0, 0.86, 0], [0, 0, 0], [1, 0.55, 1]]]],
  beret: [null, [[ball(0.42), T, [0.08, 0.6, 0], [0, 0, -0.2], [1, 0.3, 1]]]],
  veil: [null, [cap(0.38, 0.33), [box(0.66, 1, 0.08), C.paper, [0, 0, -0.34], [0.12, 0, 0]]]],
  dino: [null, [[ball(0.46), T, [0, 0.38, -0.08]], [box(0.5, 0.3, 0.5), T, [0, 0.62, 0.28]], [ball(0.08, 6), C.ink, [-0.2, 0.84, 0.2]], [ball(0.08, 6), C.ink, [0.2, 0.84, 0.2]], [rod(0.13, 0.3, 0, 4), C.yellow, [0, 0.95, -0.2]]]],
  astronaut: [null, [[ball(0.5, 16), T, [0, 0.32, -0.08]], [ball(0.38, 14), '#24304f', [0, 0.34, 0.16]], [box(0.62, 0.8, 0.3), T, [0, -0.45, -0.42]]]],
  ghost: [null, [[ball(0.44, 14), T, [0, 0.28, 0]], [ball(0.1, 8), C.ink, [-0.15, 0.34, 0.38], [0, 0, 0], [0.8, 1.4, 0.5]], [ball(0.1, 8), C.ink, [0.15, 0.34, 0.38], [0, 0, 0], [0.8, 1.4, 0.5]]]],
  diver: [null, [cap(0.37, 0.31, 0.62), [box(0.5, 0.24, 0.12), '#7fd0e0', [0, 0.36, 0.3]], [rod(0.04, 0.7), C.orange, [0.4, 0.6, 0.05]]]],
};

/** Things people hold; the hand is the origin. */
const sign = (c) => [[rod(0.035, 1.5, 0.035, 6), C.wood, [0, 0.5, 0]], [box(1.15, 0.75, 0.06), C.paper, [0, 1.5, 0]], ...[[0.75, 0.16], [0.5, -0.08]].map(([w, y]) => [box(w, 0.12, 0.09), c, [0, 1.5 + y, 0]])];
export const PROPS = {
  bag: [[box(0.42, 0.42, 0.18), T, [0, -0.38, 0]], [ring(0.13, 0.025, PI), C.ink, [0, -0.17, 0]]],
  case: [[box(0.2, 0.42, 0.62), T, [0, -0.36, 0]], [box(0.22, 0.05, 0.63), C.paper, [0, -0.32, 0]]],
  parcel: [[box(0.62, 0.42, 0.45), T, [-0.3, 0.05, 0.15]], [box(0.1, 0.43, 0.46), C.paper, [-0.3, 0.05, 0.15]]],
  umbrella: [[rod(0.03, 1.5, 0.03, 6), C.wood, [0, 0.55, 0]], [rod(1, 0.42, 0.05, 8), T, [0, 1.35, 0]]],
  baguette: [[pill(0.08, 0.75), '#d9a35b', [0, 0, 0.2], [1.2, 0, 0]]],
  balloon: [[rod(0.012, 1.7, 0.012, 4), C.ink, [0, 0.85, 0]], [ball(0.36, 14), T, [0, 2, 0], [0, 0, 0], [1, 1.2, 1]]],
  sparkler: [[rod(0.02, 0.6, 0.02, 4), C.dark, [0, -0.05, 0.3], [1.4, 0, 0]], [new THREE.OctahedronGeometry(0.16), C.yellow, [0, 0, 0.62]]],
  trumpet: [[rod(0.05, 0.8, 0.05), T, [-0.3, 0.14, 0.2], [PI / 2, 0, 0]], [rod(0.05, 0.25, 0.22), T, [-0.3, 0.14, 0.7], [PI / 2, 0, 0]]],
  tuba: [[ring(0.3, 0.1), T, [-0.3, -0.15, 0.08]], [rod(0.09, 0.8, 0.12), T, [-0.05, 0.4, 0.08]], [rod(0.12, 0.35, 0.4), T, [-0.05, 0.92, 0.08]]],
  drum: [[rod(0.42, 0.42, 0.42, 16), C.red, [0, 0, 0]], [rod(0.44, 0.07, 0.44, 16), C.paper, [0, 0.22, 0]], [rod(0.44, 0.07, 0.44, 16), C.paper, [0, -0.2, 0]]],
  paper: [[box(0.42, 0.6, 0.03), T, [-0.52, 0.1, 0.05], [-0.3, 0.3, 0]], [box(0.42, 0.6, 0.03), T, [-0.13, 0.1, 0.05], [-0.3, -0.3, 0]], [box(0.3, 0.06, 0.04), C.ink, [-0.13, 0.28, 0], [-0.3, -0.3, 0]]],
  book: [[box(0.5, 0.36, 0.06), T, [-0.32, 0.05, 0.05], [-0.7, 0, 0]]],
  sack: [[ball(0.48), T, [0.1, 0.35, -0.35], [0, 0, 0], [1, 1.1, 1]], [rod(0.1, 0.25, 0.16), T, [0.05, 0.05, -0.08]]],
  spade: [[rod(0.035, 1.3, 0.035, 6), T, [-0.15, -0.15, 0.25], [0.7, 0, 0]], [box(0.34, 0.42, 0.06), C.steel, [-0.15, -0.72, 0.72], [0.7, 0, 0]]],
  plank: [[box(3.4, 0.12, 0.3), T, [-0.3, 0.1, 0]]],
  brush: [[rod(0.03, 0.5, 0.03, 6), C.wood, [0, 0, 0.2], [1.3, 0, 0]], [ball(0.07, 6), T, [0, 0.06, 0.46]]],
  rod: [[rod(0.03, 2.2, 0.015, 5), T, [-0.1, 0.55, 0.9], [1, 0, 0]], [rod(0.01, 1.5, 0.01, 4), C.ink, [-0.1, 0.4, 1.82]]],
  tray: [[rod(0.4, 0.05, 0.4, 14), T, [-0.3, 0.12, 0.1]], [rod(0.07, 0.3, 0.09), '#8fd0dc', [-0.4, 0.28, 0.1]], [rod(0.07, 0.3, 0.09), C.pink, [-0.18, 0.28, 0.15]]],
  floss: [[rod(0.025, 0.4, 0.025, 5), C.paper, [0, 0.05, 0.1]], [ball(0.24), T, [0, 0.4, 0.1]]],
  sponge: [[box(0.6, 0.12, 0.1), T, [0, 0, 0.15]]],
  string: [[rod(0.012, 5.4, 0.012, 4), T, [-0.4, 2.2, 1.6], [0.62, 0, 0]]],
  signA: sign(C.red),
  signB: sign(C.blue),
};

// ---------- things ----------

const wheels = (w, l, r = 0.32) => [[-1, -1], [-1, 1], [1, -1], [1, 1]].flatMap(([a, b]) => [[rod(r, 0.22, r, 12), '#23222b', [a * w, r, b * l], [0, 0, PI / 2]], [rod(r * 0.45, 0.24, r * 0.45, 8), C.steel, [a * w, r, b * l], [0, 0, PI / 2]]]);
const car = (roof, extra = []) => [
  [box(1.7, 0.62, 3.7), T, [0, 0.62, 0]], [box(1.45, 0.6, roof), C.glass, [0, 1.2, -0.25]], [box(1.5, 0.12, roof - 0.15), T, [0, 1.54, -0.25]],
  [box(1.4, 0.07, roof - 0.35), C.snow, [0, 1.63, -0.25]], [box(1.72, 0.16, 0.12), C.paper, [0, 0.5, 1.84]], [box(0.3, 0.18, 0.1), '#ffe9a8', [-0.6, 0.75, 1.84]], [box(0.3, 0.18, 0.1), '#ffe9a8', [0.6, 0.75, 1.84]],
  [box(0.3, 0.18, 0.1), C.red, [-0.6, 0.75, -1.84]], [box(0.3, 0.18, 0.1), C.red, [0.6, 0.75, -1.84]], ...wheels(0.78, 1.15), ...extra,
];
const row = (n, from, gap, fn) => Array.from({ length: n }, (_, i) => fn(from + i * gap));
export const THINGS = {
  car: car(1.9),
  taxi: car(1.9, [[box(0.7, 0.25, 0.35), C.ink, [0, 1.75, -0.25]], [box(1.74, 0.14, 3), C.ink, [0, 0.72, 0]]]),
  van: [[box(1.8, 1.7, 3), T, [0, 1.25, -0.5]], [box(1.75, 0.95, 1.1), T, [0, 0.85, 1.45]], [box(1.6, 0.62, 0.9), C.glass, [0, 1.55, 1.2]], [box(1.6, 0.08, 2.7), C.snow, [0, 2.14, -0.5]], ...wheels(0.82, 1.25, 0.36)],
  bus: [[box(1.95, 2.3, 7.4), T, [0, 1.5, 0]], [box(2, 0.8, 6.8), C.glass, [0, 1.85, 0]], ...row(5, -2.6, 1.3, (z) => [box(2.04, 0.85, 0.14), T, [0, 1.85, z]]), [box(1.7, 0.9, 0.1), C.glass, [0, 1.8, 3.72]], [box(1.6, 0.1, 7), C.snow, [0, 2.7, 0]], ...wheels(0.88, 2.4, 0.42)],
  loco: [[box(2.4, 2.7, 9), T, [0, 1.75, 0]], [box(2.46, 0.5, 9.05), C.blue, [0, 1, 0]], [box(2.44, 0.8, 6.6), C.glass, [0, 2.2, 0.4]], [box(1.8, 0.9, 0.1), C.glass, [0, 2.2, 4.52]], [box(2, 0.12, 8.6), C.snow, [0, 3.15, 0]]],
  carriage: [[box(2.4, 2.7, 9), T, [0, 1.75, 0]], [box(2.46, 0.5, 9.05), C.blue, [0, 1, 0]], ...row(5, -3.2, 1.6, (z) => [box(2.44, 0.8, 1.1), C.glass, [0, 2.2, z]]), [box(2, 0.12, 8.6), C.snow, [0, 3.15, 0]]],
  wheel: [[ring(7.4, 0.13), T], [ring(6.4, 0.08), C.paper], [rod(0.5, 1, 0.5, 14), C.yellow, [0, 0, 0], [PI / 2, 0, 0]], ...row(10, 0, PI / 5, (a) => [box(7.4, 0.1, 0.1), C.paper, [Math.cos(a) * 3.7, Math.sin(a) * 3.7, 0], [0, 0, a]])],
  cabin: [[rod(0.75, 0.65, 0.85, 12), T, [0, -1.1, 0]], [rod(0.05, 1.2, 0.05, 5), C.dark, [0, -0.4, 0]], [rod(0.95, 0.4, 0.1, 12), C.paper, [0, 0.12, 0]], [ball(0.27), '#eebf98', [0.3, -0.5, 0.2]], [ball(0.27), '#a86f4a', [-0.3, -0.5, 0.2]]],
  horse: [[pill(0.32, 0.75), T, [0, 0.35, 0], [PI / 2, 0, 0]], [rod(0.2, 0.7, 0.15), T, [0, 0.8, 0.6], [0.5, 0, 0]], [box(0.26, 0.28, 0.6), T, [0, 1.12, 0.85]], ...[[-0.18, 0.5], [0.18, 0.5], [-0.18, -0.45], [0.18, -0.45]].map(([x, z]) => [rod(0.07, 0.7), T, [x, -0.2, z], [z > 0 ? -0.5 : 0.5, 0, 0]]), [box(0.5, 0.14, 0.5), C.red, [0, 0.7, 0]], [rod(0.05, 4, 0.05, 6), C.yellow, [0, 1.2, 0.2]]],
  jib: [[box(0.6, 0.6, 15), T, [0, 0.6, 5]], ...row(9, -1.5, 1.5, (z) => [box(0.64, 0.1, 0.9), C.ink, [0, 0.6, z], [0.7, 0, 0]]), [box(1.2, 1.2, 1.6), C.steel, [0, 0.3, -2]], [box(1.1, 1.2, 1.1), C.paper, [0.6, -0.2, 0.7]], [rod(0.03, 6.5, 0.03, 4), C.ink, [0, -2.9, 10.5]], [box(2, 0.8, 1.1), '#8c302b', [0, -6.3, 10.5]], [rod(0.1, 2.4, 0.1), T, [0, 1.8, 0]]],
  sails: [[rod(0.35, 0.9, 0.35), C.wood, [0, 0, 0], [PI / 2, 0, 0]], ...row(4, 0, PI / 2, (a) => [box(0.16, 5.6, 0.16), C.wood, [-Math.sin(a) * 2.8, Math.cos(a) * 2.8, 0.3], [0, 0, a]]), ...row(4, 0, PI / 2, (a) => [box(0.95, 4.2, 0.05), T, [-Math.sin(a) * 3.3 + Math.cos(a) * 0.5, Math.cos(a) * 3.3 + Math.sin(a) * 0.5, 0.3], [0, 0, a]])],
  rider: [[pill(0.5, 1.2), T, [0, 1.5, 0], [PI / 2, 0, 0]], [rod(0.3, 1.1, 0.22), T, [0, 2.2, 0.95], [0.5, 0, 0]], [box(0.36, 0.42, 0.85), T, [0, 2.72, 1.3], [0.3, 0, 0]], [rod(0.12, 1.3), T, [-0.28, 0.65, -0.7]], [rod(0.12, 1.3), T, [0.28, 0.65, -0.7]], [rod(0.12, 1.3), T, [0.28, 0.65, 0.7]], [rod(0.12, 1), T, [-0.28, 1.25, 1.1], [-1.2, 0, 0]], [coat(0.86, 0.36), T, [0, 1.1, -0.1]], [ball(0.32), T, [0, 3.1, -0.1]], [rod(0.45, 0.25, 0.3, 3), T, [0, 3.4, -0.1]], [rod(0.1, 1), T, [0.45, 2.9, 0.3], [0.9, 0, -0.4]], [rod(0.03, 1.4, 0.03, 5), T, [0.75, 3.6, 0.9], [0.5, 0, -0.2]]],
  sofa: [[box(2.1, 0.45, 0.9), T], [box(2.1, 0.7, 0.28), T, [0, 0.42, -0.36]], [box(0.3, 0.42, 0.9), T, [-1, 0.32, 0]], [box(0.3, 0.42, 0.9), T, [1, 0.32, 0]]],
  ball: [[ball(0.24, 14), T], [ball(0.1, 6), C.ink, [0, 0.17, 0]], [ball(0.1, 6), C.ink, [0, -0.1, 0.17]], [ball(0.1, 6), C.ink, [0.17, 0, -0.06]]],
  kite: [[new THREE.OctahedronGeometry(1), T, [0, 0, 0], [0, 0, 0], [0.9, 1.3, 0.06]], [box(0.1, 1.6, 0.04), C.yellow, [0.2, -1.9, 0], [0, 0, 0.2]]],
  gondola: [[box(3, 0.7, 1), T, [0, 0, 0]], [box(2.7, 0.5, 0.7), C.dark, [0, 0.2, 0]], [rod(0.03, 9, 0.03, 4), C.ink, [-1.4, 4.4, -0.4]], [rod(0.03, 9, 0.03, 4), C.ink, [1.4, 4.4, -0.4]]],
  unicycle: [[ring(0.42, 0.06), C.ink, [0, 0.46, 0], [0, PI / 2, 0]], [rod(0.05, 1.05, 0.05), T, [0, 0.98, 0]], [box(0.28, 0.12, 0.44), C.ink, [0, 1.5, 0]]],
  bike: [[ring(0.4, 0.045), C.ink, [0, 0.42, 0.62], [0, PI / 2, 0]], [ring(0.4, 0.045), C.ink, [0, 0.42, -0.62], [0, PI / 2, 0]], [rod(0.045, 0.95, 0.045, 5), T, [0, 0.72, 0.05], [PI / 2 - 0.12, 0, 0]], [rod(0.045, 0.8, 0.045, 5), T, [0, 0.62, -0.28], [-0.25, 0, 0]], [rod(0.045, 0.8, 0.045, 5), T, [0, 0.75, 0.54], [-0.2, 0, 0]], [box(0.62, 0.06, 0.07), C.ink, [0, 1.16, 0.45]], [box(0.2, 0.1, 0.36), C.wood, [0, 1.04, -0.4]]],
  sled: [[box(0.7, 0.1, 1.3), T, [0, 0.24, 0]], [box(0.08, 0.2, 1.5), C.wood, [-0.28, 0.1, 0.05]], [box(0.08, 0.2, 1.5), C.wood, [0.28, 0.1, 0.05]]],
  dog: [[pill(0.17, 0.4), T, [0, 0.48, 0], [PI / 2, 0, 0]], [ball(0.19), T, [0, 0.72, 0.42]], [box(0.16, 0.13, 0.24), T, [0, 0.68, 0.6]], [box(0.07, 0.2, 0.12), [T, 0.5], [-0.17, 0.72, 0.4]], [box(0.07, 0.2, 0.12), [T, 0.5], [0.17, 0.72, 0.4]], ...[[-0.1, 0.25], [0.1, 0.25], [-0.1, -0.25], [0.1, -0.25]].map(([x, z]) => [rod(0.05, 0.4), T, [x, 0.2, z]]), [rod(0.05, 0.35, 0.02), T, [0, 0.72, -0.42], [-0.6, 0, 0]]],
  duck: [[ball(0.22), T, [0, 0.2, 0], [0, 0, 0], [0.85, 0.8, 1.3]], [ball(0.13), C.green, [0, 0.46, 0.2]], [box(0.12, 0.05, 0.16), C.orange, [0, 0.44, 0.36]]],
  gull: [[pill(0.13, 0.4), T, [0, 0, 0], [PI / 2, 0, 0]], [box(0.95, 0.05, 0.28), T, [-0.5, 0.1, 0], [0, 0, -0.25]], [box(0.95, 0.05, 0.28), T, [0.5, 0.1, 0], [0, 0, 0.25]], [rod(0.05, 0.2, 0), C.orange, [0, 0, 0.42], [PI / 2, 0, 0]]],
  boat: [[box(1.5, 0.7, 4), T, [0, 0.25, 0]], [rod(0.75, 1.4, 0, 4), T, [0, 0.25, 2.6], [PI / 2, PI / 4, 0], [1, 1, 0.48]], [rod(0.06, 5, 0.05, 6), C.wood, [0, 3, 0.4]], [box(0.05, 3.4, 2), C.paper, [0, 3.2, -0.75]], [box(0.07, 0.5, 2.05), C.yellow, [0, 2.2, -0.75]]],
  churn: [[rod(0.42, 1.1, 0.42, 14), T, [0, 0.55, 0.2], [PI / 2, 0, 0]], [rod(0.42, 0.35, 0.3, 14), T, [0, 0.55, 0.9], [PI / 2, 0, 0]], [box(1, 0.4, 0.5), C.wood, [0, 0.1, 0.1]]],
  lid: [[rod(0.3, 0.12, 0.3, 14), T]],
  puff: [[ball(0.42, 10), T, [0, 0, 0]], [ball(0.32, 10), T, [0.35, 0.1, 0]], [ball(0.3, 10), T, [-0.32, 0.08, 0.1]]],
};
