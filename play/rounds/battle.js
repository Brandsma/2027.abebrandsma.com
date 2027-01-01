import { h } from '/shared/ui.js';
import { serverNow } from '/shared/net.js';
import { advice, BODIES, botName, cleanBuild, DRIVERS, DRIVES, MOUNT_NAMES, MOUNTS, mountsOf, PARTS, partKg, partsFor, randomBuild, weigh } from '/shared/botwars/parts.js';
import { fightTime } from '/shared/botwars/floor.js';
import { qHeader } from './common.js';

// The workshop: a bot on a turntable and four steps (body, drive, parts, driver). Everybody starts with
// a complete bot, so every tap is a change to something that already works. Every tap is also saved.

const SEND_MS = 150;
const STEPS = [
  { id: 'body', name: 'Body', table: BODIES },
  { id: 'drive', name: 'Drive', table: DRIVES },
  { id: 'parts', name: 'Parts' },
  { id: 'driver', name: 'Driver', table: DRIVERS },
];

// The 3D part is only loaded for this round, but well before it is needed.
const load3d = () => Promise.all([import('/shared/botwars/look.js'), import('/shared/botwars/models.js')]).then(([look, models]) => ({ ...look, ...models }));
setTimeout(() => load3d().catch(() => {}), 4000);

/** A bot on a turntable. Drag to turn it. Works without WebGL too: then it just stays empty. */
function turntable({ me, onFrame } = {}) {
  const canvas = h('canvas', { 'aria-hidden': 'true' });
  const view = h('div.bw-view', canvas);
  let stopped = false;
  let build = null;
  let tools = null;
  let bot = null;
  let renderer = null;
  let pop = 0;
  const turn = { yaw: 0.6, pitch: 0.34, to: null, held: null, idle: 9 };

  const show = () => {
    if (!tools || !build) return;
    bot?.dispose();
    bot = tools.makeBot(build, me);
    tools.scene.add(bot.root);
  };
  load3d().then((x) => {
    if (stopped) return;
    const { THREE } = x;
    renderer = x.makeRenderer(canvas);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(27, 1, 0.1, 60);
    x.lights(scene, { span: 3, size: 1024 });
    const plinth = new x.Kit().rod(1.6, 0.1, x.C.paper, { at: [0, -0.06, 0], seg: 48 }).rod(1.68, 0.08, x.C.ink, { at: [0, -0.13, 0], seg: 48 }).box(0.16, 0.02, 0.5, x.C.red, { at: [0, 0, 1.3], r: 0.005 }).mesh();
    scene.add(plinth);
    tools = { ...x, scene, camera };
    show();
    let last = performance.now();
    let zoom = 0;
    const look = new THREE.Vector3();
    const loop = () => {
      if (stopped) return;
      requestAnimationFrame(loop);
      const now = performance.now();
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const [w, hh] = [canvas.clientWidth, canvas.clientHeight];
      if (!w || !hh || !bot) return;
      const size = renderer.getSize(new THREE.Vector2());
      if (size.x !== w || size.y !== hh) {
        renderer.setSize(w, hh, false);
        camera.aspect = w / hh;
        camera.updateProjectionMatrix();
      }
      turn.idle += dt;
      if (!turn.held) {
        if (turn.to !== null) turn.yaw += Math.atan2(Math.sin(turn.to - turn.yaw), Math.cos(turn.to - turn.yaw)) * (1 - Math.exp(-7 * dt));
        else if (turn.idle > 2) turn.yaw += dt * 0.5;
      }
      pop = Math.max(0, pop - dt * 4);
      bot.root.scale.setScalar(1 + Math.sin(pop * Math.PI) * 0.08);
      bot.tick(dt, 0);
      const fit = Math.max((bot.reach + 1.35) / 0.47, 4.2 / camera.aspect / 0.45);
      zoom += (fit - zoom) * (zoom ? 1 - Math.exp(-6 * dt) : 1);
      look.set(0, bot.reach * 0.5 - 0.12, 0);
      const c = Math.cos(turn.pitch) * zoom;
      camera.position.set(Math.sin(turn.yaw) * c, look.y + Math.sin(turn.pitch) * zoom, Math.cos(turn.yaw) * c);
      camera.lookAt(look);
      x.setLineWidth(0.0042 * Math.min(1, camera.aspect / 1.5)); // it's a share of the height, so tall views need less
      renderer.render(scene, camera);
      onFrame?.({ bot, camera, w, hh, yaw: turn.yaw, THREE });
    };
    loop();
    pictures(tools, me.color);
  }).catch((err) => console.warn('No 3D on this phone:', err));

  canvas.addEventListener('pointerdown', (e) => {
    turn.held = { x: e.clientX, y: e.clientY };
    turn.to = null;
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!turn.held) return;
    turn.yaw -= (e.clientX - turn.held.x) * 0.012;
    turn.pitch = Math.max(0.05, Math.min(1.2, turn.pitch + (e.clientY - turn.held.y) * 0.008));
    turn.held = { x: e.clientX, y: e.clientY };
  });
  for (const type of ['pointerup', 'pointercancel']) canvas.addEventListener(type, () => { turn.held = null; turn.idle = 0; });

  return {
    view,
    set(next) {
      build = next;
      pop = 1;
      show();
    },
    /** Turns a mount towards the player; null = keep spinning slowly. */
    face(mount) {
      turn.to = mount === null ? null : { front: 0.55, sides: 1.25, top: 0.5, back: Math.PI - 0.6 }[mount];
      if (mount) turn.pitch = mount === 'top' ? 0.6 : 0.34;
    },
    /** Lets a freshly mounted part show what it does. */
    demo(mount) {
      const m = bot?.mounts[mount];
      if (!m) return;
      m.swing = -0.25;
      m.on = true;
      setTimeout(() => (m.on = false), 1300);
    },
    get bot() {
      return bot;
    },
    stop() {
      stopped = true;
      bot?.dispose();
      renderer?.dispose();
      renderer?.forceContextLoss();
    },
  };
}

