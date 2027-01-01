import { C, INK, Kit, teeth, THREE, toon } from './look.js';
import { oliebol } from './models.js';
import { EDGE, KERB, OIL_Y, RINGS, SAW_RUN, sawAt, sectorAngle, TRAPS, WARN } from './floor.js';

// The arena in 3D: kitchen tiles over a giant deep fryer. All of it is a function of the fight time, so
// it can start halfway (a reloaded screen) and also run on its own while everyone is still building.

const TAN = Math.tan(Math.PI / 8);
const PAN = 20.5; // radius of the fryer
const DEEP = 0.6;

/** The painted floor, one picture for all slabs. 1 pixel = 2·EDGE·1.09 / size units. */
const SPAN = EDGE * 1.09;
function floorTexture() {
  const size = 2048;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d');
  const s = size / (SPAN * 2);
  g.translate(size / 2, size / 2);
  g.scale(s, s);
  g.fillStyle = '#ffffff';
  g.fillRect(-SPAN, -SPAN, SPAN * 2, SPAN * 2);
  const tile = 1.1;
  g.fillStyle = '#c9dbe6';
  for (let i = -15; i <= 15; i++) for (let j = -15; j <= 15; j++) if ((i + j) & 1) g.fillRect((i - 0.5) * tile, (j - 0.5) * tile, tile, tile);
  g.strokeStyle = 'rgba(23,19,15,0.16)';
  g.lineWidth = 0.04;
  for (let i = -15; i <= 16; i++) {
    g.beginPath();
    g.moveTo((i - 0.5) * tile, -SPAN);
    g.lineTo((i - 0.5) * tile, SPAN);
    g.moveTo(-SPAN, (i - 0.5) * tile);
    g.lineTo(SPAN, (i - 0.5) * tile);
    g.stroke();
  }
  const octagon = (r) => {
    g.beginPath();
    for (let k = 0; k < 8; k++) g.lineTo((Math.cos(sectorAngle(k + 0.5)) * r) / Math.cos(Math.PI / 8), (Math.sin(sectorAngle(k + 0.5)) * r) / Math.cos(Math.PI / 8));
    g.closePath();
  };
  // the trap zone is painted yellow with a striped border
  octagon(EDGE);
  g.save();
  octagon(EDGE + 0.02);
  octagonHole(g, RINGS[1]);
  g.clip('evenodd');
  g.globalAlpha = 0.92;
  g.fillStyle = C.yellow;
  g.fillRect(-SPAN, -SPAN, SPAN * 2, SPAN * 2);
  g.restore();
  g.save();
  octagon(RINGS[1] + 0.6);
  octagonHole(g, RINGS[1] + 0.06);
  g.clip('evenodd');
  g.fillStyle = '#fff';
  g.fillRect(-SPAN, -SPAN, SPAN * 2, SPAN * 2);
  g.fillStyle = INK;
  for (let a = 0; a < 96; a += 2) {
    g.save();
    g.rotate((a / 96) * Math.PI * 2);
    g.beginPath();
    g.moveTo(10, 0);
    g.lineTo(13.5, 0.6);
    g.lineTo(13.5, 1.45);
    g.lineTo(10, 0.72);
    g.fill();
    g.restore();
  }
  g.restore();
  // the middle: a red target with the year
  g.fillStyle = C.red;
  octagon(RINGS[3]);
  g.fill();
  g.fillStyle = '#fff';
  octagon(RINGS[3] - 0.35);
  g.fill();
  g.fillStyle = C.red;
  octagon(RINGS[3] - 0.55);
  g.fill();
  g.fillStyle = '#fff';
  g.font = '2.5px "Bowlby One", "Arial Black", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('2027', 0, 0.12, 7.2);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  map.flipY = false;
  return map;
}

function octagonHole(g, r) {
  for (let k = 7; k >= 0; k--) g[k === 7 ? 'moveTo' : 'lineTo']((Math.cos(sectorAngle(k + 0.5)) * r) / Math.cos(Math.PI / 8), (Math.sin(sectorAngle(k + 0.5)) * r) / Math.cos(Math.PI / 8));
  g.closePath();
}

