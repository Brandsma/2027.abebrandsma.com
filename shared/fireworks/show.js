// Draws fireworks on a transparent canvas. A star's position is a formula of its age (drag and gravity), so
// nothing is simulated and a tail is just the same formula a moment earlier. Lengths are in canvas heights.
import { drawLogo } from '../ui.js';
import { MATERIALS, recipe } from './mix.js';

const TAU = Math.PI * 2;
const RISE = 1.15; // seconds
const DRAG = 2.7;
const MAX_BURNING = 18; // more than this wait their turn
const MAX_WAITING = 20;
const GOLD = MATERIALS.Fe.color;
const SILVER = MATERIALS.Ti.color;
const rnd = (a, b) => a + Math.random() * (b - a);

/** Stars spread evenly over a sphere, seen from the side. */
function sphere(n, speed, life) {
  const turn = Math.random() * TAU;
  return Array.from({ length: n }, (_, i) => {
    const z = 1 - (2 * i + 1) / n;
    const r = Math.sqrt(1 - z * z);
    const a = turn + i * 2.39996;
    const v = speed * rnd(0.9, 1.06);
    return { vx: Math.cos(a) * r * v, vy: z * v, life: life * rnd(0.72, 1), phase: Math.random() };
  });
}

function burst(mix, x, y, size) {
  const r = recipe(mix);
  const life = 1.7 + r.willow * 0.4;
  const speed = (0.17 + 0.17 * r.power) * size * DRAG;
  const groups = [{ color: r.color, stars: sphere(Math.round(44 + 70 * r.power), speed, life) }];
  if (r.heart) groups.push({ color: r.heart, stars: sphere(26, speed * 0.45, life * 0.85) });
  const main = groups[0].stars;
  const forks = main.slice().sort(() => Math.random() - 0.5).slice(0, r.fork * 14).map((s) => ({
    s, at: rnd(0.3, 0.75), arms: Array.from({ length: 4 }, () => ({ a: Math.random() * TAU, d: rnd(0.025, 0.06) * size })),
  }));
  const pops = main.slice(0, r.crackle * 22).map((s) => ({ s, at: s.life * rnd(0.55, 0.98), a: Math.random() * TAU }));
  return { ...r, x, y, size, life, groups, forks, pops, fall: (0.05 + 0.035 * r.willow) * size, tail: 0.17 + r.willow * 0.32 };
}

function at(b, s, t) {
  const k = (1 - Math.exp(-DRAG * t)) / DRAG;
  return [b.x + s.vx * k, b.y + s.vy * k + b.fall * t * t * 0.5 + b.fall * 0.4 * t];
}

