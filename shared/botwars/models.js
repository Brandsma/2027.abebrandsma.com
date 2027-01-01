import { C, decal, dispose, Kit, slab, teeth, THREE, toon } from './look.js';
import { BODIES, DRIVES } from './parts.js';
import { drawLogo, loadLogos, logoImage } from '../ui.js';

// The bots, built from things you would find in the shed or the kitchen. Everything faces +z and stands
// on y = 0, in the same units as the fight on the server. Parts hang in a group per mount, so they can
// be animated, highlighted and knocked off.

const { PI } = Math;
const X90 = [PI / 2, 0, 0];
const Z90 = [0, 0, PI / 2];

// ---------- bodies (y = 0 is the underside) ----------

const bodies = {
  doorstop(k, paint) {
    const [w, h, l] = BODIES.doorstop.size;
    // side profile, drawn in (z, y) and turned so that it is w wide
    k.plate([[-l, 0], [l, 0], [l, 0.06], [-l * 0.1, h], [-l, h]], w * 2, paint, { rot: [0, -PI / 2, 0], bevel: 0.05 });
    // steel scoop on the slope
    const slope = Math.atan2(h - 0.06, l * 1.1);
    k.box(w * 1.84, 0.05, 1.18, C.steel, { at: [0, h * 0.5 + 0.05, l * 0.47], rot: [slope, 0, 0], r: 0.02 });
    for (const x of [-0.6, 0, 0.6]) k.rod(0.05, 0.04, C.iron, { at: [x, h * 0.88 + 0.04, l * 0.03], rot: [slope, 0, 0], seg: 6 });
    k.box(w * 2.03, 0.12, 0.28, C.paper, { at: [0, h * 0.5, -l * 0.62], r: 0.02 });
  },
  toolbox(k, paint) {
    const [w, h, l] = BODIES.toolbox.size;
    k.box(w * 2, h * 0.62, l * 2, paint, { at: [0, h * 0.31, 0], r: 0.07 });
    k.plate([[-w, 0], [w, 0], [w * 0.62, h * 0.36], [-w * 0.62, h * 0.36]], l * 1.96, paint, { at: [0, h * 0.63, 0], bevel: 0.04 });
    k.box(w * 2.04, 0.07, l * 2.03, C.ink, { at: [0, h * 0.62, 0], r: 0.02 });
    for (const s of [-1, 1]) for (const z of [-0.5, 0.5]) k.box(0.08, 0.26, 0.2, C.steel, { at: [s * w * 1.01, h * 0.6, z * l], r: 0.02 });
    for (const s of [-1, 1]) k.box(w * 0.5, 0.1, 0.05, C.paper, { at: [0, h * 0.2, s * l], r: 0.01 });
  },
  pan(k, paint) {
    const [r, h] = BODIES.pan.size;
    k.rod(r * 0.84, h * 0.96, paint, { r2: r, at: [0, h * 0.5, 0], seg: 32 });
    k.add(new THREE.TorusGeometry(r * 0.97, 0.05, 6, 32), C.dark, { at: [0, h * 0.98, 0], rot: X90 });
    k.rod(r * 0.88, 0.03, C.dark, { at: [0, h * 0.97, 0], seg: 32 });
    // a fried egg, sunny side up
    k.rod(0.44, 0.04, C.paper, { at: [-0.32, h + 0.01, -0.28], scale: [1, 1, 0.82], seg: 11 });
    k.ball(0.17, C.yellow, { at: [-0.32, h + 0.01, -0.28], scale: [1, 0.6, 1], seg: 12 });
    k.box(0.22, 0.09, 0.62, C.ink, { at: [0.55, h * 0.72, -r - 0.02], rot: [0.12, -0.5, 0], r: 0.03 });
  },
  fridge(k, paint) {
    const [w, h, l] = BODIES.fridge.size;
    k.box(w * 2, h, l * 1.72, paint, { at: [0, h / 2, -l * 0.14], r: 0.09 });
    k.box(w * 1.94, h * 0.3, 0.18, paint, { at: [0, h * 0.83, l * 0.86], r: 0.06 });
    k.box(w * 1.94, h * 0.62, 0.18, paint, { at: [0, h * 0.345, l * 0.86], r: 0.06 });
    k.box(0.08, 0.26, 0.1, C.steel, { at: [w * 0.72, h * 0.8, l], r: 0.03 });
    k.box(0.08, 0.5, 0.1, C.steel, { at: [w * 0.72, h * 0.42, l], r: 0.03 });
    // the back: a condenser grille
    for (let i = 0; i < 6; i++) k.box(w * 1.6, 0.04, 0.05, C.iron, { at: [0, 0.3 + i * 0.2, -l * 1.02], r: 0.01 });
    // things stuck on the door
    k.box(0.3, 0.36, 0.02, C.paper, { at: [-w * 0.3, h * 0.42, l * 1.0], rot: [0, 0, 0.1], r: 0.01 });
    k.rod(0.06, 0.05, C.red, { at: [-w * 0.32, h * 0.53, l * 1.02], rot: X90, seg: 10 });
  },
};

