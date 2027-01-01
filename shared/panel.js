// The control box: seven lights and eight controls that each do something else to them. Everyone gets
// the same box. Shared by phones, server (which replays the presses to check them) and bots.
export const LIGHTS = 7;
export const ALL_ON = 2 ** LIGHTS - 1;
export const SWITCHES = ['1', '2', '3', '4'];
export const BUTTONS = ['A', 'B', 'C', 'D'];
export const CONTROLS = [...SWITCHES, ...BUTTONS];
const MAX_PRESSES = 2000;

const shift = (l) => ((l << 1) | (l >> (LIGHTS - 1))) & ALL_ON;
const mirror = (l) => Array.from({ length: LIGHTS }, (_, i) => ((l >> i) & 1) << (LIGHTS - 1 - i)).reduce((a, b) => a | b);
export const count = (l) => Array.from({ length: LIGHTS }, (_, i) => (l >> i) & 1).reduce((a, b) => a + b);

const EFFECTS = {
  shift: { run: shift, text: 'moves every light one place along' },
  mirror: { run: mirror, text: 'turns the whole row around' },
  invert: { run: (l) => l ^ ALL_ON, text: 'flips every light' },
  dud: { run: (l) => l, text: 'does nothing at all' },
};

/** Builds the box for a seed. `moves` is how many presses the shortest solution takes. */
export function makePanel(seed, moves = 4) {
  let s = (seed % 2147483646) + 1;
  const int = (n) => (s = (s * 48271) % 2147483647) % n;
  const shuffle = (a) => a.map((v) => [int(1e6), v]).sort((x, y) => x[0] - y[0]).map((x) => x[1]);
  const masks = [];
  while (masks.length < SWITCHES.length) {
    const m = shuffle([...Array(LIGHTS).keys()]).slice(0, 2 + int(2)).reduce((a, i) => a | (1 << i), 0);
    if (!masks.includes(m)) masks.push(m);
  }
  const buttons = shuffle(Object.keys(EFFECTS));

  /** One press. `st`: { l: lights as bits }. */
  const press = (st, c) => {
    const sw = SWITCHES.indexOf(c);
    if (sw >= 0) return { l: st.l ^ masks[sw] };
    const b = BUTTONS.indexOf(c);
    return b >= 0 ? { l: EFFECTS[buttons[b]].run(st.l) } : st;
  };

  // Every effect can be undone, so walking back from "all on" finds the distance of every state.
  const id = (st) => st.l;
  const states = Array.from({ length: ALL_ON + 1 }, (_, l) => ({ l }));
  const into = states.map(() => []);
  for (const st of states) for (const c of CONTROLS) into[id(press(st, c))].push(id(st));
  const dist = states.map((st) => (st.l === ALL_ON ? 0 : Infinity));
  const queue = states.filter((st) => st.l === ALL_ON).map(id);
  for (let i = 0; i < queue.length; i++) {
    for (const from of into[queue[i]]) {
      if (dist[from] !== Infinity) continue;
      dist[from] = dist[queue[i]] + 1;
      queue.push(from);
    }
  }
  const farthest = Math.max(...dist.filter(Number.isFinite));
  const want = Math.min(moves, farthest);
  const starts = states.filter((st) => dist[id(st)] === want);
  const dim = starts.filter((st) => count(st.l) <= 3);
  const start = (dim.length ? dim : starts)[int((dim.length ? dim : starts).length)];

  const distance = (st) => dist[id(st)];
  const panel = {
    start, press, distance, farthest,
    dud: BUTTONS[buttons.indexOf('dud')],
    best: (st) => CONTROLS.find((c) => distance(press(st, c)) < distance(st)),
    /** The state after a string of presses, from the start. */
    replay: (log) => [...String(log ?? '').slice(0, MAX_PRESSES)].reduce(press, start),
    solution() {
      const out = [];
      for (let st = start; distance(st); st = press(st, out.at(-1))) out.push(panel.best(st));
      return out;
    },
    /** What everything did, for the reveal. */
    manual: () => [
      ...SWITCHES.map((c, i) => [c, `flips lights ${[...Array(LIGHTS).keys()].filter((n) => (masks[i] >> n) & 1).map((n) => n + 1).join(', ').replace(/, (\d)$/, ' and $1')}`]),
      ...BUTTONS.map((c, i) => [c, EFFECTS[buttons[i]].text]),
    ],
  };
  return panel;
}
