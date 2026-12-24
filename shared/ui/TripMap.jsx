// The one map of all KhetFlow apps. It draws the real road, the start and end, numbered stops, price tags and trucks.
// It never shows a straight line as if it were a road: without a road it says so.
import { useCallback, useEffect, useRef, useState } from 'react';
import { loadLeafletAssets, OSM_ATTRIBUTION, OSM_TILE_URL } from '../leaflet.js';
import { truckSvg } from '../truckIcon.js';
import './map.css';

const HOME = [26.1445, 91.7362];
const Icon = ({ d }) => <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;
const AIM = 'M12 2v3M12 19v3M2 12h3M19 12h3M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10Z';
const WHOLE = 'M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3';

function el(className, textContent = '') {
  return Object.assign(document.createElement('div'), { className, textContent });
}
const dot = (L, className, text, size) => L.divIcon({ html: el(className, text), className: '', iconSize: [size, size], iconAnchor: [size / 2, size / 2] });

// Small arrows on the road show which way to drive.
function arrows(L, road) {
  return [0.18, 0.38, 0.58, 0.78].map((part) => {
    const i = Math.min(road.length - 2, Math.floor(part * road.length));
    const [a, b] = [road[i], road[Math.min(road.length - 1, i + 2)]];
    const angle = (Math.atan2((b[1] - a[1]) * Math.cos((a[0] * Math.PI) / 180), b[0] - a[0]) * 180) / Math.PI;
    const mark = el('tm-arrow');
    mark.style.transform = `rotate(${Math.round(angle)}deg)`;
    return L.marker(a, { interactive: false, icon: L.divIcon({ html: mark, className: '', iconSize: [12, 12], iconAnchor: [6, 6] }) });
  });
}

