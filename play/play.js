import { connect, keepAwake, serverNow, store, TEST, timeLeft, live } from '/shared/net.js';
import { avatar, burst, confetti, face, fmt, groundFor, h, setGround, timerBar } from '/shared/ui.js';
import { DEFAULT_LOGOS, defaultLogoUrl, freeLogo, takenLogos } from './logo/defaults.js';
import { logoEditor } from './logo/editor.js';
import { fireworksScreen } from './fireworks.js';
import { phoneCheck, phoneChecked, phoneTrouble } from './phone-check.js';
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
import song from './rounds/song.js';

const ROUNDS = { pixel, pindrop, timeline, draw, stopclock, shake, horserace, battle, point, tower, panel, city, teletekst, song };
const TOKEN_KEY = 'nyq.token';
const PENDING_KEY = 'nyq.pending';
const LOGO_KEY = 'nyq.logo'; // the logo as drawn, so it can be changed later

window.quizRuns = true; // for the check in index.html
const app = document.getElementById('app');
const bar = document.getElementById('bar');
const connBanner = document.getElementById('conn');

let state = null;
let screen = { key: null, update: null };
let editingProfile = false;
let editingLogo = false;
let testingPhone = false;
let testAsked = false; // the host sent the test
let resending = false;

// A rejoin link from the host (/?token=...) moves a player to a new phone.
const urlToken = new URLSearchParams(location.search).get('token');
if (urlToken) {
  store.set(TOKEN_KEY, urlToken);
  if (!TEST) history.replaceState(null, '', '/'); // test phones find themselves by the token in their URL
}

const net = connect({
  role: 'player',
  hello: () => ({ token: store.get(TOKEN_KEY) }),
  onHello: (res) => {
    // The server no longer knows our token (game was reset): start over at the join screen.
    if (res?.ok && !res.playerId && store.get(TOKEN_KEY)) store.del(TOKEN_KEY);
  },
  onStatus: (up) => connBanner.classList.toggle('hidden', up),
  onState: (s) => {
    state = s;
    render();
    resendPending();
  },
  onKicked: () => {
    store.del(TOKEN_KEY);
    if (TEST && urlToken) return; // this phone was just taken off the bench
    alert('The host removed you from the game. You can join again.');
    location.reload();
  },
});
keepAwake();

// The host wants this phone tested, whatever it is showing. The server only sends this when there is nothing to answer.
net.socket.on('phonetest', () => {
  if (!state?.me) return;
  screen.leave?.();
  editingProfile = editingLogo = false;
  testingPhone = testAsked = true;
  setGround(groundFor(state)); // a result colours the whole phone
  renderBar();
  remount('check'); // also when a test is open already: then it starts again
  navigator.vibrate?.(200);
});

// ---------- answers ----------

// Drafts belong to one run of a phase (`run` changes when the host restarts a question
// or the whole quiz), so a restart never brings back an old pin, drawing or stopwatch.
const DRAFT_PREFIX = 'nyq.draft.';
const runId = (s) => `${s.question?.id}.${s.question?.phase}.${s.run}`;

function dropStaleDrafts() {
  const keep = `${DRAFT_PREFIX}${runId(state)}.`;
  for (const k of store.keys()) if (k.startsWith(DRAFT_PREFIX) && !k.startsWith(keep)) store.del(k);
}

/** Sends an answer. It is kept locally until the server confirms, and resent after reconnects. */
async function send(payload) {
  store.set(PENDING_KEY, payload);
  const res = await net.request('submit', payload);
  if (res.ok || !/connection/i.test(res.error || '')) store.del(PENDING_KEY);
  if (!res.ok) toast(res.error || 'Something went wrong');
  return res;
}

const LAST_CALL_MS = 300;

/** What a round gets to work with. It belongs to the question it was made for, whatever is on the screen by then. */
const apiFor = (s) => ({
  submit: (value) => send({ qid: s.question.id, phase: s.question.phase, run: s.run, value }),
  /**
   * Hands in what somebody has when the time runs out or the host closes the answers, so a pin or a drawing isn't lost because they didn't press the
   * button. `get` returns the answer, or null if there is nothing yet.
   */
  lastCall(node, get, early = LAST_CALL_MS) {
    const timer = setInterval(() => {
      if (!node.isConnected) return clearInterval(timer);
      const { deadline, pausedAt } = live(s);
      if (!deadline || pausedAt || timeLeft(s) > early) return;
      clearInterval(timer);
      const value = state.me?.answered || store.get(PENDING_KEY) ? null : get();
      if (value != null) send({ qid: s.question.id, phase: s.question.phase, run: s.run, value });
    }, 50);
  },
  draft: {
    get: (name, fallback) => store.get(`${DRAFT_PREFIX}${runId(s)}.${name}`, fallback),
    set: (name, value) => store.set(`${DRAFT_PREFIX}${runId(s)}.${name}`, value),
  },
  emitVolatile: (event, data) => net.socket.volatile.emit(event, data),
  emit: (event, data) => net.socket.emit(event, data),
  /** Listen to a server event; returns a function that stops listening. */
  on(event, fn) {
    net.socket.on(event, fn);
    return () => net.socket.off(event, fn);
  },
  toast,
});

