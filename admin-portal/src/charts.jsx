// The interactive graphs on the Insights page.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { loadLeafletAssets, OSM_ATTRIBUTION, OSM_TILE_URL } from '../../shared/leaflet.js';
import { busyTimes, COLOR, flowGraph, niceMax, raceFrames, tradeMap } from './insights.js';

const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function CountUp({ value, format }) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const start = from.current;
    if (start === value) return undefined;
    const length = calm() ? 1 : 650;
    const t0 = performance.now();
    let id = requestAnimationFrame(function step(t) {
      const p = Math.min(1, (t - t0) / length);
      const v = start + (value - start) * (1 - (1 - p) ** 3);
      from.current = v;
      setShown(v);
      if (p < 1) id = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(id);
  }, [value]);
  return format(shown);
}

function useWidth() {
  const ref = useRef(null);
  const [width, setWidth] = useState(800);
  useEffect(() => {
    const watch = new ResizeObserver(([e]) => setWidth(Math.max(260, e.contentRect.width)));
    watch.observe(ref.current);
    return () => watch.disconnect();
  }, []);
  return [ref, width];
}

// A tooltip that follows the pointer.
function useTip() {
  const [tip, setTip] = useState(null);
  const open = Boolean(tip);
  useEffect(() => {
    if (!open) return undefined;
    const close = () => setTip(null);
    window.addEventListener('scroll', close, { passive: true });
    return () => window.removeEventListener('scroll', close);
  }, [open]);
  const at = (e, content) => setTip({ x: Math.min(window.innerWidth - 110, Math.max(110, e.clientX)), y: e.clientY, below: e.clientY < 130, content });
  const node = tip && <div className="tip float" style={{ left: tip.x, top: tip.y + (tip.below ? 22 : -14), transform: `translate(-50%, ${tip.below ? '0' : '-100%'})` }}>{tip.content}</div>;
  return [node, at, () => setTip(null)];
}

