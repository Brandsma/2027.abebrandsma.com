import { avatar, fmt, h, nameTag, playerMap } from '/shared/ui.js';
import { serverNow } from '/shared/net.js';
import { marginName, ordinal, RACE_MS, running } from '/shared/race/course.js';
import { jacket } from '/shared/race/silks.js';
import { gallop } from '/shared/race/horse.js';
import { photoFinish, raceScene } from './horserace-scene.js';
import { shell } from './common.js';

const SCAN_MS = 2600; // the photo comes out of the camera

/** The riders in one tie, as they run at the moment. */
const CROWDED = 6; // from here on a tie is shown without names, or only its front runners
const within = (order, tie) => order.filter((r) => tie.pids.includes(r.pid));

export default {
  intro(stage, state) {
    const pm = playerMap(state);
    const { title, description } = state.round;
    const ties = state.round.ties.map((t) => ({ ...t, pids: t.pids.filter((id) => pm[id]) })).filter((t) => t.pids.length); // somebody may have been removed
    stage.append(gallop([{ horse: 5, x: 0.16, y: 0.3 }, { horse: 1, x: -0.16 }]), h('div.intro-card',
      h('p.kicker', 'Tiebreaker'),
      h('h1.intro-title', title),
      h('p.intro-desc', description),
      h('div.tie-list', ties.map((t) => h('div.tie',
        h('span.tie-place', `For ${ordinal(t.place)}`), t.pids.map((id) => (t.pids.length > CROWDED ? avatar(pm[id]) : nameTag(pm[id]))), h('span', `${fmt(pm[t.pids[0]].score)} points each`)))),
    ));
  },

  pick(stage, state, ctx) {
    const { horses } = state.question.data;
    const riders = new Set(state.question.data.ties.flatMap((t) => t.pids));
    const { body, update } = shell(stage, { ...state, players: state.players.filter((p) => riders.has(p.id)) }, ctx, { kicker: 'The Final Race', answeredLabel: 'have a horse' });
    const wide = horses.length > 8;
    const slots = horses.map(() => h('span.rc-rider'));
    body.append(h(`div.racecard${wide ? '.wide' : ''}`, { style: { '--row': `${Math.min(5.2, 32 / Math.ceil(horses.length / (wide ? 2 : 1)))}rem` } },
      horses.map((name, i) => h('div.rc-row', h('span.rc-num', String(i + 1)), jacket(i), h('span.rc-horse', name), slots[i]))));
    const show = (s) => {
      const pm = playerMap(s);
      for (const [pid, horse] of Object.entries(s.question.data.picks)) {
        if (pm[pid] && !slots[horse].firstChild) slots[horse].append(avatar(pm[pid]), pm[pid].name);
      }
    };
    show(state);
    return (s) => {
      update({ ...s, players: s.players.filter((p) => riders.has(p.id)) });
      show(s);
    };
  },

  race(stage, state, ctx) {
    const { field, startAt } = state.question.data;
    const pm = playerMap(state);
    const riders = field.filter((r) => pm[r.pid]).sort((a, b) => a.horse - b.horse);
    if (!riders.length) return;
    const ties = state.question.data.ties.filter((t) => within(riders, t).length);
    const canvas = h('canvas.race-canvas');
    const call = h('div.race-call');
    const count = h('div.race-count');
    const lines = ties.map(() => h('div.race-line'));
    stage.append(canvas, h('div.race-hud', call, h('div.race-order', lines)), count);
    const draw = raceScene(canvas, {
      field: riders, startAt, players: pm, crowd: state.players.filter((p) => !riders.some((r) => r.pid === p.id)),
    });

    const say = (el, text) => el.textContent !== text && (el.textContent = text);
    const shown = lines.map(() => '');
    let lead = null;
    let leadSince = 0;
    let shownStep = null;
    const loop = () => {
      if (!canvas.isConnected) return;
      const now = serverNow();
      const t = (now - startAt) / RACE_MS;
      draw(now);
      const order = running(riders, t);
      ties.forEach((tie, i) => {
        const group = within(order, tie);
        const key = group.map((r) => r.pid).join();
        // A dead heat at the start says nothing yet, and at the end the photo has the last word.
        if (key === shown[i] || (shown[i] && (t < 0.04 || t > 0.985))) return;
        shown[i] = key;
        lines[i].replaceChildren(`For ${ordinal(tie.place)}`, ...group.slice(0, CROWDED).map((r) => avatar(pm[r.pid])));
      });
      const step = t < 0 ? Math.ceil(-t * RACE_MS / 1000) : t < 1 ? 'run' : 'home';
      if (step !== shownStep) {
        if (t < 0) ctx.sfx.tick();
        else if (step === 'run') ctx.sfx.go();
        else {
          ctx.sfx.applause();
          say(call, 'Photo finish!');
        }
        say(count, t < 0 ? String(step) : '');
        shownStep = step;
      }
      if (step === 'run') {
        const [first, second] = within(order, ties[0]);
        // Only report a new leader who stays in front for a moment.
        if (first.pid !== lead && now - leadSince > 900) [lead, leadSince] = [first.pid, now];
        if (t < 0.09) say(call, 'And they’re off!');
        else if (t > 0.985) say(call, 'On the line…');
        else if (second && first.pid === lead && now - leadSince > 300 && Math.floor(now / 700) !== loop.beat) {
          loop.beat = Math.floor(now / 700);
          say(call, `${pm[lead].name} by ${marginName(first.at - second.at)}`);
        }
      }
      requestAnimationFrame(loop);
    };
    loop();
  },

  reveal(stage, state, ctx) {
    const { places, field } = state.question.reveal;
    const pm = playerMap(state);
    const seen = field.filter((r) => pm[r.pid]);
    const list = places.filter((r) => pm[r.pid]);
    if (!seen.length || !list.length) return;
    const [first, second] = list;
    const margin = second?.behind != null ? ` by ${marginName(second.behind)}` : '';
    const title = h('h1.photo-title.unseen', `${pm[first.pid].name} ${first.place === 1 ? 'wins the quiz' : `is ${ordinal(first.place)}`}${margin}`);
    const canvas = h('canvas');
    const cols = list.length > 9 ? 3 : list.length > 3 ? 2 : 1;
    const rows = h(`div.photo-places.unseen${cols === 3 ? '.many' : ''}`, { style: { '--cols': cols } }, list.map((r) => h('div.photo-place',
      h('b', ordinal(r.place)), avatar(pm[r.pid]), h('span', pm[r.pid].name),
      h('span.margin', r.behind === null ? `on ${state.question.data.horses[r.horse]}` : `beaten by ${marginName(r.behind)}`))));
    stage.append(title, h('div.photo', canvas), rows);
    photoFinish(canvas, { field: seen, players: pm });

    // The line passes the camera from right to left, so the winner appears first.
    const scan = canvas.animate([{ clipPath: 'inset(0 0 0 100%)' }, { clipPath: 'inset(0 0 0 0)' }], { duration: SCAN_MS, easing: 'linear', fill: 'backwards' });
    scan.finished.then(() => {
      if (!title.isConnected) return;
      for (const el of [title, rows]) el.classList.replace('unseen', 'seen');
      ctx.sfx.win();
    }, () => {});
  },
};
