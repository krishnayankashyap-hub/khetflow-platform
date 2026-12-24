import { useEffect, useMemo, useState } from 'react';
import { signOut } from 'firebase/auth';
import * as firestore from 'firebase/firestore';
import { BellOff, BellRing, ChevronDown, IndianRupee, LifeBuoy, MapPin, Package, Search, ShoppingCart, Store, UserRound } from 'lucide-react';
import { disableAlerts, enableAlerts } from '../../shared/alerts.js';
import { callApi, fetchMandi, toMs } from '../../shared/api.js';
import { VEHICLE_NAMES } from '../../shared/highway.js';
import { clockTime } from '../../shared/live.js';
import { isActiveOrder, isListingLive, normalizeOrder, sackCount, toSacks } from '../../shared/orderRules.js';
import { toast } from '../../shared/ui/kit.jsx';
import Arrivals from '../../shared/ui/Arrivals.jsx';
import Mark from '../../shared/ui/Mark.jsx';
import { useAlertState } from '../../shared/ui/useAlerts.js';
import Account from './Account.jsx';
import Checkout from './Checkout.jsx';
import { auth, db } from './firebase/config';
import Market from './Market.jsx';
import Orders from './Orders.jsx';
import Prices from './Prices.jsx';
import Support from './Support.jsx';

const { collection, doc, onSnapshot, query, where } = firestore;
const STORE = { doc, onSnapshot };

// The words of the "truck is coming" cards.
function arrivalWords(kind, o, minutes) {
  const v = VEHICLE_NAMES[o.vehicleType] || 'driver';
  const what = `${o.items.map((i) => i.name).join(', ')}, ${sackCount(o.items)} ${sackCount(o.items) === 1 ? 'sack' : 'sacks'}`;
  const where_ = o.highway ? o.deliveryAddress : 'your kitchen';
  const at = o.times?.drop ? `About ${clockTime(toMs(o.times.drop))} at ${where_}` : `On the way to ${where_}`;
  return {
    found: { title: `A ${v} brings your sacks`, body: `${what}. ${at}` },
    moving: { title: `Picked up: ${what}`, body: at },
    soon: { title: o.highway ? `Your sacks reach ${o.highway.to} in ${minutes} min` : `Arriving in ${minutes} min`, body: o.highway ? `Collect ${what} at the ${where_}` : what },
    here: { title: o.highway ? `The ${v} is at ${o.highway.to} now` : `The ${v} is at your kitchen`, body: `Tell your 4-digit code when you have ${what}` }
  }[kind];
}

function Sound() {
  const on = useAlertState() === 'on';
  return <button type="button" className={`sound ${on ? 'on' : ''}`} aria-pressed={on} title={on ? 'Sound is on' : 'Turn on arrival sound'} aria-label={on ? 'Sound is on' : 'Turn on arrival sound'} onClick={() => (on ? disableAlerts() : enableAlerts())}>{on ? <BellRing size={18} /> : <BellOff size={18} />}</button>;
}

const NAV = [['market', 'Market', Store], ['orders', 'Orders', Package], ['prices', 'Mandi prices', IndianRupee], ['support', 'Help', LifeBuoy], ['account', 'Account', UserRound]];

function readCart(uid) {
  try { return JSON.parse(localStorage.getItem(`kf_cart_${uid}`)) || {}; } catch { return {}; }
}

// The shape of the page while the market is loading.
const Skeleton = () => <div className="store" role="status" aria-label="Loading"><div className="top-bar"><div className="top-in"><Mark size={30} /></div></div><div className="main"><div className="market">{Array.from({ length: 8 }, (_, i) => <div key={i} className="ghost" />)}</div></div></div>;