export class FireworkShow {
  constructor(canvas) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d');
    this.items = [];
    this.waiting = [];
    this.raf = null;
    this.resizer = new ResizeObserver(() => this.resize());
    this.resizer.observe(canvas);
    this.resize();
  }

  resize() {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    const scale = Math.min(devicePixelRatio || 1, 2, 2000 / Math.max(w, 1)); // a 4K TV doesn't need 4K sparks
    this.canvas.width = Math.max(1, w * scale);
    this.canvas.height = Math.max(1, h * scale);
    this.H = this.canvas.height;
    this.aspect = this.canvas.width / this.canvas.height;
  }

  /** A shell with the player's face on it climbs from the bottom and explodes. */
  launch(mix, player, { onRise, onBurst } = {}) {
    if (this.waiting.length >= MAX_WAITING) return;
    this.waiting.push({ mix, player, onRise, onBurst });
    this.start();
  }

  /** A few plain sparks at a point in CSS pixels, the same for every material. */
  pinch(x, y) {
    const b = burst(['Na'], x / this.canvas.clientHeight, y / this.canvas.clientHeight, 1);
    b.groups[0].stars.length = 34;
    b.groups[0].stars.forEach((s) => (s.life *= 0.6));
    b.groups[0].color = SILVER;
    b.small = true;
    this.items.push({ t0: performance.now(), burst: b });
    this.start();
  }

  start() {
    this.raf ??= requestAnimationFrame((now) => this.frame(now));
  }

  stop() {
    cancelAnimationFrame(this.raf);
    this.resizer.disconnect();
    this.items = this.waiting = [];
  }

  frame(now) {
    this.raf = null;
    const { g, H } = this;
    if (this.waiting.length && this.items.length < MAX_BURNING && !(now - this.lastLaunch < 120)) {
      const w = this.waiting.shift();
      const x = rnd(0.1, 0.9) * this.aspect;
      this.items.push({ ...w, t0: now, x, from: x + rnd(-0.12, 0.12), y: rnd(0.2, 0.5) });
      this.lastLaunch = now;
      w.onRise?.((x / this.aspect) * 2 - 1);
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, this.canvas.width, H);
    g.setTransform(H, 0, 0, H, 0, 0);
    g.lineCap = 'round';
    this.items = this.items.filter((it) => {
      let t = Math.max(0, now - it.t0) / 1000;
      if (!it.burst) {
        if (t < RISE) {
          this.drawRise(it, t);
          return true;
        }
        it.burst = burst(it.mix, it.x, it.y, 1);
        it.burst.side = (it.x / this.aspect) * 2 - 1; // left or right, for the sound
        it.t0 += RISE * 1000;
        t -= RISE;
        it.onBurst?.(it.burst);
      }
      this.drawBurst(it.burst, t);
      return t < it.burst.life + 0.3;
    });
    g.globalAlpha = 1;
    if (this.items.length || this.waiting.length) this.start();
  }

  drawRise(it, t) {
    const { g } = this;
    const pos = (s) => {
      const k = 1 - (1 - Math.max(0, s) / RISE) ** 2;
      return [it.from + (it.x - it.from) * k, 1.08 + (it.y - 1.08) * k];
    };
    g.globalCompositeOperation = 'lighter';
    g.fillStyle = GOLD;
    for (let i = 0; i < 26; i++) {
      const back = Math.random() ** 1.5 * 0.42;
      const [x, y] = pos(t - back);
      g.globalAlpha = 1 - back / 0.45;
      g.beginPath();
      g.arc(x + rnd(-1, 1) * (0.003 + back * 0.03), y + 0.03 + rnd(0, 0.02), rnd(0.001, 0.0028), 0, TAU);
      g.fill();
    }
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    const [x, y] = pos(t);
    if (it.player) drawLogo(g, it.player, x, y, 0.075);
  }

  drawBurst(b, t) {
    const { g } = this;
    g.globalCompositeOperation = 'lighter';
    const w = b.small ? 0.004 : 0.0034;

    const glow = 0.3 + 0.12 * b.strobe;
    if (!b.small && t < glow) {
      const r = (0.13 + 0.07 * b.strobe) * (0.6 + t / glow);
      const light = g.createRadialGradient(b.x, b.y, 0, b.x, b.y, r);
      light.addColorStop(0, '#ffffff');
      light.addColorStop(0.25, b.color);
      light.addColorStop(1, `${b.color}00`);
      g.globalAlpha = (1 - t / glow) * 0.8;
      g.fillStyle = light;
      g.fillRect(b.x - r, b.y - r, r * 2, r * 2);
    }

    const fade = Math.min(1, Math.max(0, (b.life - t) / (b.life * 0.45)));
    for (const { color, stars } of b.groups) {
      const burning = stars.filter((s) => t < s.life);
      const tail = (length, steps, width, alpha, style) => {
        g.beginPath();
        for (const s of burning) {
          g.moveTo(...at(b, s, t));
          for (let i = 1; i <= steps; i++) g.lineTo(...at(b, s, Math.max(0, t - (length * i) / steps)));
        }
        g.lineWidth = width;
        g.globalAlpha = alpha * fade;
        g.strokeStyle = style;
        g.stroke();
      };
      if (b.willow) tail(b.tail, 8, w * 0.6, 0.55, MATERIALS.C.color);
      tail(b.tail * 0.6, 3, w * 0.8, 0.45, color);
      tail(0.05, 1, w * 1.5, 1, color);
      tail(0.012, 1, w * 0.7, 0.8, '#ffffff');
    }

    const main = b.groups[0].stars;
    if (b.glitter) {
      g.fillStyle = SILVER;
      g.beginPath();
      for (const s of main) {
        if (t > s.life + 0.2) continue;
        for (let i = 0; i < b.glitter; i++) {
          if (Math.random() > 0.45) continue;
          const [x, y] = at(b, s, Math.max(0, t - Math.random() * 0.7));
          const r = rnd(0.0008, 0.0026);
          g.moveTo(x + r, y);
          g.arc(x + rnd(-0.006, 0.006), y + rnd(-0.004, 0.008), r, 0, TAU);
        }
      }
      g.globalAlpha = Math.min(1, fade * 1.4);
      g.fill();
    }

    if (b.strobe) {
      g.fillStyle = '#ffffff';
      g.beginPath();
      for (const s of main) {
        // Every star blinks in its own rhythm, so the sky as a whole never flickers.
        if (t < 0.25 || t > s.life || (t * (2.2 + s.phase) + s.phase * 7) % 1 > 0.3) continue;
        const [x, y] = at(b, s, t);
        const r = 0.008 + 0.002 * b.strobe;
        const n = r * 0.16;
        g.moveTo(x, y - r);
        for (const [dx, dy] of [[n, -n], [r, 0], [n, n], [0, r], [-n, n], [-r, 0], [-n, -n]]) g.lineTo(x + dx, y + dy);
        g.closePath();
      }
      g.globalAlpha = Math.min(1, fade * 1.5);
      g.fill();
    }

    if (b.forks.length) {
      g.strokeStyle = GOLD;
      g.lineWidth = w * 0.7;
      for (const f of b.forks) {
        const age = (t - f.at) / 0.55;
        if (age < 0 || age > 1) continue;
        const [x, y] = at(b, f.s, f.at);
        const out = 1 - (1 - age) ** 3;
        g.globalAlpha = 1 - age;
        g.beginPath();
        for (const { a, d } of f.arms) {
          const [ex, ey] = [x + Math.cos(a) * d * out, y + Math.sin(a) * d * out + 0.015 * age * age];
          g.moveTo(x + (ex - x) * 0.45 * age, y + (ey - y) * 0.45 * age);
          g.lineTo(ex, ey);
          for (const side of [-0.6, 0.6]) {
            g.moveTo(ex, ey);
            g.lineTo(ex + Math.cos(a + side) * d * 0.4 * out, ey + Math.sin(a + side) * d * 0.4 * out);
          }
        }
        g.stroke();
      }
    }

    if (b.pops.length) {
      g.strokeStyle = MATERIALS.Bi.color;
      g.lineWidth = w * 0.7;
      for (const p of b.pops) {
        const age = (t - p.at) / 0.13;
        if (age < 0 || age > 1) continue;
        const [x, y] = at(b, p.s, p.at);
        g.globalAlpha = 1 - age * 0.6;
        g.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = p.a + (i * TAU) / 6;
          g.moveTo(x + Math.cos(a) * 0.004, y + Math.sin(a) * 0.004);
          g.lineTo(x + Math.cos(a) * (0.007 + 0.013 * age), y + Math.sin(a) * (0.007 + 0.013 * age));
        }
        g.stroke();
      }
    }
  }
}
