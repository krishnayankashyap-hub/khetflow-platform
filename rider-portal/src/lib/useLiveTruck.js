// Shares the truck's place while the driver has a job. It stops, and the place is deleted, when the job is done.
import { useCallback, useEffect, useRef, useState } from 'react';
import { deleteDoc, doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { minutesTo, shouldSend } from '../../../shared/live.js';
import { unpackRoute } from '../../../shared/milkRun.js';
import { ORDER_STATUS as S } from '../../../shared/orderRules.js';
import { db } from '../firebase/config';

export default function useLiveTruck({ uid, rider, orders, run, roads }) {
  const [here, setHere] = useState(null);
  const jobs = orders.filter((o) => [S.ASSIGNED, S.PICKED_UP].includes(o.status));
  const on = Boolean(uid) && (jobs.length > 0 || run?.status === 'active');
  const latest = useRef({});
  useEffect(() => { latest.current = { rider, jobs, run, roads }; });

  const last = useRef(null);
  const send = useCallback((coords) => {
    last.current = { at: Date.now(), coords };
    const now = latest.current;
    const eta = {};
    const drop = {};
    now.jobs.forEach((o) => {
      const path = o.runId && now.run?.id === o.runId ? now.run.pathText : '';
      const road = path || o.routeText ? unpackRoute(path || o.routeText) : now.roads?.[o.id] || [];
      const minutes = path ? now.run.pathMin : o.estimatedMinutes;
      // With a second vehicle, this one brings the sacks only to the stop where they change over.
      const shared = o.relay?.state === 'planned';
      const last = shared ? o.relay.stop.coords : o.destCoords;
      eta[o.id] = minutesTo(coords, o.status === S.PICKED_UP ? last : o.farmCoords, road, minutes);
      if (!shared) drop[o.id] = o.status === S.PICKED_UP ? eta[o.id] : path ? minutesTo(coords, last, road, minutes) : eta[o.id] + (o.estimatedMinutes || 0);
    });
    setDoc(doc(db, 'live', uid), { lat: coords[0], lon: coords[1], at: serverTimestamp(), eta, drop, name: now.rider?.riderName || '', vehicle: now.rider?.vehicleType || '', viewers: [...new Set(now.jobs.flatMap((o) => [o.farmerId, o.businessId]))].slice(0, 40) }).catch(() => {});
  }, [uid]);

  useEffect(() => {
    if (!on || !navigator.geolocation) return undefined;
    const id = navigator.geolocation.watchPosition((pos) => {
      const coords = [Math.round(pos.coords.latitude * 1e5) / 1e5, Math.round(pos.coords.longitude * 1e5) / 1e5];
      setHere(coords);
      if (shouldSend(last.current, Date.now(), coords)) send(coords);
    }, () => {}, { enableHighAccuracy: true, maximumAge: 10_000, timeout: 20_000 });
    return () => { navigator.geolocation.clearWatch(id); last.current = null; deleteDoc(doc(db, 'live', uid)).catch(() => {}); };
  }, [on, uid, send]);

  // A new lot, a pickup or a new road changes who is waiting and for how long, so it is sent at once.
  const key = `${jobs.map((o) => `${o.id}:${o.status}`).sort().join()}|${run?.pathFor || ''}`;
  useEffect(() => { if (on && last.current) send(last.current.coords); }, [on, key, send]);

  return here;
}
