import { h, playerMap } from '/shared/ui.js';
import { elapsed as sinceStart, live, timeLeft } from '/shared/net.js';
import { COLS, FONT, Grid, ROWS, banner, clip, drawGrid, wrap } from '/shared/teletekst/grid.js';
import { KEYS, PAGES } from '/shared/teletekst/pages.js';
import { drawNetherlands } from '/shared/teletekst/netherlands.js';

const SEARCH_MS = 1300; // the page counter runs before the page comes in
const ROW_MS = 28;
const PER_PAGE = 10; // players per subpage in the results
const SUBPAGE_MS = 6000;
const calm = matchMedia('(prefers-reduced-motion: reduce)');

const two = (n) => String(n).padStart(2, '0');
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Rows 0–5: status line, banner and the big yellow line. */
function top(g, state, counter, word, headline) {
  const d = state.question.data;
  const page = PAGES[d.page];
  const now = new Date();
  g.text(0, 1, `P${d.page}`);
  g.text(0, 6, 'QUIZTEKST', { fg: 'y' });
  g.text(0, 16, counter, { fg: counter === String(d.page) ? 'w' : 'g' });
  g.text(0, 20, `${DAYS[now.getDay()]} ${two(now.getDate())} ${MONTHS[now.getMonth()]}`, { fg: 'c' });
  g.text(0, 31, `${two(now.getHours())}:${two(now.getMinutes())}:${two(now.getSeconds())}`, { fg: 'y' });
  g.fill(1, 0, COLS, page.paper, 3);
  banner(g, 1, 1, word, { fg: page.ink, bg: page.paper });
  const n = `${state.question.number}/${state.question.count}`;
  g.text(3, COLS - 1 - n.length, n, { fg: page.paper === 'b' ? 'w' : 'k', bg: page.paper });
  g.text(4, 1, clip(headline, COLS - 2), { fg: 'y', tall: true });
}

/** Rows 22–24: time left, who has answered, what to do. */
function bottom(g, state, left, total) {
  const q = state.question;
  const sec = Math.ceil(left / 1000);
  const fg = sec <= 5 ? 'r' : 'y';
  const width = 34;
  const lit = Math.ceil((left / total) * width * 2);
  g.blocks(22, 1, width, 1, (x, y) => (x < lit ? y < 2 : y === 1 && x % 2 === 0), { fg });
  g.text(22, 36, String(sec).padStart(3), { fg: sec <= 5 ? 'w' : 'y' });
  const status = `${q.answered.length} of ${state.players.length} answered`;
  g.text(23, 1, status, { fg: 'w' });
  if (q.data.options) {
    KEYS.slice(0, q.data.options.length).forEach((k, i) => g.text(24, i * 10, ` ${k.letter} ${k.name}`.padEnd(10), { fg: 'k', bg: k.ink }));
  } else {
    g.fill(24, 0, COLS, 'c');
    g.text(24, 1, 'Type your answer on your phone', { fg: 'k', bg: 'c' });
  }
}

function options(g, d) {
  d.options.forEach((text, i) => {
    const row = 7 + i * 4;
    const { ink, letter } = KEYS[i];
    g.text(row, 1, ` ${letter} `, { fg: 'k', bg: ink, tall: true });
    g.text(row, 5, clip(text, COLS - 5), { fg: ink, tall: true });
  });
}

function guide(g, d, flashing) {
  let row = 7;
  const line = ([time, title]) => {
    g.text(row, 1, time, { fg: 'c' });
    g.text(row, 8, clip(title, COLS - 8));
    row += 1;
  };
  (d.before || []).forEach(line);
  row += 1;
  g.text(row, 1, d.show[0], { fg: 'y', tall: true });
  for (const part of wrap(d.show[1], COLS - 9)) {
    g.text(row, 8, part, { fg: 'y', tall: true });
    row += 2;
  }
  if (flashing) g.text(row, 8, 'Title missing', { fg: 'm', flash: true });
  row += 2;
  (d.after || []).forEach(line);
}

