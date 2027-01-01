import * as THREE from '/vendor/three/three.module.js';

// The look of Bot Wars: the quiz's firework packaging, in 3D. Everything is printed in flat inks with
// three hard tones and an ink outline; no reflections, no glow. `Kit` collects simple shapes in one
// mesh per moving piece, so a full arena stays cheap to draw.

export { THREE };
export const INK = '#17130f';
export const C = {
  ink: INK, paper: '#ffffff', red: '#d3261c', blue: '#1d3fa6', yellow: '#ffc31f', green: '#0a6847', pink: '#ffa3bf',
  steel: '#c3ccd2', iron: '#7d8790', dark: '#3b3f45', rubber: '#2b2a2c', wood: '#d99a55', woodDark: '#a8662c', oil: '#eba21d', dough: '#c97a2b',
};

const ramp = new THREE.DataTexture(new Uint8Array([120, 120, 120, 255, 196, 196, 196, 255, 255, 255, 255, 255]), 3, 1);
ramp.minFilter = ramp.magFilter = THREE.NearestFilter;
ramp.needsUpdate = true;

export const toon = (o = {}) => new THREE.MeshToonMaterial({ gradientMap: ramp, ...o });
const painted = toon({ vertexColors: true });

/** Draws the back faces a little larger: an ink line of about the same width at any distance. */
const outline = new THREE.ShaderMaterial({
  side: THREE.BackSide,
  uniforms: { width: { value: 0.0026 }, ink: { value: new THREE.Color(INK) } },
  vertexShader: `attribute vec3 out3; uniform float width;
    void main() {
      vec4 p = modelViewMatrix * vec4(position, 1.0);
      p.xyz += normalize(normalMatrix * out3) * clamp(-p.z * width, 0.012, 0.075);
      gl_Position = projectionMatrix * p;
    }`,
  fragmentShader: `uniform vec3 ink; void main() {
      gl_FragColor = vec4(ink, 1.0);
      #include <colorspace_fragment>
    }`,
});
export const setLineWidth = (w) => (outline.uniforms.width.value = w);

/** Averages the normals of corners that share a position, so outlines don't tear at sharp edges. */
function outwards(geo) {
  const p = geo.attributes.position;
  const n = geo.attributes.normal;
  const sums = new Map();
  const key = (i) => `${Math.round(p.getX(i) * 500)},${Math.round(p.getY(i) * 500)},${Math.round(p.getZ(i) * 500)}`;
  for (let i = 0; i < p.count; i++) {
    const k = key(i);
    const s = sums.get(k) || sums.set(k, { x: 0, y: 0, z: 0, seen: new Set() }).get(k);
    const dir = `${n.getX(i).toFixed(1)},${n.getY(i).toFixed(1)},${n.getZ(i).toFixed(1)}`;
    if (s.seen.has(dir)) continue; // big flat faces shouldn't outweigh small ones
    s.seen.add(dir);
    s.x += n.getX(i);
    s.y += n.getY(i);
    s.z += n.getZ(i);
  }
  const out = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const s = sums.get(key(i));
    const l = Math.hypot(s.x, s.y, s.z) || 1;
    out.set([s.x / l, s.y / l, s.z / l], i * 3);
  }
  return out;
}

const M = new THREE.Matrix4();
const Q = new THREE.Quaternion();
const E = new THREE.Euler();

export class Kit {
  constructor() {
    this.parts = [];
  }

