import { avatar, drawLogo, h, loadLogos, playerMap, timerBar } from '/shared/ui.js';
import { serverNow } from '/shared/net.js';
import { cm, extent, SETS, SETTLE_MS, topOf } from '/shared/tower.js';
import { drawBlocks, drawBoards, drawEdge } from '/shared/wood.js';
import { pts } from './common.js';

// The five highest towers next to each other at the same scale; everyone else is in the list beside them.
const INK = '#17130f';
const SHOWN = 5;
const COL_W = 7.5; // units of floor to show around a tower
const SWAP_MS = 1200; // a tower that enters the top five stays at least this long
const LABEL_H = 5.8; // rem under the floor

/** Where to centre a column: on its highest block. */
function middle(blocks, startH) {
  let [best, x] = [-1, 0];
  for (const [, kind, bx, y, a] of blocks) {
    const top = y + extent(kind, a).high;
    if (top > best + 0.05) [best, x] = [top, bx];
  }
  return best > startH + 0.3 ? x : 0;
}

/** A player's name with their face in front, centred on x and at most `max` wide. */
function drawName(g, p, x, y, max, rem) {
  const d = rem * 2;
  const gap = rem * 0.4;
  const w = Math.min(g.measureText(p.name).width, max - d - gap);
  const ink = g.fillStyle;
  drawLogo(g, p, x - (w + gap) / 2, y, d);
  g.fillStyle = ink;
  g.fillText(p.name, x + (d + gap) / 2, y, w);
}

/** Draws the row of towers. `cols`: [{ player, h, blocks, x, first, extra, lost }] */
function drawRow(canvas, cols, view) {
  const w = canvas.clientWidth;
  const hh = canvas.clientHeight;
  const dpr = devicePixelRatio || 1;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(hh * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(hh * dpr);
  }
  if (!cols.length || !w) return;
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
  const g = canvas.getContext('2d');
  const colW = w / cols.length;
  const floor = hh - (LABEL_H + (cols[0].extra ? 1.7 : 0)) * rem;
  const top = Math.max(7, ...cols.map((c) => topOf(c.blocks)));
  const want = Math.min(colW / COL_W, (floor - rem * 3) / (top + 0.4));
  view.scale = view.scale ? view.scale + (want - view.scale) * 0.06 : want;
  const s = view.scale;

  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawBoards(g, 0, 0, w, floor, rem * 3.2, 0, floor);
  cols.forEach((c, i) => {
    if (!c.first) return;
    g.fillStyle = 'rgb(255 250 224 / 0.62)';
    g.fillRect(i * colW, 0, colW, floor);
  });
  g.textBaseline = 'middle';
  g.textAlign = 'left';
  g.font = `700 ${rem}px "Archivo Variable", sans-serif`;
  for (let y = 5; floor - y * s > rem; y += 5) {
    g.fillStyle = 'rgb(70 42 14 / 0.3)';
    g.fillRect(0, floor - y * s, w, 2);
    g.fillStyle = '#4c351f';
    g.fillText(`${y * 10}`, rem * 0.4, floor - y * s - rem * 0.7);
  }

  cols.forEach((c, i) => {
    const x = (i + 0.5) * colW;
    g.save();
    g.beginPath();
    g.rect(i * colW, 0, colW, floor + 2);
    g.clip();
    g.translate(x, floor);
    g.scale(s, -s);
    g.translate(-c.x, 0);
    drawBlocks(g, c.blocks);
    g.restore();
    if (i) {
      g.fillStyle = 'rgb(70 42 14 / 0.35)';
      g.fillRect(i * colW - 1, 0, 2, floor);
    }
  });
  drawEdge(g, 0, floor, w, rem * 0.6);
  const under = floor + rem * 0.6;
  g.fillStyle = '#fff';
  g.fillRect(0, under, w, hh);

  g.textAlign = 'center';
  cols.forEach((c, i) => {
    const x = (i + 0.5) * colW;
    if (c.first) {
      g.fillStyle = INK;
      g.fillRect(i * colW, under, colW, hh);
    }
    g.fillStyle = c.first ? '#fff' : INK;
    g.font = `800 ${rem * 1.45}px "Archivo Variable", sans-serif`;
    drawName(g, c.player, x, under + rem * 1.35, colW * 0.94, rem);
    g.font = `400 ${rem * 2}px "Bowlby One", sans-serif`;
    g.fillText(`${cm(c.h)} cm`, x, under + rem * 3.55, colW * 0.94);
    if (c.extra) {
      g.font = `700 ${rem * 1.5}px "Archivo Variable", sans-serif`;
      g.fillText(c.extra, x, under + rem * 5.6, colW * 0.94);
    }
    if (c.lost) {
      g.font = `400 ${rem * 2.6}px "Bowlby One", sans-serif`;
      g.fillStyle = '#d3261c';
      g.fillText(`−${cm(c.lost)} cm`, x, Math.max(rem * 2, floor - c.h * s - rem * 2.4), colW * 0.94);
    }
  });

  // The mark to beat.
  const lead = cols.find((c) => c.first);
  if (lead) {
    const y = floor - lead.h * s;
    g.strokeStyle = '#d3261c';
    g.lineWidth = rem * 0.22;
    g.setLineDash([rem * 0.8, rem * 0.5]);
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(w, y);
    g.stroke();
    g.setLineDash([]);
  }
}