/** A slab of floor from its corners [[x, z], …] (in order of growing angle), relative to `c`. */
function slabGeometry(pts, c) {
  const pos = [];
  const uv = [];
  const tri = (a, b, d) => { for (const p of [a, b, d]) { pos.push(p[0] - c[0], p[1], p[2] - c[1]); uv.push(p[0] / SPAN / 2 + 0.5, p[2] / SPAN / 2 + 0.5); } };
  const top = pts.map(([x, z]) => [x, 0, z]);
  const low = pts.map(([x, z]) => [x, -DEEP, z]);
  for (let i = 1; i < pts.length - 1; i++) tri(top[0], top[i + 1], top[i]);
  const flat = pos.length / 3;
  for (let i = 0; i < pts.length; i++) {
    const j = (i + 1) % pts.length;
    tri(top[i], top[j], low[i]);
    tri(top[j], low[j], low[i]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  g.addGroup(0, flat, 0);
  g.addGroup(flat, pos.length / 3 - flat, 1);
  return g;
}

const corner = (k, r) => [(Math.cos(sectorAngle(k)) * r) / Math.cos(Math.PI / 8), (Math.sin(sectorAngle(k)) * r) / Math.cos(Math.PI / 8)];
const smooth = (x) => x * x * (3 - 2 * x);

export function makeArena(scene) {
  const root = new THREE.Group();
  scene.add(root);
  const mats = [toon({ map: floorTexture() }), toon({ color: C.red })];
  const line = new THREE.LineBasicMaterial({ color: INK });
  const slabs = new Map();

  const addSlab = (key, pts, c) => {
    const node = new THREE.Group();
    node.position.set(c[0], 0, c[1]);
    const geo = slabGeometry(pts, c);
    const mesh = new THREE.Mesh(geo, mats);
    mesh.receiveShadow = true;
    mesh.castShadow = true;
    node.add(mesh, new THREE.LineSegments(new THREE.EdgesGeometry(geo, 30), line));
    root.add(node);
    slabs.set(key, { node, home: node.position.clone(), lean: Math.random() - 0.5 });
    return node;
  };
  addSlab('middle', Array.from({ length: 8 }, (_, k) => corner(k + 0.5, RINGS[3])), [0, 0]);
  const saws = [];
  const kicks = [];
  for (let ring = 0; ring < 3; ring++) for (let k = 0; k < 8; k++) {
    const mid = (RINGS[ring] + RINGS[ring + 1]) / 2;
    const c = [Math.cos(sectorAngle(k)) * mid, Math.sin(sectorAngle(k)) * mid];
    const node = addSlab(`${ring}:${k}`, [corner(k - 0.5, RINGS[ring + 1]), corner(k - 0.5, RINGS[ring]), corner(k + 0.5, RINGS[ring]), corner(k + 0.5, RINGS[ring + 1])], c);
    if (ring > 0) continue;
    // inside this group +z points outwards and x runs along the edge
    const fit = new THREE.Group();
    fit.rotation.y = Math.PI / 2 - sectorAngle(k);
    node.add(fit);
    fit.add(new Kit().box(EDGE * TAN * 2, KERB + 0.1, 0.3, C.red, { at: [0, KERB / 2, 1.85], r: 0.05 }).mesh());
    const kind = TRAPS[k].kind;
    if (kind === 'saw') saws.push({ k, ...sawTrap(fit) });
    else kicks.push({ k, kind, at: -99, ...(kind === 'mortar' ? mortarTrap(fit) : malletTrap(fit)) });
  }

  // ---------- the fryer ----------
  const oil = new THREE.Mesh(new THREE.CircleGeometry(PAN, 64), toon({ color: C.oil }));
  oil.rotation.x = -Math.PI / 2;
  oil.position.y = OIL_Y;
  oil.receiveShadow = true;
  root.add(oil);
  const wall = new Kit();
  const profile = [[PAN, OIL_Y - 0.4], [PAN, 0.35], [PAN + 0.25, 0.6], [PAN + 0.9, 0.6], [PAN + 1.1, 0.35], [PAN + 0.2, -3.4]].map(([x, y]) => new THREE.Vector2(x, y));
  wall.add(new THREE.LatheGeometry(profile.reverse(), 64), C.steel);
  for (const a of [0, Math.PI]) wall.add(new THREE.TorusGeometry(2.3, 0.42, 8, 18, Math.PI), C.dark, { at: [Math.cos(a) * (PAN + 0.6), -0.2, Math.sin(a) * (PAN + 0.6)], rot: [Math.PI / 2, 0, -Math.PI / 2 + a], scale: [1, 1.15, 1] });
  const shell = wall.mesh({ shadow: false });
  root.add(shell);
  const legs = new Kit();
  for (let k = 0; k < 8; k++) legs.rod(0.22, 1.4, C.iron, { at: [Math.cos(sectorAngle(k)) * 3, -1.3, Math.sin(sectorAngle(k)) * 3], seg: 10 });
  root.add(legs.mesh({ shadow: false }));

  const balls = [];
  const addBall = (x, z, r, tag = null) => {
    const node = oliebol(r, balls.length + 1);
    node.position.set(x, OIL_Y, z);
    root.add(node);
    balls.push({ node, r, x, z, seed: Math.random() * 9, born: tag === null ? -99 : tag });
    return node;
  };
  for (let i = 0; i < 17; i++) {
    const a = (i / 17) * Math.PI * 2 + 0.2 + Math.sin(i * 7) * 0.1;
    const r = 17.9 + (Math.sin(i * 3.7) + 1) * 0.65;
    addBall(Math.cos(a) * r, Math.sin(a) * r, 0.62 + (Math.sin(i * 5.1) + 1) * 0.2);
  }

  // bubbles: rings of lighter oil that swell and vanish
  const count = 130;
  const bubbles = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 14), new THREE.MeshBasicMaterial({ color: '#ffdc7a' }), count);
  const rims = new THREE.InstancedMesh(new THREE.RingGeometry(0.86, 1.04, 16), new THREE.MeshBasicMaterial({ color: '#a8640c' }), count);
  bubbles.frustumCulled = rims.frustumCulled = false;
  root.add(bubbles, rims);
  const spots = Array.from({ length: count }, () => ({ x: 0, z: 0, r: 0, t: Math.random() * 2, life: 0.1 }));
  const M = new THREE.Matrix4();
  const Q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
  const V = new THREE.Vector3();
  const S = new THREE.Vector3();

  let clock = 0;
  const arena = {
    root,
    /** Something falls into the fryer: a fresh oliebol comes up in its place. */
    fry(x, z, t) {
      const r = Math.hypot(x, z) || 1;
      const k = Math.max(1, 16.6 / r);
      return addBall(x * k, z * k, 0.95, t + 1.2);
    },
    /** A trap goes off at fight time t (seconds). */
    trap(k, t) {
      const trap = kicks.find((x) => x.k === k);
      if (trap) trap.at = t;
    },
    /** t = fight time in seconds, drops = the plan for the slabs (none while building). */
    update(dt, t, drops = []) {
      clock += dt;
      for (const [, s] of slabs) s.gone = null;
      for (const d of drops) if (t > d.at - WARN) slabs.get(`${d.ring}:${d.k}`).gone = t - d.at;
      for (const s of slabs.values()) {
        const { node, home } = s;
        node.visible = true;
        node.position.copy(home);
        node.rotation.set(0, 0, 0);
        if (s.gone === null) continue;
        if (s.gone < 0) {
          const k = 0.035 + 0.05 * (1 + s.gone / WARN);
          node.position.x += Math.sin(clock * 61) * k;
          node.position.z += Math.cos(clock * 53) * k;
          node.position.y = -0.1 * (1 + s.gone / WARN);
          continue;
        }
        node.position.y = -0.1 - 9 * s.gone * s.gone;
        node.rotation.set(s.lean * s.gone * 1.4, 0, (s.lean + 0.4) * s.gone);
        node.visible = node.position.y > -5;
      }
      for (const s of saws) {
        const { up, at } = sawAt(s.k, t);
        s.disc.position.set(-at * SAW_RUN, -0.62 + up * 0.78, 0);
        s.disc.rotation.z -= dt * 24;
      }
      for (const m of kicks) {
        const e = t - m.at;
        if (m.kind === 'mortar') m.pad.position.y = e < 0 ? 0 : e < 0.2 ? -0.12 : e < 0.3 ? ((e - 0.2) / 0.1) * 1.1 : Math.max(0, 1.1 - (e - 0.3) * 1.2);
        else m.arm.rotation.x = e < 0 || e > 2.4 ? REST : e < 0.2 ? REST * (1 - smooth(e / 0.2)) : e < 0.7 ? 0 : REST * smooth((e - 0.7) / 1.7);
      }
      for (const b of balls) {
        const age = clock ? t - b.born : 9;
        const grow = b.born === -99 ? 1 : Math.max(0.001, Math.min(1, age / 0.6));
        b.node.visible = grow > 0.01;
        b.node.scale.setScalar(grow);
        b.node.position.y = OIL_Y + Math.sin(clock * 1.6 + b.seed) * 0.1 + b.r * 0.12;
        b.node.rotation.set(Math.sin(clock * 0.9 + b.seed) * 0.16, b.seed + clock * 0.08, Math.cos(clock * 1.1 + b.seed) * 0.16);
      }
      spots.forEach((s, i) => {
        s.t += dt;
        if (s.t > s.life) {
          const a = Math.random() * Math.PI * 2;
          const r = Math.sqrt(Math.random()) * (PAN - 0.7);
          Object.assign(s, { x: Math.cos(a) * r, z: Math.sin(a) * r, t: 0, life: 0.7 + Math.random() * 1.3, r: 0.12 + Math.random() * 0.34 });
        }
        const k = Math.sin(Math.min(1, s.t / s.life) * Math.PI * 0.85) * s.r;
        bubbles.setMatrixAt(i, M.compose(V.set(s.x, OIL_Y + 0.02, s.z), Q, S.setScalar(k)));
        rims.setMatrixAt(i, M.compose(V.set(s.x, OIL_Y + 0.03, s.z), Q, S.setScalar(k)));
      });
      bubbles.instanceMatrix.needsUpdate = rims.instanceMatrix.needsUpdate = true;
    },
  };
  arena.update(0, 0);
  return arena;
}

