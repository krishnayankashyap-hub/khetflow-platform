// The first screen of the driver app. The driver says where they are going anyway, sees that road on the map,
// and picks the lots that wait along it. If nothing is on the way, other jobs are one tap away.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, ArrowRight, Bus, Check, ChevronDown, List, LocateFixed, Navigation, Pencil, Plus, Truck, UserX, X } from 'lucide-react';
import { callApi, rupees, toMs, whenText } from '../../../shared/api.js';
import { haversineKm } from '../../../shared/geoRouting.js';
import { passedKm, peakLoadKg, runStops, spaceLeftKg, unpackRoute } from '../../../shared/milkRun.js';
import { orderCode } from '../../../shared/orderRules.js';
import { auth } from '../firebase/config';
import { placeName, whereAmI } from '../lib/place';
import { busReady, maxKg, riderPay } from '../lib/riderPay';
import { tx } from '../lib/text';
import PlaceInput from '../../../shared/ui/PlaceInput.jsx';
import TripMap from '../../../shared/ui/TripMap.jsx';
import Stage, { Swipe } from './Stage.jsx';
import './rider.css';

const localTime = (ms) => { const d = new Date(ms); return new Date(ms - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16); };
const HOUR = 3_600_000;
const INSET = { top: 62, bottom: 18 };
const sumPay = (loads) => loads.reduce((s, l) => s + (l.pay || 0), 0);

// The driver's own dot on the map, only when the phone already allows it.
function useMe(notify) {
  const [me, setMe] = useState(null);
  useEffect(() => { let on = true; whereAmI({ ask: false }).then((p) => on && p && setMe(p)).catch(() => {}); return () => { on = false; }; }, []);
  const locate = useCallback(() => whereAmI().then(setMe).catch((err) => notify(err.message, 'error')), [notify]);
  return [me, locate];
}

function Lot({ load, lang, on, onToggle, action }) {
  const extra = load.relay ? `${tx(lang, 'handAtChip', { stop: load.relay.stop, name: load.relay.name })}, ${tx(lang, 'waitFor', { n: Math.max(5, load.relay.waitMin) })}` : load.highway ? tx(lang, 'onRoadSell') : load.detourKm > 0 ? `+${load.detourKm} ${tx(lang, 'extra')}` : tx(lang, 'onRoad');
  return (
    <article className={`lot-card ${on ? 'on' : ''}`} onClick={onToggle}>
      <header><b>{load.crop}, {load.amount || `${load.kg} kg`}</b><strong className="num">{rupees(load.pay)}</strong></header>
      <p>{load.highway ? `${load.farmName}, ${load.farmAddress.replace(/ highway stop$/, '')}` : load.farmName} <ArrowRight size={12} /> {load.highway ? load.deliveryAddress.replace(/ highway stop$/, '') : load.businessName}</p>
      <footer><span className={`tagline ${load.relay ? 'hand' : load.highway ? 'road' : load.detourKm > 12 ? 'far' : ''}`}>{load.relay && <ArrowLeftRight size={12} />}{extra}</span>{action || <button type="button" className="take" aria-pressed={on} aria-label={`${load.crop}, ${load.farmName}`} onClick={(e) => { e.stopPropagation(); onToggle(); }}>{on ? <><Check size={15} strokeWidth={3} /> {tx(lang, 'taken')}</> : <><Plus size={15} strokeWidth={2.6} /> {tx(lang, 'add')}</>}</button>}</footer>
    </article>
  );
}

const Head = ({ from, to, children, side }) => <div className="trip-head"><div><h2>{from.split(',')[0]} <ArrowRight size={16} /> {to.split(',')[0]}</h2><p className="muted num">{children}</p></div>{side}</div>;
const Space = ({ used, all, lang }) => <div className="space"><span className="bar"><i style={{ width: `${Math.min(100, (used / all) * 100)}%` }} /></span><small className="num">{used} / {all} kg {tx(lang, 'used')}</small></div>;