async function resendPending() {
  const p = store.get(PENDING_KEY);
  const q = state?.question;
  if (!p || resending || !state.me) return;
  if (!q || q.id !== p.qid || q.phase !== p.phase || p.run !== state.run || !q.input) return store.del(PENDING_KEY);
  if (state.me.answered) return store.del(PENDING_KEY);
  resending = true;
  try {
    await send(p);
  } finally {
    resending = false;
  }
}

function toast(msg) {
  const t = h('div.toast', msg);
  document.body.append(t);
  setTimeout(() => t.classList.add('out'), 2500);
  setTimeout(() => t.remove(), 3000);
}

// ---------- rendering ----------

function screenKey(s) {
  if (!s.me) return 'join';
  if (editingLogo) return 'logo';
  if (testingPhone || (s.step.kind === 'lobby' && !s.me.ready && !phoneChecked())) return 'check';
  if (editingProfile) return 'profile';
  const q = s.question;
  if (s.step.kind === 'lobby' && s.me.ready) return 'fireworks';
  if (s.step.kind !== 'phase') return `${s.step.kind}:${s.round?.index}`;
  if (q.phase === 'read') return `q:${q.id}:${s.run}:read`;
  let mode = 'reveal';
  if (q.phase !== 'reveal') mode = !q.input ? 'watch' : s.me.answered ? 'done' : s.me.canSubmit ? 'input' : 'watch';
  return `q:${q.id}:${q.phase}:${s.run}:${mode}`; // with the run, so a restarted question starts clean
}

function render() {
  if (state.step.kind !== 'final') confettiDone = false; // there may be a second game
  setGround(groundFor(state));
  renderBar();
  const key = screenKey(state);
  if (key === screen.key) {
    // Same screen: let it update in place so typed text, drawings and map pins survive.
    if (screen.update) screen.update(state);
    else if (/^(lobby|intro|leaderboard|final)/.test(key)) remount(key);
    return;
  }
  remount(key);
}

function remount(key) {
  dropStaleDrafts();
  screen.cleanup?.();
  app.replaceChildren();
  app.className = '';
  screen = { key, update: null };
  const res = mount(key);
  if (typeof res === 'function') screen.update = res;
  else if (res && typeof res === 'object') Object.assign(screen, res);
}

function renderBar() {
  const me = state?.me;
  bar.replaceChildren();
  if (!me || editingLogo) return; // the logo editor needs the room
  bar.append(
    h('button.me', { onclick: () => { editingProfile = true; render(); } }, avatar(me), h('span', me.name)),
    h('div.score', me.boosted ? h('span.boost', '×' + state.round.boost.multiplier) : null, ...(tvFirst(state) > 0 ? [h('b', fmt(me.score - (me.result?.points ?? 0))), ' pts'] : [h('b', fmt(me.score)), h('span', ` pts, #${me.rank}`)])),
  );
}

function mount(key) {
  const s = state;
  if (key === 'join') return joinScreen();
  if (key === 'profile') return profileScreen();
  if (key === 'logo') return logoScreen();
  if (key === 'check') return checkScreen();
  if (key === 'fireworks') return fireworksScreen(app, { onLaunch: (mix) => net.socket.volatile.emit('firework', { mix }), onEdit: openLogo });
  const kind = s.step.kind;
  if (kind === 'lobby') return lobbyScreen();
  if (kind === 'intro') return introScreen();
  if (kind === 'leaderboard') return standingScreen(false);
  if (kind === 'final') return standingScreen(true);

  const q = s.question;
  const mod = ROUNDS[s.round.type];
  const api = apiFor(s);
  if (q.phase === 'read') return readScreen();
  if (key.endsWith(':reveal')) return mod.result ? mod.result(app, s, api) : resultScreen();
  if (key.endsWith(':watch') && mod.watch?.[q.phase]) {
    app.className = `round-${s.round.type} phase-${q.phase}`;
    return mod.watch[q.phase](app, s, api);
  }
  if (key.endsWith(':watch')) return waitScreen(mod.watchText?.(s) || 'Eyes on the big screen');
  if (key.endsWith(':done') && mod.done) return mod.done(app, s, api);
  if (key.endsWith(':done')) return waitScreen(mod.summary?.(s) || 'Answer locked in', true);
  const phaseFn = mod[q.phase];
  if (!phaseFn) return waitScreen('Eyes on the big screen');
  app.className = `round-${s.round.type} phase-${q.phase}`;
  return phaseFn(app, s, api);
}

