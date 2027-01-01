import { rng } from './space.js';

// The building kit: turns "a stepped-gable house here" into a flat list of shapes that view.js inks.
// Only the two sides that face the viewer (+x and +z) ever get windows.

export const INKS = {
  ink: '#17130f', snow: '#f6f9fd', drift: '#dfe8f4', road: '#97a5bd', pave: '#d3dcea', ice: '#bfe0ec', sea: '#2f6f9f', sand: '#e9d6a6',
  red: '#d3261c', blue: '#1d3fa6', yellow: '#ffc31f', green: '#0a6847', pink: '#ffa3bf', paper: '#ffffff',
  brick: '#b24a34', wood: '#b98350', dark: '#3a3f55', glass: '#34466f', steel: '#a9b4c6', pine: '#1f5b48', orange: '#ee7524',
};
const C = INKS;
const FRONTS = ['#b8432f', '#8c302b', '#d4694c', '#33548f', '#3d7a6a', '#e3a2ae', '#5c4d7c', '#ccd6e4', '#7b4232', '#d9b27c', '#24405f', '#9fb9a0'];
const TILES = ['#8b3a2f', '#4a5068', '#a5523b', '#5d6478'];

export class Kit {
  constructor(seed) {
    this.shapes = [];
    this.solid = []; // boxes that block the view of a person
    this.r = rng(seed);
  }

  /** x and z are the centre, y the underside. */
  box(x, y, z, w, h, d, c, o = {}) {
    this.shapes.push({ k: 'box', x, y, z, w, h, d, c, ry: o.ry || 0, line: o.line ?? 1 });
    if (o.solid ?? (h > 1.4 && w * d > 0.5)) this.block(x, y, z, w, h, d);
    return this;
  }

  block(x, y, z, w, h, d) {
    this.solid.push([x - w / 2, y, z - d / 2, x + w / 2, y + h, z + d / 2]);
  }

  /** Pitched roof with its ridge along `axis`. */
  roof(x, y, z, w, h, d, axis, c, o = {}) {
    this.shapes.push({ k: 'roof', x, y, z, w, h, d, axis, c, line: 1 });
    if (o.solid !== false) for (const s of [0, 1, 2]) { // three shrinking boxes come close to a slope
      const k = 1 - s / 3;
      this.block(x, y + (h * s) / 3, z, axis === 'x' ? w : w * k, h / 3, axis === 'x' ? d * k : d);
    }
    return this;
  }

  /** Upright cylinder, or a cone with r2 = 0. */
  rod(x, y, z, r, h, c, o = {}) {
    this.shapes.push({ k: 'rod', x, y, z, r, r2: o.r2 ?? r, h, c, seg: o.seg || 14, line: o.line ?? 1 });
    if (o.solid ?? (r > 0.5 && h > 1.4)) this.block(x, y, z, r * 1.7, h, r * 1.7);
    return this;
  }

  ball(x, y, z, r, c, o = {}) {
    this.shapes.push({ k: 'ball', x, y, z, r, sy: o.sy || 1, c, line: o.line ?? 1 });
    if (o.solid ?? r > 0.8) this.block(x, y - r * (o.sy || 1) * 0.8, z, r * 1.6, r * 1.6 * (o.sy || 1), r * 1.6);
    return this;
  }

  /** Any flat four-cornered face; `line` inks its rim. */
  quad(p, c, line = 0) {
    this.shapes.push({ k: 'quad', p, c, line });
    return this;
  }

  /** A patch of ground. */
  flat(x0, z0, x1, z1, c, y = 0.02, line = 0) {
    return this.quad([[x0, y, z0], [x0, y, z1], [x1, y, z1], [x1, y, z0]], c, line);
  }

  disc(x, z, r, c, y = 0.03, line = 1) {
    this.shapes.push({ k: 'disc', x, y, z, r, c, line });
    return this;
  }

  line(...points) {
    for (let i = 1; i < points.length; i++) this.shapes.push({ k: 'line', a: points[i - 1], b: points[i] });
    return this;
  }

