/* global L */
import { faceHtml, h } from '/shared/ui.js';
import { qHeader } from './common.js';

// Satellite imagery has no labels, so the map does not give the answer away.
export const NOLABEL_TILES = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
export const ATTRIBUTION = 'Tiles © Esri';

export default {
  answer(el, state, api) {
    const d = state.question.data;
    const mapEl = h('div.map');
    const btn = h('button.btn.primary.big', { disabled: true }, 'Tap the map to drop your pin');
    el.append(qHeader(state), mapEl, btn);

    // view: 'world' fits the whole globe on the screen, { bounds: [[s, w], [n, e]] } fits an area,
    // otherwise { lat, lng, zoom }.
    const bounds = d.view === 'world' ? [[-65, -180], [78, 180]] : d.view.bounds;
    const map = L.map(mapEl, { worldCopyJump: true, zoomControl: false, attributionControl: true, minZoom: bounds ? 0 : 1, zoomSnap: bounds ? 0.25 : 1 });
    const fit = () => (bounds ? map.fitBounds(bounds) : map.setView([d.view.lat, d.view.lng], d.view.zoom));
    fit();
    L.tileLayer(NOLABEL_TILES, { attribution: ATTRIBUTION, maxZoom: 17 }).addTo(map);
    const icon = L.divIcon({ className: 'pin-icon', html: `<span style="--c:${state.me.color}">${faceHtml(state.me)}</span>`, iconSize: [40, 40], iconAnchor: [20, 40] });
    let marker = null;
    const place = (latlng) => {
      if (marker) marker.setLatLng(latlng);
      else marker = L.marker(latlng, { icon, draggable: true }).addTo(map).on('dragend', () => save());
      btn.disabled = false;
      btn.textContent = 'Lock in pin';
      save();
    };
    const save = () => {
      const p = marker.getLatLng().wrap();
      api.draft.set('pin', { lat: p.lat, lng: p.lng });
    };
    map.on('click', (e) => place(e.latlng));
    const draft = api.draft.get('pin');
    if (draft) place(draft);
    btn.addEventListener('click', async () => {
      if (!marker) return;
      btn.disabled = true;
      const p = marker.getLatLng().wrap();
      const res = await api.submit({ lat: p.lat, lng: p.lng });
      if (!res.ok) btn.disabled = false;
    });
    api.lastCall(mapEl, () => {
      const p = marker?.getLatLng().wrap();
      return p && { lat: p.lat, lng: p.lng };
    });
    // Leaflet measures its container; make sure layout has happened first.
    setTimeout(() => {
      map.invalidateSize();
      fit();
    }, 50);
    return { cleanup: () => map.remove() };
  },
  summary: () => 'Pin dropped',
};
