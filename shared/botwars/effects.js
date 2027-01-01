import { burstSvg } from '/shared/ui.js';
import { C, INK, THREE, toon } from './look.js';

// Sparks, smoke, splashes and printed firework bursts. All little things are instanced: one draw call
// per kind, however busy the fight gets.

const rand = (a, b) => a + Math.random() * (b - a);

function burstTexture(n, a, b) {
  const map = new THREE.Texture();
  map.colorSpace = THREE.SRGBColorSpace;
  const svg = burstSvg(n).replace('<svg ', `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" stroke="${INK}" stroke-width="2.5" paint-order="stroke" `)
    .replace('class="a" fill="currentColor"', `fill="${a}"`).replace('class="b" fill="currentColor"', `fill="${b}"`);
  const img = new Image();
  img.onload = () => {
    map.image = img;
    map.needsUpdate = true;
  };
  img.src = `data:image/svg+xml,${encodeURIComponent(svg)}`;
  return map;
}

class Bits {
  constructor(scene, geo, count, { shadow = false } = {}) {
    this.mesh = new THREE.InstancedMesh(geo, toon(), count);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = shadow;
    this.list = Array.from({ length: count }, () => ({ life: 0, max: 0 }));
    this.next = 0;
    this.color = new THREE.Color();
    this.m = new THREE.Matrix4();
    for (let i = 0; i < count; i++) {
      this.mesh.setMatrixAt(i, this.m.makeScale(0, 0, 0));
      this.mesh.setColorAt(i, this.color);
    }
    scene.add(this.mesh);
  }

  add(o) {
    const i = this.next;
    this.next = (i + 1) % this.list.length;
    this.list[i] = { g: 14, drag: 0.6, grow: 0, spin: rand(-12, 12), rot: rand(0, 6), life: 0, max: 0.7, size: 0.1, ...o };
    this.mesh.setColorAt(i, this.color.set(o.color || C.yellow));
    this.mesh.instanceColor.needsUpdate = true;
  }

  update(dt) {
    const q = Bits.q;
    const e = Bits.e;
    this.list.forEach((p, i) => {
      if (!p.max) return;
      p.life += dt;
      if (p.life >= p.max) {
        p.max = 0;
        this.mesh.setMatrixAt(i, this.m.makeScale(0, 0, 0));
        return;
      }
      p.vy -= p.g * dt;
      const k = 1 - p.drag * dt;
      p.vx *= k;
      p.vz *= k;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.floor !== undefined && p.y < p.floor && p.vy < 0) {
        p.y = p.floor;
        p.vy *= -0.4;
        p.vx *= 0.6;
        p.vz *= 0.6;
      }
      p.rot += p.spin * dt;
      const a = p.life / p.max;
      const s = p.size * (p.grow ? (0.35 + a * p.grow) * (1 - a ** 4) : 1 - a ** 3);
      this.m.compose(Bits.v.set(p.x, p.y, p.z), q.setFromEuler(e.set(p.rot, p.rot * 0.7, p.rot * 0.4)), Bits.s.setScalar(s));
      this.mesh.setMatrixAt(i, this.m);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
Bits.q = new THREE.Quaternion();
Bits.e = new THREE.Euler();
Bits.v = new THREE.Vector3();
Bits.s = new THREE.Vector3();

export function makeEffects(scene) {
  const shards = new Bits(scene, new THREE.TetrahedronGeometry(1), 500);
  const puffs = new Bits(scene, new THREE.IcosahedronGeometry(1, 1), 260);
  const scraps = new Bits(scene, new THREE.BoxGeometry(1, 0.4, 0.7), 160, { shadow: true });
  const flashes = [];
  const pictures = [burstTexture(4, C.yellow, '#ffffff'), burstTexture(5, '#ffffff', C.red), burstTexture(3, C.yellow, C.red), burstTexture(0, C.pink, '#ffffff'), burstTexture(1, C.yellow, C.pink), burstTexture(2, '#ffffff', C.yellow)];

  const around = (kit, n, x, y, z, { min = 2, max = 6, up = 3, spread = 0.1, ...o }) => {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = rand(min, max);
      kit.add({ ...o, x: x + rand(-spread, spread), y, z: z + rand(-spread, spread), vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: rand(0.3, 1) * up, size: (o.size || 0.1) * rand(0.6, 1.3), max: (o.life || 0.6) * rand(0.6, 1.2), color: Array.isArray(o.color) ? o.color[i % o.color.length] : o.color });
    }
  };

  return {
    /** A printed firework burst that pops up and is gone: the comic-strip POW. */
    flash(x, y, z, size, { n = Math.floor(Math.random() * 2), life = 0.26 } = {}) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: pictures[n], transparent: true, depthTest: false, rotation: Math.random() * 6 }));
      s.position.set(x, y, z);
      s.renderOrder = 5;
      scene.add(s);
      flashes.push({ s, size, life, t: 0 });
    },
    sparks: (x, y, z, n, o = {}) => around(shards, n, x, y, z, { size: 0.09, up: 5, max: 7, life: 0.5, color: [C.yellow, '#ffffff', C.red], floor: 0.05, ...o }),
    smoke: (x, y, z, n, o = {}) => around(puffs, n, x, y, z, { min: 0.2, max: 1.8, up: 2, g: -1.5, drag: 2, size: 0.5, grow: 1.1, life: 1, color: ['#ffffff', '#e4e1ea'], ...o }),
    scraps: (x, y, z, n, colors, o = {}) => around(scraps, n, x, y, z, { min: 2, max: 7, up: 9, size: 0.2, life: 1.6, color: colors, floor: 0.06, spread: 0.4, ...o }),
    splash(x, y, z) {
      around(shards, 46, x, y, z, { min: 0.6, max: 4.4, up: 11, size: 0.17, life: 1.1, spread: 0.6, color: [C.oil, '#ffdc7a', '#ffffff'] });
      around(puffs, 9, x, y + 0.3, z, { min: 0.4, max: 2, up: 3, g: -2, drag: 1.5, size: 0.7, grow: 1.2, life: 1.3, color: ['#ffffff'] });
    },
    update(dt) {
      for (const k of [shards, puffs, scraps]) k.update(dt);
      for (let i = flashes.length - 1; i >= 0; i--) {
        const f = flashes[i];
        f.t += dt;
        if (f.t > f.life) {
          scene.remove(f.s);
          f.s.material.dispose();
          flashes.splice(i, 1);
          continue;
        }
        const a = f.t / f.life;
        f.s.scale.setScalar(f.size * (a < 0.35 ? 0.4 + (a / 0.35) * 0.6 : 1));
        f.s.material.opacity = a < 0.7 ? 1 : 1 - (a - 0.7) / 0.3;
      }
    },
  };
}