function Planner({ rider, runs, openJobs, lang, notify, onAllJobs, onCreated, onBus }) {
  const max = Math.min(maxKg(rider), 6000);
  const bus = rider?.vehicleType === 'bus';
  const ready = busReady(rider);
  const last = runs[0];
  const [me, locateMe] = useMe(notify);
  const [trip, setTrip] = useState(() => ({ from: '', to: '', fromCoords: null, toCoords: null, freeKg: Math.min(last?.freeKg || 200, max), leave: 'now', departAt: localTime(Date.now() + HOUR), maxDetourKm: last?.maxDetourKm || 12, acceptsPooled: last ? last.acceptsPooled !== false : true, mainRoadOnly: bus || Boolean(last?.mainRoadOnly) }));
  const [plan, setPlan] = useState(null);
  const [picked, setPicked] = useState({});
  const [road, setRoad] = useState(null);
  const [busy, setBusy] = useState('');
  const [looked, setLooked] = useState(0);
  const set = (k, v) => setTrip((t) => ({ ...t, [k]: v, ...(['from', 'to'].includes(k) ? { [`${k}Coords`]: null } : {}) }));
  const pick = (k) => (p) => setTrip((t) => ({ ...t, [k]: p.text, [`${k}Coords`]: p.coords }));

  // Trips this driver makes often, newest first.
  const usual = useMemo(() => [...new Map(runs.map((r) => [`${r.fromName}|${r.toName}`.toLowerCase(), r])).values()].slice(0, 3), [runs]);

  const leaveAt = (t) => (t.leave === 'now' ? Date.now() : t.leave === 'hour' ? Date.now() + HOUR : new Date(t.departAt).getTime());
  const run = async (name, fn) => { setBusy(name); try { await fn(); } catch (err) { notify(err.message, 'error'); } setBusy(''); };
  const check = (t = trip) => run('check', async () => {
    const found = await callApi(auth, 'runs', { action: 'preview', from: t.from, to: t.to, fromCoords: t.fromCoords, toCoords: t.toCoords, freeKg: Number(t.freeKg), maxDetourKm: t.maxDetourKm, mainRoadOnly: t.mainRoadOnly, departAt: leaveAt(t) });
    setPicked(Object.fromEntries(found.loads.map((l) => [l.orderId, true])));
    setRoad(null);
    setPlan(found);
    setLooked(0);
  });
  const here = () => run('gps', async () => {
    const at = await whereAmI();
    const name = await placeName(at).catch(() => '');
    setTrip((t) => ({ ...t, from: name || 'My location', fromCoords: at }));
  });
  const choose = (from, to, fromCoords = null, toCoords = null) => { const t = { ...trip, from, to, fromCoords, toCoords }; setTrip(t); check(t); };

  const offered = useMemo(() => (plan ? [...plan.loads, ...(plan.handovers || []), ...plan.near] : []), [plan]);
  const taken = useMemo(() => offered.filter((l) => picked[l.orderId]), [offered, picked]);
  const takenKey = taken.map((l) => l.orderId).join();
  // With lots chosen, the road goes through their farms and kitchens.
  useEffect(() => {
    if (!plan || !taken.length) { setRoad(null); return undefined; }
    let live = true;
    setRoad((r) => ({ ...r, waiting: true }));
    let timer;
    let left = 4;
    const points = [plan.trip.fromCoords, ...runStops(taken).map((s) => s.coords), plan.trip.toCoords];
    const ask = async () => {
      const r = await callApi(auth, 'runs', { action: 'road', points }).catch(() => ({ sure: false }));
      if (!live) return;
      if (r.sure || left-- <= 0) setRoad(r); else timer = setTimeout(ask, 3_000);
    };
    timer = setTimeout(ask, 350);
    return () => { live = false; clearTimeout(timer); };
    // takenKey stands for the chosen lots
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan, takenKey]);

  const begin = () => run('begin', async () => {
    const departAt = leaveAt(trip);
    const { runId } = await callApi(auth, 'runs', { action: 'create', from: trip.from, to: trip.to, fromCoords: trip.fromCoords, toCoords: trip.toCoords, freeKg: Number(trip.freeKg), maxDetourKm: Math.max(trip.maxDetourKm, ...taken.map((l) => Math.ceil(l.detourKm))), acceptsPooled: trip.acceptsPooled, mainRoadOnly: trip.mainRoadOnly, departAt });
    let missed = 0;
    for (const l of taken) await callApi(auth, 'runs', { action: 'add', runId, orderId: l.orderId }).catch(() => { missed += 1; });
    if (trip.leave === 'now') await callApi(auth, 'runs', { action: 'start', runId }).catch(() => {});
    if (missed) notify(`${missed} lot(s) were just taken by someone else.`, 'error');
    onCreated();
  });

  if (!plan) return (
    <Stage key="ask" map={<TripMap height="100%" inset={INSET} start={trip.fromCoords} end={trip.toCoords} me={me} onLocate={locateMe} tags={openJobs.filter((o) => o.farmCoords).slice(0, 30).map((o) => ({ id: o.id, coords: o.farmCoords, label: rupees(riderPay(o)), title: `${o.farmName} → ${o.businessName}` }))} onTag={onAllJobs} />}
      foot={<><button type="button" className="btn-secondary" onClick={onAllJobs} title={tx(lang, 'freeNow')} aria-label={tx(lang, 'freeNow')}><List size={18} /> {tx(lang, 'jobs')}{openJobs.length > 0 && ` (${openJobs.length})`}</button>{!ready ? <button type="button" className={rider.busCheck === 'waiting' ? 'btn-secondary' : 'btn-primary'} onClick={onBus}><Bus size={18} /> {tx(lang, rider.busCheck === 'waiting' ? 'busAgain' : 'busFirst')}</button> : <button form="ask-trip" className="btn-primary" disabled={Boolean(busy)}>{busy === 'check' ? tx(lang, 'roadWait') : <>{tx(lang, 'showRoad')} <ArrowRight size={18} /></>}</button>}</>}>
      <h2>{tx(lang, 'tripTitle')}</h2>
      {!ready && <div className="say warn">{rider.busCheck === 'waiting' ? tx(lang, 'busWait') : rider.busCheck === 'refused' ? tx(lang, 'busNo', { why: rider.busNote || '' }) : tx(lang, 'busHelp')}</div>}
      <form id="ask-trip" className="kf ask" onSubmit={(e) => { e.preventDefault(); check(); }}>
        <div className="ways">
          <i className="way-line" aria-hidden="true" />
          <label><span className="way-dot start" aria-hidden="true" /><PlaceInput className="form-input" stops stopWord={tx(lang, 'hwStop')} near={me} required minLength={3} maxLength={120} aria-label={tx(lang, 'from')} placeholder={tx(lang, 'from')} value={trip.from} onText={(v) => set('from', v)} onPick={pick('from')} /></label>
          <label><span className="way-dot end" aria-hidden="true" /><PlaceInput className="form-input" stops stopWord={tx(lang, 'hwStop')} near={me} required minLength={3} maxLength={120} aria-label={tx(lang, 'to')} placeholder={tx(lang, 'to')} value={trip.to} onText={(v) => set('to', v)} onPick={pick('to')} /></label>
          <button type="button" className="gps" disabled={busy === 'gps'} onClick={here} aria-label={tx(lang, 'gps')} title={tx(lang, 'gps')}><LocateFixed size={19} /></button>
        </div>
        {usual.length > 0 && <div className="chips scroll" role="group" aria-label={tx(lang, 'usual')}>{usual.map((r) => <button key={r.id} type="button" disabled={Boolean(busy)} onClick={() => choose(r.fromName, r.toName, r.fromCoords, r.toCoords)}>{r.fromName.split(',')[0]} <ArrowRight size={13} /> {r.toName.split(',')[0]}</button>)}</div>}
        <label className="kg-row"><span>{tx(lang, 'space')}<small className="num">{tx(lang, 'sacksFree', { n: Math.floor(Number(trip.freeKg) / 50) })}</small></span><input type="range" aria-label={tx(lang, 'space')} min={5} max={max} step={5} value={trip.freeKg} onChange={(e) => set('freeKg', e.target.value)} style={{ '--part': `${(trip.freeKg / max) * 100}%` }} /><input className="kg num" type="number" inputMode="numeric" required min={5} max={max} aria-label={tx(lang, 'space')} value={trip.freeKg} onChange={(e) => set('freeKg', e.target.value)} /></label>
        <div className="switch3" role="group" aria-label={tx(lang, 'leave')}>{[['now', 'now'], ['hour', 'inHour'], ['time', 'pickTime']].map(([id, key]) => <button key={id} type="button" aria-pressed={trip.leave === id} onClick={() => set('leave', id)}>{tx(lang, key)}</button>)}</div>
        {trip.leave === 'time' && <input className="form-input" type="datetime-local" aria-label={tx(lang, 'leave')} required value={trip.departAt} onChange={(e) => set('departAt', e.target.value)} />}
        <label className="kf-check"><input type="checkbox" checked={trip.mainRoadOnly} disabled={bus} onChange={(e) => set('mainRoadOnly', e.target.checked)} /><span>{tx(lang, 'mainRoad')}<small>{tx(lang, 'mainRoadHelp')}</small></span></label>
        <details><summary>{tx(lang, 'options')} <ChevronDown size={16} className="turn" /></summary>
          <p className="lead">{tx(lang, 'detour')}</p><div className="chips">{[3, 6, 12, 25].map((n) => <button key={n} type="button" aria-pressed={trip.maxDetourKm === n} onClick={() => set('maxDetourKm', n)}>{n} km</button>)}</div>
          <label className="kf-check"><input type="checkbox" checked={trip.acceptsPooled} onChange={(e) => set('acceptsPooled', e.target.checked)} />{tx(lang, 'autoAdd')}</label>
        </details>
      </form>
    </Stage>
  );

  const sure = plan.trip.routeSource === 'osrm';
  const own = sure ? unpackRoute(plan.trip.routeText) : [];
  const through = road?.sure ? unpackRoute(road.routeText) : [];
  const stops = runStops(taken);
  const onWay = [...offered, ...plan.tooHeavy];
  const others = openJobs.filter((o) => !onWay.some((l) => l.orderId === o.id)).length;
  const toggle = (id) => {
    const lot = offered.find((l) => l.orderId === id);
    if (!lot) return notify(tx(lang, 'noSpace'), 'error');
    if (!picked[id] && peakLoadKg([...taken, lot]) > Number(trip.freeKg)) return notify(tx(lang, 'noSpace'), 'error');
    return setPicked((p) => ({ ...p, [id]: !p[id] }));
  };
  const km = through.length ? road.distanceKm : plan.trip.distanceKm;
  const minutes = through.length ? road.durationMin : plan.trip.durationMin;
  const note = !sure ? tx(lang, 'roadBad') : road?.waiting ? tx(lang, 'roadWait') : '';
  const seen = offered;
  const other = plan.otherRoutes || [];
  return (
    <Stage key="plan" map={<TripMap height="100%" inset={INSET} road={through.length ? through : own} plain={through.length ? own : []} start={plan.trip.fromCoords} end={plan.trip.toCoords} me={me} note={note}
      tags={onWay.map((l) => ({ id: l.orderId, coords: l.farmCoords, label: rupees(l.pay), on: taken.includes(l), title: `${l.farmName} → ${l.businessName}` }))} onTag={(id) => { const i = seen.findIndex((l) => l.orderId === id); if (i >= 0) setLooked(i); toggle(id); }}
      stops={stops.filter((s) => s.type === 'drop').map((s) => ({ ...s }))} />}
      foot={<>{others > 0 && <button type="button" className="btn-secondary" onClick={onAllJobs} title={tx(lang, 'otherJobs')} aria-label={`${tx(lang, 'otherJobs')} (${others})`}><List size={18} /> {others}</button>}<button type="button" className="btn-primary" disabled={Boolean(busy)} onClick={begin}>{busy === 'begin' ? '…' : <><Truck size={19} /> {tx(lang, trip.leave === 'now' ? 'startTrip' : 'publish')}{taken.length > 0 && <b className="num">{rupees(sumPay(taken))}</b>}</>}</button></>}>
      <Head from={trip.from} to={trip.to} side={<button type="button" className="round" onClick={() => setPlan(null)} aria-label={tx(lang, 'change')} title={tx(lang, 'change')}><Pencil size={17} /></button>}>{km} km, {minutes} min{taken.length > 0 && km > plan.trip.distanceKm && `, +${Math.round((km - plan.trip.distanceKm) * 10) / 10} ${tx(lang, 'extra')}`}</Head>
      {!sure && <button type="button" className="btn-secondary wide" disabled={Boolean(busy)} onClick={() => check()}>{busy === 'check' ? '…' : tx(lang, 'retry')}</button>}
      {seen.length > 0 ? <>
        <p className="swipe-title"><b>{plan.loads.length > 0 ? tx(lang, 'found') : tx(lang, 'nearRoad')}</b><span className="num">{seen.length}</span></p>
        <Swipe index={looked}>{seen.map((l) => <Lot key={l.orderId} load={l} lang={lang} on={Boolean(picked[l.orderId])} onToggle={() => toggle(l.orderId)} />)}</Swipe>
        <Space used={peakLoadKg(taken)} all={Number(trip.freeKg)} lang={lang} />
      </> : <>
        <div className="say warn"><b>{tx(lang, 'none')}</b><br />{tx(lang, 'noneHelp')}</div>
        {other.length > 0 && <><p className="swipe-title"><b>{tx(lang, 'planB')}</b></p><Swipe>{other.map((r) => <article key={r.orderIds[0]} className="lot-card" onClick={() => choose(r.fromName, r.toName)}><header><b>{r.fromName.split(',')[0]} <ArrowRight size={13} /> {r.toName.split(',')[0]}</b><strong className="num">{rupees(r.pay)}</strong></header><p className="num">{r.orderIds.length} lot(s), {r.kg} kg, {r.tripKm} km</p><footer><span className="tagline">{r.emptyKm} {tx(lang, 'empty')}</span><button type="button" className="take" disabled={Boolean(busy)}>{tx(lang, 'see')} <ArrowRight size={15} /></button></footer></article>)}</Swipe></>}
      </>}
      {plan.tooHeavy.length > 0 && <p className="muted small">{plan.tooHeavy.length} lot(s) on your way need more free space.</p>}
    </Stage>
  );
}

