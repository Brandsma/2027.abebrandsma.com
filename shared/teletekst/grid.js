// A teletext screen: 40 × 25 character cells, eight colours, and block graphics with 2 × 3 pixels per
// cell. Everything sits on that grid, as on the real thing. Drawn on a canvas, so the blocks join up
// without seams at any size.
export const COLS = 40;
export const ROWS = 25;
const INK = { k: '#000000', r: '#ff0000', g: '#00ff00', y: '#ffff00', b: '#0000ff', m: '#ff00ff', c: '#00ffff', w: '#ffffff' };
export const FONT = 'Bedstead';

export class Grid {
  constructor() {
    this.cells = Array.from({ length: COLS * ROWS }, () => ({ ch: ' ', fg: 'w', bg: 'k' }));
  }

  set(row, col, cell) {
    if (row >= 0 && row < ROWS && col >= 0 && col < COLS) this.cells[row * COLS + col] = { ch: ' ', fg: 'w', bg: 'k', ...cell };
  }

  fill(row, col, width, bg, rows = 1) {
    for (let r = 0; r < rows; r++) for (let c = 0; c < width; c++) this.set(row + r, col + c, { bg });
  }

  /** tall = double height: the text takes this row and the next. */
  text(row, col, str, { fg = 'w', bg = 'k', tall = false, flash = false } = {}) {
    [...String(str)].forEach((ch, i) => {
      this.set(row, col + i, { ch, fg, bg, flash, half: tall ? 1 : 0 });
      if (tall) this.set(row + 1, col + i, { ch, fg, bg, flash, half: 2 });
    });
  }

  center(row, str, opts) {
    this.text(row, Math.max(0, Math.floor((COLS - [...str].length) / 2)), str, opts);
  }

  /** Block graphics: `on(x, y)` says whether a pixel is lit; w × h is in cells (2 × 3 pixels each). */
  blocks(row, col, w, h, on, { fg = 'w', bg = 'k' } = {}) {
    for (let r = 0; r < h; r++) {
      for (let c = 0; c < w; c++) {
        let bits = 0;
        for (let i = 0; i < 6; i++) if (on(c * 2 + (i % 2), r * 3 + Math.floor(i / 2))) bits |= 1 << i;
        this.set(row + r, col + c, { bits, fg, bg });
      }
    }
  }
}

/** Breaks text into lines of at most `width` characters. */
export function wrap(text, width) {
  const lines = [''];
  for (const word of String(text).split(/\s+/)) {
    const last = lines[lines.length - 1];
    if (!last) lines[lines.length - 1] = word;
    else if (last.length + 1 + word.length <= width) lines[lines.length - 1] += ` ${word}`;
    else lines.push(word);
  }
  return lines;
}

export const clip = (s, n) => {
  const chars = [...String(s)];
  return chars.length > n ? `${chars.slice(0, n - 1).join('')}…` : chars.join('');
};

/** Draws the top `rows` rows; cells are cw × ch whole device pixels. */
export function drawGrid(ctx, grid, cw, ch, { rows = ROWS, flashOn = true } = {}) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = INK.k;
  ctx.fillRect(0, 0, cw * COLS, ch * ROWS);
  ctx.textBaseline = 'alphabetic';
  ctx.font = `100px ${FONT}, monospace`; // one cell is 60 × 100 at this size, with the baseline at 80
  for (let r = 0; r < Math.min(rows, ROWS); r++) {
    for (let c = 0; c < COLS; c++) {
      const cell = grid.cells[r * COLS + c];
      const [x, y] = [c * cw, r * ch];
      if (cell.bg !== 'k') {
        ctx.fillStyle = INK[cell.bg];
        ctx.fillRect(x, y, cw, ch);
      }
      if (cell.flash && !flashOn) continue;
      ctx.fillStyle = INK[cell.fg];
      if (cell.bits) {
        const xs = [0, Math.round(cw / 2), cw];
        const ys = [0, Math.round(ch / 3), Math.round((ch * 2) / 3), ch];
        for (let i = 0; i < 6; i++) {
          if (!(cell.bits & (1 << i))) continue;
          const [px, py] = [i % 2, Math.floor(i / 2)];
          ctx.fillRect(x + xs[px], y + ys[py], xs[px + 1] - xs[px], ys[py + 1] - ys[py]);
        }
      } else if (cell.ch !== ' ' && cell.ch !== undefined) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(x, y, cw, ch);
        ctx.clip();
        ctx.translate(x, cell.half === 2 ? y - ch : y);
        ctx.scale(cw / 60, (cell.half ? 2 * ch : ch) / 100);
        ctx.fillText(cell.ch, 0, 80);
        ctx.restore();
      }
    }
  }
}

// 5 × 7 letters for the page banners, one string per row. Only what the banners use.
const LETTERS = {
  A: '01110 10001 10001 11111 10001 10001 10001', B: '11110 10001 10001 11110 10001 10001 11110',
  D: '11110 10001 10001 10001 10001 10001 11110', E: '11111 10000 10000 11110 10000 10000 11111',
  G: '01110 10001 10000 10111 10001 10001 01110', H: '10001 10001 10001 11111 10001 10001 10001',
  I: '01110 00100 00100 00100 00100 00100 01110', L: '10000 10000 10000 10000 10000 10000 11111',
  N: '10001 11001 11001 10101 10011 10011 10001', P: '11110 10001 10001 11110 10000 10000 10000',
  R: '11110 10001 10001 11110 10100 10010 10001', S: '01111 10000 10000 01110 00001 00001 11110',
  T: '11111 00100 00100 00100 00100 00100 00100', U: '10001 10001 10001 10001 10001 10001 01110',
  V: '10001 10001 10001 10001 10001 01010 00100', W: '10001 10001 10001 10101 10101 11011 10001',
  0: '01110 10001 10001 10001 10001 10001 01110', 2: '01110 10001 00001 00110 01000 10000 11111',
  7: '11111 00001 00010 00010 00100 00100 00100', ' ': '00000 00000 00000 00000 00000 00000 00000',
};
const ROWS_OF = Object.fromEntries(Object.entries(LETTERS).map(([k, v]) => [k, v.split(' ')]));

/** A word in block letters: three cells wide per letter, three rows high. */
export function banner(grid, row, col, word, opts) {
  const letters = [...word].map((l) => ROWS_OF[l] || ROWS_OF[' ']);
  grid.blocks(row, col, letters.length * 3, 3, (x, y) => letters[Math.floor(x / 6)]?.[y - 1]?.[x % 6] === '1', opts);
}
