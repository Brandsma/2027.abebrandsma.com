// The arena floor, shared by the fight on the server and the 3D arena on the main screen: an octagon
// of tiles hanging in a giant deep fryer. It has a middle that never moves and three rings of eight
// slabs. The outer ring carries the traps, and during the fight the slabs drop into the oil one by one.
// Distances are measured to the flat sides of the octagon.

export const RINGS = [15, 11, 7.6, 4.4]; // outer edge of each ring; the last one is the middle
export const EDGE = RINGS[0];
export const OIL_Y = -1.6;
export const KERB = 0.32;
export const WARN = 2.6; // seconds a slab shakes before it goes
export const MAX_S = 84;
const TAU = Math.PI * 2;

export const sectorAngle = (k) => (k * TAU) / 8;
export const octDist = (x, z) => {
  let d = 0;
  for (let k = 0; k < 8; k++) d = Math.max(d, x * Math.cos(sectorAngle(k)) + z * Math.sin(sectorAngle(k)));
  return d;
};
export const sectorOf = (x, z) => ((Math.round((Math.atan2(z, x) / TAU) * 8) % 8) + 8) % 8;
export const ringOf = (d) => (d > RINGS[0] ? -1 : d > RINGS[1] ? 0 : d > RINGS[2] ? 1 : d > RINGS[3] ? 2 : 3);

/** One trap in the middle of every outer slab, each with its own rhythm. */
export const TRAPS = ['saw', 'mortar', 'saw', 'mallet', 'saw', 'mortar', 'saw', 'mallet'].map((kind, k) => ({
  kind, k, x: Math.cos(sectorAngle(k)) * 13, z: Math.sin(sectorAngle(k)) * 13,
}));
export const SAW_RUN = 3.2; // half the length of the slot

/** Where a floor saw is at time t (seconds): `up` 0..1 and `at` −1..1 along its slot. */
export function sawAt(k, t) {
  const p = (((t + k * 1.7) % 6) + 6) % 6;
  const up = Math.max(0, Math.min(1, p / 0.3, (3.6 - p) / 0.3));
  return { up, at: Math.sin((p / 3.6) * TAU) };
}

/** When every slab goes: [{ ring, k, at }], two rings' worth of slabs in a random but fair order. */
export function dropPlan(rand) {
  const plan = [];
  [[0, 20, 1.5], [1, 38, 1.5], [2, 55, 1.6]].forEach(([ring, from, gap]) => {
    const first = Math.floor(rand() * 8);
    const dir = rand() < 0.5 ? 1 : -1;
    // Opposite slabs in turn, so nobody's side of the floor goes first.
    [0, 4, 2, 6, 1, 5, 3, 7].forEach((o, i) => plan.push({ ring, k: (((first + dir * o) % 8) + 8) % 8, at: from + i * gap }));
  });
  return plan;
}

// ---------- playback ----------

export const INTRO_MS = 4200;
const SLOW_FROM = 900; // the last bit of the fight plays in slow motion
const SLOW = 0.3;
/** Fight time (ms) for a real time since the start. */
export function fightTime(real, duration) {
  const start = Math.max(0, duration - SLOW_FROM);
  return real <= start ? real : Math.min(duration + 6000, start + (real - start < SLOW_FROM / SLOW ? (real - start) * SLOW : SLOW_FROM + (real - start - SLOW_FROM / SLOW)));
}
export const playLength = (duration) => duration + Math.min(duration, SLOW_FROM) * (1 / SLOW - 1);
