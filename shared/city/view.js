import * as THREE from '/vendor/three/three.module.js';
import { HATS, JOINT, merge, PEOPLE, PROPS, THINGS } from './models.js';
import { city, goldenOnes } from './plan.js';
import { poseOf } from './poses.js';
import { project, SIN, TO_EYE } from './space.js';

// Draws the city like a printed search-and-find poster: flat inks in three tones and a drawn line round
// everything. The viewpoint never turns, so the lines of the buildings are worked out once.

const INK = '#17130f';
const { PI, sin, cos, max, min, abs } = Math;
const CHUNK = 20; // metres on screen; only the chunks in view are drawn

// ---------- materials ----------

const tones = new Uint8Array(64 * 4);
for (let i = 0; i < 64; i++) {
  const nl = (i / 63) * 2 - 1;
  tones.fill(nl > 0.68 ? 255 : nl > 0.36 ? 178 : nl > 0.06 ? 92 : 0, i * 4, i * 4 + 3);
  tones[i * 4 + 3] = 255;
}

function materials() {
  const ramp = new THREE.DataTexture(tones, 64, 1);
  ramp.minFilter = ramp.magFilter = THREE.NearestFilter;
  ramp.needsUpdate = true;
  const flat = new THREE.MeshToonMaterial({ gradientMap: ramp, vertexColors: true, side: THREE.DoubleSide });
  // Moving models: the instance colour only touches the parts marked as tint.
  const model = new THREE.MeshToonMaterial({ gradientMap: ramp, vertexColors: true });
  model.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('void main() {', 'attribute float tint;\nvoid main() {')
      .replace('#include <color_vertex>', 'vColor = vec4(color, 1.0); vColor.rgb *= mix(vec3(1.0), instanceColor.rgb, tint);');
  };
  const width = { value: 0.03 };
  const hull = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: { width, ink: { value: new THREE.Color(INK) } },
    vertexShader: `attribute vec3 out3; uniform float width;
      void main() {
        mat4 m = modelViewMatrix * instanceMatrix;
        vec4 p = m * vec4(position, 1.0);
        p.xyz += normalize(mat3(m) * out3) * width;
        p.z -= width;
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: 'uniform vec3 ink; void main() { gl_FragColor = vec4(ink, 1.0);\n#include <colorspace_fragment>\n}',
  });
  const px = { value: new THREE.Vector2(1, 1) }; // canvas size in pixels
  const thick = { value: 1.5 };
  const line = new THREE.ShaderMaterial({
    uniforms: { px, thick, ink: { value: new THREE.Color(INK) } },
    vertexShader: `attribute vec3 a; attribute vec3 b; uniform vec2 px; uniform float thick;
      void main() {
        vec4 p = projectionMatrix * modelViewMatrix * vec4(a, 1.0);
        vec4 q = projectionMatrix * modelViewMatrix * vec4(b, 1.0);
        vec2 d = (q.xy - p.xy) * px;
        d = length(d) > 0.0001 ? normalize(d) : vec2(1.0, 0.0);
        vec4 at = mix(p, q, position.x);
        at.xy += (d * (position.x * 2.0 - 1.0) * 0.5 + vec2(-d.y, d.x) * position.y) * thick / px;
        at.z -= 0.0006;
        gl_Position = at;
      }`,
    fragmentShader: 'uniform vec3 ink; void main() { gl_FragColor = vec4(ink, 1.0);\n#include <colorspace_fragment>\n}',
  });
  const shade = new THREE.MeshBasicMaterial({ color: '#4d5f8f', transparent: true, opacity: 0.32, depthWrite: false });
  const gold = new THREE.MeshMatcapMaterial({ matcap: goldPaint() });
  const glint = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  return { flat, model, hull, line, shade, gold, glint, width, px, thick, ramp };
}

/** Polished gold, as a ball that shows what each direction looks like. */
function goldPaint() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#8a5200';
  g.fillRect(0, 0, 128, 128);
  const spot = (x, y, r, color) => { g.fillStyle = color; g.beginPath(); g.arc(x, y, r, 0, PI * 2); g.fill(); };
  spot(56, 54, 60, '#c98500');
  spot(52, 49, 49, '#f2b10c');
  spot(47, 43, 34, '#ffd23d');
  spot(43, 37, 17, '#fff3b0');
  g.strokeStyle = '#ffdc62'; // light bouncing up from the snow
  g.lineWidth = 5;
  g.beginPath();
  g.arc(64, 64, 55, 0.25, 1.35);
  g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---------- the buildings ----------

const facing = (n) => n[0] * TO_EYE[0] + n[1] * TO_EYE[1] + n[2] * TO_EYE[2];

/** Collects triangles and ink lines per chunk of the screen. */
class Press {
  constructor() {
    this.chunks = new Map();
    this.color = new THREE.Color();
  }

  at(x, y, z) {
    const [sx, sy] = project(x, y, z);
    const key = `${Math.floor(sx / CHUNK)},${Math.floor(sy / CHUNK)}`;
    if (!this.chunks.has(key)) this.chunks.set(key, { pos: [], nor: [], col: [], line: [] });
    this.c = this.chunks.get(key);
  }

  tri(a, b, c, na, nb = na, nc = na) {
    this.c.pos.push(...a, ...b, ...c);
    this.c.nor.push(...na, ...nb, ...nc);
    const { r, g, b: bl } = this.color;
    for (let i = 0; i < 3; i++) this.c.col.push(r, g, bl);
  }

  /** A flat face (any number of corners) and, if asked, its rim. */
  face(p, n, line) {
    for (let i = 2; i < p.length; i++) this.tri(p[0], p[i - 1], p[i], n);
    if (line) p.forEach((a, i) => this.ink(a, p[(i + 1) % p.length]));
  }

  ink(a, b) {
    this.c.line.push(...a, ...b);
  }

  draw(s) {
    if (s.c) this.color.set(s.c);
    this[s.k](s);
  }

  line({ a, b }) {
    this.at(...a);
    this.ink(a, b);
  }

  quad({ p, line }) {
    const [u, v] = [[0, 1, 2].map((i) => p[1][i] - p[0][i]), [0, 1, 2].map((i) => p[2][i] - p[0][i])];
    let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const l = Math.hypot(...n) || 1;
    const s = facing(n) < 0 ? -1 : 1;
    n = n.map((x) => (x / l) * s);
    this.at(...[0, 1, 2].map((i) => (p[0][i] + p[2][i]) / 2));
    this.face(p, n, line);
  }

  /** Any solid with flat sides: hidden sides still cast shadows but get no lines. */
  solid(corners, faces, line) {
    const edges = new Map();
    for (const f of faces) {
      const p = f.map((i) => corners[i]);
      const [u, v] = [[0, 1, 2].map((i) => p[1][i] - p[0][i]), [0, 1, 2].map((i) => p[2][i] - p[0][i])];
      const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const l = Math.hypot(...n) || 1;
      this.face(p, n.map((x) => x / l), 0);
      if (!line || facing(n) <= 0) continue;
      f.forEach((a, i) => { const b = f[(i + 1) % f.length]; edges.set(a < b ? `${a},${b}` : `${b},${a}`, [a, b]); });
    }
    for (const [a, b] of edges.values()) this.ink(corners[a], corners[b]);
  }

  box({ x, y, z, w, h, d, ry, line }) {
    this.at(x, y + h / 2, z);
    const [c, s] = [cos(ry), sin(ry)];
    const v = [];
    for (const b of [y, y + h]) for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const [p, q] = [(i * w) / 2, (j * d) / 2]; v.push([x + p * c + q * s, b, z - p * s + q * c]); }
    this.solid(v, [[4, 7, 6, 5], [3, 2, 6, 7], [2, 1, 5, 6], [1, 0, 4, 5], [0, 3, 7, 4]], line);
  }

  roof({ x, y, z, w, h, d, axis, line }) {
    this.at(x, y, z);
    const [a, b] = [w / 2, d / 2];
    const v = [[x - a, y, z - b], [x + a, y, z - b], [x + a, y, z + b], [x - a, y, z + b]];
    if (axis === 'x') this.solid([...v, [x - a, y + h, z], [x + a, y + h, z]], [[3, 2, 5, 4], [1, 0, 4, 5], [2, 1, 5], [0, 3, 4]], line);
    else this.solid([...v, [x, y + h, z - b], [x, y + h, z + b]], [[2, 1, 4, 5], [0, 3, 5, 4], [3, 2, 5], [1, 0, 4]], line);
  }

  rod({ x, y, z, r, r2, h, seg, line }) {
    this.at(x, y + h / 2, z);
    const lean = (r - r2) / h;
    const l = Math.hypot(1, lean);
    const P = (a, q, v) => [x + cos(a) * q, v, z + sin(a) * q];
    const N = (a) => [cos(a) / l, lean / l, sin(a) / l];
    for (let i = 0; i < seg; i++) {
      const [a, b] = [(i / seg) * PI * 2, ((i + 1) / seg) * PI * 2];
      this.tri(P(a, r, y), P(a, r2, y + h), P(b, r, y), N(a), N(a), N(b));
      if (r2 > 0) {
        this.tri(P(b, r, y), P(a, r2, y + h), P(b, r2, y + h), N(b), N(a), N(b));
        this.tri([x, y + h, z], P(b, r2, y + h), P(a, r2, y + h), [0, 1, 0]);
      }
    }
    if (!line || r < 0.1) return;
    // Where the side turns away from the viewer; the eye is at 45° between x and z.
    const k = (-lean * TO_EYE[1]) / Math.hypot(TO_EYE[0], TO_EYE[2]);
    const half = k <= -1 ? PI : Math.acos(max(-1, min(1, k)));
    const [from, to] = [PI / 4 - half, PI / 4 + half];
    const arc = (a, b, q, v) => { const n = 14; for (let i = 0; i < n; i++) this.ink(P(a + ((b - a) * i) / n, q, v), P(a + ((b - a) * (i + 1)) / n, q, v)); };
    arc(from, to, r, y);
    if (half < PI) for (const a of [from, to]) this.ink(P(a, r, y), P(a, r2, y + h));
    if (r2 > 0.1) arc(0, PI * 2, r2, y + h);
  }

  ball({ x, y, z, r, sy, line }) {
    this.at(x, y, z);
    const [m, n] = [14, 8];
    const P = (i, j) => { const [a, b] = [(i / m) * PI * 2, (j / n) * PI - PI / 2]; return [cos(a) * cos(b), sin(b), sin(a) * cos(b)]; };
    const place = (q) => [x + q[0] * r, y + q[1] * r * sy, z + q[2] * r];
    const norm = (q) => { const v = [q[0], q[1] / sy, q[2]]; const l = Math.hypot(...v); return v.map((c) => c / l); };
    for (let i = 0; i < m; i++) for (let j = 0; j < n; j++) {
      const [a, b, c, d] = [P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)];
      this.tri(place(a), place(d), place(b), norm(a), norm(d), norm(b));
      this.tri(place(b), place(d), place(c), norm(b), norm(d), norm(c));
    }
    if (!line) return;
    // The outline of a squashed ball: the great circle at right angles to the (squashed) line of sight.
    const e = [TO_EYE[0], TO_EYE[1] / sy, TO_EYE[2]];
    const l = Math.hypot(...e);
    const [ex, ey, ez] = e.map((c) => c / l);
    const u = [Math.SQRT1_2, 0, -Math.SQRT1_2];
    const v = [ey * u[2], ez * u[0] - ex * u[2], -ey * u[0]];
    const Q = (i) => { const a = (i / 24) * PI * 2; return place([0, 1, 2].map((c) => u[c] * cos(a) + v[c] * sin(a))); };
    for (let i = 0; i < 24; i++) this.ink(Q(i), Q(i + 1));
  }

  disc({ x, y, z, r, line }) {
    this.at(x, y, z);
    const P = (i) => [x + cos((i / 28) * PI * 2) * r, y, z + sin((i / 28) * PI * 2) * r];
    for (let i = 0; i < 28; i++) {
      this.tri([x, y, z], P(i + 1), P(i), [0, 1, 0]);
      if (line) this.ink(P(i), P(i + 1));
    }
  }

  text() {} // printed separately

  build(scene, mat) {
    const strip = new Float32Array([0, -0.5, 0, 1, -0.5, 0, 1, 0.5, 0, 0, -0.5, 0, 1, 0.5, 0, 0, 0.5, 0]);
    for (const { pos, nor, col, line } of this.chunks.values()) {
      const g = new THREE.BufferGeometry();
      for (const [name, data] of [['position', pos], ['normal', nor], ['color', col]]) g.setAttribute(name, new THREE.Float32BufferAttribute(data, 3));
      const mesh = new THREE.Mesh(g, mat.flat);
      mesh.castShadow = mesh.receiveShadow = true;
      scene.add(mesh);
      if (!line.length) continue;
      const lg = new THREE.InstancedBufferGeometry();
      lg.setAttribute('position', new THREE.BufferAttribute(strip, 3));
      const buf = new THREE.InstancedInterleavedBuffer(new Float32Array(line), 6);
      lg.setAttribute('a', new THREE.InterleavedBufferAttribute(buf, 3, 0));
      lg.setAttribute('b', new THREE.InterleavedBufferAttribute(buf, 3, 3));
      const box = new THREE.Box3();
      const v = new THREE.Vector3();
      for (let i = 0; i < line.length; i += 3) box.expandByPoint(v.fromArray(line, i));
      lg.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
      scene.add(new THREE.Mesh(lg, mat.line));
    }
  }
}

/** All lettering in town on one sheet. */
function signs(shapes) {
  const texts = shapes.filter((s) => s.k === 'text');
  const H = 64;
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = texts.length * H;
  const g = c.getContext('2d');
  const pos = [];
  const uv = [];
  texts.forEach(({ p, text, bg, fg, ratio }, i) => {
    const w = min(1024, H * ratio);
    g.fillStyle = bg;
    g.fillRect(0, i * H, w, H);
    g.fillStyle = fg;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    let size = 44;
    do g.font = `${size}px "Bowlby One", sans-serif`; while (g.measureText(text).width > w - 14 && --size > 12);
    g.fillText(text, w / 2, (i + 0.54) * H);
    const [u, v0, v1] = [w / 1024, 1 - (i + 1) / texts.length, 1 - i / texts.length];
    const T = [[0, v0], [u, v0], [u, v1], [0, v1]];
    for (const k of [0, 1, 2, 0, 2, 3]) { pos.push(...p[k]); uv.push(...T[k]); }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide }));
}

// ---------- everything that moves ----------

/** One kind of loose part, drawn as many times as needed this frame. */
class Stamp {
  constructor(scene, parts, material, hull, capacity) {
    const geo = merge(parts);
    this.mesh = new THREE.InstancedMesh(geo, material, capacity);
    this.mesh.setColorAt(0, new THREE.Color());
    this.mesh.receiveShadow = true;
    this.meshes = [this.mesh];
    if (hull) {
      const line = new THREE.InstancedMesh(geo, hull, 1);
      line.instanceMatrix = this.mesh.instanceMatrix;
      this.meshes.push(line);
    }
    for (const m of this.meshes) { m.frustumCulled = false; scene.add(m); }
    this.capacity = capacity;
    this.n = 0;
  }

  put(matrix, color) {
    if (this.n >= this.capacity) return;
    this.mesh.setMatrixAt(this.n, matrix);
    this.mesh.setColorAt(this.n++, color);
  }

  done() {
    for (const m of this.meshes) { m.count = this.n; m.visible = this.n > 0; }
    this.mesh.instanceMatrix.needsUpdate = this.mesh.instanceColor.needsUpdate = true;
    this.n = 0;
  }
}

const M = { root: new THREE.Matrix4(), a: new THREE.Matrix4(), b: new THREE.Matrix4(), c: new THREE.Matrix4() };
const E = new THREE.Euler(0, 0, 0, 'YXZ');
const Q = new THREE.Quaternion();
const V = new THREE.Vector3();
const S = new THREE.Vector3(1, 1, 1);
const place = (m, x, y, z, rx = 0, ry = 0, rz = 0, s = 1) => m.compose(V.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), S.setScalar(s));
const paints = new Map();
const paint = (c) => paints.get(c) || paints.set(c, new THREE.Color(c)).get(c);

/** Browsers without WebGL throw here; the rounds then fall back to a message. */
export async function openCity(canvas, { seed, phone = false }) {
  await Promise.race([document.fonts.load('40px "Bowlby One"'), new Promise((r) => setTimeout(r, 1500))]);
  const plan = city();
  const gold = goldenOnes(seed);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(min(phone ? 2 : 2.5, window.devicePixelRatio || 1));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.setClearColor('#f6f9fd');
  const scene = new THREE.Scene();
  const mat = materials();

  const press = new Press();
  for (const s of plan.shapes) press.draw(s);
  press.build(scene, mat);
  scene.add(signs(plan.shapes));

  scene.add(new THREE.HemisphereLight('#cfdcff', '#bcc9ee', 1.75));
  const sun = new THREE.DirectionalLight('#fff1d8', 2.15);
  sun.position.set(-34, 130, 92);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(min(phone ? 3072 : 4096, renderer.capabilities.maxTextureSize));
  Object.assign(sun.shadow.camera, { left: -118, right: 118, top: 95, bottom: -95, near: 10, far: 330 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.05;
  scene.add(sun, sun.target);
  renderer.shadowMap.autoUpdate = false; // buildings don't move, so their shadows are drawn once
  renderer.shadowMap.needsUpdate = true;

  // ---------- stamps ----------
  const stamps = new Map();
  const stamp = (key, parts, capacity, { material = mat.model, hull = mat.hull } = {}) => {
    if (!stamps.has(key)) stamps.set(key, new Stamp(scene, parts, material, hull, capacity));
    return stamps.get(key);
  };
  const n = plan.crowd.length;
  const count = (list, f) => list.filter(f).length;
  const disc = [[new THREE.CircleGeometry(0.42, 14), 'tint', [0.05, 0, -0.32], [-PI / 2, 0, 0], [1, 1.8, 1]]];
  const shade = stamp('shade', disc, n + 90, { material: mat.shade, hull: null });
  const star = new THREE.Shape(Array.from({ length: 8 }, (_, i) => { const [a, r] = [(i * PI) / 4, i % 2 ? 0.1 : 0.62]; return new THREE.Vector2(cos(a) * r, sin(a) * r); }));
  const glint = stamp('glint', [[new THREE.ShapeGeometry(star), 'tint']], 3, { material: mat.glint, hull: null });
  const body = (name) => stamp(name, PEOPLE[name], name === 'leg' || name === 'arm' ? n * 2 : n);
  const hat = (name) => stamp(`hat:${name}`, HATS[name][1], count(plan.crowd, (a) => a.hat === name));
  const prop = (name) => stamp(`prop:${name}`, PROPS[name], count(plan.crowd, (a) => a.prop?.[0] === name));
  const thing = (name) => stamp(`thing:${name}`, THINGS[name], count(plan.things, (t) => t.m === name));
  const golden = { material: mat.gold };
  const dress = plan.crowd.map((a) => {
    const g = gold.indexOf(a);
    const is = g >= 0;
    const part = (key, parts, k = 3) => stamp(`gold:${key}`, parts, k, golden);
    return {
      a, gold: g, pose: undefined, sx: 0, sy: 0,
      leg: is ? part('leg', PEOPLE.leg, 6) : body('leg'), arm: is ? part('arm', PEOPLE.arm, 6) : body('arm'),
      head: is ? part('head', PEOPLE.head) : body('head'), face: body('face'),
      body: is ? part(a.body, PEOPLE[a.coat === 'stripes' ? 'coat' : a.body]) : body(a.coat === 'stripes' ? 'stripes' : a.body),
      scarf: a.scarf ? (is ? part('scarf', PEOPLE.scarf) : body('scarf')) : null,
      hat: is ? part(`hat:${a.hat}`, HATS[a.hat][1]) : hat(a.hat),
      prop: a.prop ? (is ? part(`prop:${a.prop[0]}`, PROPS[a.prop[0]]) : prop(a.prop[0])) : null,
      // The gold brings its own colour.
      cCoat: paint(is || a.coat === 'stripes' ? '#ffffff' : a.coat), cPants: paint(is ? '#ffffff' : a.pants), cSkin: paint(is ? '#ffffff' : a.skin), cScarf: paint((!is && a.scarf) || '#ffffff'),
      cHat: paint(is ? '#ffffff' : HATS[a.hat][0] ? a.hair : a.hatc), cProp: paint((!is && a.prop?.[2]) || '#ffffff'),
    };
  });
  const things = plan.things.map((t) => ({ ...t, stamp: thing(t.m), color: paint(t.c) }));
  const WHITE = paint('#ffffff');

  function drawPerson(d) {
    const { a, pose: p } = d;
    const s = a.size;
    // Lying down is standing up, tipped over backwards; sitting puts the hips at seat height.
    const drop = p.sit ? -0.42 * s : 0;
    place(M.root, p.x, p.y + drop + (p.lie ? 0.2 : 0), p.z, p.lie ? -PI / 2 + 0.02 : 0, p.ry, 0, s);
    if (p.px || p.rz) {
      M.root.multiply(place(M.b, 0, 0.9, 0, p.px, 0, p.rz)).multiply(place(M.c, 0, -0.9, 0));
    }
    d.body.put(M.root, d.cCoat);
    if (d.scarf) d.scarf.put(M.root, d.cScarf);
    const limb = (st, color, x, y, rx, rz) => { st.put(M.a.copy(M.root).multiply(place(M.b, x, y, 0, rx, 0, rz)), color); };
    // The upper body leans; legs stay under it when bending forward.
    const back = p.px > 0.6 ? -p.px : 0;
    limb(d.leg, d.cPants, -JOINT.hip[0], JOINT.hip[1], p.ll + back, -p.sl);
    limb(d.leg, d.cPants, JOINT.hip[0], JOINT.hip[1], p.lr + back, p.sr);
    limb(d.arm, d.cCoat, -JOINT.arm[0], JOINT.arm[1], p.al, -p.ol);
    if (a.prop?.[1] === 'l') d.prop.put(M.c.copy(M.a).multiply(place(M.b, 0, -JOINT.hand, 0, -p.al)), d.cProp);
    limb(d.arm, d.cCoat, JOINT.arm[0], JOINT.arm[1], p.ar, p.or);
    if (d.prop && a.prop[1] !== 'l') {
      if (a.prop[1] === 'r') M.c.copy(M.a).multiply(place(M.b, 0, -JOINT.hand, 0));
      else if (a.prop[1] === 'body') M.c.copy(M.root).multiply(place(M.b, 0, 1.12, 0.62));
      else { // held upright, wherever the hand is
        V.set(0, -JOINT.hand, 0).applyMatrix4(M.a);
        const { x, y, z } = V;
        place(M.c, x, y, z, 0, p.ry, a.prop[1] === 'up' ? p.al * 0.3 : 0, s);
      }
      d.prop.put(M.c, d.cProp);
    }
    M.a.copy(M.root).multiply(place(M.b, 0, JOINT.neck, 0, p.nod, p.head));
    d.head.put(M.a, d.cSkin);
    if (a.hat !== 'ghost' && a.hat !== 'astronaut') d.face.put(M.a, WHITE);
    d.hat.put(M.a, d.cHat);
  }

  // ---------- camera ----------
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 420);
  const view = { x: 0, y: 0, w: 160, h: 80, scale: 1, cssW: 1, cssH: 1 };
  function look(x, y, w) {
    const { clientWidth: cw, clientHeight: ch } = canvas;
    if (cw && ch && (cw !== view.cssW || ch !== view.cssH)) {
      renderer.setSize(cw, ch, false);
      Object.assign(view, { cssW: cw, cssH: ch });
    }
    const h = (w * view.cssH) / view.cssW;
    Object.assign(view, { x, y, w, h, scale: view.cssW / w });
    Object.assign(camera, { left: -w / 2, right: w / 2, top: h / 2, bottom: -h / 2 });
    const [u, v] = [x * Math.SQRT2, (-y * Math.SQRT2) / SIN]; // x − z and x + z on the ground
    const at = new THREE.Vector3((u + v) / 2, 0, (v - u) / 2);
    camera.position.set(at.x + TO_EYE[0] * 200, TO_EYE[1] * 200, at.z + TO_EYE[2] * 200);
    camera.lookAt(at);
    camera.updateProjectionMatrix();
    const dpr = renderer.getPixelRatio();
    const thick = max(0.75, min(2.1, view.scale * 0.055)); // css pixels
    mat.px.value.set(view.cssW * dpr * 0.5, view.cssH * dpr * 0.5);
    mat.thick.value = thick * dpr;
    mat.width.value = (thick * 0.8) / view.scale;
  }

  const inView = (sx, sy, m) => abs(sx - view.x) < view.w / 2 + m && abs(sy - view.y) < view.h / 2 + m;
  const toScreen = (sx, sy) => [(sx - view.x) * view.scale + view.cssW / 2, view.cssH / 2 - (sy - view.y) * view.scale];

  function render(t) {
    for (const d of dress) {
      const p = (d.pose = poseOf(d.a, t, d.pose));
      [d.sx, d.sy] = project(p.x, p.y + 1, p.z);
      if (!inView(d.sx, d.sy, 4)) continue;
      if (p.y > -0.4 || d.a.zone === 'ice') shade.put(place(M.a, p.x, p.y + 0.05, p.z, 0, 0, 0, d.a.size), WHITE);
      drawPerson(d);
      if (phone && d.gold >= 0) {
        const c = (t + d.gold * 1.7) % 4.6;
        if (c < 0.7) glint.put(place(M.a, p.x + 0.9, p.y + 2.5, p.z + 0.5, -0.84, PI / 4, c * 1.5, sin((c / 0.7) * PI)), WHITE);
      }
    }
    for (const o of things) {
      const p = o.at(t);
      const [sx, sy] = project(p.x, p.y, p.z);
      if (!inView(sx, sy, o.m === 'wheel' || o.m === 'jib' || o.m === 'bus' ? 18 : 9)) continue;
      o.stamp.put(place(M.a, p.x, p.y, p.z, p.rx || 0, p.ry || 0, p.rz || 0, p.s ?? 1), o.color);
      if (o.m === 'dog' || o.m === 'sofa' || o.m === 'ball') shade.put(place(M.a, p.x, 0.05, p.z), WHITE);
      if (/^(car|taxi|van|bus)$/.test(o.m)) shade.put(M.a.makeRotationY(p.ry || 0).scale(V.set(2.4, 1, o.m === 'bus' ? 5.4 : 2.9)).setPosition(p.x, p.y + 0.06, p.z), WHITE);
    }
    for (const s of stamps.values()) s.done();
    renderer.render(scene, camera);
  }

  /** Who is under this point of the canvas? Gold wins, and forgives a clumsy thumb. */
  function pick(px, py) {
    let best = null;
    let least = Infinity;
    for (const d of dress) {
      if (!d.pose || !inView(d.sx, d.sy, 2)) continue;
      const [x, y] = toScreen(d.sx, d.sy);
      const tall = view.scale * 0.8 * d.a.size;
      const away = Math.hypot(px - x, max(0, abs(py - y) - tall));
      const reach = max(d.gold >= 0 ? 26 : 15, view.scale * (d.gold >= 0 ? 0.9 : 0.55));
      if (away > reach) continue;
      const score = away - (d.gold >= 0 ? 1000 : 0);
      if (score < least) { least = score; best = d; }
    }
    return best && { gold: best.gold, line: best.a.line, id: best.a.id };
  }

  let gone = false;
  canvas.addEventListener('webglcontextrestored', () => (renderer.shadowMap.needsUpdate = true));
  return {
    gold, view, look, render, pick, toScreen,
    /** Screen place (in city metres) of a person now, e.g. to hang a label on. */
    spot(id, t) { const d = dress[id]; const p = poseOf(d.a, t); return project(p.x, p.y + (p.lie || p.sit ? 1.4 : 2.6) * d.a.size, p.z); },
    /** A small picture of the whole city. */
    snapshot(w, h, t) {
      const keep = { ...view };
      const c = document.createElement('canvas');
      Object.assign(c, { width: w, height: h });
      look(0, 0, max(160, (80 * view.cssW) / view.cssH));
      render(t);
      const src = renderer.domElement;
      const [sw, sh] = [160 * view.scale * renderer.getPixelRatio(), 80 * view.scale * renderer.getPixelRatio()];
      c.getContext('2d').drawImage(src, (src.width - sw) / 2, (src.height - sh) / 2, sw, sh, 0, 0, w, h);
      look(keep.x, keep.y, keep.w);
      return c;
    },
    dispose() {
      if (gone) return;
      gone = true;
      scene.traverse((o) => { o.geometry?.dispose(); if (o.isInstancedMesh) o.dispose(); if (o.material?.map) { o.material.map.dispose(); o.material.dispose(); } });
      for (const m of Object.values(mat)) m.dispose?.();
      mat.gold.matcap.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