  // ---------- on a wall ----------
  // face 'x' looks to +x and stands at x = at; face 'z' looks to +z. `u` runs along the wall, `n` out of it.

  on(face, at) {
    const flip = face === 'x';
    return {
      box: (u, y, n, du, h, dn, c, o) => (flip ? this.box(at + n, y, u, dn, h, du, c, o) : this.box(u, y, at + n, du, h, dn, c, o)),
      quad: (u, y, du, h, c, line = 0, n = 0.03) => {
        const [a, b] = [u - du / 2, u + du / 2];
        const p = [[a, y], [b, y], [b, y + h], [a, y + h]].map(([s, v]) => (flip ? [at + n, v, s] : [s, v, at + n]));
        return this.quad(flip ? p.reverse() : p, c, line);
      },
      text: (u, y, du, h, text, bg, fg, n = 0.1) => {
        const [a, b] = [u - du / 2, u + du / 2];
        // Reads left to right on screen: along +x on a z wall, along -z on an x wall.
        const p = [[a, y], [b, y], [b, y + h], [a, y + h]].map(([s, v]) => (flip ? [at + n, v, 2 * u - s] : [s, v, at + n]));
        this.shapes.push({ k: 'text', p, text, bg, fg, ratio: du / h });
        return this;
      },
    };
  }

  window(w, u, y, du = 0.95, h = 1.35, frame = C.paper) {
    w.quad(u, y - 0.1, du + 0.24, h + 0.2, frame, 1, 0.03);
    w.quad(u, y, du, h, this.r.chance(0.22) ? '#ffe3a1' : C.glass, 0, 0.05);
    w.quad(u, y, 0.09, h, frame, 0, 0.06);
    w.box(u, y - 0.2, 0.1, du + 0.35, 0.1, 0.2, C.snow, { solid: false });
  }

  door(w, u, c, h = 2.35) {
    w.quad(u, 0, 1.35, h + 0.2, C.paper, 1, 0.03);
    w.quad(u, 0.05, 1.05, h, c, 1, 0.05);
    w.quad(u, h - 0.45, 0.8, 0.35, '#ffe3a1', 0, 0.06);
    w.box(u, 0, 0.3, 1.5, 0.16, 0.6, C.steel, { solid: false });
  }

  windows(w, u0, u1, y, rows, { cols, gap = 2.7, du = 0.95, h = 1.35, frame } = {}) {
    cols ||= Math.max(1, Math.floor((u1 - u0) / 1.6));
    for (let r = 0; r < rows; r++) for (let i = 0; i < cols; i++) this.window(w, u0 + ((i + 0.5) * (u1 - u0)) / cols, y + r * gap, du, h, frame);
  }

  awning(w, u, y, du, c) {
    const n = Math.max(3, Math.round(du / 0.55));
    for (let i = 0; i < n; i++) w.box(u - du / 2 + ((i + 0.5) * du) / n, y, 0.55, du / n, 0.16, 1.1, i % 2 ? C.paper : c, { solid: false, line: i === 0 || i === n - 1 ? 1 : 0 });
  }

