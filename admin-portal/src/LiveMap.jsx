// Every truck on the road right now, what it carries, and the lots that still wait for one.
import { useEffect, useMemo, useState } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import { rupees } from '../../shared/api.js';
import { VEHICLE_NAMES } from '../../shared/highway.js';
import { readLive } from '../../shared/live.js';
import { peakLoadKg, runStops, unpackRoute } from '../../shared/milkRun.js';
import { ORDER_STATUS as S } from '../../shared/orderRules.js';
import { toast } from '../../shared/ui/kit.jsx';
import TripMap from '../../shared/ui/TripMap.jsx';
import { db } from './firebase/config';

const town = (address = '') => address.split(',')[0];
const sacksOf = (orders) => orders.reduce((n, o) => n + o.items.reduce((s, i) => s + (i.sackKg ? Math.round(i.kg / i.sackKg) : 0), 0), 0);

export default function LiveMap({ orders, runs, riders, act }) {
  // Real vehicles are not mixed with the simulated trial.
  const simulated = act.readOnly;
  const [live, setLive] = useState([]);
  const [chosen, setChosen] = useState('');
  const [, tick] = useState(0);
  useEffect(() => (simulated ? undefined : onSnapshot(collection(db, 'live'), (s) => setLive(s.docs.map((d) => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) }))), () => toast('The trucks could not be loaded.', 'bad'))), [simulated]);
  useEffect(() => { const id = setInterval(() => tick((n) => n + 1), 30_000); return () => clearInterval(id); }, []);

  const trucks = useMemo(() => live.map((l) => {
    const run = runs.find((r) => r.riderId === l.id && r.status === 'active');
    const jobs = orders.filter((o) => o.riderId === l.id && [S.ASSIGNED, S.PICKED_UP].includes(o.status));
    const next = run && runStops(run.loads || []).find((s) => !(run.doneStops || []).includes(`${s.orderId}:${s.type}`));
    return { id: l.id, name: l.name || riders.find((r) => r.id === l.id)?.riderName || 'Driver', where: readLive(l, ''), vehicle: VEHICLE_NAMES[l.vehicle || run?.vehicleType || riders.find((r) => r.id === l.id)?.vehicleType] || 'vehicle', run, jobs, next, minutes: next ? l.eta?.[next.orderId] : jobs[0] && l.eta?.[jobs[0].id], used: run ? Math.round((peakLoadKg(run.loads || []) / run.freeKg) * 100) : null };
  }).filter((t) => t.where).sort((a, b) => a.name.localeCompare(b.name)), [live, runs, orders, riders]);

  const waiting = orders.filter((o) => o.status === S.READY && !o.riderId && o.farmCoords);
  const aboard = orders.filter((o) => o.status === S.PICKED_UP);
  const pick = trucks.find((t) => t.id === chosen);
  const withSpace = trucks.filter((t) => t.used !== null);
  const road = pick?.run ? unpackRoute(pick.run.pathText || pick.run.routeText) : pick?.jobs[0]?.routeText ? unpackRoute(pick.jobs[0].routeText) : [];
  const stops = pick?.run ? runStops(pick.run.loads || []).map((s) => ({ ...s, done: (pick.run.doneStops || []).includes(`${s.orderId}:${s.type}`) })) : [];
  return (
    <>
      <div className="page-head"><div><h1>Live map</h1><p>Trucks, tempos and buses share their place only while they have a job.</p></div></div>
      <dl className="stats"><div><dt>Vehicles moving</dt><dd>{trucks.filter((t) => !t.where.old).length}</dd></div><div><dt>Sacks on the road</dt><dd>{sacksOf(aboard)}</dd></div><div><dt>Lots waiting for a vehicle</dt><dd>{waiting.length}</dd></div><div><dt>Space used</dt><dd>{withSpace.length ? `${Math.round(withSpace.reduce((s, t) => s + t.used, 0) / withSpace.length)}%` : '–'}</dd></div></dl>
      <div className="live">
        <TripMap height="min(66dvh, 620px)" road={road} start={pick?.run?.fromCoords} end={pick?.run?.toCoords} stops={stops} trucks={trucks.map((t) => ({ id: t.id, coords: t.where.coords, old: t.where.old, title: `${t.name}, ${t.vehicle}` }))} tags={waiting.map((o) => ({ id: o.id, coords: o.farmCoords, label: `${o.totalKg} kg`, title: `${o.farmName} to ${o.businessName}` }))} />
        <div className="card live-list">
          {!trucks.length && <p className="pad muted">No vehicle is on the road right now.</p>}
          {trucks.map((t) => (
            <button key={t.id} type="button" className="todo" aria-pressed={chosen === t.id} onClick={() => setChosen(chosen === t.id ? '' : t.id)}>
              <span className="grow"><b>{t.name}, {t.vehicle}</b><span className="small muted" style={{ display: 'block' }}>{t.run ? `${town(t.run.fromName)} to ${town(t.run.toName)}` : 'Single job'}{t.next && `. ${t.next.handover ? (t.next.type === 'pickup' ? 'Takes over from' : 'Hands over to') : t.next.type === 'pickup' ? 'Picks up at' : 'Delivers to'} ${t.next.place}${t.minutes > 0 ? ` in ${t.minutes} min` : ''}`}</span>{t.used !== null && <span className="space"><i style={{ width: `${Math.min(100, t.used)}%` }} /></span>}</span>
              <span className="num" style={{ textAlign: 'right' }}>{t.used !== null && <b>{t.used}% full</b>}<span className="small muted" style={{ display: 'block' }}>{t.run ? rupees((t.run.loads || []).reduce((s, l) => s + l.pay, 0)) : ''}</span></span>
            </button>
          ))}
        </div>
      </div>
    </>
  );
}
