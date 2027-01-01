import { avatar, burst, confetti, h, nameTag, playerMap } from '/shared/ui.js';
import { serverNow } from '/shared/net.js';
import { lights, makeRenderer, THREE, C, Kit, dispose } from '/shared/botwars/look.js';
import { crackerPack, makeBot, plungerHead, rocket } from '/shared/botwars/models.js';
import { makeArena } from '/shared/botwars/arena.js';
import { makeEffects } from '/shared/botwars/effects.js';
import { fightTime, OIL_Y, sawAt, TRAPS } from '/shared/botwars/floor.js';
import { botName, cleanBuild } from '/shared/botwars/parts.js';
import { pts, shell } from './common.js';

// Bot Wars on the main screen: a tour of the arena while everyone builds (the bots appear on the floor
// as they are being built), then the fight, then a podium. The fight is a recording from the server,
// played back in step with serverNow, so a reloaded screen picks it up at the right moment.

const { PI } = Math;
const lerp = (a, b, k) => a + (b - a) * k;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** Renderer, scene, camera and a frame loop that stops when the canvas leaves the page. */
function theatre(canvas, { fov = 30, span } = {}) {
  const renderer = makeRenderer(canvas);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(fov, 16 / 9, 0.5, 160);
  const sun = lights(scene, { span });
  let raf = 0;
  let last = performance.now();
  return {
    scene, camera, sun,
    run(frame) {
      const loop = () => {
        raf = requestAnimationFrame(loop);
        const now = performance.now();
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        const [w, hh] = [canvas.clientWidth, canvas.clientHeight];
        if (!w || !hh) return;
        const size = renderer.getSize(new THREE.Vector2());
        if (size.x !== w || size.y !== hh) {
          renderer.setSize(w, hh, false);
          camera.aspect = w / hh;
          camera.updateProjectionMatrix();
        }
        frame(dt);
        renderer.render(scene, camera);
      };
      loop();
    },
    stop() {
      cancelAnimationFrame(raf);
      scene.traverse((o) => o.geometry?.dispose());
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}

/** Moves the camera towards a shot { x, y, z, dist, az, el }; `cut` jumps there. */
function cameraman(camera) {
  const now = { x: 0, y: 0, z: 0, dist: 60, az: 0, el: 0.6 };
  const at = new THREE.Vector3();
  let shake = 0;
  return {
    now,
    jolt: (k) => (shake = Math.min(0.5, Math.max(shake, k))),
    aim(shot, dt, { cut = false, speed = 2.4 } = {}) {
      const k = cut ? 1 : 1 - Math.exp(-speed * dt);
      for (const p of ['x', 'y', 'z', 'dist', 'el']) now[p] += (shot[p] - now[p]) * k;
      now.az += Math.atan2(Math.sin(shot.az - now.az), Math.cos(shot.az - now.az)) * k;
      shake = Math.max(0, shake - dt * 1.4);
      const c = Math.cos(now.el) * now.dist;
      camera.position.set(now.x + Math.sin(now.az) * c, now.y + Math.sin(now.el) * now.dist, now.z + Math.cos(now.az) * c);
      at.set(now.x, now.y, now.z);
      camera.lookAt(at);
      camera.position.x += (Math.random() - 0.5) * shake;
      camera.position.y += (Math.random() - 0.5) * shake;
    },
  };
}

/** Name tags that follow points in the scene. */
function tagLayer(camera, canvas) {
  const layer = h('div.bw-tags');
  const v = new THREE.Vector3();
  return {
    layer,
    place(el, x, y, z, show = true) {
      v.set(x, y, z).project(camera);
      const on = show && v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.15;
      el.style.visibility = on ? 'visible' : 'hidden';
      if (on) el.style.transform = `translate(${(v.x * 0.5 + 0.5) * canvas.clientWidth}px, ${(-v.y * 0.5 + 0.5) * canvas.clientHeight}px) translate(-50%, -100%)`;
    },
  };
}

const startSpot = (i, n) => {
  const a = -PI / 2 + (i / n) * PI * 2;
  const r = n <= 6 ? 7.5 : 9.3;
  return { x: Math.cos(a) * r, z: Math.sin(a) * r };
};
const lettering = () => document.fonts.load('40px "Bowlby One"').catch(() => {});

/** The tour: where to look, for how long, and what to say about it. */
const near = (kind, i = 0) => TRAPS.filter((t) => t.kind === kind)[i];
const trapShot = (t, az = 0.7) => ({ x: t.x * 0.97, y: 0.9, z: t.z * 0.97, dist: 14, az: Math.atan2(t.x, t.z) + PI / 2 + az, el: 0.55 });
/** Slides along with the saw. */
const sawShot = (t, now) => {
  const s = trapShot(t, 0.35 + now * 0.03);
  const a = Math.atan2(t.x, t.z) + PI / 2;
  const along = sawAt(t.k, now).at * 2.5;
  return { ...s, x: s.x + Math.sin(a) * along, z: s.z + Math.cos(a) * along };
};
const TOUR = [
  { s: 9, title: 'The arena', text: 'Every bot weighs 100 kg. Whatever you don’t spend on parts becomes armour.', shot: (t) => ({ x: 0, y: -1, z: 0, dist: 50, az: t * 0.07, el: 0.62 }) },
  { s: 6, title: 'The fryer', text: 'There’s hot oil all the way round. If you fall in, you’re out.', shot: (t) => ({ x: 14.5, y: -0.6, z: 8, dist: 14, az: 1.9 + t * 0.05, el: 0.4 }) },
  { s: 6, title: 'Floor saws', text: 'They run up and down the yellow edge. A Leaf blower floats right over them.', shot: (t) => sawShot(near('saw', 1), t) },
  { s: 9, title: 'Look who’s here', text: 'These are the bots you’re building right now.', shot: (t) => ({ x: 0, y: 0.5, z: 0, dist: 33, az: t * 0.12, el: 0.36 }) },
  { s: 6, title: 'Mallets', text: 'They come down on anything that stops underneath.', shot: (t) => trapShot(near('mallet'), 0.35 + t * 0.03) },
  { s: 6, title: 'Launch pads', text: 'They throw you into the air, and you could land anywhere unless you have a Magnet.', shot: (t) => trapShot(near('mortar', 1), 0.35 + t * 0.03) },
  { s: 8, title: 'The floor won’t last', text: 'After 20 seconds the tiles start dropping into the oil, from the outside in.', shot: (t) => ({ x: 0, y: -1, z: 0, dist: 47, az: 2 + t * 0.07, el: 0.85 }) },
];

export default {
  build(stage, state, ctx) {
    const canvas = h('canvas.bw-canvas');
    const caption = h('div.bw-caption');
    const { body, update } = shell(stage, state, ctx, { title: 'Build a bot from junk. Last one standing wins.', answeredLabel: 'bots ready' });
    const { scene, camera, run, stop } = theatre(canvas);
    const tags = tagLayer(camera, canvas);
    stage.prepend(h('div.bw-view', canvas, tags.layer));
    body.append(caption);
    const man = cameraman(camera);
    let arena = null;
    let fx = null;
    const bots = new Map(); // pid -> { bot, tag, sig, drop }
    let builds = { ...state.question.data.bots };

    const line = () => {
      const pm = playerMap(state);
      const pids = state.players.map((p) => p.id).filter((id) => builds[id]);
      for (const [pid, b] of bots) if (!builds[pid] || !pm[pid]) {
        b.bot.dispose();
        b.tag.remove();
        bots.delete(pid);
      }
      pids.forEach((pid, i) => {
        const p = pm[pid];
        const build = cleanBuild(builds[pid]);
        const sig = JSON.stringify([build, p.color, p.logo]);
        let b = bots.get(pid);
        if (!b) {
          b = { tag: h('div.bw-tag', { style: { '--c': p.color } }), drop: 1 + Math.random() * 3 };
          tags.layer.append(b.tag);
          bots.set(pid, b);
        }
        if (b.sig !== sig) {
          b.bot?.dispose();
          b.bot = makeBot(build, p);
          scene.add(b.bot.root);
          if (b.sig) b.drop = Math.max(b.drop, 0.7);
          b.sig = sig;
        }
        b.spot = startSpot(i, pids.length);
        const ready = state.question.answered.includes(pid);
        b.tag.replaceChildren(nameTag(p), ready ? h('b', 'ready') : '');
        b.tag.classList.toggle('ready', ready);
      });
    };
    const onDraft = (e) => {
      if (!e.detail.build) return;
      builds[e.detail.bot] = e.detail.build;
      if (arena) line();
    };
    ctx.bus.addEventListener('live', onDraft);

    let gone = false;
    lettering().then(() => {
      if (gone) return;
      arena = makeArena(scene);
      fx = makeEffects(scene);
      line();
      const total = TOUR.reduce((s, x) => s + x.s, 0);
      let shown = -1;
      let kicked = 0;
      run((dt) => {
        const t = Math.max(0, (serverNow() - state.phaseStartedAt) / 1000);
        let u = t % total;
        const i = TOUR.findIndex((x) => (u -= x.s) < 0);
        const stop = TOUR[i];
        man.aim(stop.shot(t), dt, { cut: shown === -1, speed: 1.9 });
        if (shown !== i) {
          shown = i;
          caption.replaceChildren(h('h2', stop.title), h('p', stop.text));
          caption.classList.remove('in');
          void caption.offsetWidth;
          caption.classList.add('in');
        }
        // the traps show off
        if (t - kicked > 3) {
          kicked = t;
          for (const trap of TRAPS) if (trap.kind !== 'saw') arena.trap(trap.k, t);
        }
        arena.update(dt, t);
        for (const b of bots.values()) {
          b.drop = Math.max(0, b.drop - dt * 2.4);
          const y = b.drop > 1 ? 12 : b.drop * b.drop * 5;
          b.bot.root.position.set(b.spot.x, y, b.spot.z);
          b.bot.root.rotation.y = Math.atan2(-b.spot.x, -b.spot.z);
          b.bot.tick(dt);
          tags.place(b.tag, b.spot.x, y + b.bot.height + 1, b.spot.z);
        }
        fx.update(dt);
      });
    });
    return {
      update: (s) => {
        state = s;
        builds = { ...s.question.data.bots };
        update(s);
        if (arena) line();
      },
      cleanup: () => {
        gone = true;
        ctx.bus.removeEventListener('live', onDraft);
        stop();
      },
    };
  },

  battle(stage, state, ctx) {
    const d = state.question.data;
    const canvas = h('canvas.bw-canvas');
    const left = h('div.bw-count');
    const feed = h('div.bw-feed');
    const roster = h('div.bw-roster');
    const countdown = h('div.big-countdown');
    const banner = h('div.bw-winner');
    const { scene, camera, run, stop } = theatre(canvas);
    const tags = tagLayer(camera, canvas);
    stage.append(burst(4), h('div.bw-view', canvas, tags.layer), h('div.bw-hud', left, feed), roster, countdown, banner);
    const man = cameraman(camera);
    let gone = false;

    Promise.all([fetch(d.replay).then((r) => r.json()), lettering()]).then(([replay]) => {
      if (gone) return;
      const arena = makeArena(scene);
      const fx = makeEffects(scene);
      const pm = playerMap(state);
      const bots = replay.bots.map((b, i) => {
        const p = pm[b.pid] || { name: '?', avatar: '🤖', color: '#cccccc' };
        const bot = makeBot(cleanBuild(b.build), p);
        scene.add(bot.root);
        const bar = h('i');
        const tag = h('div.bw-tag', { style: { '--c': p.color } }, nameTag(p), h('div.bw-hp', bar));
        tags.layer.append(tag);
        const face = avatar(p);
        roster.append(face);
        return { i, p, bot, tag, bar, face, track: replay.tracks[i], out: false, x: 0, y: 0, z: 0, hp: 100, boost: 0, hurt: 0 };
      });
      play({ replay, bots, arena, fx });
    }).catch((err) => {
      console.error(err);
      banner.textContent = 'Could not load the fight';
      banner.classList.add('show');
    });

    function play({ replay, bots, arena, fx }) {
      const shots = closeUps(replay);
      const mines = new Map();
      const flying = [];
      const ropes = [];
      let next = 0;
      let count = null;
      let won = false;
      let lastShot = null;
      const lastSound = {};
      const sound = (name, gap = 90) => {
        const now = performance.now();
        if (now - (lastSound[name] || 0) < gap) return;
        lastSound[name] = now;
        ctx.sfx[name]?.();
      };
      const who = (b) => h('b', { style: { '--c': b.p.color } }, nameTag(b.p));

      function happen([at, kind, ...a], live) {
        const b = kind === 'trap' || kind === 'mine' || kind === 'bang' || kind === 'dud' ? null : bots[a[0]];
        const mount = (m) => b.bot.mounts[m];
        switch (kind) {
          case 'hit': {
            const [x, y, z] = [a[1] / 100, a[2] / 100, a[3] / 100];
            b.hurt = 0.12;
            if (!live) return;
            fx.sparks(x, y, z, 5 + a[4] * 6);
            if (a[4] > 1) fx.flash(x, y + 0.2, z, a[4] * 1.1);
            if (a[4] > 2) man.jolt(0.12);
            return sound(a[4] > 1 ? 'crunch' : 'tap');
          }
          case 'saw': case 'flip': {
            const m = mount(a[1]);
            if (m) [m.swing, m.spinning] = [0, 0.05];
            if (live) sound(kind === 'flip' ? 'boing' : 'clang');
            return;
          }
          case 'hammer': case 'mow':
            if (mount('top')) mount('top').swing = 0;
            if (live) sound('clang');
            return;
          case 'fire':
            if (mount(a[1])) mount(a[1]).on = !!a[2];
            if (live && a[2]) sound('thrust', 300);
            return;
          case 'boost':
            b.boost = 0.5;
            if (live) sound('thrust', 200);
            return;
          case 'rocket': {
            if (!live) return;
            const node = rocket();
            node.visible = false;
            scene.add(node);
            flying.push({ node, b, x: a[1] / 100, z: a[2] / 100, from: at + a[3], to: at + a[3] + a[4] });
            return;
          }
          case 'plunger': {
            const m = mount(a[1]);
            if (m) m.fired = 0;
            if (!live) return;
            const node = plungerHead();
            const rope = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: C.ink }));
            rope.frustumCulled = false;
            scene.add(node, rope);
            ropes.push({ node, rope, b, mount: a[1], o: bots[a[2]], from: at, to: at + a[3] });
            return sound('bonk');
          }
          case 'mine': {
            const node = crackerPack();
            node.position.set(a[2] / 100, 0, a[3] / 100);
            node.rotation.y = a[0];
            scene.add(node);
            mines.set(a[0], node);
            return;
          }
          case 'bang': case 'dud': {
            const node = mines.get(a[0]);
            if (!node) return;
            if (live && kind === 'bang') {
              const { x, z } = node.position;
              fx.flash(x, 0.7, z, 3.2, { n: 2 });
              fx.sparks(x, 0.3, z, 24, { up: 9 });
              fx.smoke(x, 0.4, z, 8);
              ctx.sfx.firework({ power: 0.6, notes: 0, crackle: 2, life: 0.1 });
            }
            dispose(node);
            mines.delete(a[0]);
            return;
          }
          case 'trap':
            arena.trap(a[0], at / 1000);
            if (live) sound(TRAPS[a[0]].kind === 'mallet' ? 'bonk' : 'poof');
            return;
          case 'kick':
            if (live) sound('poof', 300);
            return;
          case 'lost': {
            const m = mount(a[1]);
            if (!m) return;
            for (const p of m.list) {
              p.holder.visible = false;
              if (!live) continue;
              const v = p.holder.getWorldPosition(new THREE.Vector3());
              fx.scraps(v.x, v.y + 0.3, v.z, 9, [C.steel, C.dark, C.red]);
              fx.flash(v.x, v.y + 0.3, v.z, 2.2, { n: 1 });
            }
            if (live) sound('topple');
            return;
          }
          case 'ko': {
            b.out = true;
            b.bot.root.visible = false;
            b.tag.remove();
            b.face.classList.add('out');
            const by = bots[a[1]];
            const fried = a[2] === 'fryer';
            feed.prepend(h('div.bw-kill', by ? [who(by), fried ? ' deep-fried ' : ' scrapped ', who(b)] : [who(b), fried ? ' fell in the fryer' : ' fell to pieces']));
            while (feed.children.length > 5) feed.lastChild.remove();
            if (fried) arena.fry(b.x, b.z, at / 1000);
            if (!live) return;
            if (fried) {
              fx.splash(b.x, OIL_Y + 0.1, b.z);
              sound('sizzle', 200);
            } else {
              fx.flash(b.x, b.y + 0.8, b.z, 6.5, { n: 3 + (b.i % 3), life: 0.45 });
              fx.scraps(b.x, b.y + 0.6, b.z, 26, [b.p.color, b.p.color, C.steel, C.dark]);
              fx.sparks(b.x, b.y + 0.6, b.z, 40, { up: 11, max: 9, life: 0.9 });
              fx.smoke(b.x, b.y + 0.5, b.z, 14, { size: 0.9, max: 3 });
              man.jolt(0.4);
              sound('boom', 120);
            }
            return;
          }
        }
      }

      const q0 = new THREE.Quaternion();
      const q1 = new THREE.Quaternion();
      const v = new THREE.Vector3();
      run((dt) => {
        const real = serverNow() - d.startAt;
        const t = real < 0 ? real : fightTime(real, replay.duration);
        const slow = real > 0 && t < replay.duration && replay.duration - t < 900;
        const step = slow ? dt * 0.3 : dt;
        tickCountdown(real);

        const f = clamp((t / 1000) * replay.fps, 0, 1e9);
        for (const b of bots) {
          const frames = b.track.length / 8;
          const i = Math.min(frames - 1, Math.floor(f));
          const j = Math.min(frames - 1, i + 1);
          const k = Math.min(1, f - i);
          const at = (o) => lerp(b.track[i * 8 + o], b.track[j * 8 + o], k);
          const [px, pz] = [b.x, b.z];
          [b.x, b.y, b.z] = [at(0) / 100, at(1) / 100, at(2) / 100];
          b.hp = at(7);
          if (b.out) continue;
          const { root } = b.bot;
          root.position.set(b.x, Math.max(OIL_Y - 1, b.y), b.z);
          root.quaternion.slerpQuaternions(q0.fromArray(b.track, i * 8 + 3).normalize(), q1.fromArray(b.track, j * 8 + 3).normalize(), k);
          b.hurt = Math.max(0, b.hurt - step);
          root.scale.setScalar(1 + b.hurt * 0.7);
          v.set(0, 0, 1).applyQuaternion(root.quaternion);
          b.bot.tick(step, clamp((b.x - px) * v.x + (b.z - pz) * v.z, -0.3, 0.3));
          if (b.boost > 0) {
            b.boost -= step;
            fx.smoke(b.x - v.x * 1.4, b.y + 0.45, b.z - v.z * 1.4, 2, { size: 0.42, life: 0.7 });
          }
          if (b.hp < 30 && Math.random() < step * 5) fx.smoke(b.x, b.y + b.bot.height, b.z, 1, { size: 0.32, color: ['#6b6670'], max: 0.6 });
        }
        while (next < replay.events.length && replay.events[next][0] <= t) {
          happen(replay.events[next], t - replay.events[next][0] < 400);
          next++;
        }
        for (let i = flying.length - 1; i >= 0; i--) {
          const r = flying[i];
          const k = (t - r.from) / (r.to - r.from);
          if (k < 0) continue;
          if (!r.start) ctx.sfx.launch();
          r.start ||= { x: r.b.x, y: r.b.y + r.b.bot.height + 0.4, z: r.b.z };
          if (k >= 1) {
            fx.flash(r.x, 0.5, r.z, 2, { n: 2 });
            fx.sparks(r.x, 0.2, r.z, 12);
            ctx.sfx.firework({ power: 0.2, notes: 2, crackle: 1, life: 0.2, gain: 0.8 });
            dispose(r.node);
            flying.splice(i, 1);
            continue;
          }
          const p = (u) => v.set(lerp(r.start.x, r.x, u), lerp(r.start.y, 0.1, u) + Math.sin(u * PI) * 3.4, lerp(r.start.z, r.z, u));
          r.node.visible = true;
          r.node.position.copy(p(k));
          r.node.lookAt(p(Math.min(1, k + 0.03)));
          if (Math.random() < 0.7) fx.smoke(r.node.position.x, r.node.position.y, r.node.position.z, 1, { size: 0.2, life: 0.6, max: 0.2, up: 0.3 });
        }
        for (let i = ropes.length - 1; i >= 0; i--) {
          const r = ropes[i];
          if (t > r.to || r.b.out || r.o.out) {
            dispose(r.node);
            dispose(r.rope);
            ropes.splice(i, 1);
            continue;
          }
          const a = r.b.bot.root.localToWorld(r.b.bot.anchor(r.mount));
          const k = Math.min(1, (t - r.from) / 160);
          const o = v.set(r.o.x, r.o.y + r.o.bot.height * 0.7, r.o.z);
          r.node.lookAt(o);
          r.node.position.lerpVectors(a, o, k * 0.86);
          r.node.lookAt(o);
          const pos = r.rope.geometry.attributes.position;
          pos.setXYZ(0, a.x, a.y, a.z);
          pos.setXYZ(1, r.node.position.x, r.node.position.y, r.node.position.z);
          pos.needsUpdate = true;
        }
        arena.update(step, Math.max(0, t) / 1000, replay.drops);
        fx.update(step);

        const alive = bots.filter((b) => !b.out);
        const over = t >= replay.duration;
        const { shot, id } = direct({ t, real, bots, alive, shots, replay, over });
        // Cut into and out of close-ups, glide otherwise.
        const cut = lastShot !== null && lastShot !== id && (typeof lastShot === 'number' || typeof id === 'number');
        man.aim(shot, dt, { cut: cut || lastShot === null, speed: id === 'win' ? 2 : 2.6 });
        lastShot = id;
        for (const b of alive) {
          tags.place(b.tag, b.x, b.y + b.bot.height + 0.9, b.z, !over && b.y > -1);
          b.bar.style.width = `${b.hp}%`;
          b.bar.classList.toggle('low', b.hp < 30);
        }
        left.textContent = alive.length === 1 ? 'One bot left' : `${alive.length} bots left`;
        if (over && !won) {
          won = true;
          const w = bots.find((b) => b.p === pmOf(replay.ranking[0], bots, replay));
          if (w) banner.replaceChildren(h('small', nameTag(w.p)), h('b', botName(w.bot.build)), h('small', 'wins the fight'));
          banner.classList.add('show');
          ctx.sfx.win();
          confetti(3000);
        }
      });

      function tickCountdown(real) {
        const now = real < -2700 ? '' : real < 0 ? String(Math.ceil(-real / 900)) : real < 800 ? 'Fight!' : '';
        if (now === count) return;
        count = now;
        countdown.textContent = now;
        countdown.classList.remove('show');
        void countdown.offsetWidth;
        if (now) countdown.classList.add('show');
        if (/^\d$/.test(now)) ctx.sfx.tick();
        if (now === 'Fight!') ctx.sfx.go();
      }
    }
    return {
      update: (s) => (state = s),
      cleanup: () => {
        gone = true;
        stop();
      },
    };
  },

  reveal(stage, state, ctx) {
    const pm = playerMap(state);
    const entries = state.question.reveal.entries.filter((e) => pm[e.pid]);
    const canvas = h('canvas.bw-canvas');
    const { scene, camera, run, stop } = theatre(canvas, { fov: 26, span: 8 });
    const tags = tagLayer(camera, canvas);
    const list = h('div.reveal-list.bw-list', entries.slice(3).map((e, i) => h('div.reveal-row', { style: { animationDelay: `${1.2 + i * 0.08}s` } },
      h('b', `${e.place}.`), avatar(pm[e.pid]), h('span.name', pm[e.pid].name), h('span.muted', fate(e)), e.points ? pts(e.points) : null)));
    const medals = awards(entries).map(([title, e, detail]) => h('div', h('span', title), h('b', pm[e.pid].name), h('span', detail)));
    stage.classList.toggle('bw-crowd', entries.length > 3);
    stage.classList.toggle('bw-full', entries.length > 12);
    stage.append(burst(0),
      h('div.q-head', h('p.kicker', 'Bot Wars'), h('h1.q-title', entries[0] ? `${botName(entries[0].build)} is the last bot standing` : 'Nobody showed up')),
      h('div.bw-results', h('div.bw-podium', canvas, tags.layer), h('div.bw-side', list)),
      h('div.bw-awards', medals));

    const spots = [[0, 1.5, 0], [-4.6, 0.95, 0.2], [4.6, 0.55, 0.2]];
    const cast = entries.slice(0, 3).map((e, i) => {
      const [x, top, z] = spots[i];
      const bot = makeBot(e.build, pm[e.pid]);
      bot.root.position.set(x, top, z);
      const block = new Kit().rod(1.42, top + 0.5, [C.yellow, C.paper, C.pink][i], { at: [x, top / 2 - 0.25, z], seg: 40 }).rod(1.5, 0.12, C.ink, { at: [x, top - 0.12, z], seg: 40 }).mesh();
      const tag = h('div.bw-place', h('b', `${e.place}. ${pm[e.pid].name}`), h('span', botName(e.build)), h('span', [e.kos ? `${e.kos} knockout${e.kos === 1 ? '' : 's'}` : null, `${e.dealt} damage`].filter(Boolean).join(', ')), pts(e.points));
      scene.add(bot.root, block);
      tags.layer.append(tag);
      return { bot, tag, x, z, i, at: 0.3 + (2 - i) * 0.5 };
    });
    let t = 0;
    run((dt) => {
      t += dt;
      camera.position.set(Math.sin(t * 0.2) * 1.2, 4.6, 19.5);
      camera.lookAt(0, 1.2, 0);
      for (const c of cast) {
        const k = clamp((t - c.at) / 0.35, 0, 1);
        c.bot.root.position.y = spots[c.i][1] + (1 - k) * 7;
        c.bot.root.rotation.y = t * 0.55 + c.i * 0.8;
        c.bot.tick(dt, 0.01);
        tags.place(c.tag, c.x, -2.35, c.z + 1.6, k === 1);
      }
    });
    return { cleanup: () => { stage.classList.remove('bw-crowd', 'bw-full'); stop(); } };
  },
};