// ---------- Sales over time: move to read, drag to zoom ----------
export function Trend({ data, format, short, label, tick, onZoom }) {
  const [ref, width] = useWidth();
  const [at, setAt] = useState(null);
  const [drag, setDrag] = useState(null);
  const H = 250;
  const L = 54;
  const plotW = width - L - 14;
  const top = niceMax(Math.max(...data.map((d) => d.value)));
  const x = (i) => L + (data.length === 1 ? plotW / 2 : (i / (data.length - 1)) * plotW);
  const y = (v) => 12 + (1 - v / top) * (H - 42);
  const base = y(0);
  const points = data.map((d, i) => [x(i), y(d.value)]);
  const line = points.map(([a, b], i) => {
    if (!i) return `M${a},${b}`;
    const mid = (points[i - 1][0] + a) / 2;
    return `C${mid},${points[i - 1][1]} ${mid},${b} ${a},${b}`;
  }).join('');
  const nearest = (e) => {
    const px = e.clientX - ref.current.getBoundingClientRect().left;
    return Math.max(0, Math.min(data.length - 1, Math.round(((px - L) / plotW) * (data.length - 1))));
  };
  const finish = () => {
    if (drag && Math.abs(drag[1] - drag[0]) >= 1) onZoom(data[Math.min(...drag)].start, data[Math.max(...drag)].end);
    setDrag(null);
  };
  const keys = (e) => {
    if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
    e.preventDefault();
    setAt((i) => Math.max(0, Math.min(data.length - 1, (i ?? -1) + (e.key === 'ArrowRight' ? 1 : -1))));
  };
  const every = Math.ceil(data.length / Math.max(2, Math.floor(plotW / 82)));
  const best = data.reduce((m, d, i) => (d.value > data[m].value ? i : m), 0);
  const d = at === null ? null : data[at];
  return (
    <div ref={ref} className="trend" tabIndex={0} role="img" aria-label="Line of sales over time. Use the arrow keys to read each point, or open the table." onKeyDown={keys} onBlur={() => setAt(null)}
      onPointerMove={(e) => { const i = nearest(e); setAt(i); if (drag) setDrag([drag[0], i]); }} onPointerLeave={() => { if (!drag) setAt(null); }}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); const i = nearest(e); setAt(i); setDrag([i, i]); }} onPointerUp={finish} onPointerCancel={() => setDrag(null)}>
      <svg width={width} height={H} aria-hidden="true">
        <defs><linearGradient id="fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={COLOR.farmer} stopOpacity=".32" /><stop offset="1" stopColor={COLOR.farmer} stopOpacity=".02" /></linearGradient></defs>
        {[0, 1, 2, 3, 4].map((n) => <g key={n}><line x1={L} x2={width - 14} y1={y((top / 4) * n)} y2={y((top / 4) * n)} stroke={n ? '#ebefe8' : '#b9c4bb'} /><text x={L - 8} y={y((top / 4) * n) + 4} textAnchor="end">{short((top / 4) * n)}</text></g>)}
        <g key={line} className="draw"><path d={`${line}L${points.at(-1)[0]},${base}L${points[0][0]},${base}Z`} fill="url(#fill)" /><path className="stroke" d={line} pathLength="1" fill="none" stroke={COLOR.farmer} strokeWidth="2.5" strokeLinejoin="round" /></g>
        {data.map((b, i) => i % every === 0 && <text key={b.start} x={x(i)} y={H - 8} textAnchor={i === 0 ? 'start' : x(i) > width - 44 ? 'end' : 'middle'}>{tick(b)}</text>)}
        {data[best].value > 0 && at === null && <g><circle cx={x(best)} cy={y(data[best].value)} r="5" fill={COLOR.farmer} stroke="#fff" strokeWidth="2" /><text className="peak" x={Math.min(width - 60, Math.max(L + 40, x(best)))} y={Math.max(11, y(data[best].value) - 11)} textAnchor="middle">Best: {format(data[best].value)}</text></g>}
        {drag && drag[0] !== drag[1] && <rect x={x(Math.min(...drag))} y={12} width={x(Math.max(...drag)) - x(Math.min(...drag))} height={base - 12} fill={COLOR.farmer} opacity=".16" />}
        {d && <g><line x1={x(at)} x2={x(at)} y1={12} y2={base} stroke="#4a584f" /><circle cx={x(at)} cy={y(d.value)} r="6" fill={COLOR.farmer} stroke="#fff" strokeWidth="2.5" /></g>}
      </svg>
      {d && <div className="tip" style={{ left: Math.min(width - 88, Math.max(88, x(at))) }}><b>{format(d.value)}</b><span>{label(d)}</span><span>{d.orders} order{d.orders === 1 ? '' : 's'}</span></div>}
    </div>
  );
}

