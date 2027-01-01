// The city's fixed point of view. TV and phones look from the same direction and only differ in how far
// they zoom, so a phone's view is simply a rectangle on the TV, and whether something stands in front of
// a person can be worked out in advance. Pure maths: no three.js here.
//
// World: x runs to the lower right of the screen, z to the lower left, y up. One unit is about a metre.

const TILT = (48 * Math.PI) / 180;
export const SIN = Math.sin(TILT);
export const COS = Math.cos(TILT);
const R2 = Math.SQRT1_2;

/** Direction from anything in the city towards the viewer. */
export const TO_EYE = [COS * R2, SIN, COS * R2];
/** Half the width and height of the city as seen on screen, in metres. */
export const HALF_W = 80;
export const HALF_H = 40;

export const project = (x, y, z) => [(x - z) * R2, y * COS - (x + z) * R2 * SIN];

/** Small repeatable random numbers, so every screen builds the same city. */
export function rng(seed) {
  let s = seed >>> 0;
  const next = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return { next, in: (a, b) => a + next() * (b - a), pick: (l) => l[Math.floor(next() * l.length)], chance: (p) => next() < p };
}

/** A closed (or back-and-forth) walk along points; returns where you are after `d` metres. */
export function route(points, { closed = true } = {}) {
  const pts = closed ? [...points, points[0]] : [...points, ...points.slice(0, -1).reverse()];
  const at = [0];
  for (let i = 1; i < pts.length; i++) at.push(at[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const length = at[at.length - 1];
  const point = (d) => {
    d = ((d % length) + length) % length;
    let i = 1;
    while (at[i] < d) i++;
    const k = (d - at[i - 1]) / (at[i] - at[i - 1] || 1);
    return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * k, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * k];
  };
  const locate = (d, soft = 0.5) => {
    const a = point(d - soft);
    const b = point(d + soft);
    const [x, z] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; // cuts corners a little, so nobody turns on the spot
    return { x, z, ry: Math.atan2(b[0] - a[0], b[1] - a[1]) };
  };
  return { length, locate };
}

/** Is the straight line from a point to the viewer free of these boxes ([x0,y0,z0,x1,y1,z1])? */
export function clearView(x, y, z, boxes) {
  const o = [x, y, z];
  for (const b of boxes) {
    let near = 0.05;
    let far = 200;
    for (let i = 0; i < 3 && near <= far; i++) {
      const t0 = (b[i] - o[i]) / TO_EYE[i];
      const t1 = (b[i + 3] - o[i]) / TO_EYE[i];
      near = Math.max(near, Math.min(t0, t1));
      far = Math.min(far, Math.max(t0, t1));
    }
    if (near <= far) return false;
  }
  return true;
}
