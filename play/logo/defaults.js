// The logos everybody starts with: simple drawings made with the editor's own brushes, symbols and colours,
// so they can be opened and changed there. The server turns them into SVG, which also works for bots.
import { SYMBOLS } from './symbols.js';

export const PALETTE = [
  { name: 'Black', hex: '#17130f' },
  { name: 'White', hex: '#ffffff' },
  { name: 'Red', hex: '#d3261c' },
  { name: 'Yellow', hex: '#ffc31f' },
  { name: 'Blue', hex: '#1d3fa6' },
];
const [BLACK, WHITE, RED, YELLOW, BLUE] = [0, 1, 2, 3, 4];
const [THIN, MEDIUM, THICK] = [10, 24, 56];

const line = (c, w, ...p) => ({ c, w, p });
const lines = (c, w, ...list) => list.map((p) => line(c, w, ...p));
const dot = (c, x, y) => line(c, THICK, [x, y]);
const symbol = (id, c, x, y, s, r = 0) => ({ id, c, x, y, s, r });
/** Part of a circle, in degrees clockwise from the right, a little wobbly like a real finger. */
const arc = (c, w, x, y, r, from, to) => {
  const n = Math.max(6, Math.ceil(Math.abs(to - from) / 15));
  return line(c, w, ...Array.from({ length: n + 1 }, (_, i) => {
    const a = ((from + ((to - from) * i) / n) * Math.PI) / 180;
    const wobble = r * (1 + 0.025 * Math.sin(a * 2 + x));
    return [Math.round(x + Math.cos(a) * wobble), Math.round(y + Math.sin(a) * wobble)];
  }));
};
const ring = (c, w, x, y, r) => arc(c, w, x, y, r, -100, 268);
/** Coloured in with the thick brush. */
const disc = (c, x, y, r) => {
  const out = [];
  for (let d = r - THICK / 2; d > 0; d -= 40) out.push(ring(c, THICK, x, y, d));
  return [...out, dot(c, x, y)];
};
const rays = (c, w, x, y, r0, r1, n, off = 0) => Array.from({ length: n }, (_, i) => {
  const a = ((i + off) / n) * Math.PI * 2;
  return line(c, w, ...[r0, r1].map((r) => [Math.round(x + Math.cos(a) * r), Math.round(y + Math.sin(a) * r)]));
});
const spiral = (c, w, x, y, r, turns) => line(c, w, ...Array.from({ length: turns * 16 + 1 }, (_, i) => {
  const a = (i / 16) * Math.PI * 2;
  const d = (r * i) / (turns * 16);
  return [Math.round(x + Math.cos(a) * d), Math.round(y + Math.sin(a) * d)];
}));
const logo = (bg, ...items) => ({ bg, items: items.flat() });

