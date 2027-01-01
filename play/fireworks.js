import { h } from '/shared/ui.js';
import { COOLDOWN_MS, MATERIALS, MAX_SCOOPS } from '/shared/fireworks/mix.js';
import { FireworkShow } from '/shared/fireworks/show.js';

// What a material does is a surprise for the TV, so nothing here gives away a colour or an effect.
// Kept outside the screen, so a look at the profile doesn't empty the shell.
let mix = [];
let last = [];

const polar = (r, deg) => `${(r * Math.sin((deg * Math.PI) / 180)).toFixed(2)} ${(-r * Math.cos((deg * Math.PI) / 180)).toFixed(2)}`;
const STEP = 360 / MAX_SCOOPS;
const WEDGE = `M${polar(17, 3)}L${polar(42, 1.5)}A42 42 0 0 1 ${polar(42, STEP - 1.5)}L${polar(17, STEP - 3)}A17 17 0 0 0 ${polar(17, 3)}Z`;

/** The shell cut open: six chambers around a charge that grows with every scoop. */
function shellSvg() {
  const chambers = Array.from({ length: MAX_SCOOPS }, (_, i) => {
    const m = MATERIALS[mix[i]];
    const [x, y] = polar(30, (i + 0.5) * STEP).split(' ');
    return `<g ${m ? `class="fw-scoop" data-i="${i}" role="button" tabindex="0" aria-label="${m.name} ✕"` : ''}>
      <path d="${WEDGE}" transform="rotate(${i * STEP})" class="${m ? (m.dye ? 'full' : 'full other') : ''}"/>
      ${m ? `<text x="${x}" y="${y}" dy="0.36em">${mix[i]}</text>` : ''}</g>`;
  }).join('');
  return `<svg viewBox="-50 -62 100 112">
    <path d="M0-46C1-53 7-51 6-60" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/>
    <circle r="47" fill="#d3261c"/><circle r="44" fill="#17130f"/>${chambers}
    <circle r="13.5" class="fw-empty"/><circle r="${(13.5 * Math.sqrt(mix.length / MAX_SCOOPS)).toFixed(1)}" fill="#fff"/></svg>`;
}

/** The lobby for players who are ready: mix a firework, send it to the TV. */
export function fireworksScreen(app, { onLaunch, onEdit }) {
  const canvas = h('canvas.fw-sky');
  const shell = h('div.fw-shell');
  const go = h('button.btn.primary.big', { onclick: () => launch() });
  const jar = (id) => h('button.fw-jar', { class: `fw-jar${MATERIALS[id].dye ? '' : ' other'}`, onclick: () => add(id) }, h('b', id), h('span', MATERIALS[id].name));
  const jars = Object.keys(MATERIALS).map(jar);
  const shelf = (dye) => h('div.fw-jars', jars.filter((_, i) => !!Object.values(MATERIALS)[i].dye === dye));
  const stage = h('div.fw-stage', canvas, shell, h('button.btn.ghost.fw-edit', { onclick: onEdit }, 'Change logo'));
  app.append(h('div.fw', stage, shelf(true), shelf(false), go));
  const show = new FireworkShow(canvas);
  let flying = false;
  let timer = null;

  const draw = () => {
    shell.innerHTML = shellSvg();
    go.textContent = mix.length || !last.length ? 'Launch' : 'Again';
    go.disabled = flying || (!mix.length && !last.length);
    jars.forEach((j) => (j.disabled = flying || mix.length >= MAX_SCOOPS));
  };

  function add(id) {
    if (flying || mix.length >= MAX_SCOOPS) return;
    mix.push(id);
    navigator.vibrate?.(8);
    draw();
    const a = canvas.getBoundingClientRect();
    const b = shell.querySelector(`[data-i="${mix.length - 1}"]`).getBoundingClientRect();
    show.pinch(b.left + b.width / 2 - a.left, b.top + b.height / 2 - a.top);
  }

  function remove(target) {
    const scoop = target.closest?.('.fw-scoop');
    if (!scoop || flying) return;
    mix.splice(Number(scoop.dataset.i), 1);
    draw();
  }

  async function launch() {
    if (flying) return;
    if (!mix.length) mix = [...last];
    if (!mix.length) return;
    flying = true;
    last = mix;
    draw();
    navigator.vibrate?.([15, 40, 60]);
    onLaunch(last);
    const up = shell.getBoundingClientRect().bottom + 20;
    const done = shell.animate([
      { transform: 'none' },
      { transform: 'translateY(8px) scale(1.04, 0.95)', offset: 0.25, easing: 'cubic-bezier(0.6, 0, 1, 0.6)' },
      { transform: `translateY(${-up}px) scale(0.8)` },
    ], { duration: 520, fill: 'forwards' });
    timer = setTimeout(() => {
      mix = [];
      flying = false;
      done.cancel();
      draw();
      shell.animate([{ transform: 'scale(0.6)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 220, easing: 'ease-out' });
    }, COOLDOWN_MS + 100);
  }

  // Tap a chamber to empty it, flick the shell up to launch it.
  let from = null;
  shell.addEventListener('pointerdown', (e) => {
    from = { y: e.clientY, target: e.target };
    shell.setPointerCapture(e.pointerId);
  });
  shell.addEventListener('pointerup', (e) => {
    if (!from) return;
    const dy = e.clientY - from.y;
    if (dy < -40) launch();
    else if (Math.abs(dy) < 12) remove(from.target);
    from = null;
  });
  shell.addEventListener('pointercancel', () => (from = null));
  shell.addEventListener('keydown', (e) => (e.key === 'Enter' || e.key === ' ') && remove(e.target));

  draw();
  return {
    update: () => {},
    cleanup: () => {
      show.stop();
      clearTimeout(timer);
      if (flying) mix = [];
    },
  };
}