/** Where the googly eyes go: [x spacing, y, z, tilt]. */
const EYES = { doorstop: [0.36, 0.68, -0.32, -0.25], toolbox: [0.3, 0.62, 0.93, -0.35], pan: [0.3, 0.5, 0.52, -0.5], fridge: [0.3, 1.28, 0.76, 0] };

// ---------- drives ----------

/** Returns { node, move(distance) }: node stands on the floor, move turns the wheels. */
const drives = {
  kart(size) {
    const [w, , l] = size;
    const node = new THREE.Group();
    const wheels = [];
    const ax = new Kit();
    for (const z of [-0.62, 0.62]) ax.rod(0.06, w * 2 + 0.1, C.iron, { at: [0, 0.29, z * l], rot: Z90, seg: 8 });
    node.add(ax.mesh());
    for (const s of [-1, 1]) for (const z of [-0.62, 0.62]) {
      const k = new Kit().rod(0.3, 0.26, C.rubber, { rot: Z90, seg: 20 }).rod(0.17, 0.29, C.yellow, { rot: Z90, seg: 10 }).box(0.3, 0.07, 0.26, C.ink, { r: 0.01 });
      const wheel = k.mesh();
      wheel.position.set(s * (w + 0.1), 0.3, z * l);
      node.add(wheel);
      wheels.push(wheel);
    }
    return { node, move: (d) => wheels.forEach((x) => (x.rotation.x += d / 0.3)) };
  },
  tracks(size) {
    const [w, , l] = size;
    const node = new THREE.Group();
    const wheels = [];
    const at = [];
    const len = l * 1.55;
    const run = len + 0.27 * PI; // half the belt
    for (const s of [-1, 1]) {
      const belt = [];
      for (let i = 0; i <= 10; i++) belt.push([len / 2 + Math.sin((i / 10) * PI) * 0.27, 0.27 - Math.cos((i / 10) * PI) * 0.27]);
      for (let i = 0; i <= 10; i++) belt.push([-len / 2 - Math.sin((i / 10) * PI) * 0.27, 0.27 + Math.cos((i / 10) * PI) * 0.27]);
      const k = new Kit().plate(belt, 0.36, C.rubber, { at: [s * (w + 0.12), 0, 0], rot: [0, -PI / 2, 0], bevel: 0.03 });
      node.add(k.mesh());
      for (const z of [-1, -0.33, 0.33, 1]) {
        const wheel = new Kit().rod(0.19, 0.42, C.steel, { rot: Z90, seg: 12 }).box(0.44, 0.06, 0.24, C.ink, { r: 0.01 }).mesh();
        wheel.position.set(s * (w + 0.12), 0.27, z * (len / 2));
        node.add(wheel);
        wheels.push(wheel);
      }
      for (let i = 0; i < 14; i++) at.push([s, (i / 14) * run * 2]);
    }
    const cleats = new THREE.InstancedMesh(slab(0.38, 0.06, 0.09, 0.01), toon({ color: C.dark }), at.length);
    cleats.userData.own = true;
    cleats.frustumCulled = false;
    node.add(cleats);
    const c = new THREE.Object3D();
    const place = (dist) => {
      at.forEach(([s, from], i) => {
        let u = (((from + dist) % (run * 2)) + run * 2) % (run * 2);
        const top = u < run;
        if (!top) u -= run;
        const dir = top ? 1 : -1;
        const round = u - len;
        const a = Math.max(0, round) / 0.27;
        const y = 0.27 + dir * Math.cos(a) * 0.28;
        const z = dir * ((round > 0 ? len / 2 : u - len / 2) + Math.sin(a) * 0.28);
        c.position.set(s * (w + 0.12), y, z);
        c.rotation.x = dir * a;
        c.updateMatrix();
        cleats.setMatrixAt(i, c.matrix);
      });
      cleats.instanceMatrix.needsUpdate = true;
    };
    let total = 0;
    place(0);
    return { node, move: (d) => { total += d; wheels.forEach((x) => (x.rotation.x += d / 0.27)); place(total); } };
  },
  legs(size) {
    const [w, , l] = size;
    const node = new THREE.Group();
    const legs = [];
    for (const s of [-1, 1]) for (const [i, z] of [-0.72, 0, 0.72].entries()) {
      const leg = new Kit()
        .box(0.16, 0.16, 0.4, C.woodDark, { at: [s * 0.1, 0, 0], r: 0.03 })
        .rod(0.055, 0.62, C.wood, { r2: 0.1, at: [s * 0.27, -0.26, 0], rot: [0, 0, s * 0.42], seg: 10 })
        .ball(0.1, C.rubber, { at: [s * 0.41, -0.5, 0], scale: [1, 0.6, 1], seg: 10 }).mesh();
      leg.position.set(s * w * 0.92, 0.55, z * l);
      leg.userData.phase = ((i + (s > 0 ? 1 : 0)) % 2) * PI;
      node.add(leg);
      legs.push(leg);
    }
    let walk = 0;
    return { node, move: (d) => {
      walk += d * 4.4;
      const k = Math.min(1, Math.abs(d) * 30);
      for (const leg of legs) {
        const a = walk + leg.userData.phase;
        leg.rotation.x += (Math.sin(a) * 0.5 * k - leg.rotation.x) * 0.5;
        leg.position.y = 0.55 + Math.max(0, Math.cos(a)) * 0.13 * k;
      }
    } };
  },
  hover(size) {
    const [w, , l] = size;
    const node = new THREE.Group();
    const skirt = new Kit();
    for (const [i, y] of [0.08, 0.2].entries()) skirt.add(new THREE.TorusGeometry(1, 0.13 - i * 0.02, 8, 28), i ? C.dark : C.rubber, { at: [0, y + 0.03, 0], rot: X90, scale: [w * 1.02, l * 1.02, 1] });
    skirt.rod(1, 0.1, C.dark, { at: [0, 0.16, 0], scale: [w, 1, l], seg: 24 });
    const s = skirt.mesh();
    node.add(s);
    // two blowers with nozzles
    const b = new Kit();
    for (const x of [-1, 1]) b.rod(0.15, 0.36, C.yellow, { at: [x * w * 1.02, 0.36, -l * 0.35], rot: X90, seg: 14 }).rod(0.08, 0.5, C.dark, { r2: 0.12, at: [x * w * 1.05, 0.28, -l * 0.85], rot: [PI / 2 - 0.3, 0, 0], seg: 12 });
    node.add(b.mesh());
    let n = 0;
    return { node, move: () => { n += 0.9; s.scale.set(1 + Math.sin(n) * 0.012, 1 + Math.sin(n * 1.3) * 0.06, 1 + Math.cos(n) * 0.012); } };
  },
};

