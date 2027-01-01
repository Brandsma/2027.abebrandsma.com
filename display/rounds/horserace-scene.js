// The final race on the TV: a camera that follows the field from the inside rail to the winning post.
import { burstSvg, drawLogo } from '/shared/ui.js';
import { COURSE, positionAt, RACE_MS } from '/shared/race/course.js';
import { drawHorse } from '/shared/race/horse.js';

const [NIGHT, HEDGE, TURF, MOWN, SHADE] = ['#10173a', '#063d2b', '#0a6847', '#0d7651', '#07543a'];
const POST_AT = 0.7; // where the winning post ends up on the screen

const bursts = [[0, '#ffc31f'], [3, '#ffa3bf'], [2, '#ffffff']].map(([n, color]) => {
  const svg = burstSvg(n).replace('<svg ', `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600" color="${color}" `);
  return Object.assign(new Image(), { src: `data:image/svg+xml,${encodeURIComponent(svg)}` });
});

/** `field` is in lanes, the far side first. `crowd` are the players who are not in the race: they stand at the post. */
export function raceScene(canvas, { field, startAt, players, crowd }) {
  const g = canvas.getContext('2d');
  const spread = Math.max(...field.map((r) => r.gap));
  const view = 4.5 + spread * 0.7; // how many lengths fit on the screen
  let [W, H] = [0, 0];

  const resize = () => {
    const dpr = Math.min(2, devicePixelRatio || 1);
    [W, H] = [canvas.clientWidth, canvas.clientHeight];
    const [w, h] = [Math.round(W * dpr), Math.round(H * dpr)];
    if (canvas.width !== w || canvas.height !== h) Object.assign(canvas, { width: w, height: h });
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  return (now) => {
    resize();
    if (!W || !H) return;
    const t = (now - startAt) / RACE_MS;
    const at = field.map((r) => positionAt(r, t));
    const size = W / view;
    const middle = (Math.max(...at) + Math.min(...at)) / 2;
    const cam = Math.min(middle - 0.45 - view / 2, COURSE - view * POST_AT); // the length at the left edge
    const X = (length) => (length - cam) * size;
    const rail = H * 0.44; // where the grass begins
    const run = Math.min(1, Math.max(0, t * 14));

    g.fillStyle = NIGHT;
    g.fillRect(0, 0, W, rail);
    // Fireworks for the winner, once the field is home.
    bursts.forEach((img, i) => {
      const k = ((now - startAt - RACE_MS) / 1000 - i * 0.45) / 0.5;
      if (k <= 0 || !img.complete) return;
      const d = H * 0.36 * (1 - (1 - Math.min(1, k)) ** 3);
      g.drawImage(img, W * [0.61, 0.5, 0.39][i] - d / 2, H * [0.18, 0.3, 0.19][i] - d / 2, d, d);
    });

    // A hedge far behind the course moves slower than the course itself.
    g.fillStyle = HEDGE;
    g.beginPath();
    g.moveTo(0, rail);
    for (let x = -1; x <= 24; x++) {
      const n = x + Math.floor((cam * 0.35) / 0.4);
      const px = (n * 0.4 - cam * 0.35) * size;
      const bump = H * (0.07 + 0.035 * Math.abs(Math.sin(n * 2.4) + Math.sin(n * 0.9)));
      g.lineTo(px, rail - bump);
      g.lineTo(px + 0.28 * size, rail - bump * 0.96);
    }
    g.lineTo(W, rail);
    g.fill();

    // Turf, mown in bands.
    g.fillStyle = TURF;
    g.fillRect(0, rail, W, H - rail);
    g.fillStyle = MOWN;
    const slant = 0.5 * size;
    for (let n = Math.floor(cam / 3) - 1; n * 3 < cam + view + 1; n++) {
      g.beginPath();
      g.moveTo(X(n * 3), rail);
      g.lineTo(X(n * 3 + 1.5), rail);
      g.lineTo(X(n * 3 + 1.5) - slant, H);
      g.lineTo(X(n * 3) - slant, H);
      g.fill();
    }

    // Spectators lean on the far rail around the post.
    const face = Math.min(size * 0.26, H * 0.075);
    crowd.forEach((p, i) => {
      const x = X(COURSE) + (i - crowd.length * 0.62) * face * 1.12;
      const hop = t > 0.93 ? Math.abs(Math.sin(now / 130 + i * 1.7)) * face * 0.35 : 0;
      if (x > -face && x < W + face) drawLogo(g, p, x, rail - face * 0.72 - hop, face);
    });
    const post = (x, top, w, color = '#ffffff') => {
      g.fillStyle = color;
      g.fillRect(x - w / 2, top, w, rail + H * 0.015 - top);
    };
    g.fillStyle = '#ffffff';
    g.fillRect(0, rail - H * 0.03, W, H * 0.012);
    for (let n = Math.floor(cam); n < cam + view + 1; n++) post(X(n), rail - H * 0.03, H * 0.007);
    // Poles count down the last stretches.
    for (let left = 80; left > 0; left -= 20) {
      const x = X(COURSE - left);
      if (x < -size || x > W + size) continue;
      const w = H * 0.016;
      for (let i = 0; i < 6; i++) {
        g.fillStyle = i % 2 ? '#ffffff' : '#d3261c';
        g.fillRect(x - w / 2, rail - H * (0.2 - i * 0.036), w, H * 0.036);
      }
    }

    // Start and finish.
    const line = (length, w) => {
      g.fillStyle = '#ffffff';
      g.fillRect(X(length) - w / 2, rail, w, H - rail);
    };
    line(0, size * 0.02);
    line(COURSE, size * 0.035);
    const px = X(COURSE);
    if (px < W + size) {
      post(px, rail - H * 0.26, H * 0.014);
      for (const [r, color] of [[0.058, '#ffffff'], [0.046, '#d3261c'], [0.018, '#ffffff']]) {
        g.fillStyle = color;
        g.beginPath();
        g.arc(px, rail - H * 0.28, H * r, 0, 7);
        g.fill();
      }
    }

    // The field, far side first. The horses in front are a little bigger.
    const n = field.length;
    const tall = Math.min(size, (H - rail) * 1.05);
    field.forEach((r, i) => {
      const depth = n === 1 ? 0.5 : i / (n - 1);
      const from = n < 4 ? 0.42 : 0.24;
      const y = rail + (H - rail) * (from + (0.95 - from) * depth);
      drawHorse(g, r.horse, { x: X(at[i]), y, size: tall * (0.94 + 0.08 * depth), at: at[i], run, player: players[r.pid], edge: TURF, shadow: SHADE });
    });
  };
}

/**
 * The finish line camera. It only sees the line itself and puts what passes there side by side, so from right to left
 * the print shows time, the background is white and whoever is furthest to the right was first.
 */
export function photoFinish(canvas, { field, players }) {
  const dpr = Math.min(2, devicePixelRatio || 1);
  const [W, H] = [canvas.clientWidth, canvas.clientHeight];
  Object.assign(canvas, { width: W * dpr, height: H * dpr });
  const g = canvas.getContext('2d');
  g.scale(dpr, dpr);
  const scale = H * 0.1; // the strip with the times
  const n = field.length;
  const last = field.at(-1).gap;
  const lanes = Math.min(0.3, (n - 1) * 0.1);
  const size = Math.min((W * 0.94) / (last + 1.25), (H - scale) * (0.84 - lanes));
  const right = W / 2 + ((last + 1.1) * size) / 2;
  const X = (gap) => right - gap * size;

  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, W, H);
  // Hundredths of a second along the bottom.
  g.fillStyle = '#17130f';
  g.fillRect(0, H - scale, W, scale);
  const perMs = (COURSE / RACE_MS) * size;
  g.fillStyle = '#ffffff';
  g.font = `600 ${scale * 0.4}px "Archivo Variable"`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  for (let k = Math.ceil((right - W) / perMs / 10); right - k * 10 * perMs > 0; k++) {
    const x = right - k * 10 * perMs;
    const big = k % 10 === 0;
    g.fillRect(x - 1, H - scale, 2, scale * (big ? 0.3 : 0.15));
    if (big) g.fillText(((RACE_MS + k * 10) / 1000).toFixed(2), x, H - scale * 0.34);
  }
  // Far side first; the winner is drawn last if they share a lane height.
  [...field].reverse().forEach((r, i) => {
    const y = H - scale - H * 0.035 - (n === 1 ? 0 : ((n - 1 - i) / (n - 1)) * lanes * (H - scale));
    drawHorse(g, r.horse, { x: X(r.gap), y, size, at: 2.7 * (0.1 + r.horse * 0.17), player: players[r.pid], edge: '#ffffff' });
  });
  // A line on every nose, with the number of the horse.
  const flag = Math.max(18, H * 0.055);
  let edge = Infinity;
  field.forEach((r, i) => {
    const x = X(r.gap);
    g.fillStyle = i ? '#17130f' : '#d3261c';
    g.fillRect(x - 1, 0, 2, H - scale);
    const fx = i ? Math.min(x, edge - 2) - flag * 1.3 : x;
    edge = i ? fx : x;
    g.fillRect(fx, 0, flag * 1.3, flag);
    g.fillStyle = '#ffffff';
    g.font = `${flag * 0.62}px "Bowlby One"`;
    g.fillText(r.horse + 1, fx + flag * 0.65, flag * 0.54);
  });
}