const pmOf = (pid, bots, replay) => bots[replay.bots.findIndex((b) => b.pid === pid)]?.p;
const fate = (e) => (e.survived ? 'still standing' : `${e.how === 'fryer' ? 'fried' : 'scrapped'} at ${Math.round(e.outAt / 1000)}s`);

function awards(entries) {
  const best = (f) => entries.reduce((a, b) => (f(b) > f(a) ? b : a), entries[0]);
  const list = [];
  if (entries.length < 3) return list;
  const dealt = best((e) => e.dealt);
  const kos = best((e) => e.kos);
  const air = best((e) => e.air);
  const first = entries[entries.length - 1];
  list.push(['Most damage', dealt, `${dealt.dealt}`]);
  if (kos.kos > 1) list.push(['Most knockouts', kos, `${kos.kos}`]);
  if (air.air > 1.5) list.push(['Highest flight', air, `${air.air.toFixed(1)} m`]);
  if (!first.survived) list.push([first.how === 'fryer' ? 'First in the fryer' : 'First to go', first, `${Math.round(first.outAt / 1000)}s`]);
  return list;
}

// ---------- the camera director ----------

/** Picks knockouts worth a close-up. The fight is a recording, so we know what's coming. */
function closeUps(replay) {
  const kos = replay.events.filter((e) => e[1] === 'ko');
  const shots = [];
  let free = 5000;
  kos.forEach(([at, , who, by], i) => {
    const last = i === kos.length - 1;
    if (at - 1500 < free && !last) return;
    if (last && shots.length && shots[shots.length - 1].to > at - 1800) shots.pop();
    shots.push({ from: at - 1500, to: at + 1000, who, by, id: i, side: i % 2 ? 0.9 : -0.9 });
    free = at + 5500;
  });
  return shots;
}