// ---------- parts: drawn at the origin, sticking out towards +z ----------

/** Each returns { node, …moving pieces }; sizes match the reach of the weapon in the fight. */
const parts = {
  saw() {
    const node = new THREE.Group();
    node.add(new Kit().box(0.12, 0.2, 0.62, C.yellow, { at: [-0.17, 0, 0.2], r: 0.03 }).box(0.12, 0.2, 0.62, C.yellow, { at: [0.17, 0, 0.2], r: 0.03 }).rod(0.07, 0.5, C.iron, { at: [0, 0, 0.42], rot: Z90, seg: 8 }).mesh());
    const spin = new THREE.Group();
    spin.add(new Kit().plate(teeth(14, 0.46, 0.1), 0.08, C.steel, { rot: [0, PI / 2, 0], bevel: 0.02 }).rod(0.15, 0.12, C.red, { rot: Z90, seg: 14 }).box(0.13, 0.05, 0.6, C.iron, { r: 0.01 }).mesh());
    spin.position.set(0, 0.06, 0.42);
    node.add(spin);
    return { node, spin };
  },
  spatula() {
    const node = new THREE.Group();
    const arm = new THREE.Group();
    const k = new Kit();
    k.rod(0.06, 0.4, C.ink, { at: [0, 0, 0.12], rot: X90, seg: 10 });
    for (const x of [-0.42, -0.14, 0.14, 0.42]) k.box(0.17, 0.05, 0.66, C.steel, { at: [x, -0.04, 0.6], r: 0.015 });
    for (const z of [0.3, 0.9]) k.box(1.02, 0.05, 0.12, C.steel, { at: [0, -0.04, z], r: 0.015 });
    arm.add(k.mesh());
    node.add(arm, new Kit().box(0.5, 0.2, 0.14, C.red, { at: [0, 0, 0.02], r: 0.04 }).mesh());
    return { node, flip: arm };
  },
  burner() {
    const node = new THREE.Group();
    node.add(new Kit().rod(0.17, 0.42, C.blue, { at: [0, 0.1, 0.02], seg: 14 }).ball(0.17, C.blue, { at: [0, 0.31, 0.02], seg: 14 }).rod(0.05, 0.12, C.yellow, { at: [0, 0.5, 0.02], seg: 8 })
      .rod(0.045, 0.45, C.iron, { at: [0, 0.02, 0.3], rot: X90, seg: 8 }).rod(0.09, 0.2, C.dark, { r2: 0.14, at: [0, 0.02, 0.52], rot: X90, seg: 12 }).mesh());
    const flame = new Kit().add(new THREE.ConeGeometry(0.36, 1.9, 9), C.red, { at: [0, 0, 1.55], rot: [-PI / 2, 0, 0] }).mesh({ shadow: false });
    flame.add(new Kit().add(new THREE.ConeGeometry(0.26, 1.35, 9), C.yellow, { at: [0, 0.16, 1.34], rot: [-PI / 2, 0, 0] }).mesh({ line: false, shadow: false }));
    flame.position.y = 0.02;
    flame.visible = false;
    node.add(flame);
    return { node, flame };
  },
  fork() {
    const k = new Kit().box(0.86, 0.12, 0.12, C.dark, { at: [0, 0, 0.1], r: 0.03 }).rod(0.07, 0.24, C.wood, { at: [0, 0, 0], rot: X90, seg: 10 });
    for (const x of [-0.36, -0.12, 0.12, 0.36]) k.rod(0.045, 0.36, C.steel, { at: [x, 0, 0.3], rot: X90, seg: 6 }).rod(0.045, 0.2, C.steel, { r2: 0.004, at: [x, 0, 0.57], rot: X90, seg: 6 });
    return { node: k.mesh() };
  },
  shovel() {
    const curve = [[0, -0.3], [0.16, -0.26], [0.24, -0.08], [0.24, 0.12], [0.14, 0.32], [0.07, 0.31], [0.16, 0.1], [0.16, -0.06], [0.1, -0.18], [0, -0.22]];
    const k = new Kit().plate(curve, 1.44, C.red, { at: [0, 0.06, 0.12], rot: [0, -PI / 2, 0], bevel: 0.015 }).box(1.46, 0.07, 0.05, C.steel, { at: [0, -0.22, 0.16], r: 0.01 }).rod(0.06, 0.3, C.wood, { at: [0, 0.02, 0.08], rot: X90, seg: 8 });
    return { node: k.mesh() };
  },
  plunger() {
    const node = new THREE.Group();
    node.add(new Kit().rod(0.13, 0.36, C.iron, { at: [0, 0, 0.08], rot: X90, seg: 14 }).box(0.34, 0.26, 0.2, C.yellow, { at: [0, 0, 0], r: 0.04 }).mesh());
    const cup = plungerHead();
    cup.position.z = 0.2;
    node.add(cup);
    return { node, cup };
  },
  // top parts stand on y = 0
  mower() {
    const node = new THREE.Group();
    node.add(new Kit().rod(0.32, 0.22, C.green, { r2: 0.26, at: [0, 0.1, 0], seg: 16 }).rod(0.13, 0.14, C.ink, { at: [0, 0.27, 0], seg: 12 }).mesh());
    const spin = new THREE.Group();
    spin.add(new Kit().plate([[-1.8, -0.02], [-1.7, -0.13], [-0.3, -0.13], [0.3, -0.13], [1.55, -0.13], [1.8, 0.02], [1.7, 0.13], [0.3, 0.13], [-0.3, 0.13], [-1.55, 0.13]], 0.07, C.steel, { rot: X90, bevel: 0.02 })
      .box(0.34, 0.08, 0.28, C.red, { at: [1.42, 0, 0], r: 0.01 }).box(0.34, 0.08, 0.28, C.red, { at: [-1.42, 0, 0], r: 0.01 }).rod(0.1, 0.16, C.yellow, { seg: 6 }).mesh());
    spin.position.y = 0.38;
    node.add(spin);
    return { node, mow: spin };
  },
  hammer() {
    const node = new THREE.Group();
    node.add(new Kit().box(0.14, 0.4, 0.34, C.iron, { at: [-0.18, 0.18, -0.2], r: 0.03 }).box(0.14, 0.4, 0.34, C.iron, { at: [0.18, 0.18, -0.2], r: 0.03 }).rod(0.06, 0.56, C.ink, { at: [0, 0.3, -0.2], rot: Z90, seg: 8 }).mesh());
    const arm = new THREE.Group(); // pivots at the back, lies up and back at rest
    arm.add(new Kit().rod(0.065, 1.7, C.wood, { at: [0, 0, 0.85], rot: X90, seg: 10 }).box(0.36, 0.72, 0.36, C.dark, { at: [0, 0, 1.62], r: 0.07 }).box(0.38, 0.1, 0.38, C.red, { at: [0, 0.18, 1.62], r: 0.03 }).mesh());
    arm.position.set(0, 0.3, -0.2);
    arm.rotation.x = -1.9;
    node.add(arm);
    return { node, hammer: arm };
  },
  rockets() {
    const node = new THREE.Group();
    const k = new Kit().box(0.86, 0.14, 0.6, C.woodDark, { at: [0, 0.08, 0], r: 0.03 });
    const inks = [C.red, C.yellow, C.blue];
    for (const [i, x] of [-0.28, 0, 0.28].entries()) for (const z of [-0.14, 0.14]) {
      const o = { rot: [0.45, 0, 0] };
      const [y0, z0] = [0.42, z + 0.05];
      k.rod(0.1, 0.44, inks[(i + (z > 0 ? 1 : 0)) % 3], { at: [x, y0, z0], ...o, seg: 10 }).rod(0.105, 0.08, C.paper, { at: [x, y0 - 0.05, z0 - 0.02], ...o, seg: 10 }).rod(0.13, 0.2, C.paper, { r2: 0.005, at: [x, y0 + 0.28, z0 + 0.135], ...o, seg: 10 });
    }
    node.add(k.mesh());
    return { node };
  },
  magnet() {
    const arc = [];
    for (let i = 0; i <= 12; i++) arc.push([Math.cos((i / 12) * PI) * 0.36, Math.sin((i / 12) * PI) * 0.36 + 0.34]);
    arc.push([-0.36, 0.14], [-0.17, 0.14]);
    for (let i = 12; i >= 0; i--) arc.push([Math.cos((i / 12) * PI) * 0.17, Math.sin((i / 12) * PI) * 0.17 + 0.34]);
    arc.push([0.17, 0.14], [0.36, 0.14]);
    const k = new Kit().plate(arc, 0.22, C.red, { bevel: 0.025 });
    for (const x of [-0.265, 0.265]) k.box(0.2, 0.18, 0.23, C.steel, { at: [x, 0.08, 0], r: 0.02 });
    return { node: k.mesh() };
  },
  // back parts, sticking out towards +z like the side parts
  extinguisher() {
    const node = new THREE.Group();
    for (const x of [-0.24, 0.24]) node.add(new Kit().rod(0.19, 0.62, C.red, { at: [x, 0.12, 0.12], rot: X90, seg: 16 }).ball(0.19, C.red, { at: [x, 0.12, -0.19], seg: 14 }).rod(0.195, 0.14, C.paper, { at: [x, 0.12, 0.12], rot: X90, seg: 16 }).rod(0.07, 0.16, C.ink, { r2: 0.13, at: [x, 0.12, 0.5], rot: X90, seg: 10 }).mesh());
    return { node };
  },
  crackers() {
    const k = new Kit().box(0.7, 0.4, 0.34, C.wood, { at: [0, 0.06, 0.14], r: 0.03 }).box(0.5, 0.06, 0.3, C.ink, { at: [0, -0.16, 0.2], r: 0.01 });
    for (const x of [-0.22, 0, 0.22]) k.rod(0.09, 0.3, C.red, { at: [x, 0.36, 0.14], seg: 10 }).rod(0.02, 0.14, C.paper, { at: [x, 0.55, 0.14], rot: [0.3, 0, 0.3], seg: 5 });
    return { node: k.mesh() };
  },
};