// ---------- screens ----------

/** The default logos to choose from; `chosen` is the id of the one that is on, if any. `show` updates which are taken. */
function logoGrid(chosen, onPick) {
  const grid = h('div.logo-grid', Object.keys(DEFAULT_LOGOS).map((id) => h('button', {
    class: id === chosen ? 'sel' : '', 'aria-label': id, onclick: () => {
      onPick(id);
      select(id);
    },
  }, h('img', { src: defaultLogoUrl(id), alt: '', draggable: false }), h('span', 'Taken'))));
  const buttons = new Map(Object.keys(DEFAULT_LOGOS).map((id, i) => [id, grid.children[i]]));
  const select = (id) => buttons.forEach((b, x) => b.classList.toggle('sel', x === id));
  const show = (taken) => buttons.forEach((b, id) => {
    b.disabled = taken.has(id);
    b.setAttribute('aria-label', taken.has(id) ? `${id}, already taken` : id);
  });
  return { grid, select, show };
}

function joinScreen(error) {
  let chosen = store.get('nyq.preset');
  let picked = false; // by hand, and not by us
  if (!DEFAULT_LOGOS[chosen] || takenLogos(state?.players || []).has(chosen)) chosen = freeLogo(state?.players || []);
  const name = h('input.text', { placeholder: 'Your name', maxLength: 16, value: store.get('nyq.name') || '', autocomplete: 'off', enterKeyHint: 'go' });
  const err = h('p.error', error || '');
  const { grid, select, show } = logoGrid(chosen, (id) => {
    chosen = id;
    picked = true;
  });
  // Next to the name, because that is what it is nearly always about.
  const fail = (text) => {
    err.textContent = text;
    if (text) err.scrollIntoView({ block: 'center' });
  };
  const go = async ({ reclaim = false, draw = false } = {}) => {
    const typed = name.value.trim();
    // Somebody who is in already may have a shorter name, from before there was a minimum.
    if ([...typed].length < 3 && !state?.players.some((p) => p.name.toLowerCase() === typed.toLowerCase())) {
      name.focus();
      return fail(typed ? 'Your name needs at least 3 characters.' : 'Type your name first.');
    }
    fail('');
    store.set('nyq.name', name.value);
    store.set('nyq.preset', chosen);
    btn.disabled = drawBtn.disabled = true;
    editingLogo = draw; // the editor opens as soon as they are in
    const res = await net.request('join', { name: name.value, preset: chosen, reclaim });
    btn.disabled = drawBtn.disabled = false;
    if (!res.ok) editingLogo = false;
    if (res.ok) {
      store.set(TOKEN_KEY, res.token);
      return;
    }
    if (res.error === 'name_offline') {
      if (confirm(`“${name.value.trim()}” already played but is offline. Is that you? Press OK to continue as them.`)) return go({ reclaim: true, draw });
      return fail('Pick a different name then.');
    }
    fail(res.error);
  };
  const drawBtn = h('button.btn.big.ghost', { onclick: () => go({ draw: true }) }, 'Draw your own logo');
  const btn = h('button.btn.primary.big', { onclick: () => go() }, 'Join the quiz');
  name.addEventListener('keydown', (e) => e.key === 'Enter' && go());
  app.append(
    h('div.join',
      burst(0),
      h('h1', state?.title || 'New Year Quiz'),
      name,
      err,
      h('p.label', 'Pick a logo, or draw your own'),
      grid,
      drawBtn,
      btn,
    ),
  );
  const upd = (s) => {
    const taken = takenLogos(s?.players || []);
    show(taken);
    if (!taken.has(chosen)) return;
    chosen = freeLogo(s.players);
    select(chosen);
    if (picked) toast('Someone else just took that logo, so you got another one.');
    picked = false;
  };
  upd(state);
  return upd;
}

