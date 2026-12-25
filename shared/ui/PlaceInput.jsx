// A box for a place, with suggestions while typing. Typing freely still works; a picked place also brings its exact spot.
import { useEffect, useId, useRef, useState } from 'react';
import { haversineKm } from '../geoRouting.js';
import { joinPlaces, lastPlaces, ownPlaces, rememberPlace, searchPlaces, stopPlaces } from '../places.js';
import './place.css';

const PIN = 'M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21ZM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z';
const ICONS = {
  place: PIN,
  stop: 'M5 21 9 3M19 21 15 3M12 5v2M12 11v2M12 17v2',
  road: 'M5 21 9 3M19 21 15 3M12 5v2M12 11v2M12 17v2',
  bus: 'M6 4h12a2 2 0 0 1 2 2v11H4V6a2 2 0 0 1 2-2ZM4 11h16M7.5 17v2.5M16.5 17v2.5M8 14h.01M16 14h.01',
  train: 'M7 3h10a2 2 0 0 1 2 2v9a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3V5a2 2 0 0 1 2-2ZM5 10h14M9 17l-2.5 4M15 17l2.5 4M9 13.5h.01M15 13.5h.01',
  health: 'M9 3h6v6h6v6h-6v6H9v-6H3V9h6Z',
  shop: 'M4 9v11h16V9M3 9l2-5h14l2 5M3 9a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0M10 20v-5h4v5',
  recent: 'M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z'
};
const Icon = ({ kind }) => <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ICONS[kind] || PIN} /></svg>;

// near: results close to this point come first, and their distance is shown. stops: offer the highway stops too.
export default function PlaceInput({ value, onText, onPick, near, stops = false, stopWord = 'Highway stop', onBlur, onKeyDown, ...input }) {
  const id = useId();
  const box = useRef(null);
  const [open, setOpen] = useState(false);
  const [mine, setMine] = useState({ key: '', list: [] });
  const [got, setGot] = useState({ key: '', list: [] });
  const [at, setAt] = useState(-1);
  const typed = value.trim();
  const nearKey = near ? near.join() : '';
  const key = `${typed.toLowerCase()}|${nearKey}`;

  useEffect(() => {
    if (!open || typed.length < 2) return undefined;
    const stop = new AbortController();
    const slow = setTimeout(() => stop.abort(), 7_000);
    let live = true;
    const point = nearKey ? nearKey.split(',').map(Number) : undefined;
    ownPlaces(typed, point).catch(() => []).then((list) => live && setMine({ key, list }));
    const timer = setTimeout(() => {
      searchPlaces(typed, { near: point, signal: stop.signal }).catch(() => []).then((list) => live && setGot({ key, list }));
    }, 220);
    return () => { live = false; clearTimeout(timer); clearTimeout(slow); stop.abort(); };
  }, [open, typed, nearKey, key]);

  const asking = typed.length > 1 && mine.key !== key;
  // Highway stops first. One stands for the area with the same name. The places in the app come at once, others are added below them.
  const own = stops && typed.length > 1 ? stopPlaces(typed) : [];
  const found = typed.length < 2 ? (open ? lastPlaces().map((p) => ({ ...p, kind: 'recent' })) : []) : joinPlaces(own, mine.list.filter((p) => !own.some((o) => o.title === p.title && p.kind === 'place')), got.key === key ? got.list.filter((p) => !own.some((o) => o.title === p.title && p.kind === 'place')) : []);

  // On a phone the keyboard covers half of the screen, so the box moves up.
  const show = () => { setOpen(true); setAt(-1); if (window.innerWidth < 768) setTimeout(() => box.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 250); };
  const pick = (p) => {
    const place = { ...p, kind: p.kind === 'recent' ? 'place' : p.kind };
    rememberPlace(place);
    setOpen(false);
    onPick(place);
  };
  const keys = (e) => {
    if (open && found.length) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setAt((n) => (n + (e.key === 'ArrowDown' ? 1 : found.length + (n < 0 ? 1 : 0) - 1)) % found.length); return; }
      if (e.key === 'Enter' && at >= 0) { e.preventDefault(); pick(found[at]); return; }
      if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); return; }
    }
    if (e.key === 'Enter') setOpen(false);
    onKeyDown?.(e);
  };
  const list = open && (found.length > 0 || asking);
  return (
    <span className={open ? 'pl pl-open' : 'pl'} ref={box}>
      <input {...input} value={value} autoComplete="off" role="combobox" aria-expanded={list} aria-controls={id} aria-autocomplete="list" aria-activedescendant={at >= 0 ? `${id}-${at}` : undefined}
        onFocus={show} onClick={() => setOpen(true)} onChange={(e) => { setOpen(true); setAt(-1); onText(e.target.value); }} onKeyDown={keys} onBlur={(e) => { setOpen(false); onBlur?.(e); }} />
      {list && <span className="pl-list" onMouseDown={(e) => e.preventDefault()} onClick={(e) => e.preventDefault()}>
        <span id={id} role="listbox" aria-label="Places">
          {found.map((p, i) => <span key={`${p.text}${p.coords}`} id={`${id}-${i}`} role="option" aria-selected={i === at} className={`pl-row ${p.kind === 'stop' ? 'pl-stop' : ''}`} onClick={() => pick(p)}>
            <i><Icon kind={p.kind} /></i><span><b>{p.title}</b>{(p.kind === 'stop' || p.sub) && <small>{p.kind === 'stop' ? stopWord : p.sub}</small>}</span>{near && <em>{haversineKm(near, p.coords) < 10 ? haversineKm(near, p.coords).toFixed(1) : Math.round(haversineKm(near, p.coords))} km</em>}
          </span>)}
          {!found.length && [0, 1, 2].map((n) => <span key={n} className="pl-row pl-wait"><i /><span><b /><small /></span></span>)}
        </span>
        <small className="pl-from">© OpenStreetMap</small>
      </span>}
    </span>
  );
}