export default function Desk({ user }) {
  const [page, setPageNow] = useState('market');
  const [search, setSearch] = useState('');
  const [profile, setProfile] = useState(undefined);
  const [waited, setWaited] = useState(false);
  const [listings, setListings] = useState(null);
  const [orders, setOrders] = useState(null);
  const [complaints, setComplaints] = useState([]);
  const [mandi, setMandi] = useState(null);
  const [payConfig, setPayConfig] = useState({ online: false, testMode: false });
  const [cart, setCart] = useState(() => readCart(user.uid));
  const [openOrder, setOpenOrder] = useState('');
  const setPage = (id) => { setPageNow(id); window.scrollTo({ top: 0 }); };

  useEffect(() => {
    const lost = (what) => (err) => { console.error(what, err); toast(`${what} could not be loaded. Please refresh.`, 'bad'); };
    const rows = (snap) => snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    const newest = (a, b) => toMs(b.createdAt) - toMs(a.createdAt);
    const stops = [
      onSnapshot(doc(db, 'businesses', user.uid), (s) => setProfile(s.data() || null), lost('Your profile')),
      onSnapshot(query(collection(db, 'listings'), where('status', '==', 'active')), (s) => setListings(rows(s).filter((l) => l.sackKg > 0 && isListingLive(l))), lost('The market')),
      onSnapshot(query(collection(db, 'orders'), where('businessId', '==', user.uid)), (s) => setOrders(rows(s).map(normalizeOrder).sort(newest)), lost('Your orders')),
      onSnapshot(query(collection(db, 'complaints'), where('uid', '==', user.uid)), (s) => setComplaints(rows(s).sort(newest)), lost('Your complaints'))
    ];
    callApi(null, 'payments', { action: 'config' }).then(setPayConfig).catch(() => {});
    return () => stops.forEach((stop) => stop());
  }, [user.uid]);

  // Right after sign-up the profile is still being saved, so a missing profile is only reported after a while.
  useEffect(() => { const id = setTimeout(() => setWaited(true), 6000); return () => clearTimeout(id); }, []);

  const place = profile?.address;
  useEffect(() => { if (place !== undefined) fetchMandi(place).then(setMandi).catch(() => {}); }, [place]);
  useEffect(() => { try { localStorage.setItem(`kf_cart_${user.uid}`, JSON.stringify(cart)); } catch { /* private mode */ } }, [cart, user.uid]);

  // The cart keeps only ids and weights. Prices and stock always come from the live listing.
  const lines = useMemo(() => Object.entries(cart).map(([id, kg]) => ({ listing: listings?.find((l) => l.id === id), id, kg })).filter((l) => l.listing).map((l) => ({ ...l, kg: toSacks(Math.min(l.kg, l.listing.quantity), l.listing) })), [cart, listings]);
  const setKg = (id, kg) => setCart((c) => {
    const next = { ...c };
    if (kg > 0) next[id] = kg; else delete next[id];
    return next;
  });

  if (profile === undefined || (profile === null && !waited) || !listings || !orders) return <Skeleton />;
  if (!profile) return <div className="center"><div className="card pad stack"><h2>This login is not a business account</h2><p>Please log in with a business account, or create one.</p><button className="btn" onClick={() => signOut(auth)}>Log out</button></div></div>;

  const active = orders.filter(isActiveOrder);
  const count = { cart: lines.length, orders: active.length, support: complaints.filter((c) => c.status !== 'resolved' && c.messages?.at(-1)?.from === 'admin').length };
  const showOrder = (id) => { setOpenOrder(id); setPage('orders'); };
  const shared = { user, profile, listings, orders, complaints, mandi, payConfig, lines, setKg, setCart, go: setPage, showOrder, search, setSearch };
  const seek = (v) => { setSearch(v); if (page !== 'market') setPage('market'); };
  const badge = (id) => count[id] > 0 && <b className="dot num">{count[id]}</b>;

  return (
    <div className={`store at-${page}`}>
      <header className="top-bar">
        <div className="top-in">
          <button type="button" className="logo" onClick={() => setPage('market')} aria-label="KhetFlow, go to the market"><Mark size={30} /><span>KhetFlow<small>for Business</small></span></button>
          <button type="button" className="place" onClick={() => setPage('account')}><MapPin size={18} /><span><small>Deliver to</small><b className="cut">{profile.address || 'Add your address'}</b></span><ChevronDown size={16} /></button>
          <Sound />
          <button type="button" className="me" onClick={() => setPage('account')} aria-label="Account">{(profile.businessName || 'K')[0]}</button>
          <label className="seek"><Search size={19} /><input type="search" placeholder="Search onions, a farm or a town" aria-label="Search the market" value={search} onChange={(e) => seek(e.target.value)} /></label>
          <nav aria-label="Main">
            {NAV.map(([id, label, Icon]) => <button key={id} type="button" aria-current={page === id ? 'page' : undefined} onClick={() => setPage(id)}><Icon size={19} /><span>{label}</span>{badge(id)}</button>)}
            <button type="button" className="cart-btn" aria-current={page === 'cart' ? 'page' : undefined} onClick={() => setPage('cart')}><ShoppingCart size={19} /><span>Cart</span>{badge('cart')}</button>
          </nav>
        </div>
      </header>
      <Arrivals orders={orders} side="kitchen" firestore={STORE} db={db} words={arrivalWords} onOpen={showOrder} />
      <main className="main">
        {orders.length > 0 && orders.every((x) => x.simulated) && <p className="note warn simulated"><b>Simulated trial data.</b> Sample orders, not real sales.</p>}
        {page === 'market' && <Market {...shared} />}
        {page === 'cart' && <Checkout {...shared} />}
        {page === 'orders' && <Orders {...shared} openId={openOrder} setOpenId={setOpenOrder} />}
        {page === 'prices' && <Prices {...shared} />}
        {page === 'support' && <Support {...shared} />}
        {page === 'account' && <Account {...shared} />}
      </main>
      <nav className="tabbar" aria-label="Main">
        {[NAV[0], ['cart', 'Cart', ShoppingCart], NAV[1], ['prices', 'Prices', IndianRupee], NAV[4]].map(([id, label, Icon]) => <button key={id} aria-current={page === id ? 'page' : undefined} onClick={() => setPage(id)}><Icon size={22} />{label}{count[id] > 0 && <span className="count num">{count[id]}</span>}</button>)}
      </nav>
    </div>
  );
}
