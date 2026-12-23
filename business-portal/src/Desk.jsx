import { useEffect, useMemo, useState } from 'react';
import { signOut } from 'firebase/auth';
import { collection, doc, onSnapshot, query, where } from 'firebase/firestore';
import { IndianRupee, Leaf, LifeBuoy, LogOut, Package, ShoppingCart, Store, UserRound } from 'lucide-react';
import { callApi, fetchMandi, toMs } from '../../shared/api.js';
import { isActiveOrder, isListingLive, normalizeOrder } from '../../shared/orderRules.js';
import { Loading, toast } from '../../shared/ui/kit.jsx';
import Account from './Account.jsx';
import Checkout from './Checkout.jsx';
import { auth, db } from './firebase/config';
import Market from './Market.jsx';
import Orders from './Orders.jsx';
import Prices from './Prices.jsx';
import Support from './Support.jsx';

const NAV = [['market', 'Market', Store], ['cart', 'Cart', ShoppingCart], ['orders', 'Orders', Package], ['prices', 'Mandi prices', IndianRupee], ['support', 'Support', LifeBuoy], ['account', 'Account', UserRound]];

function readCart(uid) {
  try { return JSON.parse(localStorage.getItem(`kf_cart_${uid}`)) || {}; } catch { return {}; }
}

export default function Desk({ user }) {
  const [page, setPage] = useState('market');
  const [profile, setProfile] = useState(undefined);
  const [waited, setWaited] = useState(false);
  const [listings, setListings] = useState(null);
  const [orders, setOrders] = useState(null);
  const [complaints, setComplaints] = useState([]);
  const [mandi, setMandi] = useState(null);
  const [payConfig, setPayConfig] = useState({ online: false, testMode: false });
  const [cart, setCart] = useState(() => readCart(user.uid));
  const [openOrder, setOpenOrder] = useState('');

  useEffect(() => {
    const lost = (what) => (err) => { console.error(what, err); toast(`${what} could not be loaded. Please refresh.`, 'bad'); };
    const rows = (snap) => snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    const newest = (a, b) => toMs(b.createdAt) - toMs(a.createdAt);
    const stops = [
      onSnapshot(doc(db, 'businesses', user.uid), (s) => setProfile(s.data() || null), lost('Your profile')),
      onSnapshot(query(collection(db, 'listings'), where('status', '==', 'active')), (s) => setListings(rows(s).filter(isListingLive)), lost('The market')),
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
  const lines = useMemo(() => Object.entries(cart).map(([id, kg]) => ({ listing: listings?.find((l) => l.id === id), id, kg })).filter((l) => l.listing).map((l) => ({ ...l, kg: Math.min(l.kg, l.listing.quantity) })), [cart, listings]);
  const setKg = (id, kg) => setCart((c) => {
    const next = { ...c };
    if (kg > 0) next[id] = kg; else delete next[id];
    return next;
  });

  if (profile === undefined || (profile === null && !waited) || !listings || !orders) return <Loading />;
  if (!profile) return <div className="center"><div className="card pad stack"><h2>This login is not a business account</h2><p>Please log in with a business account, or create one.</p><button className="btn" onClick={() => signOut(auth)}>Log out</button></div></div>;

  const active = orders.filter(isActiveOrder);
  const count = { cart: lines.length, orders: active.length, support: complaints.filter((c) => c.status !== 'resolved' && c.messages?.at(-1)?.from === 'admin').length };
  const showOrder = (id) => { setOpenOrder(id); setPage('orders'); };
  const shared = { user, profile, listings, orders, complaints, mandi, payConfig, lines, setKg, setCart, go: setPage, showOrder };

  return (
    <div className="shell">
      <nav className="side" aria-label="Main">
        <div className="brand"><i><Leaf size={18} /></i><span>KhetFlow<small>for Business</small></span></div>
        {NAV.map(([id, label, Icon]) => <button key={id} className="nav" aria-current={page === id ? 'page' : undefined} onClick={() => setPage(id)}><Icon size={18} />{label}{count[id] > 0 && <span className="count num">{count[id]}</span>}</button>)}
        <div style={{ marginTop: 'auto' }}>
          <div className="small" style={{ padding: '0 12px 8px', color: '#9db8a9' }}><div className="cut" style={{ color: '#fff', fontWeight: 600 }}>{profile.businessName}</div>{profile.verified ? 'Verified business' : 'Verification pending'}</div>
          <button className="nav" onClick={() => signOut(auth)}><LogOut size={18} />Log out</button>
        </div>
      </nav>
      <main className="main">
        {page === 'market' && <Market {...shared} />}
        {page === 'cart' && <Checkout {...shared} />}
        {page === 'orders' && <Orders {...shared} openId={openOrder} setOpenId={setOpenOrder} />}
        {page === 'prices' && <Prices {...shared} />}
        {page === 'support' && <Support {...shared} />}
        {page === 'account' && <Account {...shared} />}
      </main>
      <nav className="tabbar" aria-label="Main">
        {NAV.map(([id, label, Icon]) => <button key={id} aria-current={page === id ? 'page' : undefined} onClick={() => setPage(id)}><Icon size={20} />{label.replace('Mandi prices', 'Prices')}{count[id] > 0 && <span className="count num">{count[id]}</span>}</button>)}
      </nav>
    </div>
  );
}
