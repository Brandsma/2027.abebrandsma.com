import { avatar, burst, fmt, h, playerMap, timerBar } from '/shared/ui.js';

/**
 * `idle` is for phases where the action is on the phones: the question fills the screen.
 * Standard question layout: header, question text, a body for round-specific content,
 * the timer and a strip of avatars of everyone who has answered.
 */
export function shell(stage, state, ctx, { title = state.question.data.q, kicker, answeredLabel = 'answered', idle = false, hint } = {}) {
  const q = state.question;
  if (idle) {
    stage.classList.add('idle');
    stage.append(burst(state.round.number));
  }
  const body = h('div.q-body');
  const strip = h('div.answered-strip');
  const stripLabel = h('span.strip-label');
  let lastSec = null;
  const timer = timerBar(state, {
    big: true,
    onTick: (sec) => {
      if (q.phase !== 'read') {
        if (sec <= 5 && sec > 0 && lastSec !== null) ctx.sfx.tick();
        if (sec === 0 && lastSec > 0) ctx.sfx.timeUp();
      }
      lastSec = sec;
    },
  });
  stage.append(
    h('div.q-head',
      h('p.kicker', kicker ?? (q.count > 1 ? `${state.round.title}, ${q.number} of ${q.count}` : state.round.title)),
      title ? h('h1.q-title', title) : null,
      hint ? h('p.q-hint', hint) : null,
    ),
    body,
    h('div.q-foot', timer, h('div.strip-row', stripLabel, strip)),
  );
  let seen = new Set(q.answered);
  const update = (s) => {
    const pm = playerMap(s);
    const answered = s.question.answered;
    if (answered.some((id) => !seen.has(id))) ctx.sfx.answer();
    seen = new Set(answered);
    strip.replaceChildren(...answered.filter((id) => pm[id]).map((id) => avatar(pm[id], 'pop')));
    stripLabel.textContent = s.question.input ? `${answered.length} of ${s.players.length} ${answeredLabel}` : '';
  };
  update(state);
  return { body, update };
}

/** Reading time: the question as a poster with `extra` under it, until the host opens the answers. */
export function readScreen(stage, state, ctx, { hint, extra, idle = true } = {}) {
  const { body } = shell(stage, state, ctx, { idle });
  if (hint) body.append(h('p.intro-desc', hint));
  if (extra) body.append(extra);
  stage.querySelector('.strip-label').textContent = '';
  return () => {};
}

/** Points badge used in reveal lists. */
export const pts = (n) => h('span.pts', { class: n > 0 ? 'pts pos' : n < 0 ? 'pts neg' : 'pts' }, `${n > 0 ? '+' : n < 0 ? '−' : ''}${fmt(Math.abs(n))}`);

/** The points of one line in a reveal, with the comeback boost, as the player's phone shows them. */
export const ptsOf = (s, e) => pts(s.question.points?.[e.pid] ?? e.points);

export const media = (d) =>
  d.image ? h('img.q-image', { src: d.image, alt: '' })
  : d.video ? h('video.q-image', { src: d.video, autoplay: true, controls: false, playsInline: true })
  : d.audio ? h('div.audio-wave', 'Listen…', h('audio', { src: d.audio, autoplay: true }))
  : null;
