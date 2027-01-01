// Tower building: the blocks and the physics. Shared by the phones (which each simulate their own
// tower), the main screen (which only draws, see wood.js) and the server's bots.
// Units: 1 = 10 cm, y points up, the floor is y = 0. A block picked up by a corner hangs from that corner.

export const VIEW_W = 15.2; // width that shows every block at the start
export const FLOOR_W = 22; // there are walls at the ends
export const SETTLE_MS = 5000; // after "hands off", the tower gets this long to stand or fall
const STEP = 1 / 60;
const GRAVITY = 22;
const GRIP = 0.22; // held this close to its middle a block stays level, further out it swings down
const HAND_SPEED = 0.45; // units per step, so a flick can't shoot a block through the tower
const FALL_MIN = 1.2; // losing this much height counts as a collapse

const box = (w, h, x = 0, y = 0) => [[x - w / 2, y - h / 2], [x + w / 2, y - h / 2], [x + w / 2, y + h / 2], [x - w / 2, y + h / 2]];
const bow = (n) => Array.from({ length: n + 1 }, (_, i) => [-Math.cos((Math.PI * i) / n) * 0.9, 0.45 - Math.sin((Math.PI * i) / n) * 0.9]);
const arc = (n) => Array.from({ length: n + 1 }, (_, i) => [Math.cos((Math.PI * i) / n) * 0.55, 0.65 + Math.sin((Math.PI * i) / n) * 0.55]);

/** `parts` are the convex pieces for the physics, `outline` (if not the same) is what gets drawn. */
export const KINDS = [
  { name: 'cube', parts: [box(1.2, 1.2)] },
  { name: 'beam', parts: [box(2.4, 1.2)] },
  { name: 'slab', parts: [box(2.4, 0.6)] },
  { name: 'roof', parts: [[[-1.2, -0.55], [1.2, -0.55], [0, 0.55]]] },
  { name: 'wedge', parts: [[[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6]]] },
  { name: 'column', parts: [box(1.1, 1.85, 0, -0.275), arc(7)], outline: [[-0.55, -1.2], [0.55, -1.2], ...arc(24)] },
  { name: 'ice', parts: [box(1.6, 0.9)], friction: 0.04 },
  { name: 'plank', parts: [box(4.2, 0.4)] },
  {
    name: 'arch', parts: [box(0.5, 1, -0.85, -0.25), box(0.5, 1, 0.85, -0.25), box(2.2, 0.5, 0, 0.5)],
    outline: [[-1.1, -0.75], [-0.6, -0.75], [-0.6, 0.25], [0.6, 0.25], [0.6, -0.75], [1.1, -0.75], [1.1, 0.75], [-1.1, 0.75]],
  },
  {
    name: 'corner', parts: [box(0.7, 1.9, -0.5), box(1, 0.7, 0.35, -0.6)],
    outline: [[-0.85, -0.95], [0.85, -0.95], [0.85, -0.25], [-0.15, -0.25], [-0.15, 0.95], [-0.85, 0.95]],
  },
  { name: 'nut', parts: [Array.from({ length: 6 }, (_, i) => [Math.cos((Math.PI * i) / 3) * 0.8, Math.sin((Math.PI * i) / 3) * 0.8])] },
  { name: 'bowl', parts: [bow(9)], outline: bow(24) }, // flat on top, round below: it rocks
  { name: 'iron', parts: [box(1, 1)], density: 3 },
  { name: 'stick', parts: [box(0.5, 2.2)] },
  { name: 'foot', parts: [[[-1.1, -0.5], [1.1, -0.5], [0.6, 0.5], [-0.6, 0.5]]] },
];
const [CUBE, BEAM, SLAB, ROOF, WEDGE, COLUMN, ICE, PLANK, ARCH, CORNER, NUT, BOWL, IRON, STICK, FOOT] = KINDS.keys();
const NUT_H = 0.8 * Math.sqrt(3);

const CLASSIC = [
  [BEAM, -6, 0.6, 0], [ROOF, -6, 1.75, 0],
  [CUBE, -4.1, 0.6, 0], [CUBE, -4.1, 1.8, 0], [CUBE, -2.8, 0.6, 0], [CUBE, -2.8, 1.8, 0],
  [SLAB, 6, 0.3, 0], [SLAB, 6, 0.9, 0], [COLUMN, 6, 1.75, Math.PI / 2],
  [ICE, 3.95, 0.45, 0], [WEDGE, 3.95, 1.5, 0], [BEAM, 2.4, 1.2, Math.PI / 2],
].map((b, id) => [id, ...b]);