let orbit = 0;
function direct({ t, real, bots, alive, shots, replay, over }) {
  orbit = t / 1000 / 16;
  if (real < 0) {
    // Swoop in from high above.
    const k = 1 - clamp(-real / 4200, 0, 1);
    const e = k * k * (3 - 2 * k);
    return { id: 'wide', shot: { x: 0, y: 0, z: 0, dist: lerp(56, 38, e), az: orbit - (1 - e) * 1.6, el: lerp(1, 0.6, e) } };
  }
  if (over) {
    const w = bots[replay.bots.findIndex((b) => b.pid === replay.ranking[0])];
    if (w) return { id: 'win', shot: { x: w.x, y: Math.max(0, w.y) - 0.2, z: w.z, dist: 11.5, az: real / 2600, el: 0.3 } };
  }
  const s = shots.find((x) => t >= x.from && t < x.to);
  if (s) {
    const a = bots[s.who];
    const b = s.by >= 0 && !bots[s.by].out ? bots[s.by] : a;
    const far = Math.hypot(a.x - b.x, a.z - b.z);
    const mix = far > 9 ? 0 : 0.35;
    const x = lerp(a.x, b.x, mix);
    const z = lerp(a.z, b.z, mix);
    s.az ??= Math.atan2(x, z) + PI + s.side; // from the middle, looking out over the edge
    return { id: s.id, shot: { x, y: clamp(lerp(a.y, b.y, mix), -1, 3) + 0.4, z, dist: clamp(8 + far * mix * 1.6, 9, 15), az: s.az + (t - s.from) / 7000, el: 0.38 } };
  }
  // Everyone in frame.
  const on = alive.filter((b) => b.y > -1);
  const n = on.length || 1;
  const x = on.reduce((m, b) => m + b.x, 0) / n;
  const z = on.reduce((m, b) => m + b.z, 0) / n;
  const wide = on.reduce((m, b) => Math.max(m, Math.hypot(b.x - x, b.z - z)), 0);
  return { id: 'wide', shot: { x, y: 0, z, dist: clamp(wide * 2.35 + 9, 15, 38), az: orbit, el: 0.62 } };
}