function profileScreen() {
  const me = state.me;
  let chosen = me.drawn ? null : me.preset; // picking a default logo replaces the drawing
  const name = h('input.text', { value: me.name, maxLength: 16 });
  const { grid, select, show } = logoGrid(chosen, (id) => (chosen = id));
  const close = () => { editingProfile = false; render(); };
  app.append(h('div.join',
    h('h2', 'Your profile'), name,
    h('button.btn.logo-btn', { onclick: () => openLogo() }, avatar(me), me.drawn ? 'Change your logo' : 'Draw your own logo'),
    h('p.label', 'Or pick one of these'), grid,
    h('button.btn', { onclick: testPhone }, 'Test your phone'),
    h('button.btn.primary.big', { onclick: async () => {
      const res = await net.request('profile', { name: name.value, ...(chosen && { preset: chosen }) });
      if (!res.ok) return toast(res.error);
      if (chosen) store.set('nyq.preset', chosen);
      close();
    } }, 'Save'),
    h('button.btn.ghost', { onclick: close }, 'Cancel'),
  ));
  const step = state.step.index;
  const upd = (s) => {
    if (s.step.index !== step) return close(); // the quiz moved on
    const taken = takenLogos(s.players.filter((p) => p.id !== me.id));
    if (!me.drawn) taken.delete(me.preset);
    show(taken);
    if (!taken.has(chosen)) return;
    chosen = me.drawn ? null : me.preset;
    select(chosen);
    toast('Someone else just took that logo.');
  };
  upd(state);
  return upd;
}

function testPhone() {
  editingProfile = false;
  testingPhone = true;
  render();
}

/** Right after joining, or later from the lobby or the profile. */
function checkScreen() {
  testingPhone = true; // until the player is done with it, also after the result is in
  const step = state.step.index;
  const close = () => { testingPhone = testAsked = false; render(); };
  phoneCheck(app, { me: state.me, asked: testAsked, onDone: close, onResult: (result) => net.socket.emit('check', result) });
  return (s) => s.step.index !== step && close(); // the quiz moved on
}

function openLogo() {
  editingProfile = false;
  editingLogo = true;
  if (state.step.kind === 'lobby' && state.me.ready) net.request('ready', { ready: false });
  render();
}

function logoScreen() {
  const step = state.step.index;
  const close = () => { editingLogo = false; render(); };
  const save = async (logo) => {
    const res = await net.request('profile', { logo });
    if (!res.ok) toast(res.error);
    return res.ok;
  };
  const editor = logoEditor(app, {
    me: state.me,
    saved: store.get(LOGO_KEY) || structuredClone(DEFAULT_LOGOS[state.me.preset]),
    onChange: (doc) => store.set(LOGO_KEY, doc),
    onDone: async (png) => {
      const ok = await save(png);
      if (ok && editingLogo) close();
      return ok;
    },
    onCancel: close,
  });
  const keep = (why) => {
    const png = editor.unsaved();
    if (png) save(png).then((ok) => ok && toast(`${why} Your logo is saved.`));
  };
  return {
    update(s) {
      if (s.step.index === step) return;
      // The quiz moved on: nobody should miss a question over a logo, or lose the logo over a question.
      keep('The quiz moved on.');
      close();
    },
    leave: () => keep('Time for a phone test.'),
  };
}

function lobbyScreen() {
  const huge = h('div.huge-avatar');
  const title = h('h2');
  const count = h('p.muted');
  const draw = h('button.btn.big', { onclick: openLogo });
  const ready = h('button.btn.big', { onclick: async () => {
    ready.disabled = true;
    const res = await net.request('ready', { ready: true });
    ready.disabled = false;
    if (!res.ok) toast(res.error);
  } }, 'I’m ready');
  const retest = phoneTrouble() ? h('button.btn.big.ghost', { onclick: testPhone }, 'Test your phone again') : null;
  let shown = null;
  const upd = (s) => {
    const { me } = s;
    const n = s.players.length;
    title.textContent = `You’re in, ${me.name}!`;
    count.textContent = `${n} player${n === 1 ? '' : 's'} joined. Waiting for the host to start…`;
    if (shown === me.logo) return;
    shown = me.logo;
    huge.style.setProperty('--c', me.color);
    huge.replaceChildren(face(me));
    draw.textContent = me.drawn ? 'Change your logo' : 'Draw your own logo';
    draw.classList.toggle('primary', !me.drawn);
    draw.classList.toggle('ghost', !!me.drawn);
    ready.classList.toggle('primary', !!me.drawn);
    ready.classList.toggle('ghost', !me.drawn);
    if (me.drawn) draw.before(ready);
    else draw.after(ready);
  };
  app.append(h('div.center.stack',
    huge, title, count, draw, ready, retest,
    h('p.muted.small', 'Tip: keep this page open. If your phone locks, come back here and you’ll carry on where you left off.'),
  ));
  upd(state);
  return upd;
}