const row = (rank, player, height, extra) => h('div.reveal-row', h('b', `${rank}.`), avatar(player), h('span.name', player.name), h('span.cm', `${cm(height)} cm`), extra);

export default {
  build(stage, state, ctx) {
    const d = state.question.data;
    const { start: START, h: START_H } = SETS[d.blocks];
    const canvas = h('canvas.tw-canvas');
    const leadEl = h('div.tw-lead', state.question.data.q);
    const rest = h('div.tw-rest');
    const settle = h('div.tw-settle.hidden');
    const count = h('div.big-countdown');
    let lastSec = null;
    const timer = timerBar({ phaseStartedAt: d.startAt, deadline: d.endAt }, {
      big: true,
      onTick: (sec) => {
        if (sec <= 5 && sec > 0 && lastSec !== null) ctx.sfx.tick();
        if (sec === 0 && lastSec > 0) ctx.sfx.timeUp();
        lastSec = sec;
      },
    });
    stage.append(h('div.tw-hud', leadEl, timer, settle), h('div.tw-main', h('div.tw-stage', canvas, count), rest));

    const towers = new Map(); // pid -> { target, blocks: id -> drawn block, x, lost, lostUntil }
    let slots = []; // pids of the towers on screen; a tower keeps its spot while it stays in the top five
    let slotsAt = 0;
    let leader = null;
    let leadSound = 0;
    const onLive = (e) => {
      const f = e.detail;
      for (const [pid, t] of Object.entries(f.p || {})) {
        if (!towers.has(pid)) towers.set(pid, { blocks: new Map(), x: 0 });
        towers.get(pid).target = t;
      }
      for (const [kind, pid, lost] of f.ev || []) {
        const t = towers.get(pid);
        if (kind !== 'fall' || !t) continue;
        Object.assign(t, { lost, lostUntil: performance.now() + 1800 });
        ctx.sfx.topple();
      }
    };
    ctx.bus.addEventListener('live', onLive);

    /** Glides every block to where it was last reported. */
    const glide = (t, k) => {
      for (const b of t.target.b) {
        const cur = t.blocks.get(b[0]);
        if (!cur) t.blocks.set(b[0], [...b]);
        else {
          cur[2] += (b[2] - cur[2]) * k;
          cur[3] += (b[3] - cur[3]) * k;
          cur[4] += Math.atan2(Math.sin(b[4] - cur[4]), Math.cos(b[4] - cur[4])) * k;
        }
      }
      t.x += (middle(t.target.b, START_H) - t.x) * k * 0.35;
    };

    function pickSlots(ranked, t, final) {
      const best = ranked.slice(0, SHOWN).map((r) => r.pid);
      const known = new Set(ranked.map((r) => r.pid));
      if (slots.length === best.length && slots.every((pid) => known.has(pid)) && !final && slots.includes(best[0]) && t - slotsAt < SWAP_MS) return;
      const incoming = best.filter((pid) => !slots.includes(pid));
      if (!incoming.length && slots.length === best.length) return;
      slotsAt = t;
      slots = slots.map((pid) => (best.includes(pid) ? pid : incoming.shift())).filter(Boolean).concat(incoming);
    }

    const view = {};
    let raf = 0;
    let prev = performance.now();
    let shown = null;
    const loop = (t) => {
      raf = requestAnimationFrame(loop);
      const k = 1 - Math.exp(-(t - prev) / 70);
      prev = t;
      const now = serverNow();

      const text = now < d.startAt ? String(Math.ceil((d.startAt - now) / 1000)) : now < d.startAt + 900 ? 'Build!' : now >= d.endAt ? 'Hands off!' : '';
      if (text !== shown) {
        if (now < d.startAt) ctx.sfx.tick();
        else if (text === 'Build!') ctx.sfx.go();
        shown = text;
        count.textContent = text;
        count.className = 'big-countdown tw-count';
        void count.offsetWidth; // restart the animation
        if (text) count.classList.add('show');
      }

      if (now >= d.endAt) {
        timer.classList.add('hidden');
        settle.classList.remove('hidden');
        const left = Math.ceil((d.endAt + SETTLE_MS - now) / 1000);
        settle.textContent = left > 0 ? `Will they stand? ${left}` : 'Measuring…';
      }

      // Sorting is stable and shown heights are whole centimetres, so ties don't flicker.
      const ranked = state.players.filter((p) => p.online || towers.has(p.id))
        .map((player) => ({ pid: player.id, player, h: towers.get(player.id)?.target.h ?? START_H }))
        .sort((a, b) => cm(b.h) - cm(a.h) || (b.pid === leader) - (a.pid === leader));
      const first = ranked[0] && ranked[0].h > START_H + 0.2 ? ranked[0] : null;
      if (first && first.pid !== leader && t - leadSound > 900) {
        leadSound = t;
        ctx.sfx.answer();
      }
      leader = first?.pid ?? null;
      const label = first ? `${first.player.name}|${cm(first.h)}` : '';
      if (leadEl.dataset.label !== label) {
        leadEl.dataset.label = label;
        leadEl.replaceChildren(...(first ? [avatar(first.player), h('span.name', first.player.name), h('b', `leads, ${cm(first.h)} cm`)] : [state.question.data.q]));
      }

      pickSlots(ranked, t, now >= d.endAt);
      for (const tw of towers.values()) glide(tw, k);
      drawRow(canvas, slots.map((pid) => ranked.find((r) => r.pid === pid)).filter(Boolean).map((r) => {
        const tw = towers.get(r.pid);
        return { ...r, blocks: tw ? [...tw.blocks.values()] : START, x: tw?.x ?? 0, first: r.pid === leader, lost: tw && t < tw.lostUntil ? tw.lost : 0 };
      }), view);

      const others = ranked.filter((r) => !slots.includes(r.pid));
      const key = others.map((r) => `${r.pid}${cm(r.h)}`).join();
      if (rest.dataset.key !== key) {
        rest.dataset.key = key;
        rest.replaceChildren(...others.map((r) => row(ranked.findIndex((o) => cm(o.h) === cm(r.h)) + 1, r.player, r.h)));
      }
    };
    raf = requestAnimationFrame(loop);
    return {
      update: (s) => (state = s),
      cleanup: () => {
        cancelAnimationFrame(raf);
        ctx.bus.removeEventListener('live', onLive);
      },
    };
  },

  reveal(stage, state) {
    const pm = playerMap(state);
    const { points } = state.question;
    const entries = state.question.reveal.entries.filter((e) => pm[e.pid]);
    const won = (e) => e.rank === 1 && e.points > 0;
    const winners = entries.filter(won);
    const title = winners.length ? `${winners.map((e) => pm[e.pid].name).join(' and ')} built the highest tower` : 'Nobody built a tower';
    const canvas = h('canvas.tw-canvas');
    const rest = h('div.tw-rest', entries.slice(SHOWN).map((e) => row(e.rank, pm[e.pid], e.h, pts(points[e.pid] ?? 0))));
    stage.append(h('h1.tw-title', title), h('div.tw-main', h('div.tw-stage', canvas), rest));
    const cols = entries.slice(0, SHOWN).map((e) => ({ player: pm[e.pid], h: e.h, blocks: e.blocks, x: middle(e.blocks, 2.5), first: won(e), extra: `+${points[e.pid] ?? 0}` }));
    const redraw = () => drawRow(canvas, cols, {});
    const ro = new ResizeObserver(redraw);
    ro.observe(canvas);
    document.fonts.ready.then(redraw);
    loadLogos(cols.map((c) => c.player)).then(redraw);
    return { cleanup: () => ro.disconnect() };
  },
};
