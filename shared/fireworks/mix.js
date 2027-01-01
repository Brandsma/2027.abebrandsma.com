// What goes into a home-made firework, and what comes out. Used by the server, the phones and the TV.
// The chemistry is real: metal salts colour the flame, the others change how the stars burn.

export const MAX_SCOOPS = 6;
export const COOLDOWN_MS = 1500;

export const MATERIALS = {
  Sr: { name: 'Strontium', color: '#ff3b38', dye: true },
  Ca: { name: 'Calcium', color: '#ff8c24', dye: true },
  Na: { name: 'Sodium', color: '#ffd92e', dye: true },
  Ba: { name: 'Barium', color: '#3ce872', dye: true },
  Cu: { name: 'Copper', color: '#4a86ff', dye: true },
  Fe: { name: 'Iron', color: '#ffc24d' }, // sparks that fork, like a sparkler
  Ti: { name: 'Titanium', color: '#dce8ff' }, // silver glitter
  C: { name: 'Carbon', color: '#ff9f45' }, // charcoal: long, drooping willow tails
  Bi: { name: 'Bismuth', color: '#fff1c4' }, // crackle, the "dragon's eggs"
  Mg: { name: 'Magnesium', color: '#ffffff' }, // blinding flash and strobe
};
const IDS = Object.keys(MATERIALS);

/** A clean copy of what a phone sent, or null if it isn't a firework. */
export function cleanMix(mix) {
  if (!Array.isArray(mix) || !mix.length || mix.length > MAX_SCOOPS) return null;
  return mix.every((id) => typeof id === 'string' && Object.hasOwn(MATERIALS, id)) ? [...mix] : null;
}

export const randomMix = () => Array.from({ length: 2 + Math.floor(Math.random() * (MAX_SCOOPS - 1)) }, () => IDS[Math.floor(Math.random() * IDS.length)]);

/** Mixes light, not paint: strontium and copper make purple. */
function blend(ids) {
  const sum = [0, 0, 0];
  for (const id of ids) {
    const n = parseInt(MATERIALS[id].color.slice(1), 16);
    [n >> 16, (n >> 8) & 255, n & 255].forEach((c, i) => (sum[i] += (c / 255) ** 2.2));
  }
  const top = Math.max(...sum);
  return `#${sum.map((c) => Math.round(255 * (c / top) ** (1 / 2.2)).toString(16).padStart(2, '0')).join('')}`;
}

/** How a mix looks in the sky. The first metal is the heart, all metals together colour the rest. */
export function recipe(mix) {
  const count = (id) => mix.filter((x) => x === id).length;
  const dyes = mix.filter((id) => MATERIALS[id].dye);
  const color = blend(dyes.length ? dyes : mix);
  return {
    color,
    heart: new Set(dyes).size > 1 ? MATERIALS[dyes[0]].color : null,
    power: mix.length / MAX_SCOOPS,
    fork: count('Fe'), glitter: count('Ti'), willow: count('C'), crackle: count('Bi'), strobe: count('Mg'),
  };
}