export const plungerHead = () => new Kit().add(new THREE.SphereGeometry(0.2, 14, 7, 0, PI * 2, 0, PI / 2), C.red, { at: [0, 0, 0.48], rot: [-PI / 2, 0, 0] }).rod(0.21, 0.05, C.red, { at: [0, 0, 0.49], rot: X90, seg: 14 }).rod(0.035, 0.4, C.wood, { at: [0, 0, 0.12], rot: X90, seg: 8 }).mesh();

export const crackerPack = () => {
  const k = new Kit();
  for (const x of [-0.13, 0, 0.13]) k.rod(0.08, 0.42, C.red, { at: [x, 0.1, 0], rot: X90, seg: 8 });
  return k.box(0.44, 0.13, 0.12, C.yellow, { at: [0, 0.11, 0], r: 0.02 }).mesh();
};

export const rocket = () => new Kit().rod(0.09, 0.42, C.red, { rot: X90, seg: 10 }).rod(0.095, 0.1, C.paper, { rot: X90, seg: 10 }).rod(0.12, 0.2, C.yellow, { r2: 0.005, at: [0, 0, 0.3], rot: X90, seg: 10 }).rod(0.015, 0.7, C.wood, { at: [0, -0.1, -0.4], rot: X90, seg: 5 }).mesh();