function ActiveRun({ here, run, orders, openJobs, rider, lang, notify, onAllJobs, onPickup, onDeliver, onGive, onTakeOver }) {
  const [more, setMore] = useState([]);
  const [busy, setBusy] = useState('');
  const [me, locateMe] = useMe(notify);
  const loads = useMemo(() => run.loads || [], [run.loads]);
  const jobsKey = openJobs.map((o) => o.id).sort().join();
  const load = useCallback(() => callApi(auth, 'runs', { action: 'matches', runId: run.id }).then((r) => setMore([...r.loads, ...(r.handovers || []), ...r.tooHeavy.map((l) => ({ ...l, tooHeavy: true }))])).catch(() => {}), [run.id]);
  // Another vehicle may have joined the road meanwhile, so this is asked again now and then.
  useEffect(() => { load(); const id = setInterval(load, 60_000); return () => clearInterval(id); }, [load, jobsKey, run.orderIds?.length, run.doneStops?.length]);

  // The server works out the road through the stops and saves it with the trip.
  const wanted = [...(run.orderIds || [])].sort().join();
  const hasPath = Boolean(run.pathText) && run.pathFor === wanted;
  const wrong = wanted && run.pathFor === '';
  const [tries, setTries] = useState(0);
  useEffect(() => {
    if (!wanted || hasPath || tries > 5) return undefined;
    let live = true;
    let timer;
    const again = () => { timer = setTimeout(() => live && setTries((n) => n + 1), 8_000); };
    callApi(auth, 'runs', { action: 'path', runId: run.id }).then((r) => { if (live && !r.sure) again(); }).catch(() => live && again());
    return () => { live = false; clearTimeout(timer); };
  }, [wanted, hasPath, wrong, tries, run.id]);

  const stops = useMemo(() => runStops(loads).map((s) => ({ ...s, done: (run.doneStops || []).includes(`${s.orderId}:${s.type}`) })), [loads, run.doneStops]);
  const left = spaceLeftKg({ ...run, loads });
  const act = async (name, body, done) => { setBusy(name); try { await callApi(auth, body.action === 'farmer_no' ? 'orders' : 'runs', body.action === 'farmer_no' ? { action: 'rider_release', orderId: body.orderId, reason: 'The farmer did not come to the stop' } : body); if (done) notify(done); } catch (err) { notify(err.message, 'error'); } setBusy(''); };
  const todo = stops.filter((s) => !s.done);
  const next = todo[0];
  const orderOf = (s) => orders.find((x) => x.id === s?.orderId);
  // Taking over is possible once the first driver has the sacks on board.
  const canDo = (s) => { const o = orderOf(s); if (!o) return false; if (s.type === 'pickup') return s.handover ? o.status === 'picked_up' && o.relay?.state === 'planned' : o.status === 'assigned'; return o.status === 'picked_up' && o.riderId === rider.uid; };
  // Only a driver who stands at the stop can say that nobody came.
  const atStop = Boolean(here && next) && haversineKm(here, next.coords) < 1;
  const doStop = (s) => (s.handover ? (s.type === 'pickup' ? onTakeOver : onGive) : s.type === 'pickup' ? onPickup : onDeliver)(orderOf(s));
  const verb = (s) => (s.handover ? tx(lang, s.type === 'pickup' ? 'takeFrom' : 'handTo', { name: s.place }) : `${tx(lang, s.type)}: ${s.place}`);
  const doWord = (s) => (s.handover ? tx(lang, s.type === 'pickup' ? 'takeOver' : 'giveCode') : tx(lang, s.type));
  const maps = (only) => {
    const pts = (only ? [only] : todo).map((s) => s.coords.join(','));
    const end = pts.length ? pts.pop() : run.toCoords.join(',');
    window.open(`https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=${end}${pts.length ? `&waypoints=${encodeURIComponent(pts.slice(0, 9).join('|'))}` : ''}`, '_blank', 'noopener');
  };
  const own = run.routeSource === 'osrm' ? unpackRoute(run.routeText) : [];
  const path = hasPath ? unpackRoute(run.pathText) : [];
  const fresh = more.filter((l) => l.pickAt >= passedKm(run) - 0.5);
  const add = (l) => act(l.orderId, { action: 'add', runId: run.id, orderId: l.orderId }, tx(lang, 'added'));
  const place = stops.indexOf(next) + 1;
  return (
    <Stage key={run.id} map={<TripMap height="100%" inset={INSET} road={path.length ? path : own} plain={path.length ? own : []} start={run.fromCoords} end={run.toCoords} stops={stops} me={here ? null : me} trucks={here ? [{ id: 'me', coords: here }] : []} onLocate={here ? undefined : locateMe}
      tags={fresh.filter((l) => !l.tooHeavy).map((l) => ({ id: l.orderId, coords: l.farmCoords, label: `+${rupees(l.pay)}`, title: `${l.farmName} → ${l.businessName}` }))} onTag={(id) => { const l = fresh.find((x) => x.orderId === id); if (l && window.confirm(`${tx(lang, 'add')}: ${l.crop}, ${l.kg} kg, ${rupees(l.pay)}?`)) add(l); }}
      note={wanted && !hasPath ? tx(lang, tries > 5 ? 'roadBad' : 'roadWait') : ''} />}
      foot={run.status === 'open' ? <button type="button" className="btn-primary" disabled={Boolean(busy)} onClick={() => act('start', { action: 'start', runId: run.id })}><Truck size={18} /> {tx(lang, 'begin')}</button>
        : next ? <><button type="button" className="btn-secondary" onClick={() => maps(next)}><Navigation size={18} /> {tx(lang, 'navigate')}</button>{canDo(next) && <button type="button" className="btn-primary" onClick={() => doStop(next)}>{doWord(next)}</button>}</> : null}>
      <Head from={run.fromName} to={run.toName} side={<strong className="money num">{rupees(sumPay(loads))}</strong>}>{hasPath ? run.pathKm : run.distanceKm} km, {hasPath ? run.pathMin : run.durationMin} min, {whenText(run.departAt)}</Head>
      {stops.length > 0 && <div className="dots" aria-hidden="true">{stops.map((s) => <i key={`${s.orderId}${s.type}`} className={s.done ? 'done' : s === next ? 'now' : ''} />)}</div>}
      {next ? (
        <div className="next"><b className={`n ${next.type}`}>{place}</b><div><small>{tx(lang, 'nextStop')}</small><h3>{verb(next)}</h3><p className="muted">{next.crop}, {next.kg} kg. {next.address.split(',').slice(0, 2).join(',')}</p>{next.type === 'pickup' && orderOf(next) && !canDo(next) && <p className="wait-farmer">{next.handover ? `${next.place} has not picked up the sacks yet.` : 'The farmer is still packing.'}</p>}{next.type === 'pickup' && next.highway && !next.handover && canDo(next) && atStop && <button type="button" className="as-link small-link" onClick={() => window.confirm(tx(lang, 'farmerNoAsk')) && act('no', { action: 'farmer_no', orderId: next.orderId }, '')}><UserX size={14} /> {tx(lang, 'farmerNo')}</button>}</div></div>
      ) : <div className="say">{tx(lang, 'none')}. {tx(lang, 'ringYou')}</div>}
      {fresh.length > 0 && <><p className="swipe-title"><b>{tx(lang, 'more')}</b><span className="num">{fresh.length}</span></p><Swipe>{fresh.map((l) => <Lot key={l.orderId} load={l} lang={lang} action={l.tooHeavy ? <span className="muted small">Needs more space</span> : <button type="button" className="take" disabled={Boolean(busy)} onClick={() => add(l)}><Plus size={15} strokeWidth={2.6} /> {tx(lang, 'add')}</button>} />)}</Swipe></>}
      <Space used={Math.round((run.freeKg - left) * 10) / 10} all={run.freeKg} lang={lang} />
      {stops.length > 0 && <details className="all-stops"><summary>{tx(lang, 'stops')} ({stops.length}) <ChevronDown size={16} className="turn" /></summary>{stops.map((s, i) => <div key={`${s.orderId}${s.type}`} className={`stop ${s.done ? 'done' : ''}`}><b className={`n ${s.type}`}>{s.done ? <Check size={14} strokeWidth={3} /> : i + 1}</b><div><h3>{s.handover ? verb(s) : s.place}</h3><p className="muted small">{s.crop}, {s.kg} kg. {s.highway ? s.address.replace(/ highway stop$/, '') : `#${orderCode(s.orderId).slice(0, 5)}`}</p></div>{canDo(s) && !s.done && s !== next && <button type="button" className="btn-secondary" onClick={() => doStop(s)}>{doWord(s)}</button>}</div>)}<button type="button" className="btn-secondary wide" onClick={() => maps()}><Navigation size={16} /> {tx(lang, 'openMaps')}</button></details>}
      <div className="quiet"><button type="button" onClick={onAllJobs}><List size={16} /> {tx(lang, 'jobs')}</button><button type="button" className="bad" disabled={Boolean(busy)} onClick={() => window.confirm('Cancel this trip? Lots you have not picked up go back to other riders.') && act('cancel', { action: 'cancel', runId: run.id }, 'Trip cancelled.')}><X size={16} /> {tx(lang, 'cancelRun')}</button></div>
    </Stage>
  );
}

export default function MilkRun({ here, runs, orders, openJobs, rider, lang, notify, onAllJobs, onPickup, onDeliver, onGive, onTakeOver, onBus }) {
  const current = runs.find((r) => ['open', 'active'].includes(r.status));
  const sorted = useMemo(() => [...runs].sort((a, b) => toMs(b.createdAt) - toMs(a.createdAt)), [runs]);
  return current
    ? <ActiveRun key={current.id} {...{ here, run: current, orders, openJobs, rider, lang, notify, onAllJobs, onPickup, onDeliver, onGive, onTakeOver }} />
    : <Planner key={sorted.length ? 'known' : 'new'} {...{ rider, runs: sorted, openJobs, lang, notify, onAllJobs, onBus }} onCreated={() => notify(tx(lang, 'tripOn'))} />;
}