  /** A canal house: u is where its front starts, `at` the front wall. */
  gable(face, u0, at, width, o = {}) {
    const { r } = this;
    const depth = o.depth || 8;
    const floors = o.floors || r.pick([2, 3, 3]);
    const c = o.c || r.pick(FRONTS);
    const h = floors * 2.7 + 0.3;
    const u = u0 + width / 2;
    const w = this.on(face, at);
    w.box(u, 0, -depth / 2, width, h, depth, c);
    const roofH = width * 0.62;
    const tile = r.pick(TILES);
    const mid = at - depth / 2 - 0.2;
    const roof = (y, k, col, solid) => (face === 'x' ? this.roof(mid, y, u, depth - 0.4, roofH * k, width * k, 'x', col, { solid }) : this.roof(u, y, mid, width * k, roofH * k, depth - 0.4, 'z', col, { solid }));
    roof(h, 1, tile, true);
    roof(h + roofH * 0.5 + 0.12, 0.52, C.snow, false);
    // The front rises above the roof in one of the classic shapes.
    const style = o.style || r.pick(['step', 'step', 'neck', 'spout', 'flat', 'bell']);
    const top = (du, y, hh) => w.box(u, y, -0.15, du, hh, 0.5, c, { solid: false });
    const cap = (uu, du, y) => w.box(uu, y, -0.15, du, 0.13, 0.62, C.snow, { solid: false });
    let peak = h;
    if (style === 'step') {
      for (let i = 0; i < 4; i++) {
        const du = width * (1 - i * 0.23);
        top(du, h + i * 0.72, 0.72);
        const next = width * (1 - (i + 1) * 0.23);
        if (i < 3) for (const s of [-1, 1]) cap(u + (s * (du + next)) / 4, (du - next) / 2, h + (i + 1) * 0.72);
        else cap(u, du, h + 4 * 0.72);
      }
      peak = h + 2.9;
    } else if (style === 'neck' || style === 'bell') {
      top(width, h, 0.5);
      cap(u, width, h + 0.5);
      top(width * (style === 'neck' ? 0.46 : 0.62), h + 0.5, 1.7);
      if (style === 'bell') top(width * 0.36, h + 2.2, 0.7);
      peak = h + (style === 'bell' ? 2.9 : 2.2);
      cap(u, width * (style === 'neck' ? 0.6 : 0.46), peak);
    } else if (style === 'flat') {
      top(width, h, 1.1);
      w.box(u, h + 1.1, 0.05, width + 0.3, 0.3, 0.8, C.paper, { solid: false });
      cap(u, width + 0.2, h + 1.4);
    } else {
      const f = face === 'x' ? [at + 0.05, h, u, 0.5, roofH + 0.35, width + 0.1, 'x'] : [u, h, at + 0.05, width + 0.1, roofH + 0.35, 0.5, 'z'];
      this.roof(...f, c, { solid: false });
      peak = h + roofH;
    }
    if (style !== 'flat') this.window(w, u, h + 0.35, 0.8, 1.05);
    if (style !== 'flat' && r.chance(0.6)) w.box(u, peak - 0.45, 0.5, 0.16, 0.16, 1.1, C.dark, { solid: false }); // hoisting beam
    const cols = width > 4.6 ? 3 : 2;
    this.windows(w, u0 + 0.3, u0 + width - 0.3, 3.5, floors - 1, { cols });
    if (o.shop) this.shopfront(w, u, width, o.shop);
    else {
      const s = r.chance(0.5) ? 1 : -1;
      this.door(w, u + s * width * 0.27, r.pick([C.green, C.blue, C.red, C.dark, C.pink]));
      this.window(w, u - s * width * 0.2, 0.75, width * 0.32, 1.5);
    }
    if (r.chance(0.7)) this.chimney(face === 'x' ? mid - 1.5 : u, h + roofH * 0.7, face === 'x' ? u : mid - 1.5);
    return this;
  }

  shopfront(w, u, width, { name, c = C.green, fg = C.paper }) {
    w.quad(u, 0.1, width - 0.5, 2.2, C.paper, 1, 0.03);
    w.quad(u - width * 0.14, 0.5, width * 0.5, 1.7, C.glass, 1, 0.05);
    w.quad(u + width * 0.28, 0.1, width * 0.2, 2.1, c, 1, 0.05);
    this.awning(w, u, 2.3, width - 0.4, c);
    if (name) w.text(u, 2.62, width - 0.5, 0.75, name, c, fg, 0.12);
  }

  chimney(x, y, z) {
    this.box(x, y, z, 0.7, 1.5, 0.7, C.brick, { solid: false });
    this.box(x, y + 1.5, z, 0.85, 0.15, 0.85, C.snow, { solid: false });
    (this.smoke ||= []).push([x, y + 1.7, z]);
  }