// ---------- The race ----------
const ROW = 46;
export function Race({ rows, kind, measure, series, format, label, focus, onPick }) {
  const frames = useMemo(() => raceFrames(rows, kind, measure, series), [rows, kind, measure, series]);
  const last = frames.length - 1;
  const [frame, setFrame] = useState(last);
  const [started, setPlaying] = useState(false);
  const playing = started && frame < last;
  useEffect(() => {
    if (!playing) return undefined;
    const id = setInterval(() => setFrame((f) => Math.min(last, f + 1)), Math.max(260, Math.min(900, 9000 / frames.length)));
    return () => clearInterval(id);
  }, [playing, last, frames.length]);
  const now = frames[Math.min(frame, last)];
  const everyone = useMemo(() => [...new Map(frames.flatMap((f) => f.list).map((p) => [p.id, p.name])).entries()], [frames]);
  const max = now.list[0]?.value || 1;
  const chosen = focus?.kind === kind ? focus.id : null;
  const play = () => { if (playing) return setPlaying(false); if (frame >= last) setFrame(0); return setPlaying(true); };
  return (
    <div>
      <div className="row wrap" style={{ marginBottom: 14 }}>
        <button type="button" className="btn" disabled={frames.length < 2} onClick={play}>{playing ? <Pause size={17} /> : <Play size={17} />}{playing ? 'Pause' : 'Play the race'}</button>
        <input type="range" className="grow scrub" aria-label="Move through time" min={0} max={last} value={Math.min(frame, last)} onChange={(e) => { setPlaying(false); setFrame(Number(e.target.value)); }} />
        <b className="race-date num">{label(now)}</b>
      </div>
      <div className="race" style={{ height: Math.max(1, frames[last].list.length) * ROW }}>
        {everyone.map(([id, name]) => {
          const place = now.list.findIndex((p) => p.id === id);
          const p = now.list[place];
          return (
            <button key={id} type="button" tabIndex={p ? 0 : -1} aria-hidden={!p} aria-pressed={chosen === id} className={`runner ${chosen && chosen !== id ? 'dim' : ''}`} style={{ transform: `translateY(${(p ? place : 9) * ROW}px)`, opacity: p ? undefined : 0, zIndex: 20 - (p ? place : 19), pointerEvents: p ? 'auto' : 'none' }} onClick={() => onPick(kind, id, name)}>
              <span className={`medal m${place + 1}`}>{p ? place + 1 : ''}</span>
              <span className="who cut" title={name}>{name}</span>
              <span className="track"><i style={{ width: `${p ? Math.max(1.5, (p.value / max) * 100) : 0}%`, background: COLOR[kind] }} /></span>
              <b className="num">{p ? format(p.value) : ''}</b>
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ---------- Who sells what to whom ----------
export function Flow({ rows, measure, format, onPick }) {
  const H = 380;
  const { nodes, links } = useMemo(() => flowGraph(rows, measure, { height: H }), [rows, measure]);
  const [on, setOn] = useState(null);
  const [tip, show, hide] = useTip();
  const X = [172, 494, 816];
  const lit = (l) => !on || l.key === on || l.touches.has(on);
  const leave = () => { setOn(null); hide(); };
  return (
    <div className="flow" onPointerLeave={leave}>
      <svg viewBox={`0 -26 1000 ${H + 34}`} role="img" aria-label="Flow from farms, through crops, to kitchens">
        {[['Farms', 172, 'end'], ['Crops', 500, 'middle'], ['Kitchens', 828, 'start']].map(([t, x, a]) => <text key={t} x={x} y={-10} textAnchor={a} className="head">{t}</text>)}
        {links.map((l) => {
          const [a, b] = [X[l.col] + 12, X[l.col + 1]];
          const mid = (a + b) / 2;
          return <path key={l.key} className="ribbon" d={`M${a},${l.y1}C${mid},${l.y1} ${mid},${l.y2} ${b},${l.y2}`} fill="none" stroke={l.col ? COLOR.business : COLOR.farmer} strokeWidth={Math.max(1.5, l.h)} opacity={lit(l) ? (on ? 0.55 : 0.24) : 0.05}
            onPointerMove={(e) => { setOn(l.key); show(e, <><b>{format(l.value)}</b><span>{l.fromName} → {l.toName}</span></>); }} />;
        })}
        {nodes.map((n) => {
          const place = n.col === 0 ? { x: X[0] - 10, a: 'end' } : n.col === 1 ? { x: X[1] + 22, a: 'start' } : { x: X[2] + 22, a: 'start' };
          const others = n.id === '__others';
          return (
            <g key={n.key} className="node" tabIndex={others ? undefined : 0} role={others ? undefined : 'button'} aria-label={`${n.name}: ${format(n.value)}`} onPointerMove={(e) => { setOn(n.key); show(e, <><b>{format(n.value)}</b><span>{n.name}</span>{!others && <span>Click to see only this</span>}</>); }}
              onFocus={() => setOn(n.key)} onBlur={leave} onClick={() => { if (!others) { leave(); onPick(n.kind, n.id, n.name); } }} onKeyDown={(e) => e.key === 'Enter' && !others && onPick(n.kind, n.id, n.name)}>
              <rect x={n.col === 0 ? 0 : X[n.col] - 6} y={n.y - 4} width={n.col === 0 ? X[0] + 16 : n.col === 1 ? 130 : 184} height={Math.max(20, n.h + 8)} fill="transparent" />
              <rect x={X[n.col]} y={n.y} width="12" height={Math.max(2, n.h)} rx="3" fill={COLOR[n.kind]} />
              <text x={place.x} y={n.y + n.h / 2 + 5} textAnchor={place.a} className={on === n.key ? 'strong' : ''}>{n.name.length > 21 ? `${n.name.slice(0, 20)}…` : n.name}</text>
            </g>
          );
        })}
      </svg>
      {tip}
    </div>
  );
}

// ---------- The trade map ----------
export function TradeMap({ rows, measure, format, onPick }) {
  const box = useRef(null);
  const map = useRef(null);
  const layer = useRef(null);
  const pick = useRef(onPick);
  useEffect(() => { pick.current = onPick; });
  const data = useMemo(() => tradeMap(rows, measure), [rows, measure]);
  useEffect(() => {
    let live = true;
    loadLeafletAssets(() => {
      const L = window.L;
      if (!live || !box.current) return;
      if (!map.current) {
        map.current = L.map(box.current, { scrollWheelZoom: false });
        L.tileLayer(OSM_TILE_URL, { attribution: OSM_ATTRIBUTION, maxZoom: 18, className: 'soft-tiles' }).addTo(map.current);
      }
      layer.current?.remove();
      layer.current = L.layerGroup().addTo(map.current);
      // Names come from users, so they are added as plain text, never as HTML.
      const words = (value, name) => { const d = document.createElement('div'); const b = document.createElement('b'); b.textContent = format(value); d.append(b, document.createElement('br'), name); return d; };
      const most = Math.max(1, ...data.lines.map((l) => l.value));
      data.lines.forEach((l) => {
        const [a, b] = [l.from, l.to];
        // A gentle curve, so two-way and crossing trade stays readable.
        const bend = [(a[0] + b[0]) / 2 + (b[1] - a[1]) * 0.16, (a[1] + b[1]) / 2 - (b[0] - a[0]) * 0.16];
        const curve = Array.from({ length: 25 }, (_, i) => { const t = i / 24; return [0, 1].map((k) => (1 - t) ** 2 * a[k] + 2 * (1 - t) * t * bend[k] + t * t * b[k]); });
        L.polyline(curve, { color: '#4a584f', weight: 1.5 + (l.value / most) * 6, opacity: 0.55, className: 'trade-line' }).bindTooltip(words(l.value, `${l.fromName} → ${l.toName}`), { sticky: true }).addTo(layer.current);
      });
      const big = Math.max(1, ...data.places.map((p) => p.value));
      data.places.forEach((p) => L.circleMarker(p.at, { radius: 5 + Math.sqrt(p.value / big) * 11, color: '#fff', weight: 2, fillColor: COLOR[p.kind], fillOpacity: 0.88 }).bindTooltip(words(p.value, p.name)).on('click', () => pick.current(p.kind, p.id, p.name)).addTo(layer.current));
      if (data.places.length) map.current.fitBounds(L.latLngBounds(data.places.map((p) => p.at)), { padding: [34, 34], maxZoom: 12 });
      setTimeout(() => map.current?.invalidateSize(), 120);
    });
    return () => { live = false; };
  }, [data, format]);
  useEffect(() => () => { map.current?.remove(); map.current = null; }, []);
  return <div ref={box} className="trade-map" role="application" aria-label="Map of farms and kitchens" />;
}

// ---------- When kitchens order ----------
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const HOURS = ['12am', '3am', '6am', '9am', '12pm', '3pm', '6pm', '9pm'];
export function BusyTimes({ rows }) {
  const grid = useMemo(() => busyTimes(rows), [rows]);
  const max = Math.max(1, ...grid.flat());
  const [tip, show, hide] = useTip();
  return (
    <div className="busy" onPointerLeave={hide}>
      <span />{HOURS.map((h) => <span key={h} className="small muted">{h}</span>)}
      {grid.map((row, d) => [<span key={DAYS[d]} className="small muted">{DAYS[d]}</span>, ...row.map((n, h) => (
        <span key={`${d}-${h}`} role="img" tabIndex={0} aria-label={`${DAYS[d]} from ${HOURS[h]}: ${n} orders`} className="cell" style={{ background: n ? `color-mix(in oklab, ${COLOR.farmer} ${18 + (n / max) * 82}%, #e8f3ed)` : '#f2f5f1', color: n / max > 0.45 ? '#fff' : '#14211b' }} onPointerMove={(e) => show(e, <><b>{n} order{n === 1 ? '' : 's'}</b><span>{DAYS[d]}, {HOURS[h]} to {HOURS[(h + 1) % 8]}</span></>)}>{n || ''}</span>))])}
      {tip}
    </div>
  );
}
