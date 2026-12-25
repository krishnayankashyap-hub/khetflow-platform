import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { collection, doc, getDoc, onSnapshot, query, serverTimestamp, setDoc, updateDoc, where } from 'firebase/firestore';
import { AlertCircle, Bus, CheckCircle2, Globe, IndianRupee, LogOut, Menu, Navigation, Package, RefreshCw, Store, Truck, UserRound } from 'lucide-react';
import { callApi, rupees, toMs, whenText } from '../../../shared/api.js';
import { fetchRoadRoute, isValidCoords } from '../../../shared/geoRouting.js';
import { fitsRun, unpackRoute } from '../../../shared/milkRun.js';
import { normalizeOrder, ORDER_STATUS as S } from '../../../shared/orderRules.js';
import Mark from '../../../shared/ui/Mark.jsx';
import ProfileDialog from '../../../shared/ui/ProfileDialog.jsx';
import Splash from '../../../shared/ui/Splash.jsx';
import TripMap from '../../../shared/ui/TripMap.jsx';
import { auth, db } from '../firebase/config';
import { busReady, fitsVehicle, riderPay, VEHICLES } from '../lib/riderPay';
import { tx } from '../lib/text';
import useLiveTruck from '../lib/useLiveTruck.js';
import { Money, Report, Sheet } from './Dialogs.jsx';
import { BusForm, DeliverForm, GiveForm, PickupForm, TakeOverForm, TransferForm } from './HandoverForms.jsx';
import JobBell, { SoundButton } from './JobBell.jsx';
import JobCard from './JobCard.jsx';
import MilkRun from './MilkRun.jsx';
import Stage, { Swipe } from './Stage.jsx';

// The header floats over the top of the map.
const INSET = { top: 62, bottom: 18 };
const EMPTY = { pending: 'noJobs', accepted: 'nonePick', picked: 'noneDrop', delivered: 'noneDone' };
const inTab = { pending: (o) => o.status === S.READY && !o.riderId, accepted: (o) => o.status === S.ASSIGNED, picked: (o) => o.status === S.PICKED_UP, delivered: (o) => [S.DELIVERED, S.COMPLETED].includes(o.status) };

