// Bot Wars: everything you can build with. Shared by the server (validation, fight) and the screens.
//
// The one rule: a bot weighs 100 kg. Whatever you don't spend on parts is bolted on as armour, so
// every choice is a trade against toughness and no build is ever wasted.
//
// A build is { body, drive, mounts: { front, sides, top, back }, driver }. Sizes are in arena units;
// a bot drives towards +z and stands on y = 0. The numbers for damage live in server/battle/sim.js.

export const LIMIT = 100;
export const MOUNTS = ['front', 'sides', 'top', 'back'];
export const MOUNT_NAMES = { front: 'Front', sides: 'Sides', top: 'Top', back: 'Back' };

/** size = [half width, height, half length]; mounts lists where parts can go. */
export const BODIES = {
  doorstop: { name: 'Doorstop', kg: 20, hp: 90, size: [0.9, 0.62, 1.1], mounts: ['sides', 'top', 'back'],
    line: 'The wedge at the front scoops bots up and makes hits slide off.' },
  toolbox: { name: 'Toolbox', kg: 24, hp: 116, size: [0.82, 0.8, 0.98], mounts: ['front', 'sides', 'top', 'back'],
    line: 'Room for parts on every side.' },
  pan: { name: 'Frying pan', kg: 16, hp: 92, size: [0.95, 0.42, 0.95], mounts: ['front', 'top', 'back'],
    line: 'Low and nimble, and it also drives upside down.' },
  fridge: { name: 'Fridge', kg: 30, hp: 142, size: [0.74, 1.55, 0.72], mounts: ['front', 'top', 'back'],
    line: 'Can take a lot of damage, but falls over easily and is slow to get up.' },
};

/** lift = how far the body is off the floor; up = seconds to get back on its feet. */
export const DRIVES = {
  kart: { name: 'Go-kart wheels', kg: 12, speed: 6.4, accel: 15, turn: 4.2, grip: 22, lift: 0.2, up: 2,
    line: 'Fast and turns quickly.' },
  tracks: { name: 'Tank tracks', kg: 22, speed: 4.1, accel: 30, turn: 2.8, grip: 40, lift: 0.16, up: 2.4, steady: 0.5,
    line: 'Slow, but very strong at pushing and hard to throw.' },
  legs: { name: 'Table legs', kg: 17, speed: 4.7, accel: 20, turn: 5, grip: 30, lift: 0.5, up: 0.7, steady: 0.8,
    line: 'Walks, and gets up quickly after a fall.' },
  hover: { name: 'Leaf blower', kg: 7, speed: 7.2, accel: 9, turn: 4.6, grip: 3, lift: 0.24, up: 2, steady: 1.25,
    line: 'Hovers over the floor traps, but slides around a lot.' },
};

/** kg for one part; on the sides you get a pair, for `pair` kg. */
export const PARTS = {
  saw: { name: 'Circular saw', kg: 20, pair: 30, on: ['front', 'sides'], line: 'Hits hard and throws bots up, then needs time to spin up again.' },
  spatula: { name: 'Spatula', kg: 17, on: ['front', 'back'], line: 'Flips bots through the air, and sometimes into the fryer.' },
  burner: { name: 'Weed burner', kg: 14, pair: 22, on: ['front', 'sides'], line: 'Short flame that goes straight through armour.' },
  fork: { name: 'Garden fork', kg: 6, pair: 9, on: ['front', 'sides', 'back'], line: 'Light, and does more damage the harder you ram.' },
  shovel: { name: 'Snow shovel', kg: 9, pair: 14, on: ['front', 'sides', 'back'], line: 'Blocks most damage from that side and shoves bots away.' },
  plunger: { name: 'Plunger', kg: 11, on: ['front', 'top'], line: 'Sticks to a bot and reels it in.' },
  mower: { name: 'Lawnmower', kg: 24, on: ['top'], line: 'Hits everything around you, but misses bots that are lower than you.' },
  hammer: { name: 'Sledgehammer', kg: 19, on: ['top'], line: 'Smashes the bot in front of you, and armour hardly helps against it.' },
  rockets: { name: 'Fireworks', kg: 18, on: ['top'], line: 'Fires rockets at bots far away, but doesn’t work up close.' },
  magnet: { name: 'Magnet', kg: 8, on: ['top', 'back'], line: 'Sticks you to the floor, so you’re very hard to flip or throw.' },
  extinguisher: { name: 'Fire extinguisher', kg: 9, on: ['back'], line: 'Blasts you forward, which works well with a fork or shovel. Also puts out fire.' },
  crackers: { name: 'Firecrackers', kg: 12, on: ['back'], line: 'Drops explosive packs behind you as you drive.' },
};

export const DRIVERS = {
  hothead: { name: 'Hothead', line: 'Charges at the nearest bot and never lets go.' },
  bully: { name: 'Bully', line: 'Picks on damaged bots, hits them extra hard and shoves them to the edge.' },
  chicken: { name: 'Chicken', line: 'Keeps its distance while the others fight, but takes more damage when caught.' },
  homebody: { name: 'Homebody', line: 'Digs in on the middle tiles, where it’s harder to hurt or shift.' },
};

export const partKg = (type, mount) => (type ? (mount === 'sides' ? PARTS[type].pair : PARTS[type].kg) : 0);
export const partsFor = (mount) => Object.keys(PARTS).filter((t) => PARTS[t].on.includes(mount));
export const mountsOf = (build) => BODIES[build.body].mounts;