const WILD = [
  [PLANK, -5.2, 0.2, 0], [ARCH, -6.15, 1.15, 0], [SLAB, -6.15, 2.2, 0], [CORNER, -4, 1.35, 0],
  [IRON, -2.4, 0.5, 0], [WEDGE, -2.4, 1.6, 0],
  [STICK, 2.3, 1.1, 0], [NUT, 3.65, NUT_H / 2, 0], [ICE, 3.65, NUT_H + 0.45, 0],
  [FOOT, 5.9, 0.5, 0], [BOWL, 5.9, 1.45, Math.PI],
].map((b, i) => [100 + i, ...b]);

/** How far a block reaches in each direction when turned by `a`. */
export function extent(kind, a) {
  const [c, s] = [Math.cos(a), Math.sin(a)];
  const e = { left: 9, right: -9, low: 9, high: -9 };
  for (const [x, y] of KINDS[kind].parts.flat()) {
    const [px, py] = [x * c - y * s, x * s + y * c];
    e.left = Math.min(e.left, px);
    e.right = Math.max(e.right, px);
    e.low = Math.min(e.low, py);
    e.high = Math.max(e.high, py);
  }
  return e;
}

/** Highest point of any packed block. */
export const topOf = (blocks) => blocks.reduce((m, [, kind, , y, a]) => Math.max(m, y + extent(kind, a).high), 0);
export const cm = (h) => Math.round(h * 10);
const round = (n, unit = 100) => Math.round(n * unit) / unit;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/**
 * The sets of blocks a question can use (`blocks`). Everyone starts with exactly `start` on the floor:
 * [id, kind, x, y, angle], with the middle free. `h` is how high that already is.
 */
export const SETS = Object.fromEntries(Object.entries({ classic: CLASSIC, wild: WILD }).map(([name, start]) => [name, { start, h: Math.round(topOf(start) * 100) / 100 }]));

/** One player's blocks. `pl` is planck, passed in because the browser and Node load it differently. */
export class Tower {
  constructor(pl, saved, set = 'classic') {
    const { start, h } = SETS[set] || SETS.classic;
    this.startH = h;
    this.pl = pl;
    this.world = new pl.World({ gravity: { x: 0, y: -GRAVITY }, allowSleep: true });
    this.floor = this.world.createBody();
    this.floor.createFixture(new pl.Box(FLOOR_W, 1, { x: 0, y: -1 }, 0), { friction: 0.7 });
    for (const side of [-1, 1]) this.floor.createFixture(new pl.Box(1, 60, { x: side * (FLOOR_W / 2 + 1), y: 58 }, 0), { friction: 0 });
    this.hands = new Map(); // finger id -> { joint, block, goal }
    this.stopped = false;
    this.rest = 0;
    this.steps = 0;
    this.blocks = (saved?.b.length === start.length ? saved.b : start).map(([id, kind, x, y, a]) => this.add(id, kind, x, y, a));
    this.falls = saved?.f || [0, 0]; // number of collapses, height lost in the last one
    this.peak = saved?.p || 0; // best height of the whole game
    this.high = 0; // height to compare with to notice a collapse
    this.low = null;
    // The world has no contacts until its first step.
    this.height = saved?.h ?? h;
  }

  add(id, kind, x, y, a) {
    const { pl } = this;
    const body = this.world.createBody({ type: 'dynamic', position: { x, y }, angle: a, angularDamping: 0.6 });
    for (const p of KINDS[kind].parts) {
      body.createFixture(new pl.Polygon(p.map(([px, py]) => ({ x: px, y: py }))), { density: KINDS[kind].density ?? 1, friction: KINDS[kind].friction ?? 0.6, restitution: 0 });
    }
    return { id, kind, body };
  }

  /** The block at a point, or else the nearest one within `slack`: { block, point on the block }. */
  find(x, y, slack = 0) {
    for (let r = 0; r <= slack; r += slack / 3 || 1) {
      for (let i = 0; i < (r ? 16 : 1); i++) {
        const point = { x: x + Math.cos((i * Math.PI) / 8) * r, y: y + Math.sin((i * Math.PI) / 8) * r };
        for (const block of this.blocks) {
          for (let f = block.body.getFixtureList(); f; f = f.getNext()) if (f.testPoint(point)) return { block, point };
        }
      }
    }
    return null;
  }