function captions(g, d, elapsed) {
  const shown = d.captions.filter((c) => c.at <= elapsed);
  shown.forEach((c, i) => g.center(7 + i * 3, clip(c.text, COLS - 2), { fg: i === shown.length - 1 ? 'c' : 'w', tall: true }));
}

function answerPage(state, elapsed, counter) {
  const g = new Grid();
  const d = state.question.data;
  top(g, state, counter, PAGES[d.page].banner, d.q);
  if (d.options) options(g, d);
  else if (d.show) guide(g, d, true);
  else if (d.captions) captions(g, d, elapsed);
  const { deadline, phaseStartedAt } = live(state);
  const total = deadline - phaseStartedAt;
  bottom(g, state, Math.max(0, Math.min(total, timeLeft(state))), total);
  return g;
}

/** One line for the bottom of a multiple-choice reveal: how many were right, and who was first. */
function scoreLine(g, row, state) {
  const pm = playerMap(state);
  const right = state.question.reveal.entries.filter((e) => e.correct && pm[e.pid]);
  g.text(row, 1, `${right.length} of ${state.players.length} got it right`, { fg: 'y' });
  if (right.length) g.text(row + 1, 1, clip(`Fastest: ${right.slice(0, 3).map((e) => pm[e.pid].name).join(', ')}`, COLS - 2), { fg: 'c' });
}

function choiceReveal(g, d, r) {
  d.options.forEach((text, i) => {
    const row = 7 + i * 3;
    const { ink, letter } = KEYS[i];
    const hit = i === r.index;
    if (hit) g.fill(row, 4, COLS - 4, 'w');
    g.text(row, 1, letter.padStart(2).padEnd(3), { fg: 'k', bg: ink });
    g.text(row, 5, clip(text, 31), hit ? { fg: 'k', bg: 'w' } : {});
    g.text(row, 37, String(r.counts[i]).padStart(2), hit ? { fg: 'k', bg: 'w' } : { fg: 'y' });
    if (r.facts[i]) g.text(row + 1, 5, clip(r.facts[i], COLS - 6), { fg: hit ? 'y' : 'c' });
  });
}

function weatherReveal(g, r) {
  drawNetherlands(g, 6, 23, 16, 15);
  for (const [row, col, temp] of [[8, 35, '4'], [12, 29, '6'], [12, 35, '5'], [15, 31, '6'], [19, 33, '3']]) g.text(row, col, temp, { fg: 'k', bg: 'g' });
  (r.forecast || []).flatMap((p, i) => [...(i ? [''] : []), ...wrap(p, 21).map((t) => [t, i])]).slice(0, 15)
    .forEach((l, i) => l && g.text(6 + i, 1, l[0], { fg: l[1] % 2 ? 'c' : 'w' }));
}

function typedReveal(g, state, r, elapsed) {
  const pm = playerMap(state);
  const entries = r.entries.filter((e) => pm[e.pid]);
  const pages = Math.max(1, Math.ceil(entries.length / PER_PAGE));
  const page = Math.floor(elapsed / SUBPAGE_MS) % pages;
  g.text(7, 1, `${entries.filter((e) => e.correct).length} of ${state.players.length} got it right`, { fg: 'y' });
  if (pages > 1) g.text(7, 36, `${page + 1}/${pages}`, { fg: 'y' });
  entries.slice(page * PER_PAGE, (page + 1) * PER_PAGE).forEach((e, i) => {
    const fg = e.correct ? 'g' : 'w';
    g.text(9 + i, 1, clip(pm[e.pid].name, 11), { fg });
    g.text(9 + i, 13, clip(e.text, 20), { fg: e.correct ? 'g' : 'c' });
    g.text(9 + i, 34, (e.correct ? `+${state.question.points[e.pid] ?? e.points}` : '0').padStart(5), { fg });
  });
  if (r.explain) wrap(r.explain, COLS - 2).slice(0, 3).forEach((t, i) => g.text(20 + i, 1, t, { fg: 'm' }));
}