// ---------- pictures for the shop, drawn once from the real models ----------

const pics = new Map(); // "part:saw" -> data URL
const waiting = new Map(); // "part:saw" -> [img]
let drawing = false;

function picture(kind, id) {
  const key = `${kind}:${id}`;
  const img = h('img', { alt: '' });
  if (pics.has(key)) img.src = pics.get(key);
  else {
    img.style.visibility = 'hidden';
    waiting.set(key, [...(waiting.get(key) || []), img]);
  }
  return img;
}

function pictures(x, color) {
  if (drawing || pics.size) return;
  drawing = true;
  const { THREE } = x;
  const canvas = document.createElement('canvas');
  const renderer = x.makeRenderer(canvas, { shadow: false, maxDpr: 1 });
  renderer.setSize(176, 176, false);
  const scene = new THREE.Scene();
  x.lights(scene, { shadow: false });
  const camera = new THREE.PerspectiveCamera(24, 1, 0.1, 60);
  const todo = [
    ...Object.keys(BODIES).map((id) => ['body', id]), ...Object.keys(DRIVES).map((id) => ['drive', id]),
    ...Object.keys(PARTS).map((id) => ['part', id]), ...Object.keys(DRIVERS).map((id) => ['driver', id]), ['armour', 'plate'],
  ];
  const next = () => {
    const job = todo.shift();
    if (!job) {
      renderer.dispose();
      renderer.forceContextLoss();
      return;
    }
    const node = x.showpiece(...job, color);
    scene.add(node);
    const sphere = new THREE.Box3().setFromObject(node).getBoundingSphere(new THREE.Sphere());
    const dir = job[0] === 'driver' ? [0.12, 0.05, 1] : job[1] === 'saw' ? [1, 0.35, 0.5] : [0.75, 0.55, 1];
    camera.position.copy(sphere.center).add(new THREE.Vector3(...dir).normalize().multiplyScalar(sphere.radius / Math.sin((camera.fov * Math.PI) / 360) * 0.9));
    camera.lookAt(sphere.center);
    renderer.render(scene, camera);
    const key = job.join(':');
    pics.set(key, canvas.toDataURL());
    for (const img of waiting.get(key) || []) {
      img.src = pics.get(key);
      img.style.visibility = '';
    }
    waiting.delete(key);
    x.dispose(node);
    requestAnimationFrame(next);
  };
  next();
}

