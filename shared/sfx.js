// Sound effects for the main screen: real recordings in /shared/sounds (sources in CREDITS.md there).
// The musical ones are short stings played by a small band: double bass, plucked strings, marimba, brass
// and drums, all in C so they fit together. New Year is in the fireworks: they all sound alike,
// in the lobby, in the games and on the winner screen (`fanfare`).
let ctx = null;
let out = null;
let master = null; // everything the TV plays goes through here, so the host can set the volume
let volume = 1;

// The files are mastered to the same loudness; `vol` sets the balance. Big moments are loud, sounds that
// repeat all evening stay in the background. `pitch` and `pan` are the most a play may deviate; musical
// sounds have no `pitch`, or they would be out of tune. The background music makes way for `loud` ones.
const SOUNDS = {
  tick: { vol: 0.5 }, // countdown: wood block
  answer: { vol: 0.28, takes: 5, pan: 0.4 }, // ready or answered: a marimba note that fits the music, see playNote()
  round: { vol: 1, loud: true }, // a new round: walking bass, then a brass stab
  whoosh: { vol: 0.5, takes: 3, pitch: 0.05, pan: 0.3 },
  reveal: { vol: 0.75, loud: true }, // the answer: two notes on marimba and strings
  timeUp: { vol: 0.75, loud: true }, // ringside bell, three strokes
  go: { vol: 0.6, loud: true }, // brass stab with drums
  win: { vol: 1.1, loud: true }, // somebody wins a game: brass and applause
  fanfare: { vol: 1.2 }, // the winner screen: brass, fireworks, church bell and a cheering crowd
  applause: { vol: 0.7, loud: true }, // the photo finish
  boing: { vol: 0.55, takes: 3, pitch: 0.06 }, // jaw harp
  bonk: { vol: 0.7, takes: 3, pitch: 0.08 }, // log drum
  poof: { vol: 0.4, takes: 3, pitch: 0.08, pan: 0.4 }, // landing in snow
  topple: { vol: 0.85, takes: 2, pitch: 0.05 }, // wooden blocks coming down
  // the bot arena
  boom: { vol: 1.1, takes: 3, pitch: 0.08, pan: 0.4 }, // cannon, big drum and debris
  pop: { vol: 0.5, takes: 3, pitch: 0.12, pan: 0.6 }, // a loose part hits the floor
  crunch: { vol: 0.7, takes: 3, pitch: 0.08, pan: 0.5 }, // a part torn off
  clang: { vol: 0.55, takes: 3, pitch: 0.1, pan: 0.5 }, // hammer on an anvil
  zap: { vol: 0.6, takes: 3, pitch: 0.05, pan: 0.5 }, // arc welder
  tap: { vol: 0.35, takes: 3, pitch: 0.1, pan: 0.4 }, // a light knock between two bots
  sizzle: { vol: 0.8, takes: 2, pitch: 0.05, pan: 0.4 }, // into the deep fryer
  // fireworks, put together by firework()
  launch: { vol: 0.35, takes: 3, pitch: 0.08 }, // out of the tube: a soft thoop and a puff of air
  shell: { vol: 0.6, takes: 3, pitch: 0.06 }, // up to three scoops
  shellBig: { vol: 0.75, takes: 3, pitch: 0.06 },
  star: { vol: 0.3, takes: 3 }, // harp and glockenspiel: C, G, C
  fizz: { vol: 0.45, takes: 2, pitch: 0.06 }, // iron
  glitter: { vol: 0.45, takes: 2, pitch: 0.04 }, // titanium: wind chimes
  crackle: { vol: 0.6, takes: 2, pitch: 0.08 }, // bismuth
  twinkle: { vol: 0.4, takes: 2, pitch: 0.03 }, // magnesium: triangle
  thrust: { vol: 0.45, takes: 3, pitch: 0.1, pan: 0.5 },
};

const vary = (max = 0) => (Math.random() * 2 - 1) * max;

const buffers = {}; // file name -> AudioBuffer once loaded, null while loading

async function load(file) {
  if (file in buffers) return;
  buffers[file] = null;
  try {
    const res = await fetch(`/shared/sounds/${file}.mp3`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    // An offline context can decode before the first click.
    buffers[file] = await new OfflineAudioContext(2, 1, 44100).decodeAudioData(await res.arrayBuffer());
  } catch (err) {
    console.warn(`[sfx] ${file}: ${err.message}`);
    delete buffers[file]; // try again next time it is needed
  }
}

const files = (name) => Array.from({ length: SOUNDS[name].takes || 1 }, (_, i) => `${name}-${i + 1}`);
for (const name of Object.keys(SOUNDS)) files(name).forEach(load);

export const audioContext = () => ctx;
/** Where sounds go instead of straight to ctx.destination. */
export const audioOut = () => master;
/** The volume of the TV as set in the host panel, 0 to 1. */
export function setVolume(v = 1) {
  volume = v;
  master?.gain.setTargetAtTime(v, ctx.currentTime, 0.05);
}
let music = null; // { duckFor(seconds), chord() }
export const connectMusic = (m) => (music = m);

export function unlockAudio() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    // Keeps a pile-up of sounds from clipping.
    out = ctx.createDynamicsCompressor();
    out.threshold.value = -10;
    out.ratio.value = 12;
    out.attack.value = 0.002;
    out.release.value = 0.15;
    master = ctx.createGain();
    master.gain.value = volume;
    master.connect(ctx.destination);
    out.connect(master);
  }
  if (ctx.state === 'suspended') ctx.resume();
}