function introScreen() {
  const r = state.round;
  if (r.ties) return horserace.intro(app, state);
  const title = h('h1.round-title', r.title);
  app.append(h('div.intro-phone',
    burst(r.number),
    h('p.kicker', `Round ${r.number} of ${r.count}`),
    title,
    h('p.desc', r.description),
    state.me.boosted ? h('div.boost-card', `Comeback boost: you earn ×${r.boost.multiplier} points this round.`) : null,
  ));
  fitWords(title);
}

/** Makes the letters smaller when a word is wider than the screen, instead of breaking it (“Schiermonnikoog”). */
function fitWords(el) {
  el.style.overflowWrap = 'normal';
  const ratio = el.clientWidth / el.scrollWidth;
  if (ratio < 1) el.style.fontSize = `${Math.floor(parseFloat(getComputedStyle(el).fontSize) * ratio)}px`;
  el.style.overflowWrap = ''; // breaks after all if the screen gets narrower later
}

/** The question before its timer starts: everything there is to read, and nothing to press yet. */
function readScreen() {
  const s = state;
  const d = s.question.data;
  const question = h('h1.read-q', d.q);
  app.append(h('div.read',
    h('p.kicker', s.question.count > 1 ? `${s.round.title}, ${s.question.number} of ${s.question.count}` : s.round.title),
    question));
  fitWords(question);
}

function waitScreen(text, done = false) {
  const el = h('div.center.stack',
    done ? h('div.wait-burst', burst(state.round?.number ?? 0)) : null,
    h('h2', text),
    timerBar(state),
    h('p.muted.answered-count'),
  );
  app.append(el);
  const upd = (s) => {
    el.querySelector('.answered-count').textContent = s.question?.input ? `${s.question.answered.length} of ${s.players.length} answered` : '';
  };
  upd(state);
  return upd;
}

/** Some rounds tell the result on the TV first: how many ms the phones still have to keep quiet. */
const tvFirst = (s) => (s.question?.phase === 'reveal' && ROUNDS[s.round.type].resultAt?.(s) - serverNow()) || 0;

function resultScreen() {
  const wrap = h('div.center.stack.result');
  app.append(wrap);
  let timer;
  const upd = (s) => {
    const r = s.me.result;
    wrap.replaceChildren();
    const wait = tvFirst(s);
    clearTimeout(timer);
    if (wait > 0) timer = setTimeout(() => { if (wrap.isConnected) { renderBar(); upd(state); } }, wait);
    if (!r || wait > 0) return wrap.append(h('h2', 'Eyes on the big screen'));
    wrap.className = 'center stack result';
    // The whole phone turns green, yellow or red with the result.
    setGround({ good: 'green', meh: 'yellow', bad: 'red' }[r.tone] || groundFor(s));
    wrap.append(...[
      h('h1.headline', r.headline),
      r.detail ? h('p.detail', r.detail) : null,
      h('div.points', `${r.points >= 0 ? '+' : '−'}${fmt(Math.abs(r.points))}`),
      s.me.boosted && r.points > 0 ? h('p.small', `incl. ×${s.round.boost.multiplier} comeback boost`) : null,
      h('p.muted', `You’re #${s.me.rank} of ${s.me.playerCount}`),
    ].filter(Boolean));
  };
  upd(state);
  return upd;
}

function standingScreen(final) {
  const me = state.me;
  const p = state.players.find((x) => x.id === me.id) || {};
  const delta = final ? null : (p.score ?? 0) - (p.prevScore ?? 0);
  app.append(h('div.center.stack',
    h('p.kicker', final ? 'Final result' : `After round ${state.round.number}`),
    h('div.rank', `#${me.rank}`),
    h('p.muted', `of ${me.playerCount} players`),
    h('div.points', fmt(me.score)),
    delta !== null ? h('p', `${delta >= 0 ? '+' : '−'}${fmt(Math.abs(delta))} this round`) : null,
    final ? h('h2', me.rank === 1 ? 'You won! Happy New Year!' : me.rank <= 3 ? 'On the podium!' : 'Happy New Year!') : null,
  ));
  if (final && me.rank <= 3 && !confettiDone) {
    confettiDone = true;
    confetti();
  }
}
let confettiDone = false;
