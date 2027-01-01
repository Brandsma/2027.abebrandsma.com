import { connect, keepAwake, serverNow, TEST } from '/shared/net.js';
import { animate, avatar, burst, confetti, fmt, groundFor, h, loadLogos, playerMap, setGround } from '/shared/ui.js';
import { setVolume, sfx, unlockAudio } from '/shared/sfx.js';
import { FireworkShow } from '/shared/fireworks/show.js';
import { randomMix } from '/shared/fireworks/mix.js';
import { PREVIEW } from './preview.js';
import { musicFor, setMusic, startMusic } from '/shared/music.js';
import { readScreen } from './rounds/common.js';
import pixel from './rounds/pixel.js';
import pindrop from './rounds/pindrop.js';
import timeline from './rounds/timeline.js';
import draw from './rounds/draw.js';
import stopclock from './rounds/stopclock.js';
import shake from './rounds/shake.js';
import horserace from './rounds/horserace.js';
import battle from './rounds/battle.js';
import point from './rounds/point.js';
import tower from './rounds/tower.js';
import panel from './rounds/panel.js';
import city from './rounds/city.js';
import teletekst from './rounds/teletekst.js';
import song, { setVideoVolume, unlockVideo } from './rounds/song.js';

const ROUNDS = { pixel, pindrop, timeline, draw, stopclock, shake, horserace, battle, point, tower, panel, city, teletekst, song };

const stage = document.getElementById('stage');
const foot = document.getElementById('foot');
const bus = new EventTarget();
let state = null;
let joinUrl = null;
let screen = { key: null };

const net = connect({
  role: 'display',
  hello: () => ({ preview: PREVIEW }),
  onHello: (res) => (joinUrl = res?.joinUrl || null),
  onStatus: (up) => document.getElementById('conn').classList.toggle('hidden', up),
  onState: (s) => {
    state = s;
    loadLogos(s.players);
    setMusic(s.tv.music);
    setVolume(s.tv.volume);
    setVideoVolume(s.tv.volume);
    showCard(s);
    render();
  },
});
net.socket.on('shake:live', (live) => bus.dispatchEvent(new CustomEvent('shake', { detail: live })));
net.socket.on('live', (frame) => bus.dispatchEvent(new CustomEvent('live', { detail: frame })));

net.socket.on('firework', (shell) => bus.dispatchEvent(new CustomEvent('firework', { detail: shell })));

net.socket.on('effect', effect);

const startOverlay = document.getElementById('start');
const startSound = () => {
  unlockAudio();
  startMusic();
  unlockVideo();
};
startOverlay.addEventListener('click', () => {
  startSound();
  startOverlay.remove();
  document.documentElement.requestFullscreen?.().catch(() => {});
  keepAwake();
});
// ?autostart skips the overlay (kiosk setups); sound then only works after a first click.
if (PREVIEW) startOverlay.remove();
else if (new URLSearchParams(location.search).has('autostart')) {
  startOverlay.remove();
  keepAwake();
  document.addEventListener('click', startSound, { once: true });
}
document.addEventListener('keydown', (e) => {
  if (e.key === 'm' && !e.repeat && !e.metaKey && !e.ctrlKey && state) net.socket.emit('music', { on: !state.tv.music });
});

