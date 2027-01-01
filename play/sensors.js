// The motion sensor and the compass, shared by the test in the lobby and the rounds that use them.
//
// iPhones only give access after a tap on the page and a yes in a dialog; newer Android browsers can ask too. That
// yes lasts as long as the page, so wake() asks again at the first tap after a reload (without a dialog, normally).
import { norm } from '/shared/point/rocket.js';

const WAIT = 2000; // a sensor that says nothing for this long isn't there

/** mode: 'unknown' until asked, then 'on' or 'off'. why: 'denied', 'insecure' or 'none' when it is off. */
export const motion = { mode: 'unknown', why: null, mag: 0, x: 0, y: 0, t: 0 };
export const compass = { mode: 'unknown', why: null, heading: null, accuracy: null, tilt: 0 };

const screenAngle = () => screen.orientation?.angle ?? window.orientation ?? 0;
const alive = (sensor) => Object.assign(sensor, { mode: 'on', why: null });

function onMotion(e) {
  const a = e.acceleration;
  const g = e.accelerationIncludingGravity;
  if (a?.x != null) Object.assign(motion, { mag: Math.hypot(a.x, a.y, a.z), x: a.x, y: a.y });
  else if (g?.x != null) Object.assign(motion, { mag: Math.abs(Math.hypot(g.x, g.y, g.z) - 9.81), x: 0, y: 0 });
  else return;
  motion.mag = Math.min(motion.mag, 60);
  motion.t = performance.now();
  alive(motion);
}

// iOS gives a ready-made compass heading; Android gives alpha against true north (absolute event).
let absolute = false;
function onOrientation(e) {
  if (e.type === 'deviceorientationabsolute' && e.alpha != null) absolute = true;
  else if (absolute) return;
  compass.tilt = Math.max(Math.abs(e.beta || 0), Math.abs(e.gamma || 0));
  if (e.webkitCompassHeading != null) {
    compass.heading = norm(e.webkitCompassHeading + screenAngle());
    compass.accuracy = e.webkitCompassAccuracy;
  } else if (e.alpha != null && e.absolute) compass.heading = norm(360 - e.alpha + screenAngle());
  else return;
  alive(compass);
}

const mustAsk = () => [window.DeviceMotionEvent, window.DeviceOrientationEvent].some((E) => typeof E?.requestPermission === 'function');
export const asksPermission = mustAsk;

/** 'granted', 'denied', 'missing' or 'later' (there was no tap to ask with). */
async function ask(E) {
  if (!E) return 'missing';
  if (typeof E.requestPermission !== 'function') return 'granted';
  try {
    return await E.requestPermission();
  } catch {
    return 'later';
  }
}

async function blocked(names) {
  const states = await Promise.all(names.map((name) => navigator.permissions?.query({ name }).then((p) => p.state, () => null) ?? null));
  return states.includes('denied');
}

let running = null;
/** Switches both sensors on. Call it straight from a click: both have to be asked before the first await. */
export function enableSensors() {
  const asked = running ? null : [ask(window.DeviceMotionEvent), ask(window.DeviceOrientationEvent)];
  running ??= start(asked).finally(() => (running = null));
  return running;
}

async function start(asked) {
  const [m, c] = await Promise.all(asked);
  if (m === 'granted') window.addEventListener('devicemotion', onMotion);
  if (c === 'granted') {
    window.addEventListener('deviceorientationabsolute', onOrientation);
    window.addEventListener('deviceorientation', onOrientation);
  }
  const until = performance.now() + WAIT;
  const waiting = () => (m === 'granted' && motion.mode !== 'on') || (c === 'granted' && compass.mode !== 'on');
  while (waiting() && performance.now() < until) await new Promise((r) => setTimeout(r, 50));
  for (const [sensor, answer, names] of [[motion, m, ['accelerometer']], [compass, c, ['magnetometer', 'gyroscope']]]) {
    if (sensor.mode === 'on' || answer === 'later') continue;
    sensor.why = !window.isSecureContext ? 'insecure' : answer === 'denied' || (await blocked(names)) ? 'denied' : 'none';
    sensor.mode = 'off';
  }
}

/** After a reload, for a phone that passed the test before. */
export function wake() {
  if (!mustAsk()) return void enableSensors();
  document.addEventListener('click', () => enableSensors(), { once: true, capture: true });
}