  /** Flat-roofed block with windows on both visible sides. */
  slab(x0, z0, x1, z1, floors, c, o = {}) {
    const h = floors * 2.7 + 0.4;
    const [x, z, w, d] = [(x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0];
    this.box(x, 0, z, w, h, d, c);
    this.flat(x0 + 0.35, z0 + 0.35, x1 - 0.35, z1 - 0.35, o.roof || C.snow, h + 0.02, 1);
    if (!o.shop && !o.frame) { // the bits nobody looks at, unless you live above them
      this.box(x0 + 1.6, h, z0 + 1.6, 1.8, 0.9, 1.4, C.steel, { solid: false });
      this.rod(x0 + 1.6, h + 0.9, z0 + 1.6, 0.45, 0.12, C.dark, { solid: false });
      this.box(x1 - 1.9, h, z - 0.6, 1.5, 0.35, 2, C.glass, { solid: false });
      this.rod(x1 - 1.2, h, z0 + 1.1, 0.05, 2.2, C.dark, { seg: 5 });
      for (const y of [1.3, 1.7, 2.1]) this.line([x1 - 1.7, h + y, z0 + 1.1], [x1 - 0.7, h + y, z0 + 1.1]);
    }
    const [a, b] = [this.on('z', z1), this.on('x', x1)];
    const from = o.shop ? 1 : 0;
    const win = { du: o.wide ? 1.7 : 1, h: 1.4, frame: o.frame };
    const per = o.wide ? 2.4 : 1.8;
    this.windows(a, x0 + 0.3, x1 - 0.3, 0.9 + from * 2.7, floors - from, { ...win, cols: Math.max(1, Math.floor(w / per)) });
    this.windows(b, z0 + 0.3, z1 - 0.3, 0.9 + from * 2.7, floors - from, { ...win, cols: Math.max(1, Math.floor(d / per)) });
    return h;
  }

  /** Detached house with a pitched roof; its door is on the z side. */
  cottage(x, z, w, d, c, floors = 1) {
    const h = floors * 2.7 + 0.2;
    this.box(x, 0, z, w, h, d, c);
    const tile = this.r.pick(TILES);
    this.roof(x, h, z, w + 0.6, 2.6, d + 0.6, 'x', tile);
    this.roof(x, h + 1.45, z, w + 0.7, 1.25, (d + 0.6) * 0.5, 'x', C.snow, { solid: false });
    const [a, b] = [this.on('z', z + d / 2), this.on('x', x + w / 2)];
    this.door(a, x - w * 0.28, this.r.pick([C.red, C.green, C.blue, C.pink]));
    this.window(a, x + w * 0.18, 0.8, w * 0.34, 1.4);
    if (floors > 1) this.windows(a, x - w / 2, x + w / 2, 3.5, 1, { cols: 3 });
    this.windows(b, z - d / 2, z + d / 2, 0.9, floors, { cols: 2 });
    this.window(b, z, h + 0.3, 0.8, 0.9);
    this.chimney(x - w * 0.25, h + 1.8, z - d * 0.1);
  }

  // ---------- street furniture ----------

  tree(x, z, s = 1) {
    const { r } = this;
    if (r.chance(0.5)) {
      this.rod(x, 0, z, 0.2 * s, 1 * s, C.wood, { solid: false });
      for (let i = 0; i < 3; i++) this.rod(x, (0.8 + i * 1.05) * s, z, (1.45 - i * 0.36) * s, 1.6 * s, i === 2 ? C.snow : C.pine, { r2: 0, solid: false, seg: 12 });
      this.block(x, 0.8 * s, z, 1.7 * s, 3.2 * s, 1.7 * s);
    } else this.bare(x, z, s);
  }

  /** A winter tree: trunk and a few forked branches with snow on them. */
  bare(x, z, s = 1) {
    const { r } = this;
    this.rod(x, 0, z, 0.17 * s, 2.2 * s, C.wood, { r2: 0.11 * s, seg: 7, solid: false });
    for (let i = 0; i < 6; i++) {
      const a = i * 1.05 + r.in(0, 0.6);
      const b = [x, (1.5 + i * 0.13) * s, z];
      const m = [x + Math.cos(a) * 0.8 * s, (2.5 + i * 0.16) * s, z + Math.sin(a) * 0.8 * s];
      this.line(b, m, [m[0] + Math.cos(a + 0.5) * 0.5 * s, m[1] + 0.7 * s, m[2] + Math.sin(a + 0.5) * 0.5 * s]);
      this.line(m, [m[0] + Math.cos(a - 0.7) * 0.5 * s, m[1] + 0.45 * s, m[2] + Math.sin(a - 0.7) * 0.5 * s]);
      if (i % 2) this.ball(m[0], m[1] + 0.12, m[2], 0.22 * s, C.snow, { sy: 0.5 });
    }
  }

  lamp(x, z) {
    this.rod(x, 0, z, 0.08, 3.1, C.dark, { seg: 6 });
    this.box(x, 3.1, z, 0.42, 0.55, 0.42, '#ffe3a1');
    this.box(x, 3.65, z, 0.56, 0.12, 0.56, C.snow);
  }

  /** Bench whose sitters look along +z (or +x with side 'x'). */
  bench(x, z, side = 'z', c = C.green) {
    const turn = (dx, y, dz, w, h, d, col) => (side === 'z' ? this.box(x + dx, y, z + dz, w, h, d, col) : this.box(x + dz, y, z + dx, d, h, w, col));
    turn(0, 0.42, 0, 2.2, 0.12, 0.6, c);
    turn(0, 0.65, -0.32, 2.2, 0.55, 0.1, c);
    turn(-0.9, 0, 0, 0.12, 0.42, 0.5, C.dark);
    turn(0.9, 0, 0, 0.12, 0.42, 0.5, C.dark);
  }

  stall(x, z, c, name, w = 3.4) {
    this.box(x, 0, z, w, 1.05, 1.7, C.wood);
    for (const s of [-1, 1]) this.rod(x + s * (w / 2 - 0.1), 1.05, z + 0.75, 0.06, 1.75, C.paper, { seg: 6 });
    this.box(x, 1.05, z - 0.75, w, 1.75, 0.15, C.paper, { solid: true });
    const n = Math.round(w / 0.5);
    for (let i = 0; i < n; i++) this.box(x - w / 2 + ((i + 0.5) * w) / n, 2.8, z + 0.1, w / n, 0.2, 2.3, i % 2 ? C.paper : c, { line: i === 0 || i === n - 1 ? 1 : 0, solid: false });
    this.block(x, 2.8, z + 0.1, w, 0.2, 2.3);
    if (name) this.on('z', z + 1.25).text(x, 2.72, w, 0.62, name, c, c === C.yellow ? C.ink : C.paper, 0.06);
  }

  fence(points, c = C.wood, h = 0.8) {
    for (let i = 1; i < points.length; i++) {
      const [[ax, az], [bx, bz]] = [points[i - 1], points[i]];
      const n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / 1.2));
      for (let k = 0; k <= n; k++) this.box(ax + ((bx - ax) * k) / n, 0, az + ((bz - az) * k) / n, 0.13, h, 0.13, c);
      this.box((ax + bx) / 2, h * 0.65, (az + bz) / 2, Math.abs(bx - ax) + 0.08, 0.13, Math.abs(bz - az) + 0.08, c);
    }
  }

  snowman(x, z) {
    this.ball(x, 0.5, z, 0.6, C.paper);
    this.ball(x, 1.3, z, 0.43, C.paper);
    this.ball(x, 1.92, z, 0.3, C.paper);
    this.box(x + 0.17, 1.9, z + 0.17, 0.3, 0.08, 0.3, C.orange, { ry: Math.PI / 4 });
    this.rod(x, 2.15, z, 0.22, 0.36, C.ink, { solid: false });
  }
}
