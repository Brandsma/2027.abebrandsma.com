import { avatar, h, playerMap } from '/shared/ui.js';
import { serverNow } from '/shared/net.js';
import { ptsOf, shell } from './common.js';

function bars(players, values) {
  const max = Math.max(1, ...Object.values(values));
  return players
    .map((p) => ({ p, v: values[p.id] || 0 }))
    .sort((a, b) => b.v - a.v)
    .map(({ p, v }) => h('div.shake-row', avatar(p), h('span.name', p.name), h('div.shake-bar', h('span', { style: { width: `${(v / max) * 100}%`, background: p.color } }))));
}

export default {
  ready(stage, state, ctx) {
    const { body, update } = shell(stage, state, ctx, { answeredLabel: 'ready', idle: true });
    body.append(h('p.intro-desc', 'Hold your phone tight with both hands and press Ready. The host will start the countdown.'));
    return update;
  },

  shake(stage, state, ctx) {
    const d = state.question.data;
    const big = h('div.shake-big');
    const list = h('div.shake-list');
    const wait = h('h1.shake-wait', 'Shake when the countdown ends');
    stage.append(wait, big, list);
    let live = {};
    const onLive = (e) => (live = e.detail);
    ctx.bus.addEventListener('shake', onLive);
    let last = null;
    const loop = () => {
      if (!big.isConnected) return;
      const now = serverNow();
      let text;
      if (now < d.startAt) text = String(Math.ceil((d.startAt - now) / 1000));
      else if (now <= d.endAt) text = `SHAKE! ${Math.ceil((d.endAt - now) / 1000)}`;
      else text = 'STOP!';
      if (text !== last) {
        if (now < d.startAt) ctx.sfx.tick();
        else if (text.startsWith('SHAKE') && !last?.startsWith('SHAKE')) ctx.sfx.go();
        else if (text === 'STOP!') ctx.sfx.timeUp();
        big.textContent = text;
        big.className = `shake-big${now >= d.startAt && now <= d.endAt ? ' go' : ''}`;
        wait.classList.toggle('hidden', now >= d.startAt);
        last = text;
      }
      list.replaceChildren(...bars(state.players, live));
      setTimeout(() => requestAnimationFrame(loop), 120);
    };
    loop();
    return { update: (s) => (state = s), cleanup: () => ctx.bus.removeEventListener('shake', onLive) };
  },

  reveal(stage, state, ctx) {
    const r = state.question.reveal;
    const pm = playerMap(state);
    const { body } = shell(stage, state, ctx, { title: 'Shake champions' });
    const entries = r.entries.filter((e) => pm[e.pid]);
    const max = Math.max(1, ...entries.map((e) => e.energy));
    body.append(h('div.shake-list', entries.map((e, i) => h('div.shake-row',
      h('b', `${i + 1}.`), avatar(pm[e.pid]), h('span.name', pm[e.pid].name),
      h('div.shake-bar', h('span', { style: { width: `${(e.energy / max) * 100}%`, background: pm[e.pid].color } })),
      h('span.muted', e.mode === 'tap' ? 'tapped' : ''),
      ptsOf(state, e)))));
  },
};
