// The parts of Point at It that the TV and the phones share: the rocket, the compass card and the timing of the reveal.

const WORDS = ['north', 'north-north-east', 'north-east', 'east-north-east', 'east', 'east-south-east', 'south-east', 'south-south-east',
  'south', 'south-south-west', 'south-west', 'west-south-west', 'west', 'west-north-west', 'north-west', 'north-north-west'];
export const norm = (d) => ((d % 360) + 360) % 360;
export const windWords = (deg) => WORDS[Math.round(norm(deg) / 22.5) % 16];

const rad = (d) => (d * Math.PI) / 180;
/** The point `r` away from the middle in a compass direction, with y pointing down. */
export const polar = (deg, r) => [Math.sin(rad(deg)) * r, -Math.cos(rad(deg)) * r];

/**
 * The reveal on the TV, in ms: the rockets leave one by one, the furthest off first, and the right one goes last.
 * The phones keep quiet until `done`.
 */
export function showTimes(count) {
  const gap = count > 1 ? Math.min(450, 4500 / count) : 0;
  const fly = 1100;
  const first = 1300; // time for the map to appear
  const answer = first + gap * Math.max(0, count - 1) + (count ? fly + 900 : 0);
  return { first, gap, fly, answer, done: answer + fly + 300 };
}

/** A firework rocket with its nose up, 40 wide and 200 tall, the middle of the nose cone's tip at 0,0. */
export function rocketSvg(p) {
  return `<g class="rk" stroke="#17130f" stroke-width="2.5" stroke-linejoin="round">
    <path class="rk-stick" d="M-3 60h6V196h-6Z" fill="#e3b877"/>
    <path d="M0 2C9 14 17 24 18 34H-18C-17 24-9 14 0 2Z" fill="#ffc31f"/>
    <path d="M-14 34H14V98H-14Z" fill="${p?.color || '#d3261c'}"/>
    <path d="M-14 82H14V90H-14Z" fill="#fff"/>
    <path d="M-9 98H9L6 105H-6Z" fill="#17130f"/>
    ${p?.logo ? `<circle cy="58" r="16" fill="#fff"/><image href="${p.logo}" x="-14.5" y="43.5" width="29" height="29" clip-path="circle(50%)"/>` : ''}
  </g>`;
}

/** A printed compass card, radius 100. */
export function cardSvg() {
  const ticks = Array.from({ length: 72 }, (_, i) => i * 5)
    .map((a) => `<path d="M0-97V${a % 30 ? (a % 10 ? -93.5 : -91) : -88}" transform="rotate(${a})"/>`).join('');
  const numbers = Array.from({ length: 12 }, (_, i) => i * 30).filter((a) => a % 90)
    .map((a) => `<text class="deg" transform="rotate(${a}) translate(0 -80)">${a}</text>`).join('');
  // Every point of the rose has a light and a dark side, like on a sea chart.
  const point = (a, long, wide) => `<g transform="rotate(${a})"><path class="dark" d="M0 0L${-wide}${-wide}L0${-long}Z"/><path class="light" d="M0 0L${wide}${-wide}L0${-long}Z"/></g>`;
  const rose = [45, 135, 225, 315].map((a) => point(a, 50, 8)).join('') + [0, 90, 180, 270].map((a) => point(a, 64, 11)).join('');
  const letters = [['N', 0], ['E', 90], ['S', 180], ['W', 270]]
    .map(([t, a]) => `<text class="wind ${t}" transform="rotate(${a}) translate(0 -75)">${t}</text>`).join('');
  return `<svg class="card" viewBox="-100 -100 200 200" aria-hidden="true"><circle r="98.5"/><g class="ticks">${ticks}</g>${numbers}${rose}${letters}</svg>`;
}
