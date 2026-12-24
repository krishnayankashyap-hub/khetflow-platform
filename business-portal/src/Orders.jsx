import { useEffect, useState } from 'react';
import * as firestore from 'firebase/firestore';
import { ArrowLeft, ArrowLeftRight, ChevronDown, ChevronRight, Download, Milestone, Phone, Star } from 'lucide-react';
import { stopNamed, VEHICLE_NAMES } from '../../shared/highway.js';
import { arrivals, clockTime } from '../../shared/live.js';
import { unpackRoute } from '../../shared/geoRouting.js';
import TripMap from '../../shared/ui/TripMap.jsx';
import useTruck from '../../shared/ui/useTruck.js';
import { callApi, rupees, toMs, whenText } from '../../shared/api.js';
import { amountText, gradeText, toSacks, isActiveOrder, orderCode, ORDER_STATUS as S, paymentLabel } from '../../shared/orderRules.js';
import { clock, Dialog, Empty, StatusBadge, Timeline, toast, useAction, useCountdown } from '../../shared/ui/kit.jsx';
import { auth, db } from './firebase/config';
import GradeShares from './GradeShares.jsx';
import HeapReport from './HeapReport.jsx';
import { payCheckout } from './razorpay.js';
import { ComplaintForm } from './Support.jsx';

const { doc, onSnapshot } = firestore;
const names = (o) => o.items.map((i) => i.name).join(', ');