// ---------- screens ----------

const kg = (n) => `${n} kg`;

export default {
  build(el, state, api) {
    let build = cleanBuild(api.draft.get('build', state.question.data.start));
    let wanted = build; // remembers parts that didn't fit on another body
    let step = api.draft.get('step', 0);
    let mount = api.draft.get('mount', 'front');
    let sendTimer = null;

    const spots = Object.fromEntries(MOUNTS.map((m) => [m, h('button.bw-spot', { 'aria-label': `Choose what goes on the ${MOUNT_NAMES[m].toLowerCase()}`, onclick: () => pickMount(m) })]));
    const table = turntable({
      me: state.me,
      onFrame({ bot, camera, w, hh, THREE }) {
        for (const m of MOUNTS) {
          const on = STEPS[step].id === 'parts' && mountsOf(build).includes(m);
          const s = spots[m];
          s.style.visibility = on ? 'visible' : 'hidden';
          if (!on) continue;
          const v = bot.anchor(m);
          const away = m !== 'top' && v.clone().setY(0).dot(new THREE.Vector3(camera.position.x, 0, camera.position.z)) < -0.5;
          v.project(camera);
          s.style.transform = `translate(${Math.max(22, Math.min(w - 22, (v.x * 0.5 + 0.5) * w))}px, ${Math.max(22, Math.min(hh - 22, (-v.y * 0.5 + 0.5) * hh))}px)`;
          s.classList.toggle('away', away);
          s.classList.toggle('sel', m === mount);
        }
      },
    });
    const name = h('div.bw-name');
    const scale = h('div.bw-scale', { role: 'img' });
    const tabs = h('div.bw-tabs', { role: 'tablist' });
    const mounts = h('div.bw-tabs.mounts');
    const options = h('div.bw-options');
    const line = h('p.bw-line');
    const tip = h('p.bw-advice', { 'aria-live': 'polite' });
    const go = h('button.btn.primary.big');
    table.view.append(name, h('button.btn.bw-shuffle', { onclick: shuffle }, 'Surprise me'), ...Object.values(spots));
    el.append(qHeader(state, null), table.view, tip, scale, tabs, mounts, options, line, go);

    function changed(next, { remember = true, demo = null } = {}) {
      build = next;
      if (remember) wanted = next;
      api.draft.set('build', build);
      clearTimeout(sendTimer);
      sendTimer = setTimeout(send, SEND_MS);
      navigator.vibrate?.(12);
      table.set(build);
      if (demo) table.demo(demo);
      render();
    }
    const send = () => api.emit('draft', { qid: state.question.id, phase: 'build', value: build });

    function shuffle() {
      changed(randomBuild());
      if (!mountsOf(build).includes(mount)) mount = mountsOf(build)[0];
      render();
    }

    function pickMount(m) {
      mount = m;
      api.draft.set('mount', m);
      table.face(m);
      render();
    }

    function goTo(i) {
      step = i;
      api.draft.set('step', i);
      if (STEPS[i].id === 'parts') pickMount(mountsOf(build).includes(mount) ? mount : mountsOf(build)[0]);
      else {
        table.face(STEPS[i].id === 'driver' ? 'front' : null);
        render();
      }
    }

    /** A new body or drive can leave no room or no weight for some parts: say which ones came off. */
    function swap(key, id) {
      const next = cleanBuild({ ...wanted, [key]: id });
      const lost = MOUNTS.filter((m) => build.mounts[m] && !next.mounts[m]).map((m) => PARTS[build.mounts[m]].name);
      if (lost.length) api.toast(`Came off: ${lost.join(', ')}`);
      wanted = { ...wanted, [key]: id };
      changed(next, { remember: false });
    }

    function fit(type) {
      const free = weigh(build).armour + partKg(build.mounts[mount], mount);
      const over = partKg(type, mount) - free;
      if (over > 0) return api.toast(`${kg(over)} too heavy. Take something else off first.`);
      changed({ ...build, mounts: { ...build.mounts, [mount]: type } }, { demo: mount });
    }

    function render() {
      const s = STEPS[step];
      const w = weigh(build);
      name.textContent = botName(build);
      const a = advice(build);
      tip.textContent = a.text;
      tip.classList.toggle('warn', !!a.warn);
      scale.setAttribute('aria-label', `Body ${kg(w.body)}, drive ${kg(w.drive)}, parts ${kg(w.parts)}, armour ${kg(w.armour)}`);
      scale.replaceChildren(...[['body', w.body, 'Body'], ['drive', w.drive, 'Drive'], ['parts', w.parts, 'Parts']].filter(([, n]) => n).map(([cls, n, label]) => h(`span.${cls}`, { style: { '--kg': n } }, n > 11 ? label : '')),
        w.armour > 0 ? h('span.armour', w.armour > 18 ? `Armour ${kg(w.armour)}` : kg(w.armour)) : null);
      tabs.replaceChildren(...STEPS.map((x, i) => h('button', { role: 'tab', 'aria-selected': String(i === step), onclick: () => goTo(i) }, x.name)));
      mounts.classList.toggle('hidden', s.id !== 'parts');
      options.className = `bw-options ${s.id === 'parts' ? 'many' : 'four'}`;
      if (s.id === 'parts') {
        const has = mountsOf(build);
        mounts.style.gridTemplateColumns = `repeat(${has.length}, 1fr)`;
        mounts.replaceChildren(...has.map((m) => h('button', { 'aria-selected': String(m === mount), onclick: () => pickMount(m) }, MOUNT_NAMES[m])));
        const now = build.mounts[mount];
        const free = w.armour + partKg(now, mount);
        options.replaceChildren(
          ...partsFor(mount).map((type) => h('button', { class: `bw-pick${partKg(type, mount) > free ? ' heavy' : ''}`, 'aria-pressed': String(type === now), onclick: () => fit(type) },
            picture('part', type), h('b', PARTS[type].name), h('span.kg', kg(partKg(type, mount))))),
          h('button.bw-pick', { 'aria-pressed': String(!now), onclick: () => fit(null) }, picture('armour', 'plate'), h('b', 'Just armour'), h('span.kg', '0 kg')),
        );
        tip.classList.add('hidden');
        line.classList.toggle('warn', !now && !!a.warn);
        line.textContent = now ? PARTS[now].line : a.warn ? a.text : 'Nothing here, so the weight goes into armour all round.';
        line.classList.remove('hidden');
      } else {
        options.replaceChildren(...Object.entries(s.table).map(([id, x]) => h('button.bw-pick', { 'aria-pressed': String(build[s.id] === id), onclick: () => (s.id === 'driver' ? changed({ ...build, driver: id }) : swap(s.id, id)) },
          picture(s.id, id), h('div', h('b', x.name), x.kg ? h('div.kg', kg(x.kg)) : null), h('p', x.line))));
        line.classList.add('hidden');
        tip.classList.remove('hidden');
      }
      go.textContent = step < 3 ? `Next: ${STEPS[step + 1].name.toLowerCase()}` : 'Lock in this bot';
    }

    go.addEventListener('click', async () => {
      if (step < 3) return goTo(step + 1);
      go.disabled = true;
      clearTimeout(sendTimer);
      const res = await api.submit(build);
      if (!res.ok) go.disabled = false;
    });
    api.lastCall(go, () => api.draft.get('build')); // null if they never changed anything

    table.set(build);
    goTo(step);
    send();
    return { cleanup: () => { clearTimeout(sendTimer); table.stop(); } };
  },

  /** Locked in: your bot, while the others are still building. */
  done(el, state) {
    const build = cleanBuild(state.me.answer);
    const table = turntable({ me: state.me });
    table.set(build);
    el.append(h('div.bw-watch', h('h2', botName(build)), table.view, h('p', 'Locked in. Look at the big screen to see what you’re up against.')));
    return { cleanup: table.stop };
  },

  watch: {
    /** During the fight: how your bot is doing, in step with the big screen. */
    battle(el, state) {
      const d = state.question.data;
      const table = turntable({ me: state.me });
      const title = h('h2', 'Get ready…');
      const bar = h('i', { style: { width: '100%' } });
      const status = h('p');
      const box = h('div.bw-hp', bar);
      el.append(h('div.bw-watch', title, table.view, box, status));
      let timer = 0;
      let stopped = false;
      const start = async () => {
        const fight = await fetch(d.replay).then((r) => r.json());
        if (stopped) return;
        const me = fight.bots.findIndex((b) => b.pid === state.me.id);
        if (me < 0) {
          title.textContent = 'You’re not in this fight';
          status.textContent = 'Watch the big screen!';
          box.remove();
          table.view.remove();
          return;
        }
        const build = cleanBuild(fight.bots[me].build);
        table.set(build);
        const ko = fight.events.find((e) => e[1] === 'ko' && e[2] === me);
        const nameOf = (i) => state.players.find((p) => p.id === fight.bots[i]?.pid)?.name;
        let buzzed = false;
        const tick = () => {
          const real = serverNow() - d.startAt;
          const t = real < 0 ? real : fightTime(real, fight.duration);
          const hp = fight.hp[me];
          const out = ko && t >= ko[0];
          const now = t < 0 ? 100 : out ? 0 : hp[Math.min(hp.length - 1, Math.floor((t / 1000) * fight.hpFps))] ?? 100;
          bar.style.width = `${now}%`;
          const lost = fight.events.filter((e) => e[1] === 'lost' && e[2] === me && e[0] <= t);
          for (const e of lost) for (const p of table.bot?.mounts[e[3]]?.list || []) p.holder.visible = false;
          const alive = fight.bots.length - fight.events.filter((e) => e[1] === 'ko' && e[0] <= t).length;
          const kos = fight.events.filter((e) => e[1] === 'ko' && e[3] === me && e[0] <= t).length;
          const scalps = kos ? ` ${kos} knockout${kos === 1 ? '' : 's'} so far.` : '';
          if (t < 0) title.textContent = `${botName(build)}, get ready…`;
          else if (out) {
            const by = nameOf(ko[3]);
            title.textContent = ko[4] === 'fryer' ? 'Deep-fried!' : 'Scrapped!';
            status.textContent = `${by ? `${by} got you` : 'You went out'} after ${Math.round(ko[0] / 1000)} seconds.${scalps}`;
            if (!buzzed) navigator.vibrate?.([120, 60, 220]);
            buzzed = true;
          } else if (t >= fight.duration) {
            title.textContent = alive === 1 ? 'Last bot standing!' : 'Still standing!';
            status.textContent = scalps.trim();
          } else {
            title.textContent = botName(build);
            status.textContent = `${alive} bots left.${lost.length ? ` Lost: ${lost.map((e) => PARTS[build.mounts[e[3]]].name).join(', ')}.` : ''}${scalps}`;
          }
        };
        tick();
        timer = setInterval(tick, 200);
      };
      start().catch(() => (status.textContent = 'Watch the big screen!'));
      return { cleanup: () => { stopped = true; clearInterval(timer); table.stop(); } };
    },
  },

  summary: () => 'Bot locked in',
};