const REST = 1.75;

function sawTrap(fit) {
  fit.add(new Kit().box(SAW_RUN * 2 + 1.5, 0.04, 0.34, INK, { at: [0, 0.005, 0], r: 0.01 }).mesh({ line: false, shadow: false }));
  const disc = new THREE.Group();
  disc.add(new Kit().plate(teeth(16, 0.66, 0.14), 0.08, C.steel, { bevel: 0.02 }).rod(0.2, 0.12, C.red, { rot: [Math.PI / 2, 0, 0], seg: 14 }).mesh());
  fit.add(disc);
  return { disc };
}

function mortarTrap(fit) {
  fit.add(new Kit().rod(1.28, 0.05, INK, { at: [0, 0.01, 0], seg: 28 }).mesh({ line: false, shadow: false }));
  const pad = new THREE.Group();
  const k = new Kit().rod(1.08, 0.12, C.blue, { at: [0, 0.03, 0], seg: 28 }).rod(0.3, 1.3, C.iron, { at: [0, -0.68, 0], seg: 12 });
  for (const s of [0, 1]) k.plate([[-0.5, -0.3], [0, 0.12], [0.5, -0.3], [0.5, 0], [0, 0.42], [-0.5, 0]], 0.03, C.paper, { at: [0, 0.1, -0.12 + s * 0.5], rot: [-Math.PI / 2, 0, 0], bevel: 0 });
  pad.add(k.mesh());
  fit.add(pad);
  return { pad };
}

