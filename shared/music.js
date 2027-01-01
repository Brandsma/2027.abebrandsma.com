// Soft background music for the main screen. Tracks by Kevin MacLeod (CC BY 4.0, see music/CREDITS.md).
// Every round has its own track, which plays on through its scoreboard. Loud sound effects push the music down
// for a moment, and the notes for "ready" and "answered" are taken from the chord that is playing.
import { audioContext, audioOut, connectMusic } from './sfx.js';
import { CHORDS } from './music/chords.js';

const VOLUME = 0.3; // 0 = off, 1 = as loud as the sound effects
const DUCKED = 0.25; // share of VOLUME that is left under a loud sound effect

const LOBBY = 'no-good-layabout';
const FINAL = 'dispersion-relation'; // after the fanfare on the winner screen
const FANFARE_MS = 8000;
const ROUNDS = {
  pindrop: 'hard-boiled',
  stopclock: 'spy-glass',
  timeline: 'shades-of-spring',
  point: 'covert-affair',
  pixel: 'intractable',
  teletekst: 'hard-boiled',
  draw: 'shades-of-spring',
  shake: 'off-to-osaka',
  battle: 'rollin-at-5',
  horserace: 'no-good-layabout',
  tower: 'awesome-call',
  panel: 'off-to-osaka',
  city: 'no-good-layabout',
  song: 'opportunity-walks', // only for the intro and the scoreboard
};

/** Which track belongs to this moment; null is silence. */
function pick(s) {
  if (s.step.kind === 'lobby') return { track: LOBBY };
  if (s.step.kind === 'final') return { track: FINAL, delay: FANFARE_MS };
  const q = s.question;
  if (q?.data?.audio || q?.data?.video) return null;
  return { track: ROUNDS[s.round.type] || LOBBY };
}

let muted = false;
let players = null; // two <audio> elements, so one can fade out while the other fades in
let active = null;
let duck = null;
let wanted = null;
let timer = null;
const positions = {}; // a track continues where it was

const ramp = (param, value, seconds) => {
  const t = audioContext().currentTime;
  param.cancelScheduledValues(t);
  param.setTargetAtTime(value, t, seconds / 3);
};

function stop(p) {
  ramp(p.gain.gain, 0, 1);
  clearTimeout(p.pausing);
  p.pausing = setTimeout(() => {
    positions[p.track] = p.el.currentTime;
    p.el.pause();
  }, 1200);
}

function play(track) {
  if (active?.track === track) return;
  if (active) stop(active);
  active = null;
  if (!track) return;
  const p = players.find((x) => x.track === track) || players.find((x) => x.el.paused) || players[0];
  clearTimeout(p.pausing);
  if (p.track !== track) {
    if (p.track) positions[p.track] = p.el.currentTime;
    p.track = track;
    p.el.src = `/shared/music/${track}.mp3`;
    p.el.currentTime = positions[track] || 0;
  }
  p.el.play().catch((err) => err.name !== 'AbortError' && console.warn(`[music] ${track}: ${err.message}`));
  ramp(p.gain.gain, 1, 1.5);
  active = p;
}

function apply() {
  if (!players) return;
  clearTimeout(timer);
  const w = muted ? null : wanted;
  if (!w?.delay) return play(w?.track);
  play(null);
  timer = setTimeout(() => play(w.track), w.delay);
}

/** Call on every new screen. */
export function musicFor(state) {
  wanted = pick(state);
  apply();
}

/** Call from the click that unlocks the sound: Safari only lets elements play that were started by a click. */
export function startMusic() {
  if (players) return;
  const ctx = audioContext();
  duck = ctx.createGain();
  duck.gain.value = VOLUME;
  duck.connect(audioOut());
  players = [0, 1].map(() => {
    const el = new Audio(`/shared/music/${LOBBY}.mp3`);
    el.loop = true;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    ctx.createMediaElementSource(el).connect(gain).connect(duck);
    el.play().catch(() => {});
    el.pause();
    return { el, gain, track: null };
  });
  apply();
}

let duckedUntil = 0;
function duckFor(seconds) {
  if (!duck) return;
  const t = audioContext().currentTime;
  duckedUntil = Math.max(duckedUntil, t + seconds);
  duck.gain.cancelScheduledValues(t);
  duck.gain.setTargetAtTime(VOLUME * DUCKED, t, 0.04);
  duck.gain.setTargetAtTime(VOLUME, duckedUntil, 0.4);
}

/** The notes of the chord that is playing now, as 0-11 (C to B); null without music. */
function chord() {
  const letter = active && CHORDS[active.track]?.[Math.floor(active.el.currentTime)];
  if (!letter) return null;
  const n = letter.charCodeAt(0) - 97;
  return [0, n < 12 ? 4 : 3, 7].map((step) => (n + step) % 12);
}
connectMusic({ duckFor, chord });

/** The server keeps the switch, so that the host panel and the M key agree. */
export function setMusic(on) {
  if (muted === !on) return;
  muted = !on;
  apply();
}