const lastTake = {};

/** `note` picks a recording and its speed; `gain`, `side` (-1 to 1) and `delay` (seconds) change this one play. */
function play(name, { note, gain: level = 1, side, delay = 0 } = {}) {
  // Nothing before the first click: a suspended context would save it all up and play it at once.
  if (ctx?.state !== 'running') return;
  const { vol, pitch, pan, loud } = SOUNDS[name];
  const all = files(name);
  all.forEach(load);
  const ready = all.filter((f) => buffers[f]);
  if (!ready.length) return;
  const fresh = ready.filter((f) => f !== lastTake[name]);
  const pool = fresh.length ? fresh : ready;
  const file = note?.file && buffers[note.file] ? note.file : pool[Math.floor(Math.random() * pool.length)];
  lastTake[name] = file;

  const src = ctx.createBufferSource();
  src.buffer = buffers[file];
  src.playbackRate.value = file === note?.file ? note.rate : 1 + vary(pitch);
  const gain = ctx.createGain();
  gain.gain.value = vol * level;
  const place = ctx.createStereoPanner();
  place.pan.value = side ?? vary(pan);
  src.connect(gain).connect(place).connect(out);
  src.start(ctx.currentTime + delay);
  if (loud) music?.duckFor(src.buffer.duration * 0.7);
}

// The recorded marimba notes, as MIDI numbers: G, A, C, D and E.
const MARIMBA = { 'answer-1': 67, 'answer-2': 69, 'answer-3': 72, 'answer-4': 74, 'answer-5': 76 };
let lastNote = 0;

/** One marimba note from the chord in the background music; the nearest recording is tuned to it. */
function playNote() {
  const chord = music?.chord();
  if (!chord) return play('answer');
  const options = [];
  for (let n = 64; n <= 77; n++) if (chord.includes(n % 12) && n !== lastNote) options.push(n);
  lastNote = options[Math.floor(Math.random() * options.length)];
  const [file, base] = Object.entries(MARIMBA).sort((a, b) => Math.abs(a[1] - lastNote) - Math.abs(b[1] - lastNote))[0];
  play('answer', { note: { file, rate: 2 ** ((lastNote - base) / 12) } });
}

export const sfx = Object.fromEntries(Object.keys(SOUNDS).map((name) => [name, () => play(name)]));
sfx.answer = playNote;

const STARS = [['star-1', 72], ['star-2', 79], ['star-3', 84]];
/** A harp note; the nearest recording is tuned to it. */
function playStar(n, opts) {
  const [file, base] = STARS.reduce((a, b) => (Math.abs(b[1] - n) < Math.abs(a[1] - n) ? b : a));
  play('star', { ...opts, note: { file, rate: 2 ** ((n - base) / 12) } });
}

let bursts = []; // when the last few went off
/** In a busy sky every firework is a bit softer. */
const crowd = () => 1 / Math.sqrt(1 + 0.5 * bursts.filter((t) => performance.now() - t < 1500).length);

/** A rocket goes up. */
sfx.launch = (side = vary(0.8)) => play('launch', { side: side * 0.7, gain: crowd() });

/**
 * A firework goes off: a thump, a run of harp notes from the chord in the background music, and a sound
 * for every effect in it. `b` is the burst from fireworks/show.js, or only the parts of it that matter:
 * { power: 0 to 1, side, gain, notes, life, glitter, strobe, fork, crackle, willow }.
 */
sfx.firework = (b) => {
  const gain = crowd() * (b.gain ?? 1);
  bursts = [...bursts.slice(-20), performance.now()];
  const side = (b.side ?? vary(0.8)) * 0.7;
  const tail = (name, scoops, delay) => scoops && play(name, { gain: gain * Math.min(1.3, 0.75 + 0.2 * scoops), side: side * 0.6, delay });
  play(b.power > 0.5 ? 'shellBig' : 'shell', { gain, side });

  const chord = music?.chord() || [0, 4, 7];
  const scale = Array.from({ length: 24 }, (_, i) => 69 + i).filter((n) => chord.includes(n % 12));
  const count = b.notes ?? Math.min(scale.length, 2 + Math.ceil(b.power * 3));
  const from = Math.floor(Math.random() * (scale.length - count + 1));
  const run = scale.slice(from, from + count);
  run.forEach((n, i) => playStar(n, { gain: gain * (0.75 + 0.25 * (i / count)), side: side + (i % 2 ? 0.2 : -0.2), delay: 0.05 + i * 0.065 }));
  // Charcoal: the notes come drifting down again with the sparks.
  if (b.willow) run.toReversed().forEach((n, i) => playStar(n - 12, { gain: gain * 0.7 * 0.85 ** i, side: side * 0.5, delay: 0.55 + i * 0.17 }));

  tail('glitter', b.glitter, 0.12);
  tail('twinkle', b.strobe, 0.2);
  tail('fizz', b.fork, 0.28);
  tail('crackle', b.crackle, (b.life ?? 1.7) * 0.5);
};