// road: [[lat, lng], …] along real roads. plain: the driver's own road, shown faintly under it.
// tags: [{ id, coords, label, on, title }], stops: [{ coords, type, done }], trucks: [{ id, coords, old, title }].
export default function TripMap({ road = [], plain = [], start = null, end = null, stops = [], tags = [], onTag, trucks = [], me = null, onLocate, note = '', height, inset = null }) {
  const box = useRef(null);
  const map = useRef(null);
  const layer = useRef(null);
  const tap = useRef(onTag);
  // Room that a header or a panel covers, so the route is never drawn under it.
  const room = useRef(inset);
  const points = useRef([]);
  const moving = useRef(new Map());
  const [ready, setReady] = useState(false);
  useEffect(() => { tap.current = onTag; room.current = inset; });

  const fit = useCallback(() => {
    if (!map.current) return;
    map.current.invalidateSize();
    if (points.current.length > 1) map.current.fitBounds(window.L.latLngBounds(points.current), { paddingTopLeft: [34, 34 + (room.current?.top || 0)], paddingBottomRight: [34, 34 + (room.current?.bottom || 0)], maxZoom: 14 });
    else map.current.setView(points.current[0] || HOME, 12);
  }, []);

  useEffect(() => {
    let live = true;
    loadLeafletAssets(() => {
      if (!live || !box.current || map.current) return;
      const L = window.L;
      map.current = L.map(box.current, { scrollWheelZoom: false, zoomControl: false });
      L.tileLayer(OSM_TILE_URL, { attribution: OSM_ATTRIBUTION, maxZoom: 19, className: 'tm-tiles' }).addTo(map.current);
      if (!L.Browser.mobile) L.control.zoom({ position: 'bottomright' }).addTo(map.current);
      map.current.setView(HOME, 12);
      setReady(true);
    });
    const fleetNow = moving.current;
    return () => { live = false; fleetNow.clear(); map.current?.remove(); map.current = null; };
  }, []);

  // The panel over the map can change its size.
  useEffect(() => {
    if (!ready || !box.current || !window.ResizeObserver) return undefined;
    let timer;
    const watch = new ResizeObserver(() => { clearTimeout(timer); timer = setTimeout(fit, 120); });
    watch.observe(box.current);
    return () => { clearTimeout(timer); watch.disconnect(); };
  }, [ready, fit]);

  // The map only moves by itself when the place it shows really changed, not when a tag is tapped.
  const shape = JSON.stringify([road.length, road[0], road[Math.floor(road.length / 2)], plain.length, plain[0], start, end, stops.map((s) => s.coords), road.length || plain.length ? 0 : tags.map((t) => t.coords)]);
  const look = JSON.stringify([shape, stops.map((s) => [s.type, s.done]), tags, me]);
  useEffect(() => {
    if (!ready || !map.current) return;
    const L = window.L;
    layer.current?.remove();
    layer.current = L.layerGroup().addTo(map.current);
    const add = (item) => item.addTo(layer.current);
    if (plain.length > 1) add(L.polyline(plain, { color: '#98a19a', weight: 4, opacity: road.length > 1 ? 0.45 : 0.9, interactive: false }));
    if (road.length > 1) {
      add(L.polyline(road, { color: '#FFFFFF', weight: 10, opacity: 0.95, interactive: false }));
      add(L.polyline(road, { color: '#0f172a', weight: 5.5, opacity: 1, interactive: false }));
      if (road.length > 12) arrows(L, road).forEach(add);
    }
    if (start) add(L.marker(start, { interactive: false, icon: dot(L, 'tm-start', '', 20) }));
    if (end) add(L.marker(end, { interactive: false, icon: L.divIcon({ html: el('tm-end'), className: '', iconSize: [26, 34], iconAnchor: [13, 32] }) }));
    stops.forEach((s, i) => add(L.marker(s.coords, { interactive: false, zIndexOffset: 300, icon: dot(L, `tm-stop ${s.done ? 'done' : s.type}`, s.done ? '✓' : String(i + 1), 28) })));
    tags.forEach((t) => {
      const tag = el(`tm-tag ${t.on ? 'on' : ''}`, t.label);
      const marker = add(L.marker(t.coords, { title: t.title || t.label, zIndexOffset: t.on ? 260 : 200, icon: L.divIcon({ html: tag, className: 'tm-tag-box', iconSize: [64, 34], iconAnchor: [32, 40] }) }));
      marker.on('click', () => tap.current?.(t.id));
    });
    if (me) add(L.marker(me, { interactive: false, zIndexOffset: 400, icon: dot(L, 'tm-me', '', 18) }));
    points.current = [...road, ...plain, ...stops.map((s) => s.coords), ...[start, end].filter(Boolean)];
    if (!points.current.length) points.current = [...tags.map((t) => t.coords), ...(me ? [me] : [])];
    // look covers everything that is drawn
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, look]);

  // Trucks glide to their new place instead of jumping, and the map does not follow them around.
  const fleet = JSON.stringify(trucks.map((t) => [t.id, t.coords, Boolean(t.old), t.title]));
  useEffect(() => {
    if (!ready || !map.current) return;
    const L = window.L;
    const seen = new Set();
    trucks.forEach((t) => {
      seen.add(t.id);
      const icon = () => { const mark = el(`tm-truck ${t.old ? 'old' : ''}`); mark.innerHTML = truckSvg('currentColor', 20); return L.divIcon({ html: mark, className: 'tm-moves', iconSize: [40, 40], iconAnchor: [20, 20] }); };
      const known = moving.current.get(t.id);
      if (known) { known.setLatLng(t.coords); if (known.isOld !== Boolean(t.old)) { known.setIcon(icon()); known.isOld = Boolean(t.old); } } else {
        const marker = L.marker(t.coords, { title: t.title || 'Truck', zIndexOffset: 500, icon: icon() }).addTo(map.current);
        marker.isOld = Boolean(t.old);
        moving.current.set(t.id, marker);
      }
    });
    [...moving.current].filter(([id]) => !seen.has(id)).forEach(([id, marker]) => { marker.remove(); moving.current.delete(id); });
    // fleet covers every change of the trucks
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, fleet]);

  useEffect(() => {
    if (!ready) return undefined;
    fit();
    const later = setTimeout(fit, 250);
    return () => clearTimeout(later);
  }, [ready, shape, fit]);

  return (
    <div className="tm" style={height ? { height } : undefined}>
      <div ref={box} className="tm-map" role="img" aria-label="Route map" />
      {note && <p className="tm-note" role="status">{note}</p>}
      <div className="tm-tools">
        {onLocate && <button type="button" aria-label="My location" title="My location" onClick={onLocate}><Icon d={AIM} /></button>}
        <button type="button" aria-label="Show the whole route" title="Show the whole route" onClick={fit}><Icon d={WHOLE} /></button>
      </div>
    </div>
  );
}
