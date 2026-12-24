import { useCallback, useEffect, useMemo, useState } from 'react';
import { signOut } from 'firebase/auth';
import { collection, doc, limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import { Activity, Banknote, BarChart3, ClipboardList, GraduationCap, Home, LifeBuoy, LogOut, MapPinned, Package, Sprout, Trash2, Truck, Users } from 'lucide-react';
import { callApi } from '../../shared/api.js';
import { isStuck, normalizeOrder } from '../../shared/orderRules.js';
import { Loading, toast } from '../../shared/ui/kit.jsx';
import Mark from '../../shared/ui/Mark.jsx';
import { auth, db } from './firebase/config';
import CleanData from './CleanData.jsx';
import Complaints from './Complaints.jsx';
import Grader from './Grader.jsx';
import Insights from './Insights.jsx';
import Listings from './Listings.jsx';
import LiveMap from './LiveMap.jsx';
import Log from './Log.jsx';
import Money from './Money.jsx';
import Orders from './Orders.jsx';
import Overview from './Overview.jsx';
import People from './People.jsx';
import Runs from './Runs.jsx';
import System from './System.jsx';
import { hasDrivers, isSimulated } from './results.js';

// The simulated trial shows only pages that read orders. Nothing can be changed there.
const TRIAL_PAGES = ['home', 'insights', 'orders', 'money', 'people', 'listings'];
const NAV = [['home', 'Overview', Home], ['live', 'Live map', MapPinned], ['insights', 'Insights', BarChart3], ['orders', 'Orders', Package], ['complaints', 'Complaints', LifeBuoy], ['money', 'Money', Banknote], ['people', 'People', Users], ['listings', 'Listings', Sprout], ['runs', 'Milk Runs', Truck], ['grader', 'Teach the grader', GraduationCap], ['system', 'System', Activity], ['clean', 'Clean data', Trash2], ['log', 'Activity log', ClipboardList]];
// The newest 300 of each kind are watched live, which keeps the free database plan within its limits.
function useRows(name, order = 'createdAt', max = 300) {
  const [rows, setRows] = useState(null);
  useEffect(() => onSnapshot(order ? query(collection(db, name), orderBy(order, 'desc'), limit(max)) : query(collection(db, name), limit(max)),
    (s) => setRows(s.docs.map((d) => ({ id: d.id, ...d.data() }))),
    (err) => { console.error(name, err); setRows([]); toast(`${name} could not be loaded.`, 'bad'); }), [name, order, max]);
  return rows;
}

export default function Console({ admin }) {
  const [page, setPage] = useState('home');
  const [focus, setFocus] = useState('');
  const [health, setHealth] = useState(null);
  const rawOrders = useRows('orders');
  const complaints = useRows('complaints');
  const payouts = useRows('payouts');
  const farmers = useRows('farmers', null);
  const businesses = useRows('businesses', null);
  const riders = useRows('riders', null);
  const listings = useRows('listings', null);
  const runs = useRows('runs', 'createdAt', 100);
  const buses = useRows('bus_papers', null);
  const [settings, setSettings] = useState({});
  useEffect(() => onSnapshot(doc(db, 'settings', 'app'), (s) => setSettings(s.data() || {}), () => {}), []);
  const orders = useMemo(() => rawOrders?.map(normalizeOrder), [rawOrders]);
  const [trial, setTrial] = useState(null);
  const [loadingTrial, setLoadingTrial] = useState(false);

  const checkHealth = useCallback(() => callApi(auth, 'admin', { action: 'health' }).then((h) => setHealth(h.services)).catch((err) => setHealth({ error: err.message })), []);
  useEffect(() => { checkHealth(); const id = setInterval(checkHealth, 5 * 60_000); return () => clearInterval(id); }, [checkHealth]);

  if (![orders, complaints, payouts, farmers, businesses, riders, listings, runs, buses].every(Boolean)) return <Loading />;
  // readOnly hides every button that would change something.
  const act = Object.assign(async (action, data) => {
    if (trial) throw new Error('This is simulated data. Nothing can be changed here.');
    return callApi(auth, 'admin', { action, ...data });
  }, { readOnly: Boolean(trial) });
  const open = (where, id = '') => { setPage(where); setFocus(id); window.scrollTo(0, 0); };
  const showTrial = async () => {
    setLoadingTrial(true);
    try {
      const { trial: t } = await callApi(auth, 'admin', { action: 'simulated_trial' });
      if (t) { setTrial({ ...t, orders: t.orders.map(normalizeOrder), complaints: [], riders: [], runs: [], buses: [] }); open('home'); } else toast('The simulated trial is not on this server.', 'bad');
    } catch (err) { toast(err.message, 'bad'); }
    setLoadingTrial(false);
  };
  const hideTrial = () => { setTrial(null); open('home'); };
  const count = trial ? {} : { complaints: complaints.filter((c) => c.status !== 'resolved').length, orders: orders.filter(isStuck).length, money: orders.filter((o) => o.payment?.state === 'REFUND_DUE').length + payouts.filter((p) => [p.farmerState, p.riderState, p.firstRiderState].includes('due')).length, people: buses.filter((b) => b.state === 'waiting').length };
  const shared = { orders, complaints, payouts, farmers, businesses, riders, buses, settings, listings, runs, health, checkHealth, act, open, focus, setFocus, ...trial };
  const Page = { home: Overview, live: LiveMap, insights: Insights, orders: Orders, complaints: Complaints, money: Money, people: People, listings: Listings, runs: Runs, grader: Grader, system: System, clean: CleanData, log: Log }[page];

  const nav = NAV.filter(([id]) => (trial ? TRIAL_PAGES.includes(id) : hasDrivers(shared) || !['live', 'runs'].includes(id)));
  return (
    <div className="shell">
      <nav className="side" aria-label="Main">
        <div className="brand"><Mark size={30} /><span>KhetFlow<small>Admin</small></span></div>
        {nav.map(([id, label, Icon]) => <button key={id} className="nav" aria-current={page === id ? 'page' : undefined} onClick={() => open(id)}><Icon size={18} />{label}{count[id] > 0 && <span className="count num">{count[id]}</span>}</button>)}
        <div style={{ marginTop: 'auto' }}><p className="small cut" style={{ padding: '0 12px 6px' }}>{admin.name || 'Admin'}</p><button className="nav" onClick={() => signOut(auth)}><LogOut size={18} />Log out</button></div>
      </nav>
      <main className="main">{isSimulated(shared.orders) ? <div className="note warn row between wrap" role="note"><span><b>Simulated trial data.</b> These sample orders show how KhetFlow works. They are not real sales.</span>{trial && <button type="button" className="btn small line" onClick={hideTrial}>Back to real orders</button>}</div>
        : page === 'home' && <div className="row" style={{ justifyContent: 'flex-end' }}><button type="button" className="btn small line" disabled={loadingTrial} onClick={showTrial}>{loadingTrial ? 'Loading…' : 'Show simulated trial'}</button></div>}<Page key={`${page}${trial ? '-trial' : ''}`} {...shared} /></main>
      <nav className="tabbar" aria-label="Main">{nav.map(([id, label, Icon]) => <button key={id} aria-current={page === id ? 'page' : undefined} onClick={() => open(id)}><Icon size={20} />{label}{count[id] > 0 && <span className="count num">{count[id]}</span>}</button>)}</nav>
    </div>
  );
}
