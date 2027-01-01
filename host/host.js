import { connect, keepAwake, store } from '/shared/net.js';
import { avatar, fmt, groundFor, h, playerMap, timerBar } from '/shared/ui.js';

const KEY = 'nyq.hostKey';
const urlKey = new URLSearchParams(location.search).get('key');
if (urlKey) {
  store.set(KEY, urlKey);
  history.replaceState(null, '', '/host');
}

const app = document.getElementById('app');
let state = null;
let up = true; // connected to the server
let showAnswer = store.get('nyq.host.answer', true);

const net = connect({
  role: 'host',
  hello: () => ({ key: store.get(KEY) }),
  onHello: (res) => {
    if (res && !res.ok) login(res.error);
  },
  onStatus: (now) => {
    up = now;
    document.getElementById('conn').classList.toggle('hidden', up);
    document.body.classList.toggle('offline', !up);
  },
  onState: (s) => {
    if (!s.host) return;
    state = s;
    render();
    tellTests();
  },
});
keepAwake();

function login(error) {
  const input = h('input.field', { placeholder: 'Host key', 'aria-label': 'Host key', value: store.get(KEY) || '' });
  const go = () => {
    store.set(KEY, input.value.trim());
    net.socket.disconnect().connect();
  };
  input.addEventListener('keydown', (e) => e.key === 'Enter' && go());
  app.replaceChildren(h('div.login', h('h1', 'Host panel'), h('p', 'The key is printed when the server starts (and stored in data/host-key.txt).'), input, error ? h('p', { role: 'alert' }, error) : null, h('button.btn.primary', { onclick: go }, 'Enter')));
}

/** Puts a note on top of everything. It has to be inside an open dialog, because the page around that can't be clicked. */
function showNote(el) {
  (document.querySelector('dialog[open]') || document.body).append(el);
  el.showPopover();
}

/** A short message at the top. `undo` adds a button. */
function toast(text, undo) {
  document.querySelector('.note')?.remove();
  const el = h('div.note', { role: 'status', popover: 'manual' }, text, undo ? h('button.btn', { onclick: () => { el.remove(); undo(); } }, 'Undo') : null);
  showNote(el);
  setTimeout(() => el.remove(), undo ? 8000 : 5000);
}

async function cmd(c, args = {}) {
  // Without this the click would wait for the connection and do its thing at some later moment.
  if (!up) return toast('No connection, so nothing happened. Try again in a moment.');
  const res = await net.request('host', { cmd: c, ...args }, { tries: 1 });
  if (!res.ok) toast(res.error);
  return res.ok;
}

// ---------- what is going on, in words ----------

const PHASES = {
  read: 'Reading', answer: 'Answers', reveal: 'Result', ready: 'Get ready', hunt: 'Hunt', draw: 'Drawing', vote: 'Voting',
  shake: 'Shaking', race: 'Race', pick: 'Pick a horse', play: 'Playing', build: 'Building', battle: 'Battle',
};
const STEPS = { lobby: 'Lobby', intro: 'Introduction', leaderboard: 'Scores', final: 'Podium' };
const stepName = (x) => PHASES[x.phase] || STEPS[x.kind] || x.phase;
const stepNow = () => state.host.steps[state.step.index];
const signed = (n) => `${n > 0 ? '+' : '−'}${fmt(Math.abs(n))}`;
const names = (pids) => new Intl.ListFormat('en').format(pids.map((pid) => playerMap(state)[pid]?.name).filter(Boolean));

/** What the big button does now: { verb, more }. */
function nextUp(s) {
  const { steps, rounds } = s.host;
  const x = steps[s.step.index];
  const to = steps[s.step.index + 1];
  if (!to) return { verb: 'That’s all, folks', more: 'The quiz is over' };
  if (x.phase === 'read') return { verb: 'Start the timer', more: 'The answers open' };
  if (x.phase === 'ready') return { verb: 'Start the countdown', more: 'Everybody shakes' };
  if (s.question?.input) return { verb: 'Close the answers', more: `Then: the ${stepName(to).toLowerCase()}` };
  if (to.kind === 'intro') {
    const r = rounds[to.r];
    return { verb: x.kind === 'lobby' ? 'Start the quiz' : r.race ? 'To the tiebreaker' : `On to round ${to.r + 1}`, more: r.title };
  }
  if (to.kind === 'leaderboard') return { verb: 'Show the scores', more: `After ${rounds[to.r].title}` };
  if (to.kind === 'final') return { verb: 'To the podium', more: 'Drum roll, please' };
  if (to.phase === 'reveal') return { verb: 'Show the result', more: null };
  if (to.qi !== x.qi) return { verb: rounds[to.r].questions.length > 1 ? `Question ${to.qi + 1}` : 'Let’s go', more: rounds[to.r].questions[to.qi] };
  return { verb: stepName(to), more: null };
}

// How long a moment takes when it has no timer, in seconds, and how much of the time people use when it has.
const TALK = { intro: 60, leaderboard: 30, reveal: 35, read: 10, ready: 20, answer: 40 };
const USED = 0.85;
const stepSecs = (x) => (x.secs ? Math.min(x.secs, 100) * USED : TALK[x.phase] || TALK[x.kind] || 0);
const sum = (steps) => steps.reduce((t, x) => t + stepSecs(x), 0);

