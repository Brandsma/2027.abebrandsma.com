// Takes the place of Socket.IO on the static website. The screens think they talk to the quiz server, but they get the
// states that build.js recorded. All frames of one page share a single replay, which lives in the outermost window.
{
  const top = (() => {
    let w = window;
    try {
      while (w !== w.parent && w.parent.location.origin === location.origin) w = w.parent;
    } catch { /* somebody else's page around ours */ }
    return w;
  })();

  const LAST_STEP_MS = 1000;
  const IN_GAME = [1798700000000, 1798900000000]; // timestamps from the evening itself
  const clone = (x) => JSON.parse(JSON.stringify(x));
  /** Moves every timestamp from the evening to now. */
  const shift = (x, by) => {
    if (typeof x === 'number') return x > IN_GAME[0] && x < IN_GAME[1] ? x + by : x;
    if (Array.isArray(x)) return x.map((v) => shift(v, by));
    if (x && typeof x === 'object') return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, shift(v, by)]));
    return x;
  };

  function makeReplay() {
    const R = {
      index: 0, step: null, since: Date.now(), pausedAt: null, extra: 0, player: null, mine: {},
      tv: { card: null, music: true, volume: 1 }, sockets: new Set(), watchers: new Set(), steps: new Map(), arrived: 0, seq: 0, wanted: 0,
    };
    const load = (i) => {
      if (!R.steps.has(i)) {
        const p = fetch(`/replay/steps/${i}.json`).then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); });
        p.catch(() => R.steps.delete(i));
        R.steps.set(i, p);
      }
      return R.steps.get(i);
    };
    const now = () => R.pausedAt ?? Date.now();
    const gone = () => now() - R.since; // milliseconds in this step

    R.go = async (i) => {
      const count = R.step?.display.step.count ?? Infinity;
      i = Math.max(0, Math.min(count - 1, i));
      R.wanted = i;
      const step = await load(i);
      if (R.wanted !== i) return; // somebody clicked on in the meantime
      Object.assign(R, { index: i, step, since: Date.now(), pausedAt: null, extra: 0, mine: {}, arrived: 0 });
      R.tv.card = null;
      R.tell();
      if (i + 1 < step.display.step.count) load(i + 1).catch(() => {});
    };

    /** What the server would have sent to this screen. */
    R.view = (role) => {
      const { step } = R;
      const t = gone();
      const v = clone(step.display);
      const answered = new Set(Object.keys(step.times).filter((pid) => step.times[pid] <= t));
      const q = v.question;
      if (role === 'host') {
        Object.assign(v, { host: clone(step.host.host), screens: 1, joinUrl: 'https://2027.abebrandsma.com/' });
        if (q) Object.assign(q, { data: step.host.data, reveal: step.host.reveal });
        if (q?.input) v.host.current.answers = v.host.current.answers.filter((a) => answered.has(a.pid));
      }
      if (role === 'player') {
        const p = clone(step.players[R.player] || Object.values(step.players)[0]);
        delete v.awards;
        v.me = p.me;
        if (q) for (const part of ['data', 'reveal']) if (part in p) q[part] = p[part];
        if (q?.input && 'value' in R.mine) Object.assign(v.me, { answered: true, answer: R.mine.value });
      }
      if (q?.input) {
        q.answered = q.answered.filter((pid) => answered.has(pid));
        if (q.data?.times) q.data.times = Object.fromEntries(Object.entries(q.data.times).filter(([pid]) => answered.has(pid)));
      }
      const moved = shift(v, R.since - step.t);
      if (moved.deadline) moved.deadline += R.extra;
      return { ...moved, tv: { ...R.tv }, pausedAt: R.pausedAt, serverTime: Date.now() };
    };

    R.tell = () => {
      for (const s of R.sockets) s.state();
      for (const fn of R.watchers) fn(R);
    };
    const send = (roles, event, data) => {
      for (const s of R.sockets) if (roles.includes(s.role)) s.fire(event, data);
    };

    /** The games that stream something to the TV. Of a tower or a control box the save only has how it ended. */
    function frames() {
      const { live } = R.step;
      const d = shift(R.step.display.question.data, R.since - R.step.t);
      const t = Date.now() - d.startAt;
      if (live.shake) {
        const k = Math.max(0, Math.min(1, t / (d.endAt - d.startAt)));
        send(['display', 'host'], 'shake:live', Object.fromEntries(Object.entries(live.shake).map(([pid, e]) => [pid, Math.round(e * k)])));
      }
      if (t < 0) return;
      const seq = R.seq++;
      if (live.towers) {
        send(['display', 'host', 'player'], 'live', { seq, p: live.towers, h: Object.fromEntries(Object.entries(live.towers).map(([pid, x]) => [pid, x.h])) });
      }
      if (live.finds) {
        const found = Object.fromEntries(Object.entries(live.finds).map(([pid, all]) => [pid, all.filter((ms) => ms <= t - 4000).length]).filter(([, n]) => n));
        send(['display', 'host'], 'live', { seq, views: {}, found });
      }
      if (live.lights) {
        const over = Date.now() >= d.endAt - LAST_STEP_MS;
        const lights = Object.fromEntries(Object.entries(live.lights).filter(([, x]) => (x.ms === null ? over && x.l !== undefined : x.ms <= t)).map(([pid, x]) => [pid, x.ms === null ? x.l : 127]));
        send(['display', 'host'], 'live', { seq, lights });
      }
    }

    setInterval(() => {
      if (!R.step?.display.question?.input) return;
      const n = Object.values(R.step.times).filter((ms) => ms <= gone()).length;
      if (n !== R.arrived) {
        R.arrived = n;
        R.tell();
      }
      if (R.step.live && !R.pausedAt) frames();
    }, 150);

    const only = 'This is a replay, so that doesn’t do anything';
    R.host = ({ cmd, ...a }) => {
      const canPause = R.step?.host.host.canPause;
      switch (cmd) {
        case 'next': if (a.from === undefined || a.from === R.index) R.go(R.index + 1); break;
        case 'prev': R.go(R.index - 1); break;
        case 'goto': R.go(Number(a.index)); break;
        case 'restart': R.go(R.step.host.host.steps.find((x) => x.kind === 'phase' && x.r === R.step.host.host.steps[R.index].r && x.qi === R.step.host.host.steps[R.index].qi).i); break;
        case 'pause': if (canPause) R.pausedAt ??= Date.now(); R.tell(); break;
        case 'resume': if (R.pausedAt) R.since += Date.now() - R.pausedAt; R.pausedAt = null; R.tell(); break;
        case 'extend': if (canPause) R.extra += a.seconds * 1000; R.tell(); break;
        case 'card': R.tv.card = a.card ? { title: a.card.title, text: a.card.text, ...(a.card.minutes && { until: Date.now() + a.card.minutes * 60000 }) } : null; R.tell(); break;
        case 'music': R.tv.music = !!a.on; R.tell(); break;
        case 'volume': R.tv.volume = Math.max(0, Math.min(1, a.volume)); R.tell(); break;
        case 'effect': send(['display'], 'effect', a.name); break;
        default: return { ok: false, error: only };
      }
      return { ok: true };
    };
    R.ask = (socket, event, msg) => {
      switch (event) {
        case 'time': return Date.now();
        case 'hello':
          socket.role = msg.role;
          setTimeout(() => socket.state());
          return { ok: true, playerId: R.player, joinUrl: 'https://2027.abebrandsma.com/' };
        case 'host': return R.host(msg);
        case 'submit':
          if (R.step.display.question?.id === msg.qid) R.mine = { value: msg.value };
          setTimeout(() => socket.state());
          return { ok: true };
        default: return { ok: false, error: only };
      }
    };
    R.say = (event, msg) => {
      if (event === 'music') R.host({ cmd: 'music', on: msg.on });
      if (event === 'firework') send(['display'], 'firework', { pid: R.player, mix: msg.mix });
    };
    const from = Number(top.location.hash.slice(1));
    R.ready = R.go(Number.isInteger(from) ? from : 0);
    return R;
  }

  const R = top.__replay || (top.__replay = makeReplay());

  window.io = () => {
    const on = new Map();
    const s = {
      id: 'replay', connected: false, role: null,
      on: (e, fn) => { (on.get(e) || on.set(e, new Set()).get(e)).add(fn); return s; },
      off: (e, fn) => { on.get(e)?.delete(fn); return s; },
      fire: (e, data) => on.get(e)?.forEach((fn) => fn(data)),
      state: () => s.role && R.step && s.fire('state', R.view(s.role)),
      emit: (e, msg) => { R.say(e, msg); return s; },
      timeout: () => ({ emitWithAck: async (e, msg) => clone(R.ask(s, e, msg)) }),
      connect: () => { s.connected = true; setTimeout(() => s.fire('connect')); return s; },
      disconnect: () => { s.connected = false; return s; },
    };
    s.volatile = s;
    R.sockets.add(s);
    addEventListener('pagehide', () => R.sockets.delete(s));
    return s.connect();
  };
}
