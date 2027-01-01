import { avatar, face, h, playerMap, setGround } from '/shared/ui.js';
import { serverNow } from '/shared/net.js';
import { marginName, ordinal, RACE_MS, running } from '/shared/race/course.js';
import { gallop } from '/shared/race/horse.js';
import { jacket } from '/shared/race/silks.js';
import { qHeader } from './common.js';

const names = (list) => (list.length > 4 ? `${list.length} players` : list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list.at(-1)}`);
const tieOf = (ties, pid) => ties.find((t) => t.pids.includes(pid));

/** What the tie means for the player holding this phone. */
function story(s, ties) {
  const pm = playerMap(s);
  const mine = tieOf(ties, s.me.id);
  if (mine) return `You’re tied with ${names(mine.pids.filter((id) => id !== s.me.id && pm[id]).map((id) => pm[id].name))} for ${ordinal(mine.place)}.`;
  return ties.map((t) => `${names(t.pids.filter((id) => pm[id]).map((id) => pm[id].name))} are tied for ${ordinal(t.place)}.`).join(' ');
}

const myHorse = (state, horse, pose) => gallop([{ horse, player: playerMap(state)[state.me.id] }], pose);

const spectate = (el, state) => el.append(h('div.center.stack',
  h('p.phone-tie', story(state, state.question.data.ties)), h('h2', state.question.phase === 'pick' ? 'They’re picking a horse' : 'Eyes on the big screen')));

export default {
  intro(el, state) {
    const { title, description, ties } = state.round;
    el.append(gallop([{ horse: 1 }]), h('div.intro-phone',
      h('p.kicker', 'Tiebreaker'), h('h1.round-title', title), h('p.phone-tie', story(state, ties)), h('p.desc', tieOf(ties, state.me.id) ? description : 'You can sit this one out.')));
  },

  pick(el, state, api) {
    const { horses, ties } = state.question.data;
    const who = horses.map(() => h('span.who'));
    let sending = false;
    const rows = horses.map((name, i) => h('button.horse-pick', { onclick: async () => {
      if (sending) return;
      sending = true;
      await api.submit({ horse: i }); // if somebody else was faster this says so, and they can pick again
      sending = false;
    } }, h('span.num', String(i + 1)), jacket(i, 60), h('span.horse-name', name), who[i]));
    el.append(qHeader(state), h('p.hint', `${story(state, ties)} First to tap a horse gets it.`), h('div.racecard', rows));
    const update = (s) => {
      const pm = playerMap(s);
      for (const [pid, i] of Object.entries(s.question.data.picks)) {
        rows[i].disabled = true;
        if (pm[pid] && !who[i].firstChild) who[i].append(avatar(pm[pid]), pm[pid].name);
      }
    };
    update(state);
    return update;
  },

  done(el, state) {
    const { horse } = state.me.answer;
    el.append(h('div.center.stack',
      myHorse(state, horse, () => ({ at: 0, run: 0 })),
      h('h2', state.question.data.horses[horse]), h('p.muted', `Number ${horse + 1} is yours. Waiting for the others.`)));
  },

  watch: {
    pick: spectate,
    race(el, state) {
      const { field, ties, horses, startAt } = state.question.data;
      const me = field.find((r) => r.pid === state.me.id);
      if (!me) return spectate(el, state);
      const tie = tieOf(ties, me.pid);
      const rivals = field.filter((r) => tie?.pids.includes(r.pid));
      const place = h('div.my-place');
      const line = h('p.my-line');
      const t = () => (serverNow() - startAt) / RACE_MS;
      const say = (node, text) => node.textContent !== text && (node.textContent = text);
      let checked = 0;
      el.append(h('p.my-line', `${horses[me.horse]}, number ${me.horse + 1}`), myHorse(state, me.horse, () => {
        const now = t();
        const order = running(rivals, now);
        const i = order.findIndex((r) => r.pid === me.pid);
        if (now < 0) say(place, String(Math.ceil((-now * RACE_MS) / 1000)));
        else if (now > 0.985) {
          say(place, 'Photo!');
          say(line, 'Look at the big screen');
        } else if (now < 0.05) say(place, 'Go!');
        else if (performance.now() - checked > 500) {
          checked = performance.now();
          say(place, ordinal((tie?.place ?? 1) + i));
          const other = i ? order[i - 1] : order[1];
          if (other) say(line, `${marginName(Math.abs(other.at - order[i].at))} ${i ? 'behind' : 'ahead of'} ${playerMap(state)[other.pid]?.name ?? 'the next'}`);
        }
        return { at: order[i].at, run: Math.min(1, Math.max(0, now * 14)) };
      }), place, line);
    },
  },

  // No points here, so not the usual result screen.
  result(el, state) {
    const wrap = h('div.center.stack.result');
    el.append(wrap);
    const update = (s) => {
      const r = s.me.result;
      if (!r) return;
      setGround({ good: 'green', meh: 'yellow' }[r.tone]);
      const huge = r.place ? h('div.huge-avatar', { style: { '--c': s.me.color } }, face(s.me)) : null;
      wrap.replaceChildren(...[huge, h('h1.headline', r.headline), r.detail && h('p.detail', r.detail)].filter(Boolean));
    };
    update(state);
    return update;
  },
};