function malletTrap(fit) {
  // a meat mallet that stands on the kerb and comes down on whoever is under it
  fit.add(new Kit().rod(1.3, 0.04, C.red, { at: [0, 0.0, -0.1], seg: 28 }).rod(1.05, 0.05, C.yellow, { at: [0, 0.0, -0.1], seg: 28 }).mesh({ line: false, shadow: false }));
  const arm = new THREE.Group();
  const k = new Kit().rod(0.17, 2.1, C.wood, { at: [0, 0, -1], rot: [Math.PI / 2, 0, 0], seg: 12 }).box(1.5, 1.05, 1.15, C.steel, { at: [0, -0.02, -2.15], r: 0.1 });
  for (const x of [-0.5, 0, 0.5]) for (const z of [-2.5, -2.15, -1.8]) k.add(new THREE.ConeGeometry(0.2, 0.22, 4), C.iron, { at: [x, -0.62, z], rot: [Math.PI, Math.PI / 4, 0] });
  arm.add(k.mesh());
  arm.position.set(0, 0.85, 2.05);
  arm.rotation.x = REST;
  fit.add(arm, new Kit().box(0.3, 1.1, 0.5, C.dark, { at: [-0.4, 0.5, 2.05], r: 0.05 }).box(0.3, 1.1, 0.5, C.dark, { at: [0.4, 0.5, 2.05], r: 0.05 }).mesh());
  return { arm };
}
