import { useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { ArrowLeft, Download, Phone } from 'lucide-react';
import { callApi, rupees, toMs, whenText } from '../../shared/api.js';
import { isActiveOrder, orderCode, ORDER_STATUS as S, paymentLabel } from '../../shared/orderRules.js';
import { clock, Dialog, Empty, StatusBadge, Timeline, toast, useAction, useCountdown } from '../../shared/ui/kit.jsx';
import { auth, db } from './firebase/config';
import { payCheckout } from './razorpay.js';
import { ComplaintForm } from './Support.jsx';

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

function Detail({ order: o, profile, onBack, reorder }) {
  const [code, setCode] = useState('');
  const [dialog, setDialog] = useState('');
  const [rating, setRating] = useState(5);
  const [busy, run] = useAction();
  const left = useCountdown(toMs(o.respondBy));
  const showCode = [S.ASSIGNED, S.PICKED_UP].includes(o.status);
  useEffect(() => (showCode ? onSnapshot(doc(db, 'orders', o.id, 'codes', 'business'), (s) => setCode(s.data()?.code || ''), () => setCode('')) : undefined), [showCode, o.id]);
  useEffect(() => { if (left === 0 && toMs(o.respondBy) && toMs(o.respondBy) < Date.now()) callApi(auth, 'orders', { action: 'sweep' }).catch(() => {}); }, [left, o.respondBy]);
  const step = (action, done, extra) => run(async () => { await callApi(auth, 'orders', { action, orderId: o.id, ...extra }); setDialog(''); }, done);
  const reason = o.events?.at(-1)?.reason;

  return (
    <section className="card pad stack order-detail">
      <button className="btn line small back" onClick={onBack} style={{ justifySelf: 'start' }}><ArrowLeft size={15} /> All orders</button>
      <div className="row between wrap top"><div><h2>{names(o)} · {o.totalKg} kg</h2><p className="small muted">#{orderCode(o.id)} · {o.farmName} · {whenText(o.createdAt)}</p></div><StatusBadge status={o.status} /></div>

      {o.status === S.AWAITING_PAYMENT && <div className="note warn row between wrap"><span>{left ? <>Pay within <b className="num">{clock(left)}</b> to keep this stock.</> : 'The time to pay is over.'}</span>{left > 0 && <button className="btn small" disabled={busy} onClick={() => run(() => payCheckout(auth, o.checkoutId, profile), 'Payment verified.')}>Pay {rupees(o.totalAmount)}</button>}</div>}
      {o.status === S.PLACED && left > 0 && <div className="note">The farmer has <b className="num">{clock(left)}</b> to accept. If they do not, the order closes{o.payment.method === 'online' ? ' and your money is refunded' : ''}.</div>}
      {showCode && code && <div className="note good"><p>Tell this code to the rider only when the goods are in your kitchen.</p><p className="code">{code}</p></div>}
      {o.status === S.DELIVERED && <div className="note warn stack tight"><b>Check the goods, then confirm.</b><span>The farmer is paid only after you confirm.</span><div className="row wrap"><button className="btn small" onClick={() => setDialog('confirm')}>Goods are fine</button><button className="btn line small" onClick={() => setDialog('problem')}>Report a problem</button></div></div>}
      {[S.CANCELLED, S.EXPIRED].includes(o.status) && <div className="note bad">{o.status === S.EXPIRED ? 'This order was not accepted or paid in time.' : `This order was cancelled${reason ? `: ${reason}` : '.'}`}</div>}
      {o.complaintOpen && <div className="note warn">We are looking into your complaint about this order.</div>}

      {o.legacy && !o.events?.length ? <p className="small muted">This order was made in the old app, so its steps were not recorded.</p> : <Timeline order={o} />}

      <div className="bill num">
        {o.items.map((i) => <div key={i.listingId || i.name}><span>{i.name}, Grade {i.grade}: {i.kg} kg × {rupees(i.pricePerKg)}</span><span>{rupees(i.kg * i.pricePerKg)}</span></div>)}
        <div><span>Delivery{o.pooled ? ' (Milk Run)' : ''}, {o.distanceKm} km</span><span>{rupees(o.deliveryFee)}</span></div>
        <div className="total"><span>Total</span><span>{rupees(o.totalAmount)}</span></div>
        <div className="small muted"><span>{paymentLabel(o.payment)}</span>{o.landed && <span>{rupees(o.landed.perKg)}/kg landed</span>}</div>
      </div>
      <p className="small muted">Deliver to: {o.deliveryAddress}</p>
      <div className="row wrap">
        {o.riderPhone && isActiveOrder(o) && <a className="btn line small" href={`tel:${o.riderPhone}`}><Phone size={15} /> Call {o.riderName || 'rider'}</a>}
        {o.farmerPhone && isActiveOrder(o) && <a className="btn line small" href={`tel:${o.farmerPhone}`}><Phone size={15} /> Call farm</a>}
        {!isActiveOrder(o) && <button className="btn line small" onClick={() => reorder(o)}>Order again</button>}
        {o.status !== S.DELIVERED && <button className="btn line small" onClick={() => setDialog('problem')}>Report a problem</button>}
        {[S.AWAITING_PAYMENT, S.PLACED, S.CONFIRMED, S.READY].includes(o.status) && <button className="btn bad line small" onClick={() => setDialog('cancel')}>Cancel order</button>}
      </div>

      {dialog === 'confirm' && <Dialog title="Confirm you received the goods" onClose={() => setDialog('')}>
        <p>{o.totalKg} kg of {names(o)} from {o.farmName}. This closes the order and releases the farmer's payment.</p>
        <div><p className="small strong">Rate the quality</p><div className="stars" role="group" aria-label="Rating">{[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" aria-label={`${n} stars`} aria-pressed={rating === n} className={n <= rating ? 'on' : ''} onClick={() => setRating(n)}>★</button>)}</div></div>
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
  const shown = orders.filter((o) => (tab === 'active' ? isActiveOrder(o) : tab === 'done' ? !isActiveOrder(o) : true));
  const open = orders.find((o) => o.id === openId);
  const completed = orders.filter((o) => o.status === S.COMPLETED);
  const month = new Date(); month.setDate(1); month.setHours(0, 0, 0, 0);
  const thisMonth = completed.filter((o) => toMs(o.createdAt) >= month.getTime());
  const saved = completed.filter((o) => o.landed?.mandiPerKg).reduce((s, o) => s + (o.landed.mandiPerKg - o.landed.perKg) * o.totalKg, 0);
  const reorder = (o) => {
    const found = o.items.map((i) => ({ i, l: listings.find((l) => l.id === i.listingId) || listings.find((l) => l.name === i.name && l.grade === i.grade) })).filter((x) => x.l);
    if (!found.length) return toast('These products are not listed right now.', 'bad');
    found.forEach(({ i, l }) => setKg(l.id, Math.min(i.kg, l.quantity)));
    return go('cart');
  };
  return (
    <>
      <div className="page-head"><div><h1>Orders</h1><p>Every step below is recorded by the farmer, the rider or your kitchen.</p></div>{orders.length > 0 && <button className="btn line" onClick={() => downloadCsv(orders)}><Download size={16} /> Download list</button>}</div>
      <dl className="stats"><div><dt>In progress</dt><dd>{orders.filter(isActiveOrder).length}</dd></div><div><dt>Bought this month</dt><dd>{rupees(thisMonth.reduce((s, o) => s + o.totalAmount, 0))}</dd></div><div><dt>Received this month</dt><dd>{thisMonth.reduce((s, o) => s + o.totalKg, 0)} kg</dd></div><div><dt>{saved >= 0 ? 'Saved against mandi price' : 'Paid above mandi price'}</dt><dd>{rupees(Math.abs(Math.round(saved)))}</dd></div></dl>
      <div className="chips">{[['active', 'In progress'], ['done', 'Finished'], ['all', 'All']].map(([id, label]) => <button key={id} className="chip" aria-pressed={tab === id} onClick={() => setTab(id)}>{label}</button>)}</div>
      {!shown.length && !open ? <div className="card"><Empty title={tab === 'active' ? 'No orders in progress' : 'No orders yet'}><button className="btn" onClick={() => go('market')}>Go to market</button></Empty></div> : (
        <div className={`orders ${open ? 'open' : ''}`}>
          <div className="card order-list" style={{ overflow: 'hidden' }}>{shown.map((o) => <button key={o.id} className="order-item" aria-current={o.id === openId} onClick={() => setOpenId(o.id)}><span className="row between"><b className="cut">{names(o)}</b><b className="num">{rupees(o.totalAmount)}</b></span><span className="small muted">{o.farmName} · {o.totalKg} kg · {whenText(o.createdAt)}</span><span><StatusBadge status={o.status} /></span></button>)}</div>
          {open ? <Detail key={open.id} order={open} profile={profile} onBack={() => setOpenId('')} reorder={reorder} /> : <div className="card order-detail"><Empty title="Choose an order"><p>Its steps, payment and contacts appear here.</p></Empty></div>}
        </div>
      )}
    </>
  );
}