export function weigh(b) {
  const parts = MOUNTS.reduce((s, m) => s + partKg(b.mounts[m], m), 0);
  const used = BODIES[b.body].kg + DRIVES[b.drive].kg + parts;
  return { body: BODIES[b.body].kg, drive: DRIVES[b.drive].kg, parts, used, armour: LIMIT - used };
}

/** Share of ordinary damage that gets through this much armour. */
export const throughArmour = (kg) => 1 / (1 + Math.max(0, kg) / 32);

export const DEFAULT_BUILD = { body: 'toolbox', drive: 'kart', mounts: { front: 'fork', sides: null, top: 'hammer', back: null }, driver: 'hothead' };

const known = (table, id) => typeof id === 'string' && Object.hasOwn(table, id);

/** Turns anything a phone sends into a legal bot: unknown or misplaced parts go, and so does whatever is too heavy. */
export function cleanBuild(raw) {
  const r = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : DEFAULT_BUILD;
  const b = {
    body: known(BODIES, r.body) ? r.body : DEFAULT_BUILD.body,
    drive: known(DRIVES, r.drive) ? r.drive : DEFAULT_BUILD.drive,
    mounts: { front: null, sides: null, top: null, back: null },
    driver: known(DRIVERS, r.driver) ? r.driver : DEFAULT_BUILD.driver,
  };
  for (const m of mountsOf(b)) {
    const type = r.mounts?.[m];
    if (known(PARTS, type) && PARTS[type].on.includes(m) && weigh(b).armour >= partKg(type, m)) b.mounts[m] = type;
  }
  return b;
}

/** A random bot that makes sense: no combinations we would warn about. */
export function randomBuild(rand = Math.random) {
  let b = throwTogether(rand);
  for (let i = 0; i < 20 && advice(b).warn; i++) b = throwTogether(rand);
  return b;
}

function throwTogether(rand) {
  const pick = (a) => a[Math.floor(rand() * a.length)];
  const b = { body: pick(Object.keys(BODIES)), drive: pick(Object.keys(DRIVES)), mounts: { front: null, sides: null, top: null, back: null }, driver: pick(Object.keys(DRIVERS)) };
  const order = [...mountsOf(b)].sort(() => rand() - 0.5);
  order.forEach((m, i) => {
    if (i > 1 && rand() < 0.5) return;
    const type = pick(partsFor(m));
    if (weigh(b).armour - partKg(type, m) >= 4) b.mounts[m] = type;
  });
  // A bot that can't hurt anybody is no fun to watch.
  if (!armed(b)) {
    if (mountsOf(b).includes('front')) b.mounts.front = 'fork';
    else b.mounts.top = 'hammer';
  }
  return cleanBuild(b);
}

const HARMLESS = ['magnet', 'extinguisher', 'plunger', 'shovel'];
export const armed = (b) => MOUNTS.some((m) => b.mounts[m] && !HARMLESS.includes(b.mounts[m]));
export const topOf = (b) => DRIVES[b.drive].lift + BODIES[b.body].size[1];

/** One line of advice about this combination, the most important thing first. */
export function advice(b) {
  const m = b.mounts;
  const has = (t) => MOUNTS.some((k) => m[k] === t);
  const { armour } = weigh(b);
  if (!armed(b)) return { warn: true, text: 'Nothing on this bot does damage. Add a weapon.' };
  if (m.top === 'mower' && topOf(b) > 1.25) return { warn: true, text: 'This bot is so tall that the lawnmower misses most others.' };
  if (b.driver === 'chicken' && !has('rockets') && !has('crackers')) return { warn: true, text: 'A Chicken stays away, so it needs Fireworks or Firecrackers.' };
  if (m.top === 'rockets' && b.driver !== 'chicken') return { text: 'Fireworks work best with a Chicken, who keeps its distance.' };
  if (m.back === 'crackers' && b.driver === 'homebody') return { warn: true, text: 'Firecrackers drop as you drive, and a Homebody hardly moves.' };
  if (armour < 12) return { text: 'Hits hard, but there is hardly any armour left.' };
  if (has('plunger') && (m.front === 'saw' || m.front === 'spatula' || m.top === 'hammer' || m.top === 'mower')) return { text: 'You can reel bots in with the plunger and then hit them.' };
  if (m.back === 'extinguisher' && (m.front === 'fork' || b.body === 'doorstop')) return { text: 'This one works like a battering ram, so drive straight at them.' };
  if (b.body === 'fridge' && !has('magnet') && b.drive !== 'tracks') return { text: 'This bot tips over easily. A magnet or tracks would help.' };
  if (b.drive === 'hover' && !has('magnet')) return { text: 'Very quick, but one good shove and it slides into the fryer.' };
  if (armour >= 40) return { text: 'Lots of armour. Fire and hammers can still get through.' };
  return { text: 'This bot has no obvious weak spots.' };
}

const PREFIX = { saw: 'Spinning', spatula: 'Flipping', burner: 'Flaming', fork: 'Pointy', shovel: 'Shoving', plunger: 'Clingy', mower: 'Whirling', hammer: 'Smashing', rockets: 'Explosive', magnet: 'Sticky', extinguisher: 'Speedy', crackers: 'Banging' };
/** “Flaming Fridge” */
export function botName(b) {
  const first = ['top', 'front', 'sides', 'back'].map((m) => b.mounts[m]).filter(Boolean).sort((x, y) => PARTS[y].kg - PARTS[x].kg)[0];
  return `${first ? PREFIX[first] : 'Plain'} ${BODIES[b.body].name}`;
}
