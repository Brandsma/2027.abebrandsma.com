import { PREVIEW } from '../preview.js';
import { OPTION_STYLE, avatar, h, playerMap } from '/shared/ui.js';
import { elapsed } from '/shared/net.js';
import { audioContext, audioOut } from '/shared/sfx.js';
import { ptsOf, shell } from './common.js';

const VOLUME = 0.8; // next to the sound effects, which are 1
const FADE = 0.8; // seconds

/** The answers as tiles; at the reveal with the right one marked and how many picked each. */
function optionTiles(options, { answer, counts } = {}) {
  const total = counts ? counts.reduce((a, b) => a + b, 0) || 1 : 0;
  return h('div.tiles', { class: `tiles n${options.length}` }, options.map((text, i) =>
    h('div.tile', {
      class: `tile${answer === undefined ? '' : i === answer ? ' correct' : ' wrong'}`,
      style: { '--opt': OPTION_STYLE[i].color },
    },
    h('span.shape', OPTION_STYLE[i].shape),
    h('span.tile-text', text),
    counts ? h('span.tile-count', counts[i]) : null,
    counts ? h('span.tile-bar', { style: { width: `${(counts[i] / total) * 100}%` } }) : null,
    )));
}

let song = null; // { key, gain, source, stopping }: outlives a screen, so it plays on through the reveal

/** Plays the song of this question, or lets it play on. After a reload it continues where it should be by now. */
function playSong(state) {
  const { audio, start, volume } = state.question.data;
  if (!audio) return () => {};
  const inReveal = state.question.phase === 'reveal';
  const key = `${state.question.id}:${inReveal ? 'reveal' : state.run}`;
  if (inReveal && song?.key.startsWith(`${state.question.id}:`)) clearTimeout(song.stopping);
  else {
    end(song);
    song = { key, volume };
    load(song, audio, () => (inReveal ? start : start + Math.max(0, elapsed(state)) / 1000));
  }
  const mine = song;
  return () => (mine.stopping = setTimeout(() => end(mine), 0)); // the reveal is mounted right after and cancels this
}

async function load(s, url, position) {
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const buffer = await new OfflineAudioContext(2, 1, 44100).decodeAudioData(await res.arrayBuffer());
    // No sound before the first click on this page.
    while (!s.ended && audioContext()?.state !== 'running') await new Promise((r) => setTimeout(r, 100));
    if (s.ended) return;
    const ctx = audioContext();
    s.gain = ctx.createGain();
    s.gain.gain.value = VOLUME * (s.volume ?? 1);
    s.gain.connect(audioOut());
    s.begin = () => {
      s.source = ctx.createBufferSource();
      s.source.buffer = buffer;
      s.source.connect(s.gain);
      s.source.start(0, position());
    };
    if (!s.held) s.begin();
  } catch (err) {
    console.warn(`[song] ${url}: ${err.message}`);
  }
}

/** The host pauses or carries on: the music goes with the timer. */
function hold(state) {
  const paused = !!state.pausedAt;
  if (state.question.data.video) {
    if (paused) video.pause();
    else if (position && video.paused) seekAndPlay();
    return;
  }
  if (!song || !!song.held === paused) return;
  song.held = paused;
  if (!paused) return song.begin?.();
  song.source?.stop();
  song.source = null;
}

function end(s) {
  if (!s || s.ended) return;
  s.ended = true;
  if (song === s) song = null;
  if (!s.source) return;
  const t = audioContext().currentTime;
  s.gain.gain.setTargetAtTime(0, t, FADE / 4);
  s.source.stop(t + FADE);
}

// One <video> for the whole quiz: Safari only lets elements play that were started by a click.
const video = h('video.song-video', { playsInline: true, volume: VOLUME, muted: PREVIEW });
/** The video doesn't go through the audio context, so it gets the host's volume separately. */
export function setVideoVolume(v = hostVolume) {
  hostVolume = v;
  video.volume = Math.min(1, VOLUME * v * clipVolume);
}
let hostVolume = 1;
let clipVolume = 1; // of this clip, next to the other songs
let position = null; // where the video should be now, while one is on

