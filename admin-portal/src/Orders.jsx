import { useEffect, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { rupees, whenText } from '../../shared/api.js';
import { VEHICLE_NAMES } from '../../shared/highway.js';
import { amountText, gradeText, isActiveOrder, isStuck, orderCode, ORDER_STATUS as S, paymentLabel } from '../../shared/orderRules.js';
import { Dialog, Empty, Field, StatusBadge, Timeline, useAction } from '../../shared/ui/kit.jsx';
import DeleteButton from './DeleteButton.jsx';
import { db } from './firebase/config';
import { hasDrivers } from './results.js';

const ACTIONS = {
  cancel_order: { label: 'Cancel order', text: 'Stops the order. Stock goes back to the farmer, and an online payment becomes a refund to send.', from: [S.AWAITING_PAYMENT, S.PLACED, S.CONFIRMED, S.READY, S.ASSIGNED, S.PICKED_UP], bad: true },
  release_rider: { label: 'Remove rider', text: 'Takes the job from this rider and offers it to others.', from: [S.ASSIGNED] },
  confirm_receipt: { label: 'Confirm for kitchen', text: 'Use only if the kitchen told you the goods arrived. This makes the farmer and rider payouts due.', from: [S.DELIVERED] },
  unlock_codes: { label: 'Unlock codes', text: 'Allows new tries after too many wrong pickup or delivery codes.', from: [S.ASSIGNED, S.PICKED_UP], noReason: true }
};

function Detail({ order: o, act, onClose, open, complaints }) {
  const [evidence, setEvidence] = useState([]);
  const [action, setAction] = useState('');
  const [reason, setReason] = useState('');
  const [busy, run] = useAction();
  useEffect(() => {
    let live = true;
    Promise.all(['pickup', 'handover', 'delivery'].map((k) => getDoc(doc(db, 'orders', o.id, 'evidence', k)).then((s) => ({ k, ...s.data() })))).then((e) => live && setEvidence(e.filter((x) => x.photos))).catch(() => {});
    return () => { live = false; };
  }, [o.id, o.status]);
  const a = ACTIONS[action];
  return (
    <Dialog title={`Order #${orderCode(o.id)}`} onClose={onClose} wide>
      <div className="row wrap"><StatusBadge status={o.status} /><span className="badge">{paymentLabel(o.payment)}</span>{o.simulated && <span className="badge warn">Simulated</span>}{isStuck(o) && <span className="badge bad">Taking too long</span>}{o.complaintOpen && <button className="badge bad" style={{ border: 0 }} onClick={() => open('complaints', complaints.find((c) => c.orderId === o.id && c.status !== 'resolved')?.id)}>Open complaint</button>}</div>
      <div className="split" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))' }}>
        <Timeline order={o} />
        <dl className="kv"><dt>Produce</dt><dd>{o.items.map((i) => `${i.name}, ${gradeText(i)}: ${amountText(i)} × ${rupees(i.pricePerKg)}`).join(', ')}</dd><dt>Total</dt><dd>{rupees(o.produceValue)} + {rupees(o.deliveryFee)} delivery = {rupees(o.totalAmount)}</dd>{o.highway && <><dt>Highway</dt><dd>{o.highway.from} stop to {o.highway.to} stop<br /><span className="muted">The farmer brings the sacks {o.highway.farmKm} km, the kitchen collects {o.highway.kitchenKm} km away</span></dd></>}{o.times && <><dt>Planned times</dt><dd>At the farmer {whenText(o.times.pickup)}<br />{o.times.handover && <>Vehicle change {whenText(o.times.handover)}<br /></>}At the kitchen {whenText(o.times.drop)}</dd></>}{o.relay && <><dt>Two vehicles</dt><dd>Change at {o.relay.stop.name}{o.relay.state === 'handed' ? ', done' : ', planned'}{[o.relay.first, o.relay.second].map((d) => <span key={d.riderId} style={{ display: 'block' }}>{d.riderName}, {VEHICLE_NAMES[d.vehicleType] || 'vehicle'}, {d.km} km: {rupees(d.pay)} {d.phone && <a href={`tel:${d.phone}`}>{d.phone}</a>}</span>)}</dd></>}{o.pooled && !o.highway && <><dt>Milk Run</dt><dd>Shared truck price (normal {rupees(o.soloFee)})</dd></>}<dt>Farmer</dt><dd>{o.farmName} {o.farmerPhone && <a href={`tel:${o.farmerPhone}`}>{o.farmerPhone}</a>}<br /><span className="muted">{o.farmAddress}</span></dd><dt>Kitchen</dt><dd>{o.businessName} {o.businessPhone && <a href={`tel:${o.businessPhone}`}>{o.businessPhone}</a>}<br /><span className="muted">{o.deliveryAddress}</span></dd>{o.selfDelivery ? <><dt>Delivery</dt><dd>Brought by the farmer</dd></> : <><dt>Rider</dt><dd>{o.riderName || 'Not assigned'}{VEHICLE_NAMES[o.vehicleType] && `, ${VEHICLE_NAMES[o.vehicleType]}`} {o.riderPhone && <a href={`tel:${o.riderPhone}`}>{o.riderPhone}</a>}</dd></>}<dt>Distance</dt><dd>{o.distanceKm} km</dd>{o.rating && <><dt>Rating</dt><dd>{o.rating} of 5</dd></>}</dl>
      </div>
      {evidence.map((e) => <div key={e.k}><p className="small strong">{{ pickup: 'Photos at pickup', handover: 'Photo at the vehicle change', delivery: 'Photo at delivery' }[e.k]} <span className="muted">{whenText(e.at)}</span></p><div className="photos">{e.photos.map((p, i) => <img key={i} src={p} alt={`${e.k} ${i + 1}`} />)}</div>{e.notes && <p className="small">{e.notes}</p>}</div>)}
      <div className="row wrap">{Object.entries(ACTIONS).filter(([, x]) => !act.readOnly && x.from.includes(o.status)).map(([id, x]) => <button key={id} className={`btn small line ${x.bad ? 'bad' : ''}`} onClick={() => { setAction(id); setReason(''); }}>{x.label}</button>)}{!isActiveOrder(o) && <DeleteButton act={act} kind="order" id={o.id} name={`order #${orderCode(o.id)}`} note="Its photos and payout record are deleted too. Earnings and scores already counted stay the same." onDone={onClose} />}</div>
      {a && <form className="note warn stack" onSubmit={(e) => { e.preventDefault(); run(async () => { await act(action, { orderId: o.id, reason }); setAction(''); }, `${a.label}: done.`); }}><p>{a.text}</p>{!a.noReason && <Field label="Reason (saved in the log)"><input className="input" required minLength={5} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>}<div className="row"><button className={`btn small ${a.bad ? 'bad' : ''}`} disabled={busy}>{a.label}</button><button type="button" className="btn small line" onClick={() => setAction('')}>Go back</button></div></form>}
    </Dialog>
  );
}