const getJoinUrl = () => joinUrl || `${location.origin}/${TEST ? 'test/play' : ''}`;
const prettyUrl = () => getJoinUrl().replace(/^https?:\/\//, '').replace(/\/$/, '');

function screenKey(s) {
  const q = s.question;
  // With the run, so a question that the host restarts starts again here too: the timer, the song, the game.
  return [s.step.kind, s.round?.index, q?.id, q?.phase, q && s.run].join(':');
}

function render() {
  setGround(groundFor(state));
  renderFoot();
  const key = screenKey(state);
  if (key === screen.key) {
    screen.update?.(state);
    return;
  }
  screen.cleanup?.();
  stage.replaceChildren();
  stage.className = '';
  screen = { key };
  musicFor(state);
  const res = mount();
  if (typeof res === 'function') screen.update = res;
  else if (res) Object.assign(screen, res);
}

function mount() {
  const s = state;
  const ctx = { bus, sfx, players: () => playerMap(state) };
  switch (s.step.kind) {
    case 'lobby': return lobby();
    case 'intro': return intro();
    case 'leaderboard': return leaderboard();
    case 'final': return final();
  }
  const mod = ROUNDS[s.round.type];
  const fn = mod[s.question.phase] ? mod[s.question.phase].bind(mod) : s.question.phase === 'read' ? readScreen : null;
  stage.className = `round-${s.round.type} phase-${s.question.phase}`;
  if (s.question.phase === 'reveal') sfx.reveal();
  return fn ? fn(stage, s, ctx) : stage.append(h('h1.center', 'Look at your phone!'));
}

function renderFoot() {
  const show = state.step.kind !== 'lobby';
  foot.classList.toggle('hidden', !show);
  if (!show) return;
  const online = state.players.filter((p) => p.online).length;
  foot.replaceChildren(
    h('div.foot-join', h('img.qr-mini', { src: `/qr.svg?u=${encodeURIComponent(getJoinUrl())}`, alt: '' }), h('span', 'Join: ', h('b', prettyUrl()))),
    h('div.foot-title', state.title),
    h('div.foot-players', `${online}/${state.players.length} online`),
  );
}

// ---------- what the host puts on top ----------

let card = null;
/** A card over everything ("Break!"), until the host takes it away or moves on. */
function showCard(s) {
  const key = s.tv.card ? JSON.stringify(s.tv.card) : null;
  if (card?.key === key) return;
  card?.el.remove();
  card = null;
  if (!key) return;
  const { title, text, until } = s.tv.card;
  card = { key, el: h('div.host-card', burst(2), burst(5), h('h1', title), text ? h('p', text) : null, until ? countdown(until) : null) };
  document.body.append(card.el);
  sfx.whoosh();
}

/** Minutes and seconds until the break is over. */
function countdown(until) {
  const el = h('div.card-clock');
  animate(el, () => {
    const left = Math.max(0, Math.ceil((until - serverNow()) / 1000));
    const text = left ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : 'We’re about to go on!';
    if (el.textContent !== text) el.textContent = text;
  });
  return el;
}

/** The host's soundboard. */
function effect(name) {
  if (name === 'confetti') return confetti(2500);
  if (name !== 'fireworks') return sfx[name]?.();
  const sky = h('canvas.host-sky');
  document.body.append(sky);
  const show = new FireworkShow(sky);
  const crew = state?.players.length ? state.players : [null];
  for (let i = 0; i < 9; i++) {
    setTimeout(() => show.launch(randomMix(), crew[Math.floor(Math.random() * crew.length)], { onRise: sfx.launch, onBurst: sfx.firework }), i * 420);
  }
  setTimeout(() => {
    show.stop();
    sky.remove();
  }, 9000);
}

// ---------- generic screens ----------

function lobby() {
  const grid = h('div.lobby-players');
  const count = h('p.lobby-count');
  const sky = h('canvas.lobby-sky');
  stage.className = 'lobby';
  stage.append(
    burst(0),
    h('div.lobby-left',
      h('div', h('h1.big-title', state.title), h('p.subtitle', state.subtitle)),
      h('div.join-box',
        h('img.qr', { src: `/qr.svg?u=${encodeURIComponent(getJoinUrl())}`, alt: 'QR code to join' }),
        h('div', h('p', 'Scan the code or go to'), h('p.join-url', prettyUrl()), h('p', 'on your phone')),
      ),
    ),
    h('div.lobby-right', count, grid),
    sky,
  );
  const show = new FireworkShow(sky);
  const onFirework = ({ detail: { pid, mix } }) => show.launch(mix, playerMap(state)[pid], {
    onRise: sfx.launch,
    onBurst: sfx.firework,
  });
  bus.addEventListener('firework', onFirework);
  let seen = new Set(state.players.map((p) => p.id)); // whoever is there already doesn't make a sound
  const upd = (s) => {
    const n = s.players.length;
    const ready = s.players.filter((p) => p.ready).length;
    count.textContent = !n ? 'Waiting for players…' : ready ? `${ready} of ${n} ready` : `${n} player${n === 1 ? '' : 's'}`;
    const ids = new Set(s.players.map((p) => p.id));
    for (const el of [...grid.children]) if (!ids.has(el.dataset.id)) el.remove();
    for (const p of s.players) {
      let el = grid.querySelector(`[data-id="${p.id}"]`);
      if (!el) {
        el = h('div.lobby-player', { 'data-id': p.id });
        grid.append(el);
      }
      if (p.ready && el.dataset.ready === 'false') sfx.answer();
      el.dataset.ready = p.ready;
      el.replaceChildren(avatar(p), h('span', p.name), p.ready ? h('b.lobby-check', '✓') : '');
      el.classList.toggle('offline', !p.online);
    }
    if (s.players.some((p) => !seen.has(p.id))) sfx.answer();
    seen = ids;
  };
  upd(state);
  return {
    update: upd,
    cleanup: () => {
      bus.removeEventListener('firework', onFirework);
      show.stop();
    },
  };
}

function intro() {
  const r = state.round;
  const pm = playerMap(state);
  sfx.round();
  stage.className = 'intro';
  if (r.ties) return horserace.intro(stage, state);
  stage.append(
    burst(r.number),
    h('div.intro-card',
      h('p.kicker', `Round ${r.number} of ${r.count}`),
      h('h1.intro-title', r.title),
      h('p.intro-desc', r.description),
      r.boost?.pids.length
        ? h('div.boost-banner',
            h('p', `Comeback boost: ×${r.boost.multiplier} points this round for`),
            h('div.boost-players', r.boost.pids.map((id) => pm[id] && h('span.chip', avatar(pm[id]), pm[id].name))),
          )
        : null,
      r.questionCount > 1 ? h('p.kicker', `${r.questionCount} questions`) : null,
    ),
  );
}


const FIRST_AWARD_MS = 7000; // the winner is on the podium by then
const AWARD_MS = 8000;

/** The jokey awards to the right of the podium, one by one and round again. */
function awardCards() {
  const el = h('div.award-spot');
  let i = 0;
  const next = () => {
    const list = state.awards || [];
    timer = setTimeout(next, AWARD_MS);
    if (!list.length) return;
    const award = list[i % list.length];
    if (i < list.length) sfx.answer(); // only the first time round
    i++;
    const pm = playerMap(state);
    const winners = award.pids.map((id) => pm[id]).filter(Boolean);
    el.replaceChildren(h('div.award',
      h('p.award-kicker', 'And the award goes to'),
      h('div.award-winners', winners.map((p) => h('div.award-winner', avatar(p), h('span', p.name)))),
      h('h2.award-title', award.title),
      h('p.award-text', award.text),
    ));
  };
  let timer = setTimeout(next, FIRST_AWARD_MS);
  return { el, cleanup: () => clearTimeout(timer) };
}

const byRank = (s) => [...s.players].sort((a, b) => a.rank - b.rank);

/** Calls `redraw` when something changed that a scoreboard shows, such as a score the host corrects. */
function onScores(redraw) {
  const shown = (s) => JSON.stringify(s.players.map((p) => [p.id, p.name, p.logo, p.color, p.score, p.prevScore, p.rank]));
  let last = shown(state);
  return (s) => {
    const now = shown(s);
    if (now !== last) redraw();
    last = now;
  };
}

function final() {
  sfx.fanfare();
  confetti(6000);
  stage.className = 'final';
  const awards = awardCards();
  const podium = h('div.podium');
  const others = h('div.final-rest');
  const draw = () => {
    const players = byRank(state);
    podium.replaceChildren(...[1, 0, 2].map((i) => {
      const p = players[i];
      if (!p) return h('div.podium-slot.empty');
      return h(`div.podium-slot.place-${i + 1}`,
        h('div.podium-avatar', avatar(p)),
        h('div.podium-name', p.name),
        h('div.podium-score', fmt(p.score)),
        h('div.podium-block', String(p.rank)),
      );
    }));
    others.replaceChildren(...players.slice(3).map((p) => h('div.final-row', h('b', p.rank), avatar(p), h('span', p.name), h('span.muted', fmt(p.score)))));
  };
  draw();
  stage.append(burst(0), burst(3), h('h1.final-title', 'Happy New Year!'), h('div.podium-row', podium, awards.el), others);
  const update = onScores(() => {
    podium.classList.add('settled'); // no second entrance
    draw();
  });
  return { update, cleanup: awards.cleanup };
}

function leaderboard() {
  stage.className = 'leaderboard';
  let list = scoreList();
  stage.append(h('h1.lb-title', `After round ${state.round.number}`), list);
  return onScores(() => {
    const next = scoreList({ settled: true });
    list.replaceWith(next);
    list = next;
  });
}

/** Everyone's score as a bar. Starts in the old order and slides into the new one, unless `settled`. */
function scoreList({ settled = false } = {}) {
  const players = byRank(state);
  const cols = players.length > 10 ? 2 : 1;
  const perCol = Math.ceil(players.length / cols);
  const rowH = Math.min(5.4, 39 / perCol); // rem; fewer players get taller rows
  const list = h('div.lb-list', { style: { '--cols': cols, '--row': `${rowH}rem`, height: `${perCol * rowH}rem` } });
  const place = (row, i) => {
    const col = Math.floor(i / perCol);
    row.style.transform = `translate(calc(${col} * (100% + 1rem)), ${(i % perCol) * rowH}rem)`;
  };
  const rows = {};
  const top = Math.max(1, ...players.map((p) => p.score));
  const share = (score) => `${Math.max(0, Math.min(1, score / top)) * 100}%`;
  /** The scores somewhere between before this round (0) and now (1). */
  const count = (k) => {
    for (const p of players) {
      const score = (p.prevScore ?? 0) + (p.score - (p.prevScore ?? 0)) * k;
      rows[p.id].scoreEl.textContent = fmt(score);
      rows[p.id].bar.style.width = share(score);
    }
  };
  for (const p of players) {
    const delta = p.score - (p.prevScore ?? 0);
    const scoreEl = h('span.lb-score');
    const bar = h('span.lb-bar');
    rows[p.id] = h('div.lb-row', { style: { '--c': p.color } },
      bar, h('span.lb-rank', p.rank), avatar(p), h('span.lb-name', p.name),
      h('span.lb-delta', delta ? `${delta > 0 ? '+' : '−'}${fmt(Math.abs(delta))}` : ''), scoreEl);
    Object.assign(rows[p.id], { scoreEl, bar });
    list.append(rows[p.id]);
  }
  const before = settled ? players : [...players].sort((a, b) => (b.prevScore ?? 0) - (a.prevScore ?? 0));
  before.forEach((p, i) => place(rows[p.id], i));
  count(settled ? 1 : 0);
  if (settled) return list;

  setTimeout(() => {
    if (!list.isConnected) return;
    sfx.whoosh();
    list.classList.add('go');
    players.forEach((p, i) => place(rows[p.id], i));
    const start = performance.now();
    const step = (t) => {
      const k = Math.max(0, Math.min(1, (t - start) / 1500));
      count(k);
      if (k < 1 && list.isConnected) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }, 1200);
  return list;
}