/** Oliebol: a Dutch New Year's doughnut ball, with raisins and powdered sugar. */
export function oliebol(r = 0.5, seed = 0) {
  const rnd = (i) => Math.abs(Math.sin(seed * 12.9 + i * 78.2) * 43758.5) % 1;
  const k = new Kit().ball(r, C.dough, { scale: [1, 0.86, 0.95], seg: 16 });
  k.ball(r * 0.34, C.dough, { at: [r * 0.75, r * 0.2, r * 0.3], seg: 8 });
  for (let i = 0; i < 6; i++) {
    const a = rnd(i) * PI * 2;
    k.ball(r * 0.12, C.ink, { at: [Math.cos(a) * r * 0.8, r * (0.12 + rnd(i + 9) * 0.4), Math.sin(a) * r * 0.76], seg: 6 });
  }
  // powdered sugar, in drifts
  for (let i = 0; i < 9; i++) {
    const a = rnd(i + 20) * PI * 2;
    const d = Math.sqrt(rnd(i + 40)) * 0.62;
    const s = r * (0.16 + rnd(i + 60) * 0.16);
    k.add(new THREE.SphereGeometry(1, 8, 5), C.paper, { at: [Math.cos(a) * d * r, r * 0.86 * Math.sqrt(1 - d * d), Math.sin(a) * d * r * 0.95], rot: [Math.sin(a) * d, 0, -Math.cos(a) * d], scale: [s, r * 0.05, s * 0.8] });
  }
  return k.mesh();
}

