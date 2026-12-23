import { useCallback, useEffect, useMemo, useState } from 'react';
import { LocateFixed, Navigation, Truck } from 'lucide-react';
import { callApi, rupees, toMs, whenText } from '../../../shared/api.js';
import { spaceLeftKg, runStops, unpackRoute } from '../../../shared/milkRun.js';
import { orderCode } from '../../../shared/orderRules.js';
import { auth } from '../firebase/config';
import { MAX_KG } from '../lib/riderPay';
import { tx } from '../lib/text';
import RouteMap from './RouteMap.jsx';
import './rider.css';

const localTime = (ms) => { const d = new Date(ms); return new Date(ms - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16); };

function Load({ load, children, lang }) {
  return (
    <div className="load">
      {children?.[0]}
      <div className="grow"><h3>{load.crop}, {load.kg} kg</h3><p className="muted">{load.farmName} → {load.businessName}</p><p className="muted">{load.detourKm} km off your road{load.collect > 0 && `. ${tx(lang, 'collect')}: ${rupees(load.collect)}`}</p></div>
      <span className="money num">{rupees(load.pay)}</span>
      {children?.[1]}
    </div>
  );
}

function Planner({ rider, lang, notify, onSingleJobs, onCreated }) {
  const max = MAX_KG[rider?.vehicleType] || 1500;
  const [trip, setTrip] = useState(() => ({ from: '', to: '', freeKg: Math.min(200, max), departAt: localTime(Date.now() + 60 * 60_000), maxDetourKm: 6, acceptsPooled: true }));
  const [plan, setPlan] = useState(null);
  const [skip, setSkip] = useState({});
  const [busy, setBusy] = useState('');
  const set = (k, v) => { setTrip((t) => ({ ...t, [k]: v })); setPlan(null); };

  const run = async (name, fn) => { setBusy(name); try { await fn(); } catch (err) { notify(err.message, 'error'); } setBusy(''); };
  const check = (t = trip) => run('check', async () => { setSkip({}); setPlan(await callApi(auth, 'runs', { action: 'preview', from: t.from, to: t.to, freeKg: Number(t.freeKg), maxDetourKm: t.maxDetourKm })); });
  const locate = () => run('gps', async () => {
    const pos = await new Promise((ok, no) => navigator.geolocation.getCurrentPosition(ok, () => no(new Error('Your location could not be read. Please type the place.')), { timeout: 8000 }));
    const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&zoom=14&lat=${pos.coords.latitude}&lon=${pos.coords.longitude}`);
    const a = (await res.json()).address || {};
    set('from', [a.suburb || a.village || a.town || a.county, a.city || a.state_district, a.state].filter(Boolean).join(', '));
  });
  const publish = () => run('publish', async () => {
    const { runId } = await callApi(auth, 'runs', { action: 'create', ...trip, freeKg: Number(trip.freeKg), departAt: new Date(trip.departAt).getTime() });
    const wanted = plan.loads.filter((l) => !skip[l.orderId]);
    let missed = 0;
    for (const l of wanted) await callApi(auth, 'runs', { action: 'add', runId, orderId: l.orderId }).catch(() => { missed += 1; });
    if (missed) notify(`${missed} load(s) were just taken by someone else.`, 'error');
    onCreated();
  });
  const choose = (r) => { const t = { ...trip, from: r.fromName, to: r.toName }; setTrip(t); check(t); };
  const wanted = plan?.loads.filter((l) => !skip[l.orderId]) || [];

  return (
    <div className="kf">
      <form className="box" onSubmit={(e) => { e.preventDefault(); check(); }}>
        <div><h2>{tx(lang, 'shareTitle')}</h2><p className="muted">{tx(lang, 'shareHelp')}</p></div>
        <div className="two">
          <label className="f">{tx(lang, 'from')}<input className="form-input" required minLength={3} maxLength={120} placeholder="Mirza, Kamrup" value={trip.from} onChange={(e) => set('from', e.target.value)} /></label>
          <label className="f">{tx(lang, 'to')}<input className="form-input" required minLength={3} maxLength={120} placeholder="Paltan Bazar, Guwahati" value={trip.to} onChange={(e) => set('to', e.target.value)} /></label>
        </div>
        <button type="button" className="btn-secondary" style={{ justifySelf: 'start' }} disabled={busy === 'gps'} onClick={locate}><LocateFixed size={16} /> {tx(lang, 'gps')}</button>
        <div className="two">
          <label className="f">{tx(lang, 'space')}<input className="form-input" type="number" required min={5} max={max} value={trip.freeKg} onChange={(e) => set('freeKg', e.target.value)} /><input type="range" aria-label={tx(lang, 'space')} min={5} max={max} step={5} value={trip.freeKg} onChange={(e) => set('freeKg', e.target.value)} style={{ accentColor: '#0f766e' }} /></label>
          <label className="f">{tx(lang, 'leave')}<input className="form-input" type="datetime-local" required value={trip.departAt} onChange={(e) => setTrip({ ...trip, departAt: e.target.value })} /></label>
        </div>
        <div className="f" style={{ display: 'grid', gap: '.4rem' }}><span style={{ fontWeight: 650, fontSize: '.92rem' }}>{tx(lang, 'detour')}</span><div className="chips">{[3, 6, 12, 25].map((n) => <button key={n} type="button" aria-pressed={trip.maxDetourKm === n} onClick={() => set('maxDetourKm', n)}>{n} km</button>)}</div></div>
        <button className="btn-primary wide" disabled={Boolean(busy)}>{busy === 'check' ? '…' : tx(lang, 'check')}</button>
      </form>

      {plan && <>
        <RouteMap route={unpackRoute(plan.trip.routeText)} stops={runStops(wanted)} />
        {plan.loads.length > 0 ? (
          <section className="box">
            <div className="line"><h2>{tx(lang, 'found')}: {plan.loads.length}</h2><span className="money num">{rupees(wanted.reduce((s, l) => s + l.pay, 0))}</span></div>
            <div><div className="bar"><i style={{ width: `${Math.min(100, (plan.usedKg / trip.freeKg) * 100)}%` }} /></div><p className="muted">{plan.usedKg} of {trip.freeKg} kg {tx(lang, 'used')}, {plan.trip.distanceKm} km</p></div>
            <div>{plan.loads.map((l) => <Load key={l.orderId} load={l} lang={lang}>{[<input key="c" type="checkbox" aria-label={`Take ${l.crop}`} checked={!skip[l.orderId]} onChange={(e) => setSkip({ ...skip, [l.orderId]: !e.target.checked })} />]}</Load>)}</div>
            {plan.tooHeavy.length > 0 && <p className="muted">{plan.tooHeavy.length} more load(s) are on your way but do not fit in the free space.</p>}
          </section>
        ) : (
          <section className="box">
            <div className="say warn"><b>{tx(lang, 'none')}</b><br />{tx(lang, 'noneHelp')}</div>
            {plan.tooHeavy.length > 0 && <p className="muted">{plan.tooHeavy.length} load(s) are on your way but need more than {trip.freeKg} kg.</p>}
            {plan.otherRoutes.length > 0 && <div><h2 style={{ marginBottom: '.3rem' }}>{tx(lang, 'planB')}</h2>{plan.otherRoutes.map((r) => <div key={r.orderIds[0]} className="load"><div className="grow"><h3>{r.fromName} → {r.toName}</h3><p className="muted">{r.orderIds.length} load(s), {r.kg} kg, {r.tripKm} km. {r.emptyKm} {tx(lang, 'empty')}</p></div><div style={{ textAlign: 'right' }}><span className="money num">{rupees(r.pay)}</span><p className="muted num">{rupees(r.payPerKm)}/km</p></div><button className="btn-secondary" disabled={Boolean(busy)} onClick={() => choose(r)}>{tx(lang, 'useRoute')}</button></div>)}</div>}
            <button className="btn-secondary" onClick={onSingleJobs}>{tx(lang, 'singleJobs')}</button>
          </section>
        )}
        <label className="kf-check" style={{ background: '#fff' }}><input type="checkbox" checked={trip.acceptsPooled} onChange={(e) => setTrip({ ...trip, acceptsPooled: e.target.checked })} />{tx(lang, 'autoAdd')}</label>
        <button className="btn-primary wide" disabled={Boolean(busy)} onClick={publish}>{busy === 'publish' ? '…' : `${tx(lang, 'publish')}${wanted.length ? ` (${wanted.length})` : ''}`}</button>
      </>}
    </div>
  );
}

function ActiveRun({ run, orders, openJobs, lang, notify, onPickup, onDeliver }) {
  const [more, setMore] = useState([]);
  const [busy, setBusy] = useState('');
  const jobsKey = openJobs.map((o) => o.id).sort().join();
  const load = useCallback(() => callApi(auth, 'runs', { action: 'matches', runId: run.id }).then((r) => setMore([...r.loads, ...r.tooHeavy.map((l) => ({ ...l, tooHeavy: true }))])).catch(() => {}), [run.id]);
  useEffect(() => { load(); }, [load, jobsKey, run.orderIds?.length]);
  const stops = useMemo(() => runStops(run.loads || []).map((s) => ({ ...s, done: (run.doneStops || []).includes(`${s.orderId}:${s.type}`) })), [run]);
  const left = spaceLeftKg({ ...run, loads: run.loads || [] });
  const act = async (name, body, done) => { setBusy(name); try { await callApi(auth, 'runs', body); if (done) notify(done); } catch (err) { notify(err.message, 'error'); } setBusy(''); };
  const todo = stops.filter((s) => !s.done);
  const maps = () => {
    const pts = todo.map((s) => s.coords.join(','));
    const end = todo.length ? pts.pop() : run.toCoords.join(',');
    window.open(`https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=${end}${pts.length ? `&waypoints=${encodeURIComponent(pts.slice(0, 9).join('|'))}` : ''}`, '_blank', 'noopener');
  };
  return (
    <div className="kf">
      <section className="box">
        <div className="line top"><div className="grow"><p className="muted">{tx(lang, 'yourRun')}</p><h2>{run.fromName} → {run.toName}</h2><p className="muted">{whenText(run.departAt)}, {run.distanceKm} km</p></div><span className="money num">{rupees((run.loads || []).reduce((s, l) => s + (l.pay || 0), 0))}</span></div>
        <div><div className="bar"><i style={{ width: `${100 - (left / run.freeKg) * 100}%` }} /></div><p className="muted">{Math.round((run.freeKg - left) * 10) / 10} of {run.freeKg} kg {tx(lang, 'used')}</p></div>
        <RouteMap route={unpackRoute(run.routeText)} stops={stops} />
        <div className="line">{run.status === 'open' && <button className="btn-primary" style={{ flex: 1 }} disabled={Boolean(busy)} onClick={() => act('start', { action: 'start', runId: run.id })}><Truck size={17} /> {tx(lang, 'begin')}</button>}<button className="btn-secondary" style={{ flex: 1 }} onClick={maps}><Navigation size={16} /> {tx(lang, 'openMaps')}</button></div>
      </section>
      <section className="box"><h2>{tx(lang, 'stops')}</h2>{!stops.length ? <p className="muted">{tx(lang, 'noneHelp')}</p> : <div>{stops.map((s, i) => {
        const o = orders.find((x) => x.id === s.orderId);
        const can = o && (s.type === 'pickup' ? o.status === 'assigned' : o.status === 'picked_up');
        return <div key={`${s.orderId}${s.type}`} className={`stop ${s.done ? 'done' : ''}`}><b className={`n ${s.type}`}>{s.done ? '✓' : i + 1}</b><div><h3>{tx(lang, s.type)}: {s.place}</h3><p className="muted">{s.crop}, {s.kg} kg. {s.address} (#{orderCode(s.orderId)})</p>{o && s.type === 'pickup' && !s.done && !can && <p className="muted">The farmer is still packing.</p>}</div>{can && !s.done && <button className="btn-primary" onClick={() => (s.type === 'pickup' ? onPickup : onDeliver)(o)}>{tx(lang, s.type)}</button>}</div>;
      })}</div>}</section>
      <section className="box"><h2>{tx(lang, 'more')}</h2>{!more.length ? <p className="muted">{tx(lang, 'none')}. We ring you when one appears.</p> : <div>{more.map((l) => <Load key={l.orderId} load={l} lang={lang}>{[null, l.tooHeavy ? <span key="t" className="muted">Needs more space</span> : <button key="a" className="btn-primary" disabled={Boolean(busy)} onClick={() => act(l.orderId, { action: 'add', runId: run.id, orderId: l.orderId }, 'Added to your Milk Run.')}>{tx(lang, 'add')}</button>]}</Load>)}</div>}</section>
      <button className="btn-secondary" style={{ color: '#b91c1c' }} disabled={Boolean(busy)} onClick={() => window.confirm('Cancel this Milk Run? Loads you have not picked up go back to other riders.') && act('cancel', { action: 'cancel', runId: run.id }, 'Milk Run cancelled.')}>{tx(lang, 'cancelRun')}</button>
    </div>
  );
}

export default function MilkRun({ runs, orders, openJobs, rider, lang, notify, onSingleJobs, onPickup, onDeliver }) {
  const current = runs.find((r) => ['open', 'active'].includes(r.status));
  const past = runs.filter((r) => r.status === 'completed').sort((a, b) => toMs(b.createdAt) - toMs(a.createdAt)).slice(0, 5);
  return (
    <div className="kf">
      {current ? <ActiveRun key={current.id} {...{ run: current, orders, openJobs, lang, notify, onPickup, onDeliver }} /> : <Planner {...{ rider, lang, notify, onSingleJobs }} onCreated={() => notify('Your route is shared.')} />}
      {!current && past.length > 0 && <section className="box"><h2>{tx(lang, 'done')}</h2>{past.map((r) => <div key={r.id} className="line"><span className="grow">{r.fromName} → {r.toName}<br /><span className="muted">{whenText(r.departAt)}, {r.orderIds.length} load(s)</span></span><span className="money num">{rupees(r.loads.reduce((s, l) => s + (l.pay || 0), 0))}</span></div>)}</section>}
    </div>
  );
}
