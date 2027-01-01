/* global L */
import { avatar, burstSvg, faceHtml, h, playerMap } from '/shared/ui.js';
import { media, ptsOf, readScreen, shell } from './common.js';

const LABEL_TILES = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}';

export default {
  read(stage, state, ctx) {
    const m = media(state.question.data);
    return readScreen(stage, state, ctx, { idle: !m, hint: m ? null : 'Get ready to drop your pin.', extra: m && h('div.media-wrap', m) });
  },

  answer(stage, state, ctx) {
    const d = state.question.data;
    const m = media(d);
    const { body, update } = shell(stage, state, ctx, { answeredLabel: 'pins dropped', idle: !m });
    body.append(...[m && h('div.media-wrap', m), h('p.intro-desc', 'Drop your pin on your phone.')].filter(Boolean));
    return update;
  },

  reveal(stage, state, ctx) {
    const r = state.question.reveal;
    const pm = playerMap(state);
    const { body } = shell(stage, state, ctx);
    const mapEl = h('div.reveal-map');
    const pins = r.pins.filter((p) => pm[p.pid]);
    const list = h('div.reveal-list',
      h('p.kicker', r.answer.label),
      pins.slice(0, 10).map((p, i) => h('div.reveal-row.good', { style: { animationDelay: `${0.8 + i * 0.15}s` } },
        h('b', `${i + 1}.`), avatar(pm[p.pid]), h('span.name', pm[p.pid].name), h('span.muted', `${p.km.toLocaleString('en')} km`), ptsOf(state, p))),
      r.note ? h('p.explain', r.note) : null,
    );
    body.append(h('div.map-reveal', mapEl, list));

    const map = L.map(mapEl, { zoomControl: false, attributionControl: true, worldCopyJump: true });
    L.tileLayer(LABEL_TILES, { attribution: 'Tiles © Esri', maxZoom: 16 }).addTo(map);
    const target = [r.answer.lat, r.answer.lng];
    const bounds = L.latLngBounds([target]);
    const answerIcon = L.divIcon({ className: 'answer-icon', html: burstSvg(4), iconSize: [56, 56], iconAnchor: [28, 28] });
    // Shift each pin by whole worlds so lines never cross the date line the long way round.
    const near = (p) => [p.lat, p.lng + 360 * Math.round((r.answer.lng - p.lng) / 360)];
    pins.forEach((p, i) => {
      const pl = pm[p.pid];
      const pos = near(p);
      bounds.extend(pos);
      setTimeout(() => {
        if (!mapEl.isConnected) return;
        L.polyline([pos, target], { color: pl.color, weight: 3, dashArray: '6 8', opacity: 0.9 }).addTo(map);
        L.marker(pos, { icon: L.divIcon({ className: 'pin-icon', html: `<span style="--c:${pl.color}">${faceHtml(pl)}</span>`, iconSize: [40, 40], iconAnchor: [20, 40] }) }).addTo(map);
      }, 600 + i * 120);
    });
    L.marker(target, { icon: answerIcon, zIndexOffset: 1000 }).addTo(map);
    setTimeout(() => {
      map.invalidateSize();
      map.fitBounds(bounds.pad(0.25), { maxZoom: r.maxZoom });
    }, 50);
    return { cleanup: () => map.remove() };
  },
};