// ---------- eyes ----------

function eyes(driver) {
  const node = new THREE.Group();
  const pupils = [];
  for (const s of [-1, 1]) {
    const big = driver === 'chicken' ? 1.2 : 1;
    const k = new Kit().ball(0.2 * big, C.paper, { scale: [1, 1, 0.62], seg: 16 });
    if (driver === 'homebody') k.add(new THREE.SphereGeometry(0.215, 16, 8, 0, PI * 2, 0, PI / 2), C.steel, { scale: [1, 1, 0.68], at: [0, 0.03, 0] });
    if (driver === 'hothead') k.box(0.44, 0.1, 0.14, C.ink, { at: [0, 0.17, 0.05], rot: [0, 0, s * 0.45], r: 0.02 });
    if (driver === 'bully') k.box(0.44, s > 0 ? 0.1 : 0.17, 0.16, C.ink, { at: [0, s > 0 ? 0.23 : 0.12, 0.05], rot: [0, 0, s > 0 ? -0.2 : 0], r: 0.02 });
    const eye = k.mesh();
    const pupil = new Kit().ball(driver === 'chicken' ? 0.06 : 0.1, C.ink, { scale: [1, 1, 0.5], seg: 10 }).mesh({ line: false });
    pupil.position.z = 0.115 * big;
    eye.add(pupil);
    eye.position.x = s;
    node.add(eye);
    pupils.push(pupil);
  }
  return { node, pupils };
}