  add(geo, color, { at = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1] } = {}) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    M.compose(new THREE.Vector3(...at), Q.setFromEuler(E.set(...rot)), new THREE.Vector3(...scale));
    g.applyMatrix4(M);
    if (M.determinant() < 0) g = flip(g);
    this.parts.push({ g, color: new THREE.Color(color) });
    return this;
  }

  box(w, h, d, color, o = {}) {
    return this.add(slab(w, h, d, o.r ?? Math.min(w, h, d) * 0.16), color, o);
  }

  /** Cylinder along y; use rot to lay it down. */
  rod(r, len, color, o = {}) {
    return this.add(new THREE.CylinderGeometry(o.r2 ?? r, r, len, o.seg ?? 18), color, o);
  }

  ball(r, color, o = {}) {
    return this.add(new THREE.SphereGeometry(r, o.seg ?? 18, o.seg ? Math.ceil(o.seg / 1.5) : 12), color, o);
  }

  /** A flat outline [[x, y], …] given thickness along z, with chamfered edges. */
  plate(points, depth, color, o = {}) {
    return this.add(plate(points, depth, o.bevel ?? 0.03), color, o);
  }

  mesh({ line = true, shadow = true } = {}) {
    const total = this.parts.reduce((s, p) => s + p.g.attributes.position.count, 0);
    const pos = new Float32Array(total * 3);
    const nor = new Float32Array(total * 3);
    const col = new Float32Array(total * 3);
    const out = new Float32Array(total * 3);
    let i = 0;
    for (const { g, color } of this.parts) {
      const n = g.attributes.position.count;
      pos.set(g.attributes.position.array, i * 3);
      nor.set(g.attributes.normal.array, i * 3);
      if (line) out.set(outwards(g), i * 3);
      for (let k = i; k < i + n; k++) col.set([color.r, color.g, color.b], k * 3);
      i += n;
      g.dispose();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('out3', new THREE.BufferAttribute(out, 3));
    const mesh = new THREE.Mesh(geo, painted);
    mesh.castShadow = mesh.receiveShadow = shadow;
    const group = new THREE.Group();
    group.add(mesh);
    if (line) group.add(new THREE.Mesh(geo, outline));
    return group;
  }
}

function flip(g) {
  for (const a of ['position', 'normal']) {
    const arr = g.attributes[a].array;
    for (let i = 0; i < arr.length; i += 9) for (let k = 0; k < 3; k++) [arr[i + 3 + k], arr[i + 6 + k]] = [arr[i + 6 + k], arr[i + 3 + k]];
  }
  return g;
}

export function plate(points, depth, bevel = 0.03) {
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y))), {
    depth: Math.max(0.001, depth - bevel * 2), bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 1, curveSegments: 12,
  });
  g.translate(0, 0, -depth / 2 + bevel);
  g.deleteAttribute('uv');
  return g;
}

/** A box with chamfered edges, centred. */
export function slab(w, h, d, r) {
  const [x, y] = [w / 2, h / 2];
  const c = Math.min(r, x * 0.9, y * 0.9);
  return plate([[-x + c, -y], [x - c, -y], [x, -y + c], [x, y - c], [x - c, y], [-x + c, y], [-x, y - c], [-x, -y + c]], d, Math.min(r, d * 0.45));
}

/** Points of a toothed disc. */
export function teeth(n, r, depth, lean = 0.5) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const s = (Math.PI * 2) / n;
    pts.push([Math.cos(a) * (r - depth), Math.sin(a) * (r - depth)], [Math.cos(a + s * lean) * r, Math.sin(a + s * lean) * r], [Math.cos(a + s * (lean + 0.12)) * r, Math.sin(a + s * (lean + 0.12)) * r]);
  }
  return pts;
}

/** A flat picture (emoji, lettering) as a decal. */
export function decal(draw, size = 128) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  draw(canvas.getContext('2d'), size);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return new THREE.MeshBasicMaterial({ map, transparent: true, polygonOffset: true, polygonOffsetFactor: -2 });
}

export function lights(scene, { span = 18, size = 2048, shadow = true } = {}) {
  scene.add(new THREE.HemisphereLight('#ffffff', '#b9b2c4', 1.25));
  const sun = new THREE.DirectionalLight('#ffffff', 2.3);
  sun.position.set(-9, 20, 11);
  if (shadow) {
    sun.castShadow = true;
    sun.shadow.mapSize.set(size, size);
    Object.assign(sun.shadow.camera, { left: -span, right: span, top: span, bottom: -span, near: 1, far: 60 });
    sun.shadow.bias = -0.0008;
    sun.shadow.normalBias = 0.03;
  }
  scene.add(sun, sun.target);
  return sun;
}

export function makeRenderer(canvas, { shadow = true, maxDpr = 2 } = {}) {
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: false });
  r.setPixelRatio(Math.min(maxDpr, window.devicePixelRatio || 1));
  r.shadowMap.enabled = shadow;
  r.shadowMap.type = THREE.PCFShadowMap;
  return r;
}

/** Frees the geometry of something built with Kit (materials are shared). */
export function dispose(obj) {
  obj.traverse((o) => {
    o.geometry?.dispose();
    if (o.userData.own) {
      o.material.map?.dispose();
      o.material.dispose();
    }
  });
  obj.removeFromParent();
}