export default function Orders(props) {
  const { orders, focus, setFocus } = props;
  const drivers = hasDrivers(props);
  const [tab, setTab] = useState('active');
  const [search, setSearch] = useState('');
  const q = search.trim().toLowerCase().replace('#', '');
  const shown = orders.filter((o) => (q || tab === 'all' || (tab === 'active' && isActiveOrder(o)) || (tab === 'late' && isStuck(o)) || (tab === 'done' && o.status === S.COMPLETED) || (tab === 'closed' && [S.CANCELLED, S.EXPIRED].includes(o.status))))
    .filter((o) => !q || `${o.id} ${o.farmName} ${o.businessName} ${o.riderName} ${o.relay?.first.riderName || ''} ${o.relay?.second.riderName || ''} ${o.items.map((i) => i.name)}`.toLowerCase().includes(q));
  const selected = orders.find((o) => o.id === focus);
  return (
    <>
      <div className="page-head"><div><h1>Orders</h1><p>The newest 300 orders, updated live.</p></div></div>
      <div className="row wrap"><input className="input" style={{ maxWidth: 320 }} placeholder="Search number, name or crop" aria-label="Search orders" value={search} onChange={(e) => setSearch(e.target.value)} /><div className="chips">{[['active', 'In progress'], ['late', 'Taking too long'], ['done', 'Completed'], ['closed', 'Cancelled or expired'], ['all', 'All']].map(([id, label]) => <button key={id} className="chip" aria-pressed={tab === id} onClick={() => setTab(id)}>{label}</button>)}</div></div>
      <div className="card table-wrap">{!shown.length ? <Empty title="No orders here" /> : <table><thead><tr><th>Order</th><th>Produce</th><th>Farm</th><th>Kitchen</th>{drivers && <th>Rider</th>}<th className="r">Total</th><th>Status</th><th>Updated</th><th /></tr></thead><tbody>{shown.map((o) => <tr key={o.id} className="click" onClick={() => setFocus(o.id)}><td><button className="btn line small" onClick={() => setFocus(o.id)}>#{orderCode(o.id)}</button>{o.simulated && <div className="small muted">Simulated</div>}</td><td>{o.items.map((i) => i.name).join(', ')}, {o.totalKg} kg{o.highway && <div className="small muted">Highway, {o.highway.from} to {o.highway.to}</div>}</td><td>{o.farmName}</td><td>{o.businessName}</td>{drivers && <td>{o.riderName || <span className="muted">None</span>}{o.relay && <div className="small muted">with {o.riderId === o.relay.first.riderId ? o.relay.second.riderName : o.relay.first.riderName}</div>}</td>}<td className="r">{rupees(o.totalAmount)}</td><td><StatusBadge status={o.status} /> {isStuck(o) && <span className="badge bad">Late</span>}</td><td className="small muted">{whenText(o.updatedAt || o.createdAt)}</td><td>{!isActiveOrder(o) && <DeleteButton act={props.act} kind="order" id={o.id} name={`order #${orderCode(o.id)}`} note="Its photos and payout record are deleted too." />}</td></tr>)}</tbody></table>}</div>
      {selected && <Detail key={selected.id} {...props} order={selected} onClose={() => setFocus('')} />}
    </>
  );
}
