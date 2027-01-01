// A map in two inks with the party in the middle. It is an azimuthal equidistant projection: from the middle
// every direction is a straight line and equal distances are equally long, over 50 km as well as over half the globe.
// Land and water come from Esri's terrain tiles, which have no names or borders on them: water is the only colour.

const TILES = 'https://services.arcgisonline.com/ArcGIS/rest/services/World_Terrain_Base/MapServer/tile';
const EARTH = 6371;
const RAD = Math.PI / 180;
const SIZE = 256;

/** Position on the map in kilometres from the middle: [east, south]. */
export function project(from, p) {
  const [a, b, dl] = [from.lat * RAD, p.lat * RAD, (p.lng - from.lng) * RAD];
  const c = Math.acos(Math.min(1, Math.max(-1, Math.sin(a) * Math.sin(b) + Math.cos(a) * Math.cos(b) * Math.cos(dl))));
  const t = Math.atan2(Math.sin(dl) * Math.cos(b), Math.cos(a) * Math.sin(b) - Math.sin(a) * Math.cos(b) * Math.cos(dl));
  return [Math.sin(t) * c * EARTH, -Math.cos(t) * c * EARTH];
}

/** The other way round, as a position in Web Mercator from 0 to 1, or null beyond the far side of the globe. */
function unproject(from, x, y) {
  const c = Math.hypot(x, y) / EARTH;
  if (c > Math.PI) return null;
  const t = Math.atan2(x, -y);
  const lat0 = from.lat * RAD;
  const s = Math.min(1, Math.max(-1, Math.cos(c) * Math.sin(lat0) + Math.sin(c) * Math.cos(lat0) * Math.cos(t)));
  const lng = from.lng * RAD + Math.atan2(Math.sin(t) * Math.sin(c), Math.cos(lat0) * Math.cos(c) - Math.sin(lat0) * Math.sin(c) * Math.cos(t));
  const u = lng / (2 * Math.PI) + 0.5;
  const v = 0.5 - Math.atanh(Math.min(0.9962, Math.max(-0.9962, s))) / (2 * Math.PI);
  return [u - Math.floor(u), Math.min(0.999999, Math.max(0, v))];
}

const loaded = new Map(); // tiles that are here or on their way, by address
/** Every tile is fetched once, so what was asked for ahead of time is there when the map is drawn. */
function loadTile(z, x, y) {
  const key = `${z}/${y}/${x}`;
  if (!loaded.has(key)) loaded.set(key, fetchTile(z, x, y).catch((err) => { loaded.delete(key); throw err; }));
  return loaded.get(key);
}

const breathe = () => new Promise((r) => setTimeout(r));

/** How much of each pixel in a tile is land, 0 to 255. */
async function fetchTile(z, x, y) {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.src = `${TILES}/${z}/${y}/${x}`;
  await img.decode();
  const g = Object.assign(document.createElement('canvas'), { width: SIZE, height: SIZE }).getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0);
  const { data } = g.getImageData(0, 0, SIZE, SIZE);
  const land = new Uint8Array(SIZE * SIZE);
  for (let i = 0; i < land.length; i++) {
    const [r, gr, b] = [data[i * 4], data[i * 4 + 1], data[i * 4 + 2]];
    land[i] = 255 * Math.max(0, 1 - (Math.max(r, gr, b) - Math.min(r, gr, b)) / 36);
  }
  return land;
}

/**
 * Draws a map of `width` by `height` on `canvas`, with `from` at (cx, cy) and `kmPerPx` per CSS pixel. The canvas doesn't
 * have to be on the page yet. Tiles that don't arrive within `patience` stay sea, so without internet the arrows still
 * have a plain sheet to fly over. Returns whether the map is complete. `stale` says if nobody needs it any more.
 */