// ---------- commands ----------

let nextAt = 0;
function next() {
  // A double tap is one tap, and the server ignores it if the timer was just ahead of us.
  if (!state || performance.now() - nextAt < 500) return;
  nextAt = performance.now();
  cmd('next', { from: state.step.index });
}
const back = () => state?.step.index > 0 && cmd('prev');
const togglePause = () => (state.pausedAt ? cmd('resume') : state.host.canPause && cmd('pause'));
const longer = () => state.host.canPause && cmd('extend', { seconds: 15 });
const toggleMusic = () => cmd('music', { on: !state.tv.music });
const toggleAnswer = () => {
  showAnswer = !showAnswer;
  store.set('nyq.host.answer', showAnswer);
  render();
};
async function give(p, delta) {
  if (delta && await cmd('adjust', { pid: p.id, delta })) toast(`${p.name} ${signed(delta)}`, () => cmd('adjust', { pid: p.id, delta: -delta }));
}

const EFFECTS = [['fireworks', 'Fireworks'], ['confetti', 'Confetti'], ['applause', 'Applause'], ['win', 'Ta-daa'], ['timeUp', 'Bell'], ['boing', 'Boing'], ['bonk', 'Bonk'], ['boom', 'Boom']];

document.addEventListener('keydown', (e) => {
  if (!state || e.metaKey || e.ctrlKey || e.altKey || e.repeat || document.querySelector('dialog[open]')) return;
  if (e.target.closest('input, select, textarea')) return;
  if ((e.key === ' ' || e.key === 'Enter') && e.target.closest('button, a, summary')) return; // that presses what has the focus
  // The Page keys are what a presentation clicker sends.
  const effect = EFFECTS[Number(e.key) - 1];
  const action = effect && e.key !== ' ' ? () => cmd('effect', { name: effect[0] })
    : { ' ': next, ArrowRight: next, PageDown: next, ArrowLeft: back, PageUp: back, p: togglePause, '+': longer, '=': longer, m: toggleMusic, h: toggleAnswer }[e.key];
  if (!action) return;
  e.preventDefault();
  action();
});
// After a click the space bar should mean "next" again, and not press the same button once more.
document.addEventListener('click', (e) => e.detail > 0 && !e.target.closest('dialog') && e.target.closest('button')?.blur());

// ---------- dialogs ----------

/** build(close) returns the content. */
let refreshDialog = null;
function dialog(title, build) {
  const box = h('div.dlg-body');
  const el = h('dialog.dlg', { 'aria-label': title }, h('div.dlg-head', h('h2', title), h('button.btn', { onclick: () => el.close() }, 'Close')), box);
  const close = () => el.close();
  el.addEventListener('close', () => {
    refreshDialog = null;
    const note = el.querySelector('.note');
    el.remove();
    if (note) showNote(note);
  });
  el.addEventListener('click', (e) => e.target === el && close());
  document.body.append(el);
  box.replaceChildren(...[build(close)].flat(Infinity).filter(Boolean));
  el.showModal();
  return el;
}

const ask = (title, text, yes, action) => dialog(title, (close) => [
  h('p', text),
  h('div.btns', h('button.btn', { onclick: close }, 'Cancel'), h('button.btn.danger', { onclick: () => { close(); action(); } }, yes)),
]);

const TROUBLE = { denied: 'blocked', insecure: 'needs the https link', none: 'not found', skipped: 'not tested' };
/** What the phone test found, in a few words, or null if there is nothing to worry about. */
function phoneNote(check) {
  if (!check) return null;
  if (check.motion === 'skipped' && check.compass === 'skipped') return 'skipped the phone test';
  return [['motion', 'motion sensor'], ['compass', 'compass']].filter(([k]) => check[k] !== 'ok').map(([k, name]) => `${name} ${TROUBLE[check[k]]}`).join(', ') || null;
}

const testsSent = new Map(); // pid -> when their last test was before this one
async function sendTest(p) {
  const before = state.host.checks[p.id]?.at;
  if (!(await cmd('test', { pid: p.id }))) return;
  testsSent.set(p.id, before);
  toast(`${p.name} has the phone test on their screen`);
}
/** Says how a test went that was sent from here. */
function tellTests() {
  for (const [pid, before] of testsSent) {
    const check = state.host.checks[pid];
    if (!playerMap(state)[pid]) testsSent.delete(pid);
    if (!check || check.at === before) continue;
    testsSent.delete(pid);
    toast(`${playerMap(state)[pid].name}’s phone: ${phoneNote(check) || 'everything works'}`);
  }
}