export default function Dashboard({ lang, languagePick }) {
  const go = useNavigate();
  const [user, setUser] = useState(null);
  const [rider, setRider] = useState(null);
  const [orders, setOrders] = useState([]);
  // Orders that this driver shares with another one.
  const [shared, setShared] = useState([]);
  const [openJobs, setOpenJobs] = useState([]);
  const [jobsReady, setJobsReady] = useState(false);
  const [runs, setRuns] = useState(null);
  const [chosenTab, setChosenTab] = useState('');
  const [focus, setFocus] = useState('');
  const [roads, setRoads] = useState({});
  const [window_, setWindow] = useState(null);
  const [taking, setTaking] = useState('');
  const [toasts, setToasts] = useState([]);
  const [allDone, setAllDone] = useState(false);

  const notify = useCallback((message, type = 'success') => {
    const id = Math.random();
    setToasts((list) => [...list.slice(-2), { id, message, type }]);
    setTimeout(() => setToasts((list) => list.filter((t) => t.id !== id)), type === 'error' ? 6000 : 3800);
  }, []);

  useEffect(() => {
    let stops = [];
    const off = onAuthStateChanged(auth, async (u) => {
      stops.forEach((stop) => stop());
      stops = [];
      setUser(u);
      if (!u) return;
      const failed = (what) => (err) => { console.error(what, err); notify(`${what} could not be loaded. Please refresh.`, 'error'); };
      const rows = (snap) => snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      const list = (snap) => rows(snap).map(normalizeOrder).sort((a, b) => toMs(b.createdAt) - toMs(a.createdAt));
      // A profile is made at sign-up. This covers accounts whose sign-up was interrupted.
      const ref = doc(db, 'riders', u.uid);
      await getDoc(ref).then((s) => s.exists() || setDoc(ref, { riderName: u.email?.split('@')[0] || 'Driver', email: u.email || '', phone: '', vehicleType: 'tempo', vehicleNumber: '', userType: 'rider', totalDeliveries: 0, totalEarnings: 0, createdAt: serverTimestamp(), isOnline: true })).catch(failed('Your profile'));
      stops = [
        onSnapshot(ref, (s) => setRider({ uid: u.uid, ...s.data() }), failed('Your profile')),
        onSnapshot(query(collection(db, 'orders'), where('riderId', '==', u.uid)), (s) => setOrders(list(s)), failed('Your jobs')),
        onSnapshot(query(collection(db, 'orders'), where('relayRiders', 'array-contains', u.uid)), (s) => setShared(list(s)), failed('Your shared trips')),
        onSnapshot(query(collection(db, 'orders'), where('dispatch', '==', 'open')), (s) => { setOpenJobs(list(s).filter((o) => o.status === S.READY)); setJobsReady(true); }, failed('New jobs')),
        onSnapshot(query(collection(db, 'runs'), where('riderId', '==', u.uid)), (s) => setRuns(rows(s)), failed('Your trips'))
      ];
    });
    return () => { off(); stops.forEach((stop) => stop()); };
  }, [notify]);

  const isOnline = rider?.isOnline !== false;
  const run = runs?.find((r) => ['open', 'active'].includes(r.status));
  // During a trip, only lots that fit its road and free space are offered.
  const ringJobs = useMemo(() => {
    if (!isOnline || !rider?.vehicleType) return [];
    const fits = openJobs.filter((o) => fitsVehicle(o, rider));
    // Highway sacks are for vehicles that pass anyway, so they do not ring without a trip.
    if (!run) return fits.filter((o) => !o.highway);
    const trip = { ...run, route: unpackRoute(run.routeText), loads: run.loads || [] };
    return fits.filter((o) => fitsRun(trip, { farmCoords: o.farmCoords, destCoords: o.destCoords, kg: o.totalKg, highway: Boolean(o.highway) }));
  }, [openJobs, rider, run, isOnline]);
  // Sacks that were handed on count as done for the first driver.
  const handedOn = useMemo(() => shared.filter((o) => o.riderId !== user?.uid && o.relay?.state === 'handed'), [shared, user]);
  const known = useMemo(() => [...orders, ...shared.filter((o) => !orders.some((x) => x.id === o.id))], [orders, shared]);
  const visible = useMemo(() => [...orders, ...(isOnline ? openJobs.filter((o) => fitsVehicle(o, rider)) : [])], [orders, openJobs, isOnline, rider]);

  // New orders carry their road. For older ones it is asked for here, and asked again if the map service was busy.
  useEffect(() => {
    const missing = visible.filter((o) => !o.routeText && !roads[o.id] && [S.READY, S.ASSIGNED, S.PICKED_UP].includes(o.status) && isValidCoords(o.farmCoords) && isValidCoords(o.destCoords)).slice(0, 6);
    if (!missing.length) return undefined;
    let live = true;
    let timer;
    const ask = async () => {
      let again = false;
      for (const o of missing) {
        const road = await fetchRoadRoute([o.farmCoords, o.destCoords]).catch(() => null);
        if (!live) return;
        if (road?.source === 'osrm') setRoads((r) => ({ ...r, [o.id]: road.geometry })); else again = true;
      }
      if (again) timer = setTimeout(ask, 20_000);
    };
    ask();
    return () => { live = false; clearTimeout(timer); };
    // roads only grows here, so it must not start this again
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const here = useLiveTruck({ uid: user?.uid, rider, orders, run, roads });

  if (!rider || !runs) return <Splash />;

  // The app opens on the trip, unless goods from a single job are already waiting or on board.
  const single = (status) => orders.some((o) => o.status === status && !o.runId);
  const tab = chosenTab || (run ? 'trip' : single(S.PICKED_UP) ? 'picked' : single(S.ASSIGNED) ? 'accepted' : 'trip');
  const openTab = (key) => { setChosenTab(key); setFocus(''); setAllDone(false); window.scrollTo({ top: 0 }); };
  const count = (key) => visible.filter(inTab[key]).length;
  const shown = tab === 'trip' ? [] : tab === 'delivered' ? [...visible.filter(inTab.delivered), ...handedOn].sort((a, b) => toMs(b.updatedAt) - toMs(a.updatedAt)) : visible.filter(inTab[tab]);
  const mapped = tab === 'delivered' ? [] : shown.filter((o) => isValidCoords(o.farmCoords) && isValidCoords(o.destCoords)).slice(0, 30);
  const job = mapped.find((o) => o.id === focus) || mapped[0];
  const road = job ? (job.routeText ? unpackRoute(job.routeText) : roads[job.id] || []) : [];
  const tabs = [['trip', 'myTrip', Navigation, run ? 1 : 0], ['pending', 'jobs', Package, count('pending')], ['accepted', 'pickup', Store, count('accepted')], ['picked', 'drop', Truck, count('picked')], ['delivered', 'done', CheckCircle2, 0]];

  const act = async (fn, done) => { try { await fn(); if (done) notify(done); return true; } catch (err) { notify(err.message, 'error'); return false; } };
  const take = async (o) => { setTaking(o.id); if (await act(() => callApi(auth, 'orders', { action: 'rider_accept', orderId: o.id }), tx(lang, 'jobTaken', { farm: o.farmName }))) openTab('accepted'); setTaking(''); };
  const giveBack = (o) => window.confirm(tx(lang, 'giveBackAsk')) && act(() => callApi(auth, 'orders', { action: 'rider_release', orderId: o.id, reason: 'Given back by the rider' }));
  const toggleOnline = () => act(() => updateDoc(doc(db, 'riders', user.uid), { isOnline: !isOnline }));
  const logout = async () => { await signOut(auth); go('/login'); };
  const close = () => setWindow(null);
  const online = <button type="button" className={`switch ${isOnline ? 'on' : ''}`} role="switch" aria-checked={isOnline} onClick={toggleOnline}><i /><span>{tx(lang, isOnline ? 'online' : 'offline')}</span></button>;
  const menu = [...(rider.vehicleType === 'bus' && !busReady(rider) ? [['bus', Bus]] : []), ['profile', UserRound], ['money', IndianRupee], ['handover', RefreshCw], ['report', AlertCircle]];

  return (
    <div className={`rider-page ${tab === 'delivered' ? 'plain' : ''}`}>
      <div className="toasts" role="status" aria-live="polite">{toasts.map((t) => <div key={t.id} className={`toast ${t.type}`}>{t.message}</div>)}</div>

      <header className="rider-top">
        <button type="button" className="chip-me" onClick={() => setWindow({ name: 'menu' })} aria-label={tx(lang, 'menu')}><Mark size={26} /><span><b>{rider.riderName || 'Driver'}</b><small className="num">{tx(lang, 'earned')} {rupees(rider.totalEarnings || 0)}</small></span><Menu size={18} /></button>
        <nav className="rider-tabs" aria-label="Main">{tabs.map(([key, label, Icon, n]) => <button key={key} type="button" aria-current={tab === key ? 'page' : undefined} onClick={() => openTab(key)}><Icon size={21} aria-hidden="true" /><span>{tx(lang, label)}</span>{n > 0 && <b>{n}</b>}</button>)}</nav>
        <span className="top-right">{online}<SoundButton lang={lang} /></span>
      </header>

      {tab === 'trip' ? <MilkRun here={here} runs={runs} orders={known} onBus={() => setWindow({ name: 'bus' })} onGive={(o) => setWindow({ name: 'give', order: o })} onTakeOver={(o) => setWindow({ name: 'takeover', order: o })} openJobs={openJobs} rider={rider} lang={lang} notify={notify} onAllJobs={() => openTab('pending')} onPickup={(o) => setWindow({ name: 'pickup', order: o })} onDeliver={(o) => setWindow({ name: 'deliver', order: o })} />
        : tab === 'delivered' ? (
          <main className="rider-main kf">
            <button type="button" className="sums num" onClick={() => setWindow({ name: 'money' })}><span><span>{tx(lang, 'earned')}</span><b>{rupees(rider.totalEarnings || 0)}</b></span><span><span>{tx(lang, 'deliveries')}</span><b>{rider.totalDeliveries || 0}</b></span><span><span>{tx(lang, 'cashDue')}</span><b>{rupees(rider.cashDue || 0)}</b></span></button>
            {!shown.length ? <div className="nothing"><CheckCircle2 size={34} /><h2>{tx(lang, 'noneDone')}</h2></div> : <div className="done-list">{(allDone ? shown : shown.slice(0, 8)).map((o) => <div key={o.id}><span className="done-pic"><CheckCircle2 size={19} /></span><span className="grow"><b>{o.farmName} → {o.businessName}</b><small>{whenText(o.updatedAt || o.createdAt)}, {o.distanceKm} km{o.status === S.DELIVERED && `, ${tx(lang, 'waitKitchen')}`}</small></span><b className="num">{rupees(riderPay(o, user.uid))}</b></div>)}{!allDone && shown.length > 8 && <button type="button" className="as-link" onClick={() => setAllDone(true)}>{tx(lang, 'more').split(' ')[0]} ({shown.length - 8})</button>}</div>}
          </main>
        ) : (
          <Stage key={tab} map={<TripMap height="100%" inset={INSET} road={road} start={job?.farmCoords} end={job?.destCoords} trucks={here ? [{ id: 'me', coords: here }] : []} onTag={setFocus} note={!job || road.length ? '' : tx(lang, 'roadWait')} tags={mapped.map((o) => ({ id: o.id, coords: o.farmCoords, label: rupees(riderPay(o)), on: o.id === job.id, title: `${o.farmName} → ${o.businessName}` }))} />}>
            {!isOnline && <div className="say warn line"><span>{tx(lang, 'offlineHelp')}</span><button type="button" className="btn-primary" onClick={toggleOnline}>{tx(lang, 'goOnline')}</button></div>}
            {!shown.length ? <div className="nothing"><Package size={34} /><h2>{tx(lang, EMPTY[tab])}</h2>{tab === 'pending' && isOnline && <><p className="muted">{tx(lang, 'noJobsHelp')}</p><button type="button" className="btn-primary" onClick={() => openTab('trip')}>{tx(lang, 'myTrip')}</button></>}</div> : (
              <Swipe index={Math.max(0, shown.findIndex((o) => o.id === job?.id))} onIndex={(i) => shown[i] && setFocus(shown[i].id)}>{shown.map((o) => <JobCard key={o.id} order={o} lang={lang} busy={taking === o.id} chosen={shown.length > 1 && o.id === job?.id} onPick={() => setFocus(o.id)} onTake={() => take(o)} onGiveBack={() => giveBack(o)} onPickup={() => setWindow({ name: 'pickup', order: o })} onDeliver={() => setWindow({ name: 'deliver', order: o })} />)}</Swipe>
            )}
          </Stage>
        )}

      {!['pickup', 'deliver', 'takeover', 'bus'].includes(window_?.name) && <JobBell jobs={ringJobs} run={run} small={tab === 'trip' && !run} ready={jobsReady} lang={lang} notify={notify} onSee={(o) => { openTab('pending'); setFocus(o.id); }} onTaken={(o) => { notify(tx(lang, 'jobTaken', { farm: o.farmName })); openTab(run ? 'trip' : 'accepted'); }} />}
      {window_?.name === 'give' && <GiveForm order={window_.order} lang={lang} notify={notify} onClose={close} onDone={() => { close(); notify(tx(lang, 'handedMsg')); }} />}
      {window_?.name === 'takeover' && <TakeOverForm order={window_.order} bus={rider.vehicleType === 'bus'} lang={lang} notify={notify} onClose={close} onDone={() => { close(); notify(tx(lang, 'pickedMsg')); }} />}
      {window_?.name === 'bus' && <BusForm rider={rider} lang={lang} notify={notify} onClose={close} />}
      {window_?.name === 'pickup' && <PickupForm bus={rider.vehicleType === 'bus'} order={window_.order} lang={lang} notify={notify} onClose={close} onDone={() => { close(); if (tab !== 'trip') openTab('picked'); notify(tx(lang, 'pickedMsg')); }} />}
      {window_?.name === 'deliver' && <DeliverForm order={window_.order} lang={lang} notify={notify} onClose={close} onDone={() => { close(); if (tab !== 'trip') openTab('delivered'); notify(tx(lang, 'deliveredMsg')); }} />}
      {window_?.name === 'handover' && <TransferForm carrying={orders.filter(inTab.picked)} notify={notify} onClose={close} onDone={() => { close(); openTab('picked'); }} />}
      {window_?.name === 'report' && <Report uid={user.uid} orders={orders} lang={lang} notify={notify} onClose={close} />}
      {window_?.name === 'money' && <Money rider={rider} orders={orders} lang={lang} onClose={close} />}
      {window_?.name === 'profile' && <ProfileDialog title={tx(lang, 'profile')} profile={rider} onClose={close} fields={[['riderName', tx(lang, 'yourName')], ['phone', tx(lang, 'mobile')], ['vehicleType', tx(lang, 'vehicle'), '', VEHICLES.map(([id]) => id)], ['vehicleNumber', tx(lang, 'plate')], ['upiId', 'UPI ID', 'KhetFlow sends your payments here']]} onSave={(p) => updateDoc(doc(db, 'riders', user.uid), { ...p, vehicleNumber: p.vehicleNumber.toUpperCase() })} />}
      {window_?.name === 'menu' && (
        <Sheet title={rider.riderName || tx(lang, 'menu')} onClose={close}>
          <div className="menu-list">
            {menu.map(([key, Icon]) => <button key={key} type="button" onClick={() => setWindow({ name: key })}><Icon size={20} /> {tx(lang, key === 'bus' ? 'busFirst' : key)}</button>)}
            <div className="menu-row"><Globe size={20} /> <span className="grow">{tx(lang, 'language')}</span> {languagePick}</div>
            <button type="button" className="out" onClick={logout}><LogOut size={20} /> {tx(lang, 'logout')}</button>
          </div>
        </Sheet>
      )}
    </div>
  );
}
