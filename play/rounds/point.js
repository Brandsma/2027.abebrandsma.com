import { h } from '/shared/ui.js';
import { cardSvg, norm, rocketSvg, showTimes, windWords } from '/shared/point/rocket.js';
import { compass, enableSensors } from '../sensors.js';
import { qHeader } from './common.js';

let sensor = 'unknown'; // 'compass' | 'dial' | 'unknown': how this question is played

const label = (d) => `${Math.round(norm(d)) % 360}° ${windWords(d)}`;

const FLICK = 40; // px
let firedAt = 0; // so the rocket also flies off when the next screen takes over

/** The compass card with the rocket on it. The compass turns the card, a finger turns the rocket. */
function table(me) {
  const card = h('div.pt-card', { html: cardSvg() });
  const rocket = h('div.pt-rocket', { html: `<svg viewBox="-24 0 48 200" aria-hidden="true">${rocketSvg(me)}</svg>` });
  const aim = h('div.pt-aim', rocket);
  return { el: h('div.pt-table', card, aim), card, aim, rocket };
}

export default {
  answer(el, state, api) {
    const { from } = state.question.data;
    sensor = 'unknown';
    const t = table(state.me);
    const readout = h('p.pt-readout');
    const hint = h('p.pt-hint');
    const button = h('button.btn.primary.big');
    el.append(qHeader(state), t.el, h('div.pt-under', readout, hint), button);

    let dialAngle = api.draft.get('dial', null); // where the finger left the rocket; the compass is live
    let shown = null; // smoothed, and what counts: you get the direction you see
    let press = null;
    let busy = false;

    async function fire(heading = shown) {
      if (heading == null || busy) return;
      busy = true;
      firedAt = performance.now();
      navigator.vibrate?.([15, 40, 60]);
      const res = await api.submit({ heading: norm(heading), mode: sensor });
      if (!res.ok) busy = false;
    }

    const turnTo = (e) => {
      const r = t.el.getBoundingClientRect();
      dialAngle = norm((Math.atan2(e.clientX - (r.left + r.width / 2), -(e.clientY - (r.top + r.height / 2))) * 180) / Math.PI);
      api.draft.set('dial', dialAngle);
    };
    t.el.addEventListener('pointerdown', (e) => {
      if (busy || sensor === 'unknown') return;
      t.el.setPointerCapture(e.pointerId);
      // A flick shakes the phone, so the direction is the one from before the finger moved.
      press = { y: e.clientY, heading: shown };
      if (sensor === 'dial') turnTo(e);
    });
    t.el.addEventListener('pointermove', (e) => {
      if (!press || busy) return;
      if (sensor === 'dial') turnTo(e);
      else t.rocket.style.transform = `translateY(${Math.min(0, e.clientY - press.y)}px)`;
    });
    const release = (e) => {
      if (!press) return;
      const { y, heading } = press;
      press = null;
      if (sensor === 'compass' && e.type === 'pointerup' && e.clientY - y < -FLICK) return fire(heading);
      t.rocket.style.transform = '';
    };
    t.el.addEventListener('pointerup', release);
    t.el.addEventListener('pointercancel', release);

    button.addEventListener('click', async () => {
      if (sensor !== 'unknown') return fire();
      button.disabled = true;
      await enableSensors();
      button.disabled = false;
    });

    const say = (node, text) => { if (node.textContent !== text) node.textContent = text; };
    let notch = null;
    const loop = () => {
      if (!el.isConnected || !t.el.isConnected) return;
      // Settled once: a compass that wakes up late doesn't take over from the finger.
      if (sensor === 'unknown' && compass.mode !== 'unknown') sensor = compass.mode === 'on' ? 'compass' : 'dial';
      const heading = sensor === 'compass' ? compass.heading : sensor === 'dial' ? dialAngle : null;
      if (heading != null) {
        // Smooth the jittery sensor, always turning the short way round.
        const turn = ((heading - (shown ?? heading) + 540 + 360 * 1000) % 360) - 180;
        shown = shown == null ? heading : shown + turn * (sensor === 'dial' ? 0.6 : 0.22);
        if (sensor === 'compass') t.card.style.transform = `rotate(${-shown}deg)`;
        else t.aim.style.transform = `rotate(${shown}deg)`;
        // A click under your thumb every ten degrees, on phones that can.
        const now = Math.round(shown / 10);
        if (notch !== null && now !== notch) navigator.vibrate?.(4);
        notch = now;
      }
      t.el.classList.toggle('dial', sensor === 'dial');
      say(readout, shown == null ? '' : label(shown));
      say(button, sensor === 'unknown' ? 'Start the compass' : 'Fire!');
      if (sensor !== 'unknown') button.disabled = busy || shown == null;
      say(hint, sensor === 'unknown' ? `You’re in ${from}. Your compass shows which way your phone points.`
        : sensor === 'dial' ? 'No compass on this phone, so turn the rocket with your finger. North is up.'
        : compass.accuracy != null && (compass.accuracy < 0 || compass.accuracy > 30) ? 'Your compass isn’t sure. Wave your phone in a figure of eight.'
        : compass.tilt > 40 ? 'Lay your phone flat, or the compass goes wrong.'
        : 'Turn until the rocket points there, then flick it away.');
      requestAnimationFrame(loop);
    };
    loop();
    api.lastCall(t.el, () => (shown == null || busy ? null : { heading: norm(shown), mode: sensor }));
  },

  /** Fired: an empty compass, still in the direction you chose. */
  done(el, state) {
    const { heading, mode } = state.me.answer;
    const t = table(state.me);
    const count = h('p.pt-hint');
    if (mode === 'dial') {
      t.el.classList.add('dial');
      t.aim.style.transform = `rotate(${heading}deg)`;
    } else t.card.style.transform = `rotate(${-heading}deg)`;
    el.className = 'round-point phase-done';
    el.append(qHeader(state), t.el, h('div.pt-under', h('p.pt-readout', label(heading)), count));
    if (performance.now() - firedAt < 1500 && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      t.rocket.animate([
        { transform: 'none' }, { transform: 'translateY(10px)', offset: 0.25, easing: 'cubic-bezier(0.6, 0, 1, 0.6)' }, { transform: 'translateY(-110vh)' },
      ], { duration: 650, fill: 'forwards' });
    } else t.rocket.style.visibility = 'hidden';
    const upd = (s) => (count.textContent = `${s.question.answered.length} of ${s.players.length} rockets fired`);
    upd(state);
    return upd;
  },

  /** The TV shows where the rockets come down first. */
  resultAt: (state) => state.phaseStartedAt + showTimes(state.question.reveal?.entries.length ?? 0).done,
};
