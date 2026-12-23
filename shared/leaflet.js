// OpenStreetMap needs no key. The map library is loaded only when a map is shown, and checked by its hash.
export const OSM_TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
export const OSM_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';

export function loadLeafletAssets(onReady) {
  if (window.L) return onReady();
  if (!document.getElementById('leaflet-css-cdn')) {
    document.head.appendChild(Object.assign(document.createElement('link'), { id: 'leaflet-css-cdn', rel: 'stylesheet', href: 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css', integrity: 'sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=', crossOrigin: '' }));
  }
  const waiting = document.getElementById('leaflet-js-cdn');
  if (waiting) return waiting.addEventListener('load', onReady);
  const script = Object.assign(document.createElement('script'), { id: 'leaflet-js-cdn', src: 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js', integrity: 'sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=', crossOrigin: '' });
  script.onload = onReady;
  return document.head.appendChild(script);
}