export async function paintMap(canvas, { width, height, from, cx, cy, kmPerPx, land, sea, line, patience = 4000, stale = () => false }) {
  const scale = Math.min(devicePixelRatio || 1, 1920 / width);
  const W = (canvas.width = Math.round(width * scale));
  const H = (canvas.height = Math.round(height * scale));
  const km = kmPerPx / scale;
  const at = (x, y) => unproject(from, (x - cx * scale) * km, (y - cy * scale) * km);

  const z = Math.max(1, Math.min(12, Math.round(Math.log2((40075 * Math.cos(from.lat * RAD)) / (SIZE * km)))));
  const n = 2 ** z;
  const wanted = new Set();
  for (let y = 0; y <= H + 31; y += 32) for (let x = 0; x <= W + 31; x += 32) {
    const p = at(x, y);
    if (p) wanted.add(Math.floor(p[1] * n) * n + Math.floor(p[0] * n));
  }
  const tiles = new Map();
  await Promise.race([
    Promise.all([...wanted].map((id) => loadTile(z, id % n, Math.floor(id / n)).then((t) => tiles.set(id, t), () => {}))),
    new Promise((r) => setTimeout(r, patience)),
  ]);
  if (stale()) return false;

  const full = n * SIZE;
  const pixel = (px, py) => {
    const x = ((px % full) + full) % full;
    const y = Math.min(full - 1, Math.max(0, py));
    const tile = tiles.get((y >> 8) * n + (x >> 8));
    return tile ? tile[(y & 255) * SIZE + (x & 255)] : 0;
  };
  const cover = new Float32Array(W * H); // 0 = water, 1 = land, -1 = off the globe
  for (let y = 0, i = 0; y < H; y++) {
    if (y % 24 === 23) await breathe(); // the rockets keep moving in the meantime
    if (stale()) return false;
    for (let x = 0; x < W; x++, i++) {
      const p = at(x, y);
      if (!p) { cover[i] = -1; continue; }
      const [u, v] = [p[0] * full - 0.5, p[1] * full - 0.5];
      const [x0, y0] = [Math.floor(u), Math.floor(v)];
      const [fx, fy] = [u - x0, v - y0];
      const f = ((pixel(x0, y0) * (1 - fx) + pixel(x0 + 1, y0) * fx) * (1 - fy) + (pixel(x0, y0 + 1) * (1 - fx) + pixel(x0 + 1, y0 + 1) * fx) * fy) / 255;
      cover[i] = Math.min(1, Math.max(0, (f - 0.5) * 2.5 + 0.5));
    }
  }

  const rgb = (hex) => [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16));
  const [cLand, cSea, cLine] = [land, sea, line].map(rgb);
  const g = canvas.getContext('2d');
  const out = g.createImageData(W, H);
  const r = Math.max(1, Math.round(scale));
  for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) {
    const c = cover[i];
    if (c < 0) continue;
    // The coast gets a line in ink, where land and water meet.
    const [l, ri, u, d] = [cover[y * W + Math.max(0, x - r)], cover[y * W + Math.min(W - 1, x + r)], cover[Math.max(0, y - r) * W + x], cover[Math.min(H - 1, y + r) * W + x]];
    const coast = Math.min(1, Math.hypot(ri - l, d - u));
    for (let k = 0; k < 3; k++) {
      const ink = cSea[k] + (cLand[k] - cSea[k]) * c;
      out.data[i * 4 + k] = ink + (cLine[k] - ink) * coast;
    }
    out.data[i * 4 + 3] = 255;
  }
  g.putImageData(out, 0, 0);
  return tiles.size === wanted.size;
}

/**
 * The same map for a target around the corner, where the terrain tiles have nothing to show: streets, houses and
 * water from OpenStreetMap, stored in /shared/point/maps/<map>.json as latitude and longitude in turn, times 100,000.
 */
export async function paintStreets(canvas, { map, width, height, from, cx, cy, kmPerPx, land, sea, line }) {
  const res = await fetch(`/shared/point/maps/${map}.json`);
  if (!res.ok) throw new Error(`no map ${map} (${res.status})`);
  const { water, canals, roads, buildings } = await res.json();
  const scale = devicePixelRatio || 1;
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const g = canvas.getContext('2d');
  g.scale(scale, scale);
  g.lineCap = g.lineJoin = 'round';
  g.fillStyle = land;
  g.fillRect(0, 0, width, height);

  const trace = (path, coords) => {
    for (let i = 0; i < coords.length; i += 2) {
      const [e, s] = project(from, { lat: coords[i] / 1e5, lng: coords[i + 1] / 1e5 });
      path[i ? 'lineTo' : 'moveTo'](cx + e / kmPerPx, cy + s / kmPerPx);
    }
    return path;
  };
  const all = (lines) => lines.reduce(trace, new Path2D());
  const px = (metres, least) => Math.max(least, metres / 1000 / kmPerPx);

  g.strokeStyle = sea;
  g.lineWidth = px(10, 2);
  g.stroke(all(canals));
  g.fillStyle = sea;
  g.strokeStyle = line;
  g.lineWidth = 1.5;
  for (const w of water) {
    const path = all(w.rings);
    g.fill(path, 'evenodd');
    if (w.name) g.stroke(path);
  }
  g.strokeStyle = '#a89f92';
  for (const [w, metres, least] of [[1, 3, 0.8], [2, 7, 2], [3, 12, 4]]) {
    g.lineWidth = px(metres, least);
    g.stroke(all(roads.filter((r) => r.w === w).map((r) => r.line)));
  }
  g.fillStyle = '#574f46';
  g.fill(all(buildings));
  return true;
}