  /** Takes hold of a block at exactly this spot. */
  grab(finger, x, y, slack) {
    if (this.stopped) return false;
    this.release(finger);
    const hit = this.find(x, y, slack);
    if (!hit) return false;
    const { body } = hit.block;
    const joint = this.world.createJoint(new this.pl.MouseJoint({ maxForce: 9 * GRAVITY * body.getMass(), frequencyHz: 7, dampingRatio: 1 }, this.floor, body, hit.point));
    const grip = this.world.createJoint(new this.pl.FrictionJoint({ maxForce: 0, maxTorque: GRIP * GRAVITY * body.getMass() }, this.floor, body, body.getWorldCenter()));
    body.setAwake(true);
    body.setAngularDamping(11);
    this.hands.set(finger, { joint, grip, block: hit.block, goal: { x, y } });
    this.regrip = true;
    return true;
  }

  move(finger, x, y) {
    const hand = this.hands.get(finger);
    if (hand) hand.goal = { x: clamp(x, -FLOOR_W / 2 + 0.2, FLOOR_W / 2 - 0.2), y: clamp(y, 0.05, 40) };
  }

  release(finger) {
    const hand = this.hands.get(finger);
    if (!hand) return;
    this.hands.delete(finger);
    this.world.destroyJoint(hand.joint);
    this.world.destroyJoint(hand.grip);
    if ([...this.hands.values()].some((o) => o.block === hand.block)) return;
    const { body } = hand.block;
    body.setAngularDamping(0.6);
    // Let go gently: a block put down in a hurry shouldn't fly off.
    const v = body.getLinearVelocity();
    const speed = Math.hypot(v.x, v.y);
    if (speed > 5) body.setLinearVelocity({ x: (v.x * 5) / speed, y: (v.y * 5) / speed });
  }

  /** Hands off: no more touching, the physics carry on. */
  stop() {
    if (this.stopped) return;
    for (const finger of [...this.hands.keys()]) this.release(finger);
    this.stopped = true;
  }

  advance(ms) {
    this.rest = Math.min(this.rest + ms / 1000, 0.25);
    while (this.rest >= STEP) {
      this.rest -= STEP;
      this.tick();
    }
  }

  tick() {
    for (const { joint, goal } of this.hands.values()) {
      const at = joint.getTarget();
      const [dx, dy] = [goal.x - at.x, goal.y - at.y];
      const k = Math.min(1, HAND_SPEED / (Math.hypot(dx, dy) || 1));
      joint.setTarget({ x: at.x + dx * k, y: at.y + dy * k });
    }
    this.world.step(STEP, 8, 4);
    if (this.steps++ % 4 === 0) this.measure();
  }

  /** The height counts blocks that rest, block by block, on the floor. Not the one in your hand. */
  measure() {
    const held = new Set([...this.hands.values()].map((x) => x.block.body));
    const standing = new Set([this.floor]);
    const todo = [this.floor];
    while (todo.length) {
      for (let c = todo.pop().getContactList(); c; c = c.next) {
        if (standing.has(c.other) || held.has(c.other) || !c.contact.isTouching()) continue;
        standing.add(c.other);
        todo.push(c.other);
      }
    }
    let top = 0;
    for (const b of this.blocks) if (standing.has(b.body)) top = Math.max(top, b.body.getPosition().y + extent(b.kind, b.body.getAngle()).high);
    this.height = top;
    this.peak = Math.max(this.peak, top);
    // Taking a block off yourself is no collapse.
    if (this.regrip) [this.high, this.low, this.regrip] = [top, null, false];
    this.high = Math.max(this.high, top);
    if (this.high < this.startH + 0.5 || this.high - top < FALL_MIN) this.low = null;
    else if (this.low === null || top < this.low - 0.1) [this.low, this.lowAt] = [top, this.steps];
    else if (this.steps - this.lowAt > 25) {
      // Reported once it has stopped getting worse.
      this.falls = [this.falls[0] + 1, round(this.high - top)];
      this.high = top;
      this.low = null;
    }
  }

  pack() {
    return this.blocks.map(({ id, kind, body }) => {
      const p = body.getPosition();
      // Precise, because a rebuilt tower has to balance like the original.
      return [id, kind, round(p.x, 1e3), round(p.y, 1e3), round(body.getAngle() % (Math.PI * 2), 1e4)];
    });
  }

  /** What the server and the main screen get to see. */
  snapshot() {
    return { h: round(this.height), p: round(this.peak), b: this.pack(), f: this.falls };
  }
}