// ---------- the whole bot ----------

const mix = (a, b, k) => `#${new THREE.Color(a).lerp(new THREE.Color(b), k).getHexString()}`;

/**
 * Builds a bot. The result has `root` (stands on the floor), `mounts` (front, sides, top, back →
 * { type, nodes }) and `tick(dt, moved)`, which keeps wheels and weapons moving.
 */
export function makeBot(build, { color = '#4dabf7', logo = null } = {}) {
  const B = BODIES[build.body];
  const D = DRIVES[build.drive];
  const [w, h, l] = B.size;
  const paint = mix(color, '#e01010', 0.02);
  const root = new THREE.Group();
  const shell = new THREE.Group();
  shell.position.y = D.lift;
  root.add(shell);
  const k = new Kit();
  bodies[build.body](k, paint);
  shell.add(k.mesh());
  const drive = drives[build.drive](B.size);
  root.add(drive.node);

  const look = eyes(build.driver);
  const [ex, ey, ez, tilt] = EYES[build.body];
  look.node.position.set(0, ey, ez);
  look.node.rotation.x = tilt;
  look.node.children.forEach((e) => (e.position.x *= ex));
  shell.add(look.node);

  if (logo) {
    const size = build.body === 'fridge' ? 0.8 : 0.72;
    const paintSticker = (g, s) => {
      drawLogo(g, { color, logo }, s / 2, s / 2, s * 0.96);
    };
    const sticker = new THREE.Mesh(new THREE.PlaneGeometry(size, size), decal(paintSticker, 256));
    if (!logoImage({ logo })) {
      loadLogos([{ logo }]).then(() => {
        const { map } = sticker.material;
        const s = map.image.width;
        const g = map.image.getContext('2d');
        g.clearRect(0, 0, s, s);
        paintSticker(g, s);
        map.needsUpdate = true;
      });
    }
    sticker.userData.own = true;
    const spot = { doorstop: [[0, h + 0.035, -0.72], -PI / 2, 0], toolbox: [[0, h + 0.03, -0.45], -PI / 2, 0], pan: [[0.38, h + 0.04, -0.32], -PI / 2, 0], fridge: [[0, h * 0.62, -l * 1.02 - 0.05], 0, PI] }[build.body];
    sticker.position.set(...spot[0]);
    sticker.rotation.set(spot[1], spot[2], 0);
    shell.add(sticker);
  }

  const mounts = {};
  const place = {
    front: [[0, 0.16, l, 0]],
    back: [[0, 0.16, -l, PI]],
    sides: [[w, 0.16, 0, PI / 2], [-w, 0.16, 0, -PI / 2]],
    top: [[0, h, build.body === 'fridge' ? 0 : -0.05, 0]],
  };
  for (const [mount, type] of Object.entries(build.mounts)) {
    if (!type) continue;
    const list = place[mount].map(([x, y, z, turn]) => {
      const p = parts[type]();
      const holder = new THREE.Group();
      holder.position.set(x, y, z);
      holder.rotation.y = turn;
      holder.add(p.node);
      if (type === 'magnet' && mount === 'back') {
        p.node.position.set(0, -0.12, 0.13);
      }
      if (type === 'plunger' && mount === 'top') p.node.position.y = 0.2;
      if (type === 'spatula') p.node.position.y = -0.1;
      shell.add(holder);
      return { ...p, holder };
    });
    mounts[mount] = { type, list, spinning: 1, swing: 9, fired: 9, on: false };
  }

  let time = Math.random() * 9;
  const bot = {
    root, shell, mounts, build, height: D.lift + h,
    /** Including whatever is mounted on top. */
    reach: D.lift + h + (build.mounts.top ? { hammer: 1, rockets: 0.75, magnet: 0.75 }[build.mounts.top] ?? 0.5 : 0),
    /** Anchor of a mount in bot space, for buttons and effects. */
    anchor: (m) => new THREE.Vector3(...{ front: [0, D.lift + 0.2, l + 0.25], back: [0, D.lift + 0.2, -l - 0.25], sides: [w + 0.3, D.lift + 0.2, 0], top: [0, D.lift + h + 0.3, 0] }[m]),
    tick(dt, moved = 0) {
      time += dt;
      drive.move(moved);
      if (build.drive === 'hover') shell.position.y = D.lift + Math.sin(time * 9) * 0.02;
      look.pupils.forEach((p, i) => p.position.set(Math.sin(time * 1.3 + i * 0.3) * 0.05, Math.sin(time * 1.9) * 0.03, p.position.z));
      if (build.driver === 'chicken') look.node.position.x = Math.sin(time * 38) * 0.008;
      for (const m of Object.values(mounts)) {
        m.swing += dt;
        m.fired += dt;
        for (const p of m.list) {
          if (p.spin) {
            m.spinning = Math.min(1, m.spinning + dt / 2.3);
            p.spin.rotation.x += dt * 26 * m.spinning;
          }
          if (p.mow) p.mow.rotation.y += dt * (m.swing < 0.5 ? 6 : 19);
          if (p.flip) p.flip.rotation.x = -1.25 * snap(m.swing, 0.09, 0.5);
          if (p.hammer) p.hammer.rotation.x = -1.9 + 2.25 * snap(m.swing, 0.11, 0.9);
          if (p.cup) p.cup.visible = m.fired > 1.6;
          if (p.flame) {
            p.flame.visible = m.on;
            if (m.on) p.flame.scale.set(1 + Math.sin(time * 41) * 0.14, 1 + Math.cos(time * 37) * 0.14, 1 + Math.sin(time * 53) * 0.16);
          }
        }
      }
    },
    dispose: () => dispose(root),
  };
  bot.tick(0);
  return bot;
}