export const DEFAULT_LOGOS = {
  smiley: logo(YELLOW, dot(BLACK, 180, 195), dot(BLACK, 332, 195), arc(BLACK, MEDIUM, 256, 250, 130, 15, 165)),
  cyclops: logo(BLUE, disc(WHITE, 256, 195, 100), dot(BLACK, 268, 205), arc(WHITE, MEDIUM, 256, 270, 125, 40, 140)),
  cat: logo(BLACK, lines(YELLOW, MEDIUM, [[110, 235], [130, 90]], [[130, 90], [220, 150]], [[292, 150], [382, 90]], [[382, 90], [402, 235]]),
    dot(YELLOW, 185, 240), dot(YELLOW, 327, 240), arc(WHITE, THIN, 226, 320, 30, 0, 150), arc(WHITE, THIN, 286, 320, 30, 180, 30),
    lines(WHITE, THIN, [[150, 310], [50, 290]], [[150, 340], [55, 360]], [[362, 310], [462, 290]], [[362, 340], [457, 360]])),
  heart: logo(RED, line(WHITE, THICK, [256, 400], [150, 300], [100, 210], [140, 130], [215, 130], [256, 200]), line(WHITE, THICK, [256, 200], [297, 130], [372, 130], [412, 210], [362, 300], [256, 400])),
  sun: logo(BLUE, disc(YELLOW, 256, 256, 105), rays(YELLOW, MEDIUM, 256, 256, 145, 205, 10)),
  house: logo(WHITE, lines(BLUE, MEDIUM, [[140, 240], [140, 400]], [[140, 400], [372, 400]], [[372, 400], [372, 240]]), lines(RED, THICK, [[90, 250], [256, 110]], [[256, 110], [422, 250]]),
    line(BLACK, THICK, [256, 370], [256, 330]), line(BLACK, MEDIUM, [355, 150], [355, 90])),
  fish: logo(YELLOW, arc(BLUE, MEDIUM, 225, 330, 165, 215, 325), arc(BLUE, MEDIUM, 225, 182, 165, 35, 145), lines(BLUE, MEDIUM, [[360, 256], [440, 170]], [[440, 170], [440, 342]], [[440, 342], [360, 256]]),
    line(BLACK, MEDIUM, [155, 240]), arc(BLUE, THIN, 200, 256, 60, -45, 45)),
  flower: logo(WHITE, line(BLACK, MEDIUM, [256, 230], [262, 350], [250, 480]), rays(RED, THICK, 256, 200, 60, 95, 6), disc(YELLOW, 256, 200, 48), line(BLACK, MEDIUM, [258, 410], [320, 390], [350, 340])),
  boat: logo(WHITE, lines(RED, MEDIUM, [[270, 90], [270, 290]], [[270, 90], [400, 270]], [[400, 270], [270, 270]]), line(BLACK, THICK, [130, 325], [190, 350], [320, 350], [385, 325]),
    line(BLUE, MEDIUM, [20, 410], [80, 440], [140, 405], [200, 440], [260, 405], [320, 440], [380, 405], [440, 440], [500, 405])),
  star: logo(BLACK, lines(YELLOW, MEDIUM, [[256, 75], [360, 400]], [[360, 400], [85, 200]], [[85, 200], [427, 200]], [[427, 200], [152, 400]], [[152, 400], [256, 75]])),
  snowman: logo(BLUE, disc(WHITE, 256, 385, 110), disc(WHITE, 256, 225, 78), symbol('top-hat', BLACK, 256, 110, 150), line(BLACK, MEDIUM, [228, 210]), line(BLACK, MEDIUM, [284, 210]),
    line(RED, MEDIUM, [256, 238], [300, 248]), line(BLACK, MEDIUM, [256, 350]), line(BLACK, MEDIUM, [256, 410])),
  rainbow: logo(WHITE, arc(RED, THICK, 256, 370, 215, 180, 360), arc(YELLOW, THICK, 256, 370, 157, 180, 360), arc(BLUE, THICK, 256, 370, 99, 180, 360)),
  bolt: logo(YELLOW, lines(BLACK, THICK, [[310, 80], [180, 265]], [[180, 265], [330, 245]], [[330, 245], [205, 430]])),
  ladybird: logo(RED, disc(BLACK, 256, 70, 115), line(BLACK, MEDIUM, [256, 110], [256, 500]),
    dot(BLACK, 160, 235), dot(BLACK, 352, 235), dot(BLACK, 165, 365), dot(BLACK, 347, 365), line(WHITE, MEDIUM, [215, 110]), line(WHITE, MEDIUM, [297, 110])),
  lolly: logo(WHITE, line(BLACK, MEDIUM, [256, 330], [256, 490]), disc(YELLOW, 256, 205, 145), spiral(RED, MEDIUM, 256, 205, 135, 3)),
  robot: logo(WHITE, lines(BLUE, MEDIUM, [[125, 170], [387, 170]], [[387, 170], [387, 390]], [[387, 390], [125, 390]], [[125, 390], [125, 170]], [[256, 170], [256, 95]]),
    dot(RED, 256, 85), dot(BLACK, 200, 245), dot(BLACK, 312, 245), line(BLACK, MEDIUM, [190, 330], [215, 345], [240, 325], [270, 345], [295, 325], [322, 340])),
  duck: logo(BLUE, symbol('plastic-duck', YELLOW, 256, 225, 310), line(WHITE, MEDIUM, [20, 385], [80, 415], [140, 380], [200, 415], [260, 380], [320, 415], [380, 380], [440, 415], [500, 380])),
  cool: logo(RED, symbol('sunglasses', BLACK, 256, 205, 370), arc(WHITE, MEDIUM, 256, 260, 125, 20, 130)),
  king: logo(BLUE, symbol('queen-crown', YELLOW, 256, 130, 230), dot(WHITE, 185, 280), dot(WHITE, 327, 280), arc(WHITE, MEDIUM, 256, 310, 100, 20, 160)),
  gent: logo(WHITE, symbol('top-hat', BLACK, 256, 120, 230), line(BLUE, THICK, [190, 262]), line(BLUE, THICK, [322, 262]), line(BLACK, THICK, [256, 340], [205, 365], [150, 340]), line(BLACK, THICK, [256, 340], [307, 365], [362, 340]), line(RED, MEDIUM, [225, 425], [287, 425])),
  ufo: logo(BLACK, symbol('ufo', WHITE, 256, 256, 320), line(YELLOW, MEDIUM, [110, 130]), line(YELLOW, MEDIUM, [400, 110]), line(YELLOW, MEDIUM, [75, 290]), line(YELLOW, MEDIUM, [440, 270])),
  firework: logo(BLACK, rays(YELLOW, MEDIUM, 256, 256, 60, 200, 8), rays(RED, MEDIUM, 256, 256, 90, 160, 8, 0.5), dot(WHITE, 256, 256)),
  noughts: logo(WHITE, lines(BLUE, MEDIUM, [[200, 90], [200, 422]], [[312, 90], [312, 422]], [[90, 200], [422, 200]], [[90, 312], [422, 312]]),
    lines(RED, MEDIUM, [[228, 228], [284, 284]], [[284, 228], [228, 284]], [[340, 116], [385, 170]], [[385, 116], [340, 170]]), ring(BLACK, MEDIUM, 145, 145, 28), ring(BLACK, MEDIUM, 367, 367, 28)),
  balloon: logo(YELLOW, line(BLACK, THIN, [256, 320], [240, 380], [272, 430], [250, 500]), disc(RED, 256, 200, 125), line(RED, MEDIUM, [240, 335], [272, 335]), arc(WHITE, MEDIUM, 256, 200, 80, 190, 250)),
};