function downloadCsv(orders) {
  // A leading quote stops spreadsheet apps from running a cell as a formula.
  const cell = (v) => { const s = String(v ?? ''); return `"${(/^[=+\-@\t]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`; };
  const rows = [['Order', 'Date', 'Farm', 'Produce', 'Kg', 'Produce Rs', 'Delivery Rs', 'Total Rs', 'Cost per kg', 'Status', 'Payment'],
    ...orders.map((o) => [orderCode(o.id), new Date(toMs(o.createdAt)).toLocaleDateString('en-IN'), o.farmName, names(o), o.totalKg, o.produceValue, o.deliveryFee, o.totalAmount, o.landed?.perKg, o.status, paymentLabel(o.payment)])];
  const url = URL.createObjectURL(new Blob([`\ufeff${rows.map((r) => r.map(cell).join(',')).join('\n')}`], { type: 'text/csv' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: 'khetflow-orders.csv' });
  a.click();
  URL.revokeObjectURL(url);
}

const STEPS = [[S.PLACED, 'Placed'], [S.CONFIRMED, 'Packing'], [S.READY, 'Packed'], [S.PICKED_UP, 'On the way'], [S.DELIVERED, 'Delivered'], [S.ASSIGNED, ''], [S.COMPLETED, '']];
const stepOf = (status) => ({ [S.PLACED]: 0, [S.CONFIRMED]: 1, [S.READY]: 2, [S.ASSIGNED]: 2, [S.PICKED_UP]: 3, [S.DELIVERED]: 4, [S.COMPLETED]: 4 })[status] ?? -1;

function headline(o, truck, left) {
  const soon = truck?.minutes != null && !truck.old && !(o.status === S.PICKED_UP && o.relay?.state === 'planned') ? truck.minutes : null;
  const vehicle = VEHICLE_NAMES[o.vehicleType] || 'driver';
  if (o.highway) {
    const to = o.highway.to;
    if (o.status === S.READY) return 'Packed. Finding a vehicle on this road';
    if (o.status === S.ASSIGNED) return soon === null ? `A ${vehicle} is coming for your sacks` : `The ${vehicle} reaches the farmer in ${soon} min`;
    if (o.status === S.PICKED_UP) return soon === null ? `On the way to ${to}` : soon < 2 ? `Your sacks are at ${to} now` : `At ${to} in ${soon} min`;
    if (o.status === S.DELIVERED) return 'Collected. Please check the goods';
  }
  if (o.selfDelivery && o.status === S.ASSIGNED) return 'Packed. The farmer brings it to you';
  if (o.selfDelivery && o.status === S.PICKED_UP && soon === null) return 'The farmer is on the way';
  return {
    [S.AWAITING_PAYMENT]: 'Waiting for your payment',
    [S.PLACED]: left > 0 ? 'Waiting for the farmer' : 'The farmer did not answer in time',
    [S.CONFIRMED]: 'The farmer is packing your order',
    [S.READY]: 'Packed. Finding a driver',
    [S.ASSIGNED]: soon === null ? 'The driver is going to the farm' : soon < 1 ? 'The driver is at the farm' : `The driver reaches the farm in ${soon} min`,
    [S.PICKED_UP]: soon === null ? 'On the way to your kitchen' : soon < 2 ? 'Arriving now' : `Arriving in ${soon} min`,
    [S.DELIVERED]: 'Delivered. Please check the goods',
    [S.COMPLETED]: 'Order complete',
    [S.CANCELLED]: 'Order cancelled',
    [S.EXPIRED]: 'Order closed'
  }[o.status] || 'Order';
}

function Detail({ order: o, profile, onBack, reorder }) {
  const [code, setCode] = useState('');
  const [dialog, setDialog] = useState('');
  const [rating, setRating] = useState(5);
  const [passId, setPassId] = useState('');
  const [busy, run] = useAction();
  const left = useCountdown(toMs(o.respondBy));
  const showCode = [S.ASSIGNED, S.PICKED_UP].includes(o.status);
  const moving = showCode;
  const truck = useTruck({ firestore, db, riderId: o.riderId, orderId: o.id, on: moving });
  useEffect(() => (showCode ? onSnapshot(doc(db, 'orders', o.id, 'codes', 'business'), (s) => setCode(s.data()?.code || ''), () => setCode('')) : undefined), [showCode, o.id]);
  useEffect(() => { if (left === 0 && toMs(o.respondBy) && toMs(o.respondBy) < Date.now()) callApi(auth, 'orders', { action: 'sweep' }).catch(() => {}); }, [left, o.respondBy]);
  const when = arrivals(o, truck);
  const stop = o.highway && stopNamed(o.highway.to);
  const step = (action, done, extra) => run(async () => { await callApi(auth, 'orders', { action, orderId: o.id, ...extra }); setDialog(''); }, done);
  const reason = o.events?.at(-1)?.reason;

  return (
    <section className="card pad stack order-detail">
      {isActiveOrder(o) && ![S.AWAITING_PAYMENT, S.PLACED].includes(o.status) && o.farmCoords && o.destCoords && (
        <div className="track-map"><TripMap road={o.routeText ? unpackRoute(o.routeText) : []} start={o.farmCoords} end={o.destCoords} trucks={truck ? [{ id: o.riderId, coords: truck.coords, old: truck.old, title: o.riderName }] : []} note={!moving ? '' : !truck ? 'The driver has not shared a location yet' : truck.old ? 'The driver’s phone is out of reach' : ''} height="100%" /></div>
      )}
      <button type="button" className="back" onClick={onBack} aria-label="All orders"><ArrowLeft size={20} /></button>
      <div className="track-head">
        <div className="grow"><h2>{headline(o, truck, left)}</h2><p className="muted">{names(o)}, {o.items.length === 1 ? amountText(o.items[0]) : `${o.totalKg} kg`} from {o.farmName}</p></div>
        <span className="small muted num">#{orderCode(o.id)}</span>
      </div>
      {STEPS.some(([s]) => s === o.status) && <ol className="track-steps">{STEPS.slice(0, 5).map(([s, label], i) => <li key={s} className={i < stepOf(o.status) ? 'done' : i === stepOf(o.status) ? 'done now' : ''}><i />{label}</li>)}</ol>}
      {when.kitchen && <div className="times">{when.farm && <div><small>Vehicle at the farmer</small><b className="num">{clockTime(when.farm.at)}</b></div>}<div className="main-time"><small>{o.highway ? `Your sacks at ${o.highway.to}` : 'At your kitchen'}</small><b className="num">{clockTime(when.kitchen.at)}</b><span className="num">{when.kitchen.minutes < 180 ? `in ${when.kitchen.minutes} min` : ''}{when.kitchen.live ? ', live' : ', planned'}</span></div></div>}
      {o.simulated && <div className="note row between wrap"><span><b>Sample order.</b> Nothing is really delivered or paid.</span>{showCode && o.farmerId.startsWith('sample-') && <button type="button" className="btn small line" disabled={busy} onClick={() => run(() => callApi(auth, 'orders', { action: 'sample_next', orderId: o.id }))}>{o.status === S.ASSIGNED ? 'Let the farmer start' : 'Let the sacks arrive'}</button>}</div>}
      {o.highway && isActiveOrder(o) && <div className="collect"><Milestone size={19} /><span className="grow"><b>Collect at {o.deliveryAddress}</b><small>{o.highway.kitchenKm} km from you. The vehicle waits 10 minutes at most.</small></span>{stop && <a className="link" href={`https://www.google.com/maps/dir/?api=1&destination=${stop.coords.join(',')}`} target="_blank" rel="noopener noreferrer">Show the way</a>}</div>}
      {o.relay && <p className="small muted relay-line"><ArrowLeftRight size={15} /> {o.relay.state === 'handed' ? `Changed vehicle at ${o.relay.stop.name}. ${o.relay.second.riderName} has your sacks.` : `Your sacks change vehicle at ${o.relay.stop.name}, from ${o.relay.first.riderName} to ${o.relay.second.riderName}.`}</p>}
      {o.riderName && isActiveOrder(o) && <div className="rider-row"><span className="face" aria-hidden="true">{o.riderName[0]}</span><div className="grow"><h3>{o.riderName}</h3><p className="small muted">{VEHICLE_NAMES[o.vehicleType] ? `Your driver, ${VEHICLE_NAMES[o.vehicleType]}` : o.selfDelivery ? 'Your farmer' : 'Your driver'}</p></div>{showCode && code && <div className="code-box"><small>Delivery code</small><b className="num">{code}</b></div>}{o.riderPhone && <a className="call" href={`tel:${o.riderPhone}`} aria-label={`Call ${o.riderName}`}><Phone size={18} /></a>}</div>}
      {showCode && code && <p className="small muted">Tell the code to the driver only when {o.highway ? 'you have the sacks' : 'the goods are in your kitchen'}.</p>}
      {o.status === S.AWAITING_PAYMENT && <div className="note warn row between wrap"><span>{left ? <>Pay within <b className="num">{clock(left)}</b> to keep this stock.</> : 'The time to pay is over.'}</span>{left > 0 && <button className="btn small" disabled={busy} onClick={() => run(() => payCheckout(auth, o.checkoutId, profile), 'Payment verified.')}>Pay {rupees(o.totalAmount)}</button>}</div>}
      {o.status === S.PLACED && left > 0 && <div className="note">The farmer has <b className="num">{clock(left)}</b> to accept. If they do not, the order closes{o.payment.method === 'online' ? ' and your money is refunded' : ''}.</div>}
      {o.status === S.DELIVERED && <div className="note warn stack tight"><b>Check the goods, then confirm.</b><span>The farmer is paid only after you confirm.</span><div className="row wrap"><button className="btn small" onClick={() => setDialog('confirm')}>Goods are fine</button><button className="btn line small" onClick={() => setDialog('problem')}>Report a problem</button></div></div>}
      {[S.CANCELLED, S.EXPIRED].includes(o.status) && <div className="note bad">{o.status === S.EXPIRED ? 'This order was not accepted or paid in time.' : `This order was cancelled${reason ? `: ${reason}` : '.'}`}</div>}
      {o.complaintOpen && <div className="note warn">We are looking into your complaint about this order.</div>}

      <details className="fold" open={!isActiveOrder(o) || window.innerWidth > 860}><summary>Order details <b className="num">{rupees(o.totalAmount)}</b><ChevronDown size={17} className="turn" /></summary><div className="stack">
      {o.legacy && !o.events?.length ? <p className="small muted">This order was made in the old app, so its steps were not recorded.</p> : <Timeline order={o} />}

      <div className="bill num">
        {o.items.map((i) => <div key={i.listingId || i.name}><span>{i.name}, {i.mix ? 'whole sacks' : gradeText(i)}: {amountText(i)} × {rupees(i.pricePerKg)}</span><span>{rupees(i.kg * i.pricePerKg)}</span></div>)}
        <div><span>Delivery{o.highway ? ' (Highway)' : o.pooled ? ' (Milk Run)' : ''}, {o.distanceKm} km</span><span>{rupees(o.deliveryFee)}</span></div>
        <div className="total"><span>Total</span><span>{rupees(o.totalAmount)}</span></div>
        <div className="small muted"><span>{paymentLabel(o.payment)}</span>{o.landed && <span>{rupees(o.landed.perKg)}/kg landed</span>}</div>
      </div>
      {o.items.filter((i) => i.heapPass).map((i) => <div key={i.listingId} className="stack tight">{i.mix && <GradeShares mix={i.mix} kg={i.kg} />}<button className="btn line small" style={{ justifySelf: 'start' }} onClick={() => setPassId(i.heapPass)}>Heap Pass report: {i.name}</button></div>)}
      {passId && <HeapReport key={passId} id={passId} onClose={() => setPassId('')} />}
      <p className="small muted">{o.highway ? 'Collect at' : 'Deliver to'}: {o.deliveryAddress}</p>
      </div></details>
      <div className="row wrap">
        {o.farmerPhone && isActiveOrder(o) && <a className="btn line small" href={`tel:${o.farmerPhone}`}><Phone size={15} /> Call farm</a>}
        {!isActiveOrder(o) && <button className="btn line small" onClick={() => reorder(o)}>Order again</button>}
        {o.status !== S.DELIVERED && <button className="btn line small" onClick={() => setDialog('problem')}>Report a problem</button>}
        {[S.AWAITING_PAYMENT, S.PLACED, S.CONFIRMED, S.READY].includes(o.status) && <button className="btn bad line small" onClick={() => setDialog('cancel')}>Cancel order</button>}
      </div>

      {dialog === 'confirm' && <Dialog title="Confirm you received the goods" onClose={() => setDialog('')}>
        <p>{o.totalKg} kg of {names(o)} from {o.farmName}. This closes the order and releases the farmer's payment.</p>
        <div><p className="small strong">Rate the quality</p><div className="stars" role="group" aria-label="Rating">{[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" aria-label={`${n} stars`} aria-pressed={rating === n} className={n <= rating ? 'on' : ''} onClick={() => setRating(n)}><Star size={30} fill="currentColor" strokeWidth={0} /></button>)}</div></div>
        <button className="btn" disabled={busy} onClick={() => step('confirm_receipt', 'Thank you. The order is complete.', { rating })}>Confirm receipt</button>
      </Dialog>}
      {dialog === 'cancel' && <Dialog title="Cancel this order?" onClose={() => setDialog('')}>
        <p>The stock goes back to the farmer.{o.payment.state === 'ESCROW_LOCKED' ? ' Your payment will be refunded.' : ''}</p>
        <div className="row"><button className="btn line" onClick={() => setDialog('')}>Keep order</button><button className="btn bad" disabled={busy} onClick={() => step('cancel', 'Order cancelled.', { reason: 'Cancelled by the kitchen' })}>Cancel order</button></div>
      </Dialog>}
      {dialog === 'problem' && <Dialog title="Report a problem" onClose={() => setDialog('')}><ComplaintForm orderId={o.id} onDone={() => { setDialog(''); toast('We have received your complaint. You can follow it in Support.'); }} /></Dialog>}
    </section>
  );
}

export default function Orders({ orders, profile, listings, setKg, go, openId, setOpenId }) {
  const [tab, setTab] = useState('active');
  const running = orders.filter(isActiveOrder).length;
  const shown = orders.filter((o) => (tab === 'active') === isActiveOrder(o));
  const open = orders.find((o) => o.id === openId);
  const completed = orders.filter((o) => o.status === S.COMPLETED);
  const month = new Date(); month.setDate(1); month.setHours(0, 0, 0, 0);
  const thisMonth = completed.filter((o) => toMs(o.createdAt) >= month.getTime());
  const saved = completed.filter((o) => o.landed?.mandiPerKg).reduce((s, o) => s + (o.landed.mandiPerKg - o.landed.perKg) * o.totalKg, 0);
  // The order keeps no photo, so the lot's own photo is used while it is still on sale.
  const pic = (o) => o.items.map((i) => listings.find((l) => l.id === i.listingId)?.image || listings.find((l) => l.name === i.name)?.image).find(Boolean);
  const reorder = (o) => {
    const found = o.items.map((i) => ({ i, l: listings.find((l) => l.id === i.listingId) || listings.find((l) => l.name === i.name && l.grade === i.grade) })).filter((x) => x.l);
    if (!found.length) return toast('These products are not listed right now.', 'bad');
    found.forEach(({ i, l }) => setKg(l.id, toSacks(Math.min(i.kg, l.quantity), l)));
    return go('cart');
  };
  return (
    <>
      <div className="page-head"><h1>Orders</h1>{orders.length > 0 && <button className="btn line small" onClick={() => downloadCsv(orders)}><Download size={16} /> Download</button>}</div>
      <dl className="stats three"><div><dt>In progress</dt><dd>{running}</dd></div><div><dt>This month</dt><dd>{rupees(thisMonth.reduce((s, o) => s + o.totalAmount, 0))}</dd></div><div><dt>{saved >= 0 ? 'Saved vs mandi' : 'Paid above mandi'}</dt><dd>{rupees(Math.abs(Math.round(saved)))}</dd></div></dl>
      <div className="switch" role="group" aria-label="Which orders">{[['active', 'In progress'], ['done', 'Finished']].map(([id, label]) => <button key={id} type="button" aria-pressed={tab === id} onClick={() => { setTab(id); setOpenId(''); }}>{label}</button>)}</div>
      {!shown.length && !open ? <div className="card"><Empty title={tab === 'active' ? 'No orders in progress' : 'No orders yet'}><button className="btn" onClick={() => go('market')}>Go to market</button></Empty></div> : (
        <div className={`orders ${open ? 'open' : ''}`}>
          <div className="card order-list" style={{ overflow: 'hidden' }}>{shown.map((o) => <button key={o.id} className="order-item" aria-current={o.id === openId} onClick={() => setOpenId(o.id)}><span className="order-pic">{pic(o) ? <img src={pic(o)} alt="" /> : names(o)[0]}</span><span className="grow"><span className="row between"><b className="cut">{names(o)}</b><b className="num">{rupees(o.totalAmount)}</b></span><span className="small muted cut">{o.farmName}, {o.totalKg} kg, {whenText(o.createdAt)}</span>{isActiveOrder(o) && stepOf(o.status) >= 0 && <span className="mini" aria-hidden="true">{[0, 1, 2, 3, 4].map((i) => <i key={i} className={i <= stepOf(o.status) ? 'on' : ''} />)}</span>}<StatusBadge status={o.status} /></span><ChevronRight size={18} className="muted" /></button>)}</div>
          {open ? <Detail key={open.id} order={open} profile={profile} onBack={() => setOpenId('')} reorder={reorder} /> : <div className="card order-detail"><Empty title="Choose an order"><p>Its steps, payment and contacts appear here.</p></Empty></div>}
        </div>
      )}
    </>
  );
}