/** Fast out, slow back: 0 → 1 → 0. */
const snap = (t, out, back) => (t < out ? t / out : Math.max(0, 1 - (t - out) / back));

/** One loose thing for a shop picture. */
export function showpiece(kind, id, color) {
  const node = new THREE.Group();
  if (kind === 'body') {
    const k = new Kit();
    bodies[id](k, color);
    node.add(k.mesh());
  } else if (kind === 'drive') {
    const d = drives[id]([0.62, 0.5, 0.8]);
    node.add(d.node);
    const k = new Kit().box(1.1, 0.12, 1.5, C.steel, { at: [0, DRIVES[id].lift + 0.1, 0], r: 0.03 });
    node.add(k.mesh());
  } else if (kind === 'armour') {
    const k = new Kit().box(1.3, 0.16, 1.3, C.steel, { r: 0.05 });
    for (const x of [-0.48, 0.48]) for (const z of [-0.48, 0.48]) k.rod(0.1, 0.1, C.iron, { at: [x, 0.1, z], seg: 6 });
    node.add(k.mesh());
  } else if (kind === 'driver') {
    const e = eyes(id);
    e.node.children.forEach((x) => (x.position.x *= 0.24));
    node.add(e.node);
  } else {
    const p = parts[id]();
    if (p.flame) p.flame.visible = true;
    if (p.hammer) p.hammer.rotation.x = -0.7;
    if (p.flip) p.flip.rotation.x = -0.35;
    node.add(p.node);
  }
  return node;
}