const byId = Object.fromEntries(SYMBOLS.map((s) => [s.id, s]));
const deg = (r) => (r * 180) / Math.PI;

function itemSvg(it) {
  const color = PALETTE[it.c].hex;
  if (it.id) return `<path fill="${color}" transform="translate(${it.x} ${it.y}) rotate(${deg(it.r)}) scale(${it.s / 512}) translate(-256 -256)" d="${byId[it.id].path}"/>`;
  const { p } = it;
  let d = `M${p[0]}`;
  for (let i = 1; i < p.length - 1; i++) d += `Q${p[i]} ${(p[i][0] + p[i + 1][0]) / 2} ${(p[i][1] + p[i + 1][1]) / 2}`;
  const end = p.at(-1);
  return `<path fill="none" stroke="${color}" stroke-width="${it.w}" stroke-linecap="round" stroke-linejoin="round" d="${d}L${end[0] + (p.length === 1 ? 0.1 : 0)} ${end[1]}"/>`;
}

/** The same picture as the editor draws, as an SVG file. */
export const logoSvg = ({ bg, items }) => `<svg xmlns="http://www.w3.org/2000/svg" width="384" height="384" viewBox="0 0 512 512"><clipPath id="c"><circle cx="256" cy="256" r="256"/></clipPath><g clip-path="url(#c)"><path fill="${PALETTE[bg].hex}" d="M0 0h512v512H0z"/>${items.map(itemSvg).join('')}</g></svg>`;

export const defaultLogoUrl = (id) => `/logos/${id}.svg`;

/**
 * The default logos these players have: everybody has their own. Somebody with a drawing leaves theirs free, and when
 * there are more players than logos none is taken. `players` can be the server's or the ones a phone gets.
 */
export function takenLogos(players) {
  const taken = new Set(players.filter((p) => !p.logo || p.logo === defaultLogoUrl(p.preset)).map((p) => p.preset));
  return taken.size < Object.keys(DEFAULT_LOGOS).length ? taken : new Set();
}

/** A random one that is still free. */
export function freeLogo(players) {
  const taken = takenLogos(players);
  const free = Object.keys(DEFAULT_LOGOS).filter((id) => !taken.has(id));
  return free[Math.floor(Math.random() * free.length)];
}
