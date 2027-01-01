// What the server and the screens have to agree on about the final race. Distances are in horse lengths.
export const RACE_MS = 16000; // start to finish for the winner
export const COURSE = 100; // about 6 lengths a second, like a real race on good ground
export const SEGMENTS = 32;
export const MIN_FIELD = 6; // horses to choose from

export const STABLE = [
  'Midnight Express', 'Auld Lang Shine', 'Sparkler', 'Countdown Kid', 'Resolution Runner', 'Confetti Cannon',
  'Last Oliebol', 'Dry January', 'Champagne Problems', 'Hangover Cure', 'Second Helping', 'Plus One',
];

const SPEED_UP = 0.1; // the first part of the race, getting up to speed

/** Where a horse exactly on the pace is at `t` (0 = start, 1 = finish; it runs on after that). */
const pace = (t) => (COURSE * (t < SPEED_UP ? (t * t) / (2 * SPEED_UP) : t - SPEED_UP / 2)) / (1 - SPEED_UP / 2);

/** Where the nose of this horse is at `t`. */
export function positionAt({ track }, t) {
  if (t <= 0) return 0;
  const x = Math.min(1, t) * SEGMENTS;
  const k = Math.min(SEGMENTS - 1, Math.floor(x));
  const f = x - k;
  // Catmull-Rom, so nobody changes speed with a jerk.
  const [a, b, c, d] = [track[Math.max(0, k - 1)], track[k], track[k + 1], track[Math.min(SEGMENTS, k + 2)]];
  return pace(t) + b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)));
}

/** The field in running order at `t`, leader first, with the position of each. */
export const running = (field, t) => field.map((r) => ({ ...r, at: positionAt(r, t) })).sort((a, b) => b.at - a.at);

const MARGINS = [[0.09, 'a nose'], [0.15, 'a short head'], [0.24, 'a head'], [0.38, 'a neck'], [0.62, 'half a length'], [0.87, 'three-quarters of a length'], [1.25, 'a length']];
/** What a race caller says for a distance. */
export const marginName = (lengths) => MARGINS.find(([max]) => lengths < max)?.[1] ?? `${(Math.round(lengths * 2) / 2).toString().replace('.5', '½')} lengths`;

export const ordinal = (n) => `${n}${[11, 12, 13].includes(n % 100) ? 'th' : { 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th'}`;
