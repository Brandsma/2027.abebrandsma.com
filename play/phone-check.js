import { awake, store } from '/shared/net.js';
import { cardSvg } from '/shared/point/rocket.js';
import { h } from '/shared/ui.js';
import { asksPermission, compass, enableSensors, motion, wake } from './sensors.js';

// The test in the lobby: shake the phone, wave it in a figure of eight, turn it round, done. Whatever doesn't work gets instructions for this
// phone, and nobody gets stuck: every round can also be played without the sensors.

const KEY = 'nyq.check';
const FRESH = 12 * 3600 * 1000; // the next party starts with a new test
const SHAKE = 14; // about a second of proper shaking
const PARTS = 8;
const WAVE = 5; // seconds of moving in a figure of eight, which is what a compass calibrates itself with
const LAP = 2.6; // seconds for the phone in the picture to go round once

const saved = store.get(KEY);
let result = saved && Date.now() - saved.at < FRESH ? saved : null;
if (result && (result.motion === 'ok' || result.compass === 'ok')) wake();

export const phoneChecked = () => !!result;
export const phoneTrouble = () => !!result && (result.motion !== 'ok' || result.compass !== 'ok');

// ---------- which phone is this ----------

const ua = navigator.userAgent;
const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
const android = /Android/.test(ua);
const inApp = /FBAN|FBAV|Instagram|Line\/|; wv\)/.test(ua) || (ios && !/Safari\//.test(ua));
const browser = /CriOS/.test(ua) ? 'Chrome' : /FxiOS|Firefox/.test(ua) ? 'Firefox' : /EdgiOS|EdgA/.test(ua) ? 'Edge'
  : /SamsungBrowser/.test(ua) ? 'Samsung Internet' : ios ? 'Safari' : /Chrome/.test(ua) ? 'Chrome' : 'your browser';

/** This player's own link, so another browser carries on as the same player. */
const myLink = (origin = location.origin) => `${origin}${location.pathname}?token=${encodeURIComponent(store.get('nyq.token') || '')}`;
const secureOrigin = () => (location.protocol === 'http:' && /\.[a-z]{2,}$/i.test(location.hostname) && !/\.(local|lan|home|internal)$/i.test(location.hostname) ? `https://${location.hostname}` : null);

const WITHOUT = {
  motion: 'Without it you tap the screen instead of shaking.',
  compass: 'Without it you turn the arrow with your finger instead of the phone.',
  awake: 'If your screen does lock, just unlock it. You keep your place and your points.',
};

/** What to do about it: { title, text, steps, link, copy }. */
function advice(part, why) {
  if (part === 'awake') {
    return {
      title: 'Keep your screen on', text: 'Your phone may lock itself while you wait for a question.',
      steps: ios ? ['Turn off Low Power Mode, if it’s on', 'Open Settings, then Display & Brightness, then Auto-Lock', 'Choose 5 minutes']
        : ['Turn off battery saver, if it’s on', 'Open Settings, then Display, then Screen timeout', 'Choose 10 minutes'],
    };
  }
  const name = part === 'motion' ? 'motion sensor' : 'compass';
  if (!ios && !android) return { title: 'Is this a phone?', text: `We can’t find a ${name} here.`, steps: ['Open the quiz on your phone: scan the code on the big screen'] };
  if (why === 'insecure') {
    const origin = secureOrigin();
    return {
      title: 'You need the secure link', text: 'Phones only share their sensors with pages that start with https.',
      steps: origin ? ['Tap the button below. You stay the same player', 'Run this test again'] : ['Ask the host for the link that starts with https', 'Join there with the same name'],
      link: origin && myLink(origin),
    };
  }
  if (inApp) {
    return {
      title: `Open this in ${ios ? 'Safari' : 'Chrome'}`, text: 'You opened the quiz inside another app, and we can’t use the sensors there.',
      steps: ['Copy your link with the button below', `Open ${ios ? 'Safari' : 'Chrome'} and paste it in the address bar`, 'Run this test again'], copy: true,
    };
  }
  if (why === 'denied') {
    return {
      title: `Your ${name} is blocked`,
      text: ios ? 'Your iPhone remembers a “Don’t Allow” until you close the browser.' : `${browser} isn’t allowed to use the sensors on this page.`,
      steps: ios ? [`Close ${browser} completely: swipe up from the bottom, hold, and swipe ${browser} away`, `Open ${browser} again and go back to this page`, 'Run the test and tap Allow']
        : ['Tap the icon to the left of the web address', 'Open Permissions and allow Motion sensors', 'Not there? Tap ⋮, then Settings, Site settings, Motion sensors'],
      reload: !ios,
    };
  }
  return {
    title: `No sign of your ${name}`, text: part === 'compass' ? 'Some phones don’t have a compass, but often these steps get it working.' : 'We’re not picking up any movement from your phone.',
    steps: [
      part === 'compass' ? 'Take off a case with a magnet, and move away from speakers' : null,
      part === 'compass' ? 'Wave your phone in a figure of eight a few times' : null,
      android ? 'Check that “Sensors off” is not on in your quick settings' : null,
      android && browser !== 'Chrome' ? 'Try opening your link in Chrome' : null,
      'Then try again',
    ].filter(Boolean),
    copy: android && browser !== 'Chrome',
  };
}

// ---------- pictures ----------

const phoneSvg = (me) => `<svg viewBox="0 0 120 210" aria-hidden="true">
  <rect x="3" y="3" width="114" height="204" rx="17" fill="#17130f"/><rect x="11" y="13" width="98" height="184" rx="8" fill="#fff"/>
  <clipPath id="pc-glass"><rect x="11" y="13" width="98" height="184" rx="8"/></clipPath>
  <g clip-path="url(#pc-glass)"><rect class="pc-fill" x="11" y="13" width="98" height="184" fill="#ffc31f"/></g>
  <circle cx="60" cy="105" r="33" fill="${me.color}" stroke="#17130f" stroke-width="3"/><image href="${me.logo}" x="31" y="76" width="58" height="58" clip-path="circle(50%)"/></svg>`;

const at = (deg, r) => `${(Math.sin((deg * Math.PI) / 180) * r).toFixed(1)} ${(-Math.cos((deg * Math.PI) / 180) * r).toFixed(1)}`;
const ringSvg = () => `<svg class="pc-ring" viewBox="-118 -118 236 236" aria-hidden="true">${Array.from({ length: PARTS }, (_, i) => {
  const [a, b] = [(i - 0.5) * (360 / PARTS) + 2, (i + 0.5) * (360 / PARTS) - 2];
  return `<path d="M${at(a, 109)}A109 109 0 0 1 ${at(b, 109)}"/>`;
}).join('')}</svg>`;

/** A figure of eight that colours in along the way, with a phone going round it. */
const EIGHT = 'M130 70C160 20 235 20 235 70S160 120 130 70S25 20 25 70S100 120 130 70Z';
const eightSvg = () => `<svg class="pc-eight" viewBox="0 0 260 140" aria-hidden="true"><path d="${EIGHT}"/><path class="done" d="${EIGHT}" pathLength="1"/>
  <g><rect x="-13" y="-23" width="26" height="46" rx="5" fill="#17130f"/><rect x="-10" y="-19" width="20" height="38" rx="2" fill="#fff"/></g></svg>`;

// ---------- the test ----------

/** `asked`: the host sent this test, so it may come in the middle of the quiz. */
export function phoneCheck(app, { me, asked, onDone, onResult }) {
  const outcome = { motion: null, compass: null };
  const root = h('div.pc');
  app.append(root);
  let waved = false; // the figure of eight comes before every try of the compass
  let screen = 0; // a frame loop stops when the next screen is up

  /** One screen: a picture that takes the room, words, buttons. */
  function show({ picture, kicker, title, text, body, buttons }) {
    screen++;
    const head = h('h1.pc-title', { tabIndex: -1 }, title);
    root.replaceChildren(...[
      picture && h('div.pc-picture', picture),
      h('div.pc-words', kicker && h('p.kicker', kicker), head, text && h('p.pc-text', { 'aria-live': 'polite' }, text)),
      body, h('div.pc-buttons', buttons),
    ].filter(Boolean));
    app.scrollTop = 0;
    head.focus({ preventScroll: true });
    return screen;
  }
  const button = (label, onclick, kind = 'primary') => h(`button.btn.big.${kind}`, { onclick }, label);
  function everyFrame(mine, fn) {
    let last = performance.now();
    const loop = (now) => {
      if (mine !== screen || !root.isConnected) return;
      fn(Math.min(0.1, (now - last) / 1000));
      last = now;
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  function intro() {
    show({
      picture: h('div.pc-phone.hello', { html: phoneSvg(me) }),
      title: asked ? 'Let’s test your phone' : 'First, a quick phone test',
      text: `${asked ? 'The host sent you this test.' : 'Some rounds want you to shake your phone or point it somewhere.'} ${asksPermission() ? 'If your phone asks for access, tap Allow.' : 'This takes ten seconds.'}`,
      buttons: [button('Test my phone', begin), button(asked ? 'Not now' : 'Skip the test', skip, 'ghost')],
    });
  }

  async function begin(e) {
    const btn = e.currentTarget;
    btn.disabled = true;
    btn.textContent = 'Looking for sensors…';
    outcome.motion = outcome.compass = null;
    waved = false;
    await enableSensors();
    if (root.isConnected) next();
  }

  /** The first thing that is still open. */
  function next() {
    for (const [part, sensor, test] of [['motion', motion, shake], ['compass', compass, waved ? turn : wave]]) {
      if (outcome[part]) continue;
      if (sensor.mode === 'on') return test();
      outcome[part] = sensor.why || 'none';
    }
    finish();
  }
  const passed = (part) => {
    outcome[part] = 'ok';
    navigator.vibrate?.([20, 40, 60]);
    screen++;
    setTimeout(() => root.isConnected && next(), 700);
  };
  const stuck = (part) => button('Nothing happens', () => { outcome[part] = 'none'; next(); }, 'ghost');

  function shake() {
    const phone = h('div.pc-phone', { html: phoneSvg(me) });
    const fill = phone.querySelector('.pc-fill');
    let energy = 0;
    const mine = show({ picture: phone, kicker: 'Test 1 of 3', title: 'Shake it!', text: 'Hold on tight and keep going until the phone is full.', buttons: [stuck('motion')] });
    everyFrame(mine, (dt) => {
      const fresh = performance.now() - motion.t < 200;
      if (fresh && motion.mag > 4) energy += motion.mag * dt;
      const full = Math.min(1, energy / SHAKE);
      fill.style.transform = `translateY(${(1 - full) * 100}%)`;
      phone.style.transform = fresh ? `translate(${Math.max(-26, Math.min(26, motion.x * 1.6))}px, ${Math.max(-26, Math.min(26, -motion.y * 1.6))}px)` : '';
      if (full < 1) return;
      phone.style.transform = '';
      root.querySelector('.pc-title').textContent = 'That works!';
      passed('motion');
    });
  }

  /** Everybody does this, also when the compass seems fine: a phone doesn't always know that it is off. */
  function wave() {
    const picture = h('div.pc-wave', { html: eightSvg() });
    const [, line] = picture.querySelectorAll('path');
    const phone = picture.querySelector('g');
    const length = line.getTotalLength();
    const go = () => { waved = true; next(); };
    let moved = 0;
    let lap = 0;
    const mine = show({
      picture, kicker: 'Test 2 of 3', title: 'Draw an eight', text: 'Wave your phone through the air in a big figure of eight, and keep going. That sets the compass right.',
      buttons: [button('I’ve done that', go, 'ghost')],
    });
    everyFrame(mine, (dt) => {
      lap = (lap + dt / LAP) % 1;
      const { x, y } = line.getPointAtLength(lap * length);
      phone.setAttribute('transform', `translate(${x} ${y}) rotate(${(x - 130) / 4})`);
      if (performance.now() - motion.t < 200 && motion.mag > 1.2) moved += dt;
      line.style.strokeDashoffset = 1 - Math.min(1, moved / WAVE);
      if (moved < WAVE) return;
      screen++;
      waved = true;
      navigator.vibrate?.([20, 40, 60]);
      root.querySelector('.pc-title').textContent = 'Nicely done!';
      root.querySelector('.pc-buttons').replaceChildren(); // it goes on by itself
      setTimeout(() => root.isConnected && next(), 700);
    });
  }

  function turn() {
    const card = h('div.pc-card', { html: cardSvg() + ringSvg() });
    const parts = [...card.querySelectorAll('.pc-ring path')];
    let shown = compass.heading;
    let seen = 0;
    const flat = 'Hold it flat like a plate, and turn all the way round.';
    const mine = show({ picture: h('div.pc-compass', card, h('i')), kicker: 'Test 3 of 3', title: 'Now spin around', text: flat, buttons: [stuck('compass')] });
    const text = root.querySelector('.pc-text');
    everyFrame(mine, () => {
      shown += ((((compass.heading - shown) % 360) + 540) % 360 - 180) * 0.22;
      card.style.transform = `rotate(${-shown}deg)`;
      const tip = compass.tilt > 50 ? 'Lay it flatter, like a plate.' : compass.accuracy != null && (compass.accuracy < 0 || compass.accuracy > 30) ? 'Your compass isn’t sure yet. Wave your phone in a figure of eight.' : flat;
      if (text.textContent !== tip) text.textContent = tip;
      const part = parts[((Math.round(shown / (360 / PARTS)) % PARTS) + PARTS) % PARTS];
      if (compass.tilt > 50 || part.classList.contains('on')) return;
      part.classList.add('on');
      seen++;
      navigator.vibrate?.(8);
      if (seen < PARTS) return;
      root.querySelector('.pc-title').textContent = 'You found north!';
      passed('compass');
    });
  }

  function save() {
    result = { at: Date.now(), motion: outcome.motion || 'skipped', compass: outcome.compass || 'skipped', awake: awake.on ? 'ok' : 'off' };
    store.set(KEY, result);
    onResult(result);
  }
  function skip() {
    if (!asked || !result) save(); // “not now” doesn't undo a test that went well before
    onDone();
  }

  function finish() {
    save();
    const rows = [
      ['motion', 'Shaking', outcome.motion], ['compass', 'Compass', outcome.compass], ['awake', 'Screen stays on', awake.on ? 'ok' : 'off'],
    ];
    const bad = rows.filter(([, , why]) => why !== 'ok');
    const serious = bad.some(([part]) => part !== 'awake');
    show({
      title: !bad.length ? 'Your phone is ready' : serious ? 'Not everything works yet' : 'Your phone is almost ready',
      text: !bad.length ? 'Everything works. Keep this page open tonight.' : serious ? 'Tap what isn’t working and we’ll help you.' : 'One thing to change, if you like.',
      body: h('div.pc-list', rows.map(([part, name, why]) => (why === 'ok'
        ? h('div.pc-row', h('b.ok', '✓'), h('span', name), h('span.pc-state', 'works'))
        : h('button.pc-row', { onclick: () => help(part, why) }, h('b.no', '!'), h('span', name), h('span.pc-state.fix', 'Fix it'))))),
      buttons: [button(serious ? 'Play without it' : 'Carry on', onDone, serious ? 'ghost' : 'primary')],
    });
  }

  function help(part, why) {
    const a = advice(part, why);
    if (part !== 'awake') store.del(KEY); // most fixes end in a new page, which then starts with the test
    const again = async (e) => {
      if (a.reload) return location.reload();
      if (part === 'awake') return finish();
      outcome[part] = null;
      if (part === 'compass') waved = false;
      e.currentTarget.disabled = true;
      await enableSensors();
      if (root.isConnected) next();
    };
    const copy = async (e) => {
      const btn = e.currentTarget;
      try {
        await navigator.clipboard.writeText(myLink());
        btn.textContent = 'Copied';
      } catch {
        btn.replaceWith(h('input.text', { value: myLink(), readOnly: true, 'aria-label': 'Your link', onfocus: (ev) => ev.target.select() }));
      }
    };
    show({
      title: a.title, text: a.text,
      body: h('div.pc-help', h('ol', a.steps.map((s) => h('li', s))), h('p', WITHOUT[part])),
      buttons: [
        a.link ? h('a.btn.big.primary', { href: a.link }, 'Open the secure page') : null,
        a.copy ? button('Copy my link', copy) : null,
        button(part === 'awake' ? 'Done' : a.reload ? 'I’ve allowed it' : 'Try again', again, a.link || a.copy ? 'ghost' : 'primary'),
        button('Back', finish, 'ghost'),
      ],
    });
  }

  intro();
}