const joinUrl = () => state.joinUrl || `${location.origin}/`;
const pretty = (url) => url.replace(/^https?:\/\//, '').replace(/\/$/, '');
const qr = (url, alt) => h('img.qr', { src: `/qr.svg?u=${encodeURIComponent(url)}`, alt });
const copy = (link) => navigator.clipboard.writeText(link).then(() => toast('Link copied'), () => toast(link));

const joinDialog = () => dialog('Let someone join', () => h('div.join-now', qr(joinUrl(), 'QR code to join'),
  h('div', h('p', h('b', pretty(joinUrl()))), h('p', 'New players can join at any moment. They start with 0 points.'), h('button.btn', { onclick: () => copy(joinUrl()) }, 'Copy the link'))));

function playerDialog(pid) {
  const p = playerMap(state)[pid];
  if (!p) return;
  const score = h('b.big-score');
  const line = h('p.muted');
  const undo = h('button.btn', { onclick: () => cmd('adjust', { pid, delta: -(state.host.adjust[pid] || 0) }) }, 'Take back your points');
  const phone = h('p.muted');
  const test = h('button.btn', { onclick: () => sendTest(playerMap(state)[pid]) }, 'Send the phone test');
  const fill = () => {
    const now = playerMap(state)[pid];
    if (!now) return document.querySelector('dialog[open]')?.close();
    const extra = state.host.adjust[pid];
    score.textContent = fmt(now.score);
    line.textContent = [`Place ${now.rank}`, now.online ? 'online' : 'offline', extra && `${signed(extra)} from you`].filter(Boolean).join(', ');
    undo.classList.toggle('hidden', !extra);
    const check = state.host.checks[pid];
    const busy = !!state.question?.input;
    test.disabled = busy || !now.online;
    phone.textContent = [
      check ? `Last test: ${phoneNote(check) || 'everything works'}.` : 'Not tested yet.',
      !now.online ? 'They are offline now.' : busy ? 'You can send a test when the answers are closed.' : 'The test takes over their screen until they are done or you go on.',
    ].join(' ');
  };
  dialog(p.name, (close) => {
    const points = h('input.field', { type: 'number', step: 50, placeholder: 'Other amount', 'aria-label': 'Points to add or subtract' });
    const name = h('input.field', { value: p.name, maxLength: 16, 'aria-label': 'Name' });
    const link = `${joinUrl().replace(/\/$/, '')}/?token=${state.host.tokens[pid]}`;
    const giveOther = () => { give(p, Number(points.value)); points.value = ''; points.blur(); };
    points.addEventListener('keydown', (e) => e.key === 'Enter' && giveOther());
    const rename = async () => (await cmd('rename', { pid, name: name.value })) && (close(), toast(`Now called ${name.value.trim()}`));
    name.addEventListener('keydown', (e) => e.key === 'Enter' && rename());
    return [
      h('div.who', avatar(p), h('div', score, line)),
      h('h3', 'Points'),
      h('div.btns', [-500, -100, 100, 500].map((n) => h('button.btn', { onclick: () => give(p, n) }, signed(n)))),
      h('div.inline', points, h('button.btn', { onclick: giveOther }, 'Give')),
      h('div.btns', undo),
      h('h3', 'Name'),
      h('div.inline', name, h('button.btn', { onclick: rename }, 'Rename')),
      h('h3', 'Shaking and compass'),
      phone,
      h('div.btns', test),
      h('details', h('summary', 'Move to another phone'),
        h('div.join-now', qr(link, `QR code to continue as ${p.name}`),
          h('div', h('p', `Scan this with the new phone to carry on as ${p.name}.`), h('button.btn', { onclick: () => copy(link) }, 'Copy the link')))),
      h('div.btns', h('button.btn.danger', { onclick: () => { close(); ask(`Remove ${p.name}?`, 'Their score is lost. They can join again as a new player.', 'Remove', () => cmd('kick', { pid })); } }, 'Remove from the game')),
    ];
  });
  fill();
  refreshDialog = fill;
}

function moreDialog() {
  dialog('Backstage', (close) => [
    h('h3', 'Screens'),
    h('div.links', h('a', { href: '/display/', target: '_blank' }, 'Open the TV'), h('a', { href: '/', target: '_blank' }, 'Open a player page'), h('a', { href: '/bingo', target: '_blank' }, 'Test the games')),
    h('h3', 'Questions'),
    state.host.warnings.length ? h('ul.warnings', state.host.warnings.map((w) => h('li', w))) : null,
    h('p.muted', 'Changed content/quiz.js? Load it without losing scores.'),
    h('div.btns', h('button.btn', { onclick: async () => (await cmd('reload')) && (close(), toast('The questions are up to date')) }, 'Reload questions')),
    h('h3', 'Keys'),
    h('dl.keys', [['Space, →', 'next'], ['←', 'back'], ['P', 'pause'], ['+', '15 seconds more'], ['H', 'hide or show answers'], ['M', 'music'], ['1 to 8', 'effects']].map(([k, what]) => [h('dt', k), h('dd', what)])),
    h('p.muted', 'A presentation clicker works too.'),
    h('h3', 'Start over'),
    h('div.btns',
      h('button.btn', { onclick: () => { close(); ask('Restart the quiz?', 'All scores and answers are wiped and everyone goes back to the lobby. Players stay joined.', 'Restart', () => cmd('reset', { keepPlayers: true })); } }, 'Restart quiz'),
      h('button.btn.danger', { onclick: () => { close(); ask('Wipe everything?', 'Scores, answers and all players are gone for good. Everyone has to join again.', 'Wipe everything', () => cmd('reset', { keepPlayers: false })); } }, 'Wipe everything')),
  ]);
}

function cardDialog() {
  dialog('Your own card', (close) => {
    const title = h('input.field', { placeholder: 'Big text', maxLength: 60, 'aria-label': 'Big text' });
    const text = h('input.field', { placeholder: 'Small text (optional)', maxLength: 120, 'aria-label': 'Small text' });
    const show = () => title.value.trim() && (cmd('card', { card: { title: title.value, text: text.value } }), close());
    for (const el of [title, text]) el.addEventListener('keydown', (e) => e.key === 'Enter' && show());
    return [title, text, h('div.btns', h('button.btn.danger', { onclick: show }, 'Put it on the TV'))];
  });
}

// ---------- layout: the preview stays loaded while everything around it updates ----------

const TABS = { script: 'Script', roster: 'Players', tv: 'TV', runsheet: 'Run sheet' }; // on a phone: one at a time
const slot = (sel) => h(sel);
const [tabs, sheetHead, list, sheetFoot, tvHead, tvFrame, sound, fx, script, go, clock, extras, roster] = ['nav.tabs', 'div.run-head', 'ol.run', 'div.run-foot', 'div.tv-head', 'div.tv-frame', 'div.sound', 'section.fx', 'section.script', 'div.go', 'div.clock', 'div.extras', 'section.roster'].map(slot);
tvFrame.append(h('iframe', { src: '/display/?preview', title: 'What the TV shows', tabIndex: -1 }));
const layout = h('div.console', tabs,
  h('nav.runsheet', { 'aria-label': 'Run sheet' }, sheetHead, list, sheetFoot),
  h('div.middle', h('div.stage-row', h('section.tv', tvHead, tvFrame, sound), fx), script, h('section.dock', go, clock, extras)),
  roster);
new ResizeObserver(([{ contentRect }]) => tvFrame.style.setProperty('--s', contentRect.width / 1280)).observe(tvFrame);

let tab = 'script';
function openTab(name) {
  tab = name;
  render();
  scrollTo(0, 0);
}

/** Rebuilds a part only when its data changed, so buttons don't vanish under the mouse. */
const last = new Map();
function part(el, data, build) {
  const json = JSON.stringify(data);
  if (last.get(el) === json) return;
  last.set(el, json);
  const focus = el.contains(document.activeElement) ? document.activeElement.dataset.id : null;
  el.replaceChildren(...[build(data)].flat(Infinity).filter(Boolean));
  if (focus) el.querySelector(`[data-id="${CSS.escape(focus)}"]`)?.focus();
}

// A button must not be replaced between the press and the release, or the click is lost.
let shownStep = null;
let pressing = false;
document.addEventListener('pointerdown', () => (pressing = true), true);
for (const t of ['pointerup', 'pointercancel']) document.addEventListener(t, () => setTimeout(() => { pressing = false; if (state) render(); }), true);
setInterval(() => state && render(), 20_000); // the clock times on the run sheet

function render() {
  if (pressing) return;
  const s = state;
  const H = s.host;
  const moved = shownStep !== s.step.index;
  if (moved) picked = null;
  shownStep = s.step.index;
  layout.dataset.round = groundFor(s);
  layout.dataset.tab = tab;
  if (!layout.isConnected) app.replaceChildren(layout);

  const crowd = s.players.map((p) => [p.id, p.name, p.online, p.score, p.rank, p.prevRank, p.logo, p.ready]);
  const cur = H.current;
  const inNow = cur && s.question.input ? cur.answers.length : null;
  part(tabs, { tab, inNow, of: cur?.eligible.length }, buildTabs);
  part(sheetHead, timeLeftText(s), buildRunHead);
  part(list, { index: s.step.index, steps: H.steps.length, rounds: H.rounds, picked }, buildRun);
  part(sheetFoot, H.warnings.length, buildRunFoot);
  part(tvHead, { screens: s.screens, card: s.tv.card }, buildTvHead);
  part(sound, { music: s.tv.music, volume: s.tv.volume }, buildSound);
  part(fx, s.tv.card, buildFx);
  part(script, { cur, q: s.question && { ...s.question, answered: null }, crowd, step: s.step, checks: s.step.kind === 'lobby' && H.checks, awards: s.awards, showAnswer, joinUrl: s.joinUrl, screens: s.screens, warnings: H.warnings, boost: s.round?.boost }, buildScript);
  part(go, { ...nextUp(s), index: s.step.index, end: s.step.index >= H.steps.length - 1 }, buildGo);
  part(clock, { run: s.run, deadline: s.deadline, paused: !!s.pausedAt, canPause: H.canPause, reading: s.question?.phase === 'read', input: !!s.question?.input }, buildClock);
  part(extras, { auto: H.auto, q: !!s.question, r: s.round?.index, index: s.step.index }, buildExtras);
  part(roster, { crowd, cur, step: s.step, points: s.question?.points, checks: H.checks, adjust: H.adjust, showAnswer }, buildRoster);
  refreshDialog?.();
  if (!moved) return;
  script.scrollTop = 0;
  const here = list.querySelector('.leg.here');
  list.scrollTo({ top: here.offsetTop - list.offsetTop - 60, behavior: 'smooth' });
}

const buildTabs = ({ inNow, of }) => Object.entries(TABS).map(([id, label]) =>
  h('button', { 'data-id': id, 'aria-current': tab === id ? 'page' : null, onclick: () => openTab(id) }, id === 'roster' && inNow !== null ? `${label} ${inNow}/${of}` : label));

// ---------- the run sheet ----------

/** What is left, rounded: it is a guess. `done` is the time on the clock when the podium is reached. */
function timeLeftText(s) {
  const secs = sum(s.host.steps.slice(s.step.index + (s.step.kind === 'lobby' ? 0 : 1)));
  if (!secs) return {};
  const mins = Math.max(5, Math.round(secs / 300) * 5);
  const h = Math.floor(mins / 60);
  const end = new Date(Math.round((Date.now() + secs * 1000) / 300_000) * 300_000);
  return { left: [h && `${h} h`, mins % 60 && `${mins % 60} min`].filter(Boolean).join(' '), done: end.toLocaleTimeString('nl', { hour: '2-digit', minute: '2-digit' }) };
}

const buildRunHead = ({ left, done }) => [
  h('h2', 'Run sheet'),
  left ? h('p', { title: 'A guess: the timers, plus time to talk at each introduction, result and scoreboard. Without breaks.' }, `About ${left} to go`, h('br'), 'Podium around ', h('b', done)) : h('p', 'All done'),
];

const buildRunFoot = (warnings) => h('button.btn', { 'data-id': 'more', onclick: moreDialog }, 'Backstage', warnings ? h('span', `${warnings} to check`) : null);

/** The stops of the evening: the lobby, every round, the podium. */
function legsOf({ steps, rounds }) {
  return [
    { title: 'Lobby', has: (x) => x.kind === 'lobby' },
    ...rounds.map((r, i) => ({ title: r.title, n: r.race ? '=' : i + 1, r: i, has: (x) => x.r === i })),
    { title: 'Podium', has: (x) => x.kind === 'final' },
  ].map((leg) => ({ ...leg, steps: steps.filter(leg.has) })).filter((leg) => leg.steps.length);
}

/** What is unfolded: { leg, item }. Jumping takes two clicks, so it can't happen by accident. */
let picked = null;
const pick = (to) => {
  picked = to;
  render();
};

function buildRun({ index }) {
  const { host } = state;
  const now = host.steps[index];
  const legs = legsOf(host);
  const at = legs.findIndex((leg) => leg.has(now));
  const open = picked?.leg ?? at;
  return legs.map((leg, i) => {
    const single = leg.r === undefined;
    const unfold = () => pick(i === open && picked ? null : { leg: i, item: single ? 0 : null });
    return h('li', { class: `leg${i < at ? ' past' : i === at ? ' here' : ''}` },
      h('button.leg-name', { 'data-id': `leg${i}`, 'aria-expanded': String(i === open), onclick: unfold },
        h('span.leg-n', leg.n), h('span', leg.title), single ? null : h('small', `${Math.max(1, Math.round(sum(leg.steps) / 60))} min`)),
      i === open && (!single || picked) ? h('ol.items', itemsOf(leg).map((item, j) => buildItem(item, i, j, index))) : null);
  });
}

/** The introduction, the questions and the scores of a round, each with its steps. */
function itemsOf(leg) {
  const items = [];
  for (const x of leg.steps) {
    const key = x.kind === 'phase' ? `q${x.qi}` : x.kind;
    const title = x.kind === 'phase' ? state.host.rounds[x.r].questions[x.qi] : stepName(x);
    if (items.at(-1)?.key === key) items.at(-1).steps.push(x);
    else items.push({ key, title, steps: [x] });
  }
  return items;
}

function buildItem({ title, steps }, leg, j, index) {
  const here = steps.some((x) => x.i === index);
  const chosen = picked?.leg === leg && picked.item === j;
  return h('li', { class: `item${here ? ' now' : steps[0].i < index ? ' past' : ''}` },
    h('button.item-name', { 'data-id': `item${leg}-${j}`, title, 'aria-expanded': String(chosen), 'aria-current': here ? 'step' : null, onclick: () => pick({ leg, item: chosen ? null : j }) }, h('span', title)),
    chosen ? h('div.jump', h('span', 'Jump to'), steps.map((x) => h('button.btn', { 'data-id': `jump${x.i}`, onclick: () => { cmd('goto', { index: x.i }); pick(null); } }, stepName(x)))) : null);
}

// ---------- the TV, and what you can put on it ----------

function buildTvHead({ screens, card }) {
  if (card) {
    return h('div.alert', h('b', `“${card.title}” is on the TV`),
      h('div.btns',
        [5, 10].map((minutes) => h('button.btn', { 'data-id': `min${minutes}`, onclick: () => cmd('card', { card: { title: card.title, text: card.text, minutes } }) }, `${minutes} min timer`)),
        h('button.btn', { 'data-id': 'down', onclick: () => cmd('card', { card: null }) }, 'Take it down')));
  }
  if (!screens) return h('div.alert', h('b', 'No TV is connected'), h('a.btn', { href: '/display/', target: '_blank' }, 'Open the TV page'));
  return h('p.muted', screens === 1 ? 'On the TV now' : `On ${screens} TVs now`);
}

const CARDS = [
  { label: 'Break', title: 'Break!', text: 'Stretch your legs. We’ll be right back.' },
  { label: 'Oliebollen', title: 'Oliebollen!', text: 'Mind the powdered sugar on your phone.' },
  { label: 'Cheers', title: 'Cheers!', text: 'Put your phone away for a minute.' },
  { label: 'Quiet please', title: 'Shhh!', text: 'The host is trying to say something.' },
];

let volumeAt = 0;
function buildSound({ music, volume }) {
  // While you drag, tell the TV a few times a second; at the end always.
  const send = (e) => {
    if (e.type === 'input' && performance.now() - volumeAt < 150) return;
    volumeAt = performance.now();
    cmd('volume', { volume: Number(e.target.value) / 100 });
  };
  return [
    h('label.volume', 'TV volume', h('input', { 'data-id': 'volume', type: 'range', min: 0, max: 100, step: 5, value: Math.round(volume * 100), oninput: send, onchange: send })),
    toggle('music', 'Music', music, toggleMusic),
  ];
}

function buildFx(card) {
  return [
    h('h2', 'Cards'),
    h('div.pads',
      CARDS.map((c) => h('button.btn', { 'data-id': c.label, 'aria-pressed': String(card?.title === c.title), onclick: () => cmd('card', { card: card?.title === c.title ? null : { title: c.title, text: c.text } }) }, c.label)),
      h('button.btn', { 'data-id': 'own', onclick: cardDialog }, 'Your own…')),
    h('h2', 'Effects'),
    h('div.pads', EFFECTS.map(([name, label], i) => h('button.btn', { 'data-id': name, onclick: () => cmd('effect', { name }) }, h('kbd', i + 1), label))),
  ];
}

// ---------- the desk ----------

const buildGo = ({ verb, more, index, end }) => [
  h('button.btn.back', { 'data-id': 'back', onclick: back, disabled: index === 0 }, 'Back'),
  h('button.launch', { 'data-id': 'next', onclick: next, disabled: end }, h('b', verb), more ? h('span', more) : null),
];

const toggle = (id, label, on, set) => h('button.switch', { 'data-id': id, role: 'switch', 'aria-checked': String(on), onclick: () => set(!on) }, h('i'), label);

function buildClock({ paused, canPause, reading, input, deadline }) {
  if (!deadline) return h('p.muted', reading ? 'Everyone is reading. The timer waits for you.' : input ? 'No timer here: it closes when everyone is in, or when you say so.' : 'No timer now. Take your time.');
  return [
    timerBar(state),
    canPause ? h('div.btns',
      h('button.btn', { 'data-id': 'less', onclick: () => cmd('extend', { seconds: -10 }) }, '−10 s'),
      h('button.btn', { 'data-id': 'pause', 'aria-pressed': String(paused), onclick: togglePause }, paused ? 'Carry on' : 'Pause'),
      h('button.btn', { 'data-id': 'plus', onclick: longer }, '+15 s')) : h('p.muted', 'This game can’t be paused'),
  ];
}

function buildExtras({ auto, q, r }) {
  const later = r === undefined ? null : state.host.steps.find((x) => x.i > state.step.index && x.r !== r);
  return [
    toggle('auto-close', 'Close when all are in', auto.close, (close) => cmd('auto', { close })),
    h('div.btns',
      q ? h('button.btn.quiet', { 'data-id': 'again', onclick: () => ask('Ask this question again?', 'All answers to this question are wiped and it starts from the beginning.', 'Restart question', () => cmd('restart')) }, 'Restart question') : null,
      later ? h('button.btn.quiet', { 'data-id': 'skip', onclick: () => ask('Skip the rest of this round?', `The next stop is ${later.r === undefined ? 'the podium' : state.host.rounds[later.r].title}. You can always jump back.`, 'Skip', () => cmd('goto', { index: later.i })) }, 'Skip round') : null),
  ];
}

// ---------- the script: what to say, and what only you may know ----------

function buildScript(data) {
  const { kind } = state.step;
  return [
    { lobby: lobbyScript, intro: introScript, leaderboard: scoresScript, final: finalScript, phase: questionScript }[kind](data),
    comingUp(),
  ];
}

/** Where we are in the round, and the steps of this question. */
function scriptHead(steps = []) {
  const { round, question } = state;
  const here = question && round.questionCount > 1 ? `Question ${question.number} of ${question.count}` : null;
  return h('div.script-head',
    h('p', h('b', round.ties ? round.title : `${round.number}. ${round.title}`), here ? `, ${here.toLowerCase()}` : ''),
    steps.length > 1 ? h('ol.track', steps.map((x) => h('li', { 'aria-current': x.i === state.step.index ? 'step' : null }, stepName(x)))) : null);
}

function questionScript({ cur, q }) {
  const x = stepNow();
  const steps = state.host.steps.filter((y) => y.kind === 'phase' && y.r === x.r && y.qi === x.qi);
  const d = q.data || {};
  const reveal = q.phase === 'reveal';
  const secret = cur.correct || cur.explain || cur.note;
  return [
    scriptHead(steps),
    h('h1', d.q || state.host.rounds[x.r].questions[x.qi]),
    d.lyrics ? h('p.say', `“${d.lyrics}”`) : null,
    Array.isArray(d.options) && !reveal ? h('ol.options', d.options.map((o) => h('li', o.text ?? o))) : null,
    secret ? h('div.secret', { class: `secret${showAnswer ? '' : ' shut'}` },
      h('button.btn', { 'data-id': 'peek', onclick: toggleAnswer }, showAnswer ? 'Hide answer' : 'Show answer'),
      showAnswer ? h('div',
        cur.correct ? h('p.correct', cur.correct) : null,
        cur.explain ? h('p.say', cur.explain) : null,
        cur.note ? h('p.muted', `Only for you: ${cur.note}`) : null) : h('p.muted', 'The answer is hidden')) : null,
    cur.verify ? h('p.check', `Fact-check: ${cur.verify === true ? 'verify this answer' : cur.verify}`) : null,
    reveal && cur.hasActions && cur.result?.entries?.some((e) => typeof (e.correct ?? e.right) !== 'undefined') && !d.options ? h('p.muted', 'Marked wrong but good enough? Tap the answer in the player list.') : null,
  ];
}

function introScript({ boost }) {
  const x = stepNow();
  const r = state.host.rounds[x.r];
  const { ties, number, count } = state.round;
  return [
    h('p.muted', ties ? 'Tiebreaker' : `Round ${number} of ${count}`),
    h('h1', r.title),
    h('p.say', r.description),
    boost?.pids.length ? h('p', h('b', `Comeback round. `), `${names(boost.pids)} get ×${boost.multiplier} points.`) : null,
    ties?.map(({ place, pids }) => h('p', h('b', `For place ${place}: `), names(pids))),
    r.questions.length > 1 ? h('ol.agenda', r.questions.map((t) => h('li', t))) : null,
  ];
}

/** Something to say about the scores. */
function scoresScript() {
  const list = [...state.players].sort((a, b) => a.rank - b.rank);
  const top = list.filter((p) => p.rank === 1);
  const second = list.find((p) => p.rank > 1);
  const climb = Math.max(0, ...list.map((p) => (p.prevRank ?? p.rank) - p.rank));
  const best = Math.max(0, ...list.map((p) => p.score - (p.prevScore ?? 0)));
  const before = list.some((p) => p.prevScore); // or else everybody was first
  const who = (test) => names(list.filter(test).map((p) => p.id));
  return [
    scriptHead(),
    top.length && top[0].score > 0 ? h('h1', top.length > 1 ? `${names(top.map((p) => p.id))} share the lead` : `${top[0].name} leads with ${fmt(top[0].score)}`) : h('h1', 'No points yet'),
    h('ul.facts',
      top.length === 1 && second ? h('li', `${fmt(top[0].score - second.score)} points ahead of ${who((p) => p.rank === second.rank)}`) : null,
      best ? h('li', `Best of this round: ${who((p) => p.score - (p.prevScore ?? 0) === best)}, ${signed(best)}`) : null,
      climb && before ? h('li', `Biggest climb: ${who((p) => p.prevRank - p.rank === climb)}, up ${climb} ${climb === 1 ? 'place' : 'places'}`) : null),
  ];
}

function finalScript({ awards }) {
  const top = state.players.filter((p) => p.rank <= 3 && p.score > 0).sort((a, b) => a.rank - b.rank);
  return [
    h('h1', 'Happy New Year!'),
    h('ol.podium', [3, 2, 1].map((n) => {
      const here = top.filter((p) => p.rank === n);
      return here.length ? h('li', h('b', `${n}. ${names(here.map((p) => p.id))}`), ` ${fmt(here[0].score)}`) : null;
    })),
    awards?.length ? h('dl.awards', awards.map((a) => h('div', h('dt', `${a.title}: ${names(a.pids)}`), h('dd', a.text)))) : null,
  ];
}

/** Before the start: how people get in, and what still needs attention. */
function lobbyScript({ screens, warnings, checks }) {
  const { players } = state;
  const busy = players.filter((p) => !p.ready);
  const trouble = players.map((p) => [p, phoneNote(checks[p.id])]).filter(([, note]) => note);
  const row = (ok, title, text) => h('li', { class: ok ? '' : 'todo' }, h('b', title), h('span', text));
  return [
    h('h1', 'Get everyone in'),
    h('div.doors', h('div', qr(joinUrl(), 'QR code to join'), h('p.url', pretty(joinUrl()))),
    h('ul.preflight',
      row(screens, 'TV', screens ? 'connected' : 'open the TV page on the big screen'),
      row(players.length && !busy.length, 'Players', !players.length ? 'nobody yet' : busy.length ? `${players.length} in, still waiting for ${names(busy.map((p) => p.id))}` : `all ${players.length} are ready`),
      players.length ? row(!trouble.length, 'Phones', trouble.length ? trouble.map(([p, note]) => `${p.name}: ${note}`).join('; ') : 'no problems found') : null,
      row(!warnings.length, 'Questions', warnings.length ? `${warnings.length} to check, see Backstage` : 'no problems found'))),
  ];
}

/** The question or round after this one, so you can already talk towards it. */
function comingUp() {
  const { steps, rounds } = state.host;
  const x = stepNow();
  if (x.kind === 'intro') return null; // its questions are listed
  const to = steps.slice(x.i + 1).find((y) => y.kind !== 'leaderboard' && (y.r !== x.r || y.qi !== x.qi));
  if (!to || to.i === x.i + 1) return null; // then the big button already says it
  const what = to.kind === 'final' ? 'the podium' : to.kind === 'intro' ? `${rounds[to.r].race ? 'the tiebreaker' : `round ${to.r + 1}`}, ${rounds[to.r].title}` : `question ${to.qi + 1}, ${rounds[to.r].questions[to.qi]}`;
  return h('p.coming', h('b', 'After this: '), what);
}

// ---------- the players: everything about somebody is in one row ----------

function buildRoster({ cur, points, checks, adjust }) {
  const s = state;
  const order = [...s.players].sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name));
  const online = order.filter((p) => p.online).length;
  const scored = order.some((p) => p.score); // until then everybody is first
  const before = order.some((p) => p.prevScore);
  const input = !!s.question?.input;
  const answers = Object.fromEntries((cur?.answers || []).map((a) => [a.pid, a]));
  const eligible = new Set(cur?.eligible);
  const count = order.filter((p) => answers[p.id]).length;
  const late = input && count * 2 >= eligible.size; // the last ones stand out
  const missing = order.filter((p) => p.online && eligible.has(p.id) && !answers[p.id]);
  const marks = Object.fromEntries((cur?.result?.entries || []).map((e) => [e.pid, e]));

  const middle = (p) => {
    if (input) {
      const a = answers[p.id];
      if (a) return [h('span.answer', { title: showAnswer ? a.text : null }, showAnswer ? a.text : 'Answered'), h('small', `${(a.ms / 1000).toFixed(1)} s`)];
      if (!p.online) return h('span.gone', 'Offline');
      return eligible.has(p.id) ? h('span', { class: late ? 'late' : 'muted' }, 'Thinking…') : null;
    }
    if (cur?.result) return resultOf(cur, p, marks[p.id], answers[p.id]);
    if (!p.online) return h('span.gone', 'Offline');
    if (s.step.kind === 'lobby') return h('span', { class: phoneNote(checks[p.id]) ? 'late' : 'muted' }, phoneNote(checks[p.id]) || (p.ready ? 'Ready' : 'Getting ready'));
    if (s.step.kind === 'leaderboard') {
      const up = (p.prevRank ?? p.rank) - p.rank;
      return up && before ? h('span', `${up > 0 ? 'Up' : 'Down'} ${Math.abs(up)}`) : null;
    }
    return adjust[p.id] ? h('span.muted', `${signed(adjust[p.id])} from you`) : null;
  };
  const gain = (p) => (points ? points[p.id] || 0 : s.step.kind === 'leaderboard' ? p.score - (p.prevScore ?? 0) : 0);

  return [
    h('div.roster-head',
      input ? h('h2', h('b', count), ` of ${eligible.size} answered`) : h('h2', h('b', order.length), order.length === 1 ? ' player' : ' players'),
      online < order.length ? h('span.gone', `${order.length - online} offline`) : null,
      h('button.btn', { 'data-id': 'join', onclick: joinDialog }, 'Add'),
      late && missing.length && missing.length <= 5 ? h('p.late', `Waiting for ${names(missing.map((p) => p.id))}`) : null),
    order.length ? h('ol.crew', order.map((p) => h('li', { class: `mate${p.online ? '' : ' off'}${input && answers[p.id] ? ' in' : ''}` },
      h('span.rank', scored ? p.rank : ''), avatar(p),
      h('button.mate-name', { 'data-id': p.id, title: 'Points, name, phone test, new phone', onclick: () => playerDialog(p.id) }, p.name),
      h('div.mid', middle(p)),
      gain(p) ? h('span.gain', signed(gain(p))) : null,
      h('span.score', scored ? fmt(p.score) : '')))) : h('p.muted', 'Nobody here yet. The QR code is on the TV.'),
  ];
}

/** Their answer at the result; typed ones are buttons to overrule the check. */
function resultOf(cur, p, e, a) {
  const flip = (field) => cmd('action', { action: { kind: 'toggle', pid: p.id, field } });
  const mark = (ok, text, field) => h('button.mark', { class: `mark ${ok ? 'ok' : 'no'}`, 'data-id': `m${p.id}${field || ''}`, 'aria-pressed': String(ok), title: ok ? 'Right. Tap to mark it wrong' : 'Wrong. Tap to mark it right', onclick: () => flip(field) }, h('b', ok ? '✓' : '✗'), h('span', text || 'nothing'));
  if (e && (cur.type === 'pixel' || (cur.type === 'teletekst' && cur.result.typed))) return mark(e.correct, e.text);
  if (e && cur.type === 'song' && cur.result.typed) return Object.keys(e.right).map((f) => mark(e.right[f], e.value[f], f));
  return a ? h('span.answer', { title: a.text }, a.text) : h('span.muted', 'No answer');
}