function revealPage(state, elapsed) {
  const g = new Grid();
  const d = state.question.data;
  const r = state.question.reveal;
  const page = PAGES[d.page];
  top(g, state, String(d.page), page.reveal || page.banner, d.options && !r.forecast ? d.q : `Answer: ${r.answer}`);
  if (r.forecast) weatherReveal(g, r);
  else if (d.options) choiceReveal(g, d, r);
  else typedReveal(g, state, r, elapsed);
  if (d.options) scoreLine(g, 22, state);
  g.fill(24, 0, COLS, page.paper);
  return g;
}

/** Keeps a full-screen teletext page up to date. compose() returns the grid for this moment. */
function screen(stage, label, compose, onFrame) {
  const canvas = h('canvas.tt-screen', { role: 'img', 'aria-label': label });
  const ctx = canvas.getContext('2d');
  stage.append(canvas);
  let last = null;
  const frame = () => {
    const { grid, rows } = compose();
    const flashOn = calm.matches || Date.now() % 1200 < 800;
    const dpr = devicePixelRatio || 1;
    const ch = Math.max(8, Math.floor((stage.clientHeight * dpr * 0.96) / ROWS));
    const cw = Math.max(6, Math.min(Math.floor((stage.clientWidth * dpr * 0.97) / COLS), ch));
    const key = `${cw}/${ch}/${rows}/${flashOn}/${JSON.stringify(grid.cells)}`;
    if (key !== last) {
      last = key;
      if (canvas.width !== cw * COLS || canvas.height !== ch * ROWS) {
        canvas.width = cw * COLS;
        canvas.height = ch * ROWS;
        canvas.style.width = `${canvas.width / dpr}px`;
        canvas.style.height = `${canvas.height / dpr}px`;
      }
      drawGrid(ctx, grid, cw, ch, { rows, flashOn });
    }
    onFrame?.();
  };
  const timer = setInterval(frame, 60);
  document.fonts.load(`20px ${FONT}`).then(() => (last = null), () => {});
  frame();
  return () => clearInterval(timer);
}

export default {
  answer(stage, initial, ctx) {
    let state = initial;
    let seen = initial.question.answered.length;
    let lastSec = null;
    const { page, q } = initial.question.data;
    const cleanup = screen(stage, `Page ${page}. ${q}`, () => {
      const elapsed = sinceStart(state);
      if (calm.matches || elapsed >= SEARCH_MS) return { grid: answerPage(state, elapsed, String(page)), rows: calm.matches ? ROWS : Math.min(ROWS, 1 + Math.floor((elapsed - SEARCH_MS) / ROW_MS)) };
      const counter = 100 + Math.floor((page - 100) * Math.max(0, elapsed / SEARCH_MS));
      return { grid: answerPage(state, elapsed, String(counter)), rows: 1 };
    }, () => {
      const sec = Math.max(0, Math.ceil(timeLeft(state) / 1000));
      if (sec === lastSec) return;
      if (lastSec !== null && sec <= 5 && sec > 0) ctx.sfx.tick();
      if (sec === 0 && lastSec > 0) ctx.sfx.timeUp();
      lastSec = sec;
    });
    return {
      cleanup,
      update(s) {
        state = s;
        if (s.question.answered.length > seen) ctx.sfx.answer();
        seen = s.question.answered.length;
      },
    };
  },

  reveal(stage, initial) {
    let state = initial;
    const { page } = initial.question.data;
    const cleanup = screen(stage, `Page ${page}. The answer: ${initial.question.reveal.answer}`, () => {
      const elapsed = Math.max(0, sinceStart(state));
      return { grid: revealPage(state, elapsed), rows: calm.matches ? ROWS : Math.min(ROWS, 1 + Math.floor(elapsed / ROW_MS)) };
    });
    return { cleanup, update: (s) => (state = s) };
  },
};
