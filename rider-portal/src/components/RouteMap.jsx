import { useEffect, useRef } from 'react';
import { loadLeafletAssets, OSM_ATTRIBUTION, OSM_TILE_URL } from '../../../shared/leaflet.js';

export default function RouteMap({ route = [], stops = [] }) {
  const box = useRef(null);
  const map = useRef(null);
  const layer = useRef(null);
  const key = JSON.stringify([route.length, route[0], route.at(-1), stops.map((s) => [s.coords, s.type, s.done])]);
  useEffect(() => {
    let live = true;
    loadLeafletAssets(() => {
      const L = window.L;
      if (!live || !box.current) return;
      if (!map.current) {
        map.current = L.map(box.current, { scrollWheelZoom: false });
        L.tileLayer(OSM_TILE_URL, { attribution: OSM_ATTRIBUTION, maxZoom: 19 }).addTo(map.current);
      }
      layer.current?.remove();
      layer.current = L.layerGroup().addTo(map.current);
      if (route.length > 1) L.polyline(route, { color: '#0F766E', weight: 5, opacity: 0.85 }).addTo(layer.current);
      stops.forEach((s, i) => {
        const pin = document.createElement('div');
        pin.textContent = s.done ? '✓' : String(i + 1);
        pin.style.cssText = `width:26px;height:26px;border-radius:50%;display:grid;place-items:center;color:#fff;font:700 13px system-ui;border:2px solid #fff;box-shadow:0 1px 5px #0005;background:${s.done ? '#94A3B8' : s.type === 'pickup' ? '#0F172A' : '#16A34A'}`;
        L.marker(s.coords, { icon: L.divIcon({ html: pin, className: '', iconSize: [26, 26], iconAnchor: [13, 13] }) }).addTo(layer.current);
      });
      const points = [...route, ...stops.map((s) => s.coords)];
      if (points.length) map.current.fitBounds(L.latLngBounds(points), { padding: [26, 26], maxZoom: 14 });
      setTimeout(() => map.current?.invalidateSize(), 150);
    });
    return () => { live = false; };
    // key covers every change of the route and stops
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  useEffect(() => () => { map.current?.remove(); map.current = null; }, []);
  return <div ref={box} className="corporate-map route-map" role="img" aria-label="Route map" />;
}