function seekAndPlay() {
  video.currentTime = position();
  video.play().catch((err) => err.name !== 'AbortError' && console.warn(`[song] video: ${err.message}`));
}

/** Call from the click that unlocks the sound. */
export function unlockVideo() {
  if (position) return seekAndPlay();
  video.play().catch(() => {});
  video.pause();
}

/** Plays the video of this question; the reveal shows it from the beginning. */
function playVideo(state) {
  const { video: url, start, volume } = state.question.data;
  clipVolume = volume ?? 1;
  setVideoVolume();
  position = () => (state.question.phase === 'reveal' ? 0 : start) + Math.max(0, elapsed(state)) / 1000;
  if (video.getAttribute('src') !== url) video.src = url;
  if (!state.pausedAt) seekAndPlay();
  return () => {
    position = null;
    video.pause();
  };
}

const play = (state) => (state.question.data.video ? playVideo(state) : playSong(state));

/** The sleeve with a record turning behind it; a question mark as long as the cover is a secret. */
const sleeve = (cover) => h('div.sleeve', h('div.record'), cover ? h('img.cover', { src: cover, alt: '' }) : h('div.cover.secret', '?'));

const lyrics = (text) => h('p.song-lyrics', `“${text}”`);
const hint = (fields) => h('p.song-hint', `Type the ${fields.includes('style') ? 'style, the artist' : 'artist'} and the song name on your phone.`);
const picture = (d) => (d.video ? video : d.lyrics ? lyrics(d.lyrics) : sleeve(d.cover));

const mark = (text, ok) => h('span', { class: `song-guess ${ok ? 'good' : 'bad'}` }, ok ? '✓ ' : '✗ ', text || '…');

export default {
  answer(stage, state, ctx) {
    const d = state.question.data;
    const { body, update } = shell(stage, state, ctx);
    const how = d.options ? optionTiles(d.options) : hint(d.fields);
    if (d.lyrics) body.append(lyrics(d.lyrics), how);
    else body.append(h('div.song', picture(d), how));
    const cleanup = play(state);
    if (state.pausedAt) hold(state);
    return { update: (s) => { update(s); hold(s); }, cleanup };
  },

  reveal(stage, state, ctx) {
    const d = state.question.data;
    const r = state.question.reveal;
    const { body } = shell(stage, state, ctx);
    const side = h('div.song-side', h('div', h('h2.song-title', r.title), h('p.song-artist', r.style ? `${r.artist}, ${r.style} style` : r.artist)));
    body.append(h('div.song', { class: `song${d.lyrics ? ' with-lyrics' : d.video ? ' with-video' : ''}` }, picture(d), side));
    const cleanup = play(state);
    if (d.options) {
      const pm = playerMap(state);
      const fastest = r.fastest.filter((f) => pm[f.pid]);
      side.append(optionTiles(d.options, { answer: r.answer, counts: r.counts }));
      if (fastest.length) side.append(h('div.fastest', h('span.muted', 'Fastest'), fastest.map((f) => h('span.chip', avatar(pm[f.pid]), pm[f.pid].name, h('small.muted', ` ${(f.ms / 1000).toFixed(1)}s`)))));
      if (r.explain) side.append(h('p.explain', r.explain));
      return { cleanup };
    }
    const many = d.fields.length > 2 && r.entries.length > 10;
    const list = h('div.reveal-list.cols', { class: `reveal-list cols${many ? ' many' : ''}` });
    side.append(list);
    if (r.explain) side.append(h('p.explain', r.explain));
    const update = (s) => {
      const pm = playerMap(s);
      list.replaceChildren(...s.question.reveal.entries.filter((e) => pm[e.pid]).map((e) => h('div.reveal-row',
        avatar(pm[e.pid]), h('span.name', pm[e.pid].name),
        h('span.song-guesses', d.fields.map((f) => mark(e.value[f], e.right[f]))), ptsOf(s, e))));
    };
    update(state);
    return { update, cleanup };
  },
};
