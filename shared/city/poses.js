// How people move. Every pose is a pure function of time, so the TV and all phones show the same thing
// without anything being sent. Angles are in radians: `ll`/`lr` swing a leg, `al`/`ar` an arm (negative
// is forward and up), `ol`/`or` lift an arm sideways, `px`/`rz` tip the whole body.

const { sin, cos, abs, max, PI } = Math;

const step = (p, d, stride, swing) => {
  const s = sin(d * stride);
  p.ll = s * swing;
  p.lr = -s * swing;
  p.al = -s * swing * 0.8;
  p.ar = s * swing * 0.8;
  p.y += abs(cos(d * stride)) * swing * 0.09;
};

export const ACTS = {
  stand(p, t) { p.rz = sin(t * 0.9) * 0.025; p.head = sin(t * 0.37) * 0.6; },
  walk(p, t, a) { step(p, p.d, 2.3, 0.6); if (a.hold) p.ar = -0.9; },
  run(p) { step(p, p.d, 1.55, 1.0); p.px = 0.2; p.al -= 0.5; p.ar -= 0.5; },
  waddle(p) { step(p, p.d, 2.6, 0.5); p.rz = sin(p.d * 2.6) * 0.14; },
  skate(p) { const s = sin(p.d * 0.75); p.px = 0.3; p.rz = s * 0.16; p.ll = max(0, s) * 0.7; p.lr = max(0, -s) * 0.7; p.al = p.ar = 0.75; p.ol = p.or = 0.2; },
  wobble(p, t) { step(p, p.d, 1.2, 0.35); p.ol = 1.3 + sin(t * 5) * 0.3; p.or = 1.3 - sin(t * 5.4) * 0.3; p.rz = sin(t * 3.1) * 0.16; },
  talk(p, t) { p.ar = -0.9 + sin(t * 3.3) * 0.35 * max(0, sin(t * 0.8)); p.head = sin(t * 0.6) * 0.25; p.rz = sin(t * 1.1) * 0.03; },
  listen(p, t) { p.px = max(0, sin(t * 2.1)) * 0.05; p.al = p.ar = -0.35; },
  phone(p, t) { p.ar = -1.5; p.or = -0.25; p.al = -0.3; p.nod = 0.35; p.rz = sin(t * 0.7) * 0.03; },
  photo(p, t) { p.al = p.ar = -1.75; p.ol = p.or = -0.3; p.px = 0.06 + sin(t * 0.8) * 0.05; },
  wave(p, t) { p.or = 2.55 + sin(t * 7) * 0.3; p.rz = sin(t * 3.5) * 0.04; },
  cheer(p, t) { const j = max(0, sin(t * 5.5)); p.y += j * 0.35; p.ol = p.or = 2.6 + j * 0.3; },
  dance(p, t, a) {
    const b = t * (a.beat || 4.4);
    p.y += abs(sin(b)) * 0.13;
    p.rz = sin(b) * 0.16;
    p.ry += sin(b / 4) * 0.7;
    p.ol = 1.5 + sin(b) * 0.9;
    p.or = 1.5 - sin(b) * 0.9;
    p.ll = max(0, sin(b)) * -0.5;
    p.lr = max(0, -sin(b)) * -0.5;
  },
  conga(p) { step(p, p.d, 2.6, 0.55); p.al = p.ar = -1.45; p.rz = sin(p.d * 1.3) * 0.16; },
  sit(p, t) { p.sit = 1; p.ll = p.lr = -1.5; p.al = p.ar = -0.45; p.head = sin(t * 0.4) * 0.6; },
  read(p, t) { p.sit = 1; p.ll = p.lr = -1.5; p.al = p.ar = -1.25; p.nod = 0.25 + sin(t * 0.5) * 0.05; },
  doze(p, t) { p.sit = 1; p.ll = p.lr = -1.35; p.px = -0.12; p.nod = 0.45 + sin(t * 1.3) * 0.08; p.rz = 0.1; },
  fish(p, t) { p.sit = 1; p.ll = p.lr = -1.5; p.ar = -1.2 + max(0, sin(t * 0.9) - 0.9) * -4; p.al = -0.9; },
  ride(p, t) { p.sit = 1; p.ll = p.lr = -1.0; p.al = p.ar = -1.1; p.rz = sin(t * 2) * 0.05; },
  sled(p) { p.sit = 1; p.ll = p.lr = -1.5; p.ol = p.or = 2.5; p.px = -0.25; },
  pedal(p) { const s = sin(p.d * 1.6); p.sit = 1; p.ll = -0.95 + s * 0.5; p.lr = -0.95 - s * 0.5; p.al = p.ar = -1.15; p.px = 0.12; },
  yoga(p, t) {
    // Tree, warrior, stretch: the class moves together, except the one with `late`.
    const k = Math.floor((t % 24) / 8);
    if (k === 0) { p.ol = p.or = 2.95; p.lr = -0.75; p.rz = sin(t * 2) * 0.03; }
    else if (k === 1) { p.ol = p.or = 1.57; p.ll = -0.65; p.lr = 0.65; p.y -= 0.2; }
    else { p.px = 1.15; p.al = p.ar = -1.2; p.ll = p.lr = -1.1; }
  },
  angel(p, t) { p.lie = 1; const s = 0.5 + 0.5 * sin(t * 2.4); p.ol = p.or = 0.5 + s * 1.6; p.sl = p.sr = 0.05 + s * 0.35; },
  lie(p, t) { p.lie = 1; p.ol = p.or = 2.7; p.ll = -0.05; p.y += sin(t * 1.2) * 0.015; },
  swim(p, t) { p.y -= 1.15 + sin(t * 2) * 0.1; p.ol = p.or = 1.9 + sin(t * 4.2) * 0.8; },
  soak(p, t) { p.y -= 0.95; p.ol = p.or = 1.35; p.head = sin(t * 0.5) * 0.7; },
  throw(p, t, a) { const k = ((t + (a.wait || 0)) % 3) / 3; p.ar = k < 0.12 ? -3 + (k / 0.12) * 2.4 : k > 0.75 ? -((k - 0.75) / 0.25) * 3 : -0.6; p.px = k < 0.2 ? 0.25 : 0; p.al = -0.4; },
  shovel(p, t) { const s = sin(t * 2.6); p.px = 0.3 + s * 0.18; p.al = -0.9 - s * 0.3; p.ar = -0.6 - s * 0.3; },
  push(p) { step(p, p.d, 2.1, 0.5); p.px = 0.2; p.al = p.ar = -1.35; },
  carry(p) { step(p, p.d, 2.3, 0.4); p.al = p.ar = -1.3; },
  hold(p, t) { p.al = p.ar = -1.2; p.rz = sin(t) * 0.02; },
  protest(p, t) { p.ar = -2.7 + sin(t * 5) * 0.22; p.y += abs(sin(t * 2.5)) * 0.06; p.al = -0.5; },
  trumpet(p, t) { p.al = p.ar = -1.5; p.ol = p.or = -0.2; p.px = -0.1 + sin(t * 4.4) * 0.05; p.ll = sin(t * 4.4) * 0.12; },
  drum(p, t) { p.al = -0.9 + sin(t * 8.8) * 0.4; p.ar = -0.9 - sin(t * 8.8) * 0.4; p.y += abs(sin(t * 4.4)) * 0.05; },
  conduct(p, t) { p.ar = -1.7 + sin(t * 4.4) * 0.5; p.al = -1.5 + sin(t * 2.2) * 0.4; p.or = p.ol = 0.3; },
  sing(p, t) { p.al = p.ar = -1.15; p.rz = sin(t * 1.8) * 0.07; p.nod = -0.12; },
  kneel(p, t) { p.y -= 0.42; p.ll = -1.35; p.lr = 1.1; p.ar = -1.45; p.nod = -0.25 + sin(t) * 0.03; },
  shock(p, t) { p.al = p.ar = -2.3; p.ol = p.or = -0.35; p.rz = sin(t * 9) * 0.02; },
  bounce(p, t, a) { const k = abs(sin(t * 2.6 + (a.wait || 0))); p.y += k * 1.7; p.ol = p.or = 1.2 + k * 1.4; p.ll = -k * 0.6; p.lr = k * 0.4; },
  hug(p, t) { p.al = p.ar = -1.45; p.ol = p.or = -0.15; p.rz = sin(t * 1.1) * 0.05; },
  play(p, t, a) { if (p.v > 0.6) return ACTS.run(p, t, a); p.px = 0.1; p.ol = p.or = 0.4; p.y += abs(sin(t * 5)) * 0.05; },
  keeper(p, t) { p.px = 0.2; p.ol = p.or = 1.3 + sin(t * 3) * 0.2; p.y += abs(sin(t * 4)) * 0.06; },
  drink(p, t) { const k = max(0, sin(t * 0.9)); p.ar = -1.1 - k * 1.1; p.nod = -k * 0.35; p.rz = sin(t * 0.8) * 0.04; },
};

const blank = () => ({ x: 0, y: 0, z: 0, ry: 0, d: 0, v: 0, px: 0, rz: 0, ll: 0, lr: 0, sl: 0, sr: 0, al: 0, ar: 0, ol: 0.12, or: 0.12, head: 0, nod: 0, sit: 0, lie: 0 });

/** Where person `a` is at `t` seconds and what their limbs are doing. */
export function poseOf(a, t, p = blank()) {
  Object.assign(p, blank());
  if (a.move) Object.assign(p, a.move(t));
  else { p.x = a.x; p.z = a.z; p.ry = a.ry || 0; }
  if (a.y) p.y += a.y;
  // Everyone has their own rhythm, unless they move together (`sync`).
  (ACTS[a.act] || ACTS.stand)(p, a.sync === undefined ? t + a.phase : t + a.sync, a);
  if (a.steady) p.y = a.y || 0;
  return p;
}
