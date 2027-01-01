import { h } from '/shared/ui.js';
import { serverNow } from '/shared/net.js';
import { enableSensors, motion } from '../sensors.js';
import { qHeader } from './common.js';

/** 'motion', or 'tap' for a phone without a sensor. */
async function enableMotion() {
  if (motion.mode !== 'on') await enableSensors();
  return mode();
}
const mode = () => ({ on: 'motion', off: 'tap' })[motion.mode] ?? 'unknown';

export default {
  ready(el, state, api) {
    const btn = h('button.big-round.start', 'Ready');
    btn.addEventListener('click', async () => {
      btn.disabled = true;
      await api.submit({ mode: await enableMotion() });
    });
    el.append(qHeader(state, null),
      h('h2', 'Get ready to shake'),
      h('p.desc', 'Hold your phone tightly with both hands. Tap Ready so your phone can use its motion sensor.'),
      btn);
  },

  shake(el, state, api) {
    const d = state.question.data;
    let energy = 0;
    let finished = false;
    const big = h('div.shake-count');
    const meter = h('div.meter', h('div.meter-fill'));
    const enableBtn = h('button.btn.primary.big', 'Tap to enable the sensor');
    const tapZone = h('button.tap-zone');
    const title = h('h2');
    const say = (el, text) => el.textContent !== text && (el.textContent = text);
    el.append(title, big, meter, enableBtn, tapZone);
    enableBtn.style.display = mode() === 'unknown' ? '' : 'none';
    enableBtn.addEventListener('click', async () => {
      enableBtn.style.display = 'none';
      await enableMotion();
    });
    tapZone.addEventListener('pointerdown', () => {
      const now = serverNow();
      if (mode() === 'tap' && now >= d.startAt && now <= d.endAt) energy += 25;
    });

    let lastFrame = performance.now();
    let lastSend = 0;
    const loop = (t) => {
      if (!big.isConnected || finished) return;
      const dt = Math.min(0.1, (t - lastFrame) / 1000);
      lastFrame = t;
      const now = serverNow();
      tapZone.style.display = mode() === 'tap' && now < d.endAt ? '' : 'none';
      const waiting = now < d.startAt;
      say(title, waiting ? `Not yet! ${mode() === 'tap' ? 'Tap' : 'Shake'} when the countdown ends` : now <= d.endAt ? 'As hard as you can' : '');
      say(tapZone, waiting ? 'Wait for it…' : 'Tap tap tap!');
      if (waiting) {
        big.textContent = Math.ceil((d.startAt - now) / 1000);
        big.className = 'shake-count countdown';
      } else if (now <= d.endAt) {
        big.textContent = 'Shake!';
        big.className = 'shake-count go';
        // Integrate fresh motion readings only, so a frozen sensor can't keep scoring.
        if (mode() === 'motion' && t - motion.t < 200) energy += motion.mag * dt * 10;
        if (t - lastSend > 250) {
          lastSend = t;
          api.emitVolatile('shake:progress', { energy });
        }
        meter.firstChild.style.width = `${Math.min(100, ((now - d.startAt) / (d.endAt - d.startAt)) * 100)}%`;
      } else {
        finished = true;
        big.textContent = 'Done!';
        big.className = 'shake-count';
        api.emitVolatile('shake:progress', { energy });
        api.submit({ energy, mode: mode() === 'tap' ? 'tap' : 'motion' });
        return;
      }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
    if (navigator.vibrate) setTimeout(() => navigator.vibrate?.(200), Math.max(0, d.startAt - serverNow()));
  },

  summary: (s) => (s.question.phase === 'ready' ? 'Ready! Wait for the countdown…' : 'Shake recorded'),
};
