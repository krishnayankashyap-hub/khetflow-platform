import { rupees as plain, toMs, whenText } from '../../shared/api.js';
import { isActiveOrder, isStuck, orderCode } from '../../shared/orderRules.js';
import { Empty, StatusBadge } from '../../shared/ui/kit.jsx';
import { hasDrivers, results } from './results.js';

// ₹51,690.50, not ₹51,690.5
const rupees = (n) => (Number.isInteger(n) ? plain(n) : `₹${n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);

export default function Overview({ buses, counted, orders, complaints, payouts, listings, runs, riders, farmers, businesses, health, open }) {
  const day = new Date(); day.setHours(0, 0, 0, 0);
  const today = orders.filter((o) => toMs(o.createdAt) >= day.getTime());
  const r = results(counted);
  const drivers = hasDrivers({ riders, runs, orders });
  const count = (list, fn) => list.filter(fn).length;
  const todo = [
    [count(complaints, (c) => c.status !== 'resolved' && c.priority === 'urgent'), 'urgent complaints', 'complaints', 'bad'],
    [count(complaints, (c) => c.status !== 'resolved' && c.priority !== 'urgent'), 'open complaints', 'complaints', 'warn'],
    [count(orders, (o) => o.payment?.state === 'REFUND_DUE'), 'refunds to send', 'money', 'bad'],
    [count(orders, isStuck), 'orders taking too long', 'orders', 'warn'],
    [count(payouts, (p) => [p.farmerState, p.riderState, p.firstRiderState].includes('due')), 'payouts to send', 'money', 'warn'],
    [count(riders, (r) => r.cashDue > 0) + count(farmers, (f) => f.cashDue > 0), 'people holding KhetFlow cash', 'money', 'warn'],
    [count(buses, (b) => b.state === 'waiting'), 'buses to check', 'people', 'warn'],
    [count(businesses, (b) => !b.verified), 'businesses to verify', 'people', '']
  ].filter(([n]) => n > 0);
  return (
    <>
      <div className="page-head"><div><h1>Overview</h1><p>What is happening now, and what needs you.</p></div></div>
      {health?.error && <div className="note bad">The KhetFlow server is not answering: {health.error}</div>}
      <dl className="stats"><div><dt>Orders today</dt><dd>{today.length}</dd></div><div><dt>In progress</dt><dd>{count(orders, isActiveOrder)}</dd></div><div><dt>Produce on sale</dt><dd>{Math.round(listings.filter((l) => l.status === 'active').reduce((s, l) => s + (l.quantity || 0), 0)).toLocaleString('en-IN')} kg</dd></div>{drivers && <><div><dt>Riders online</dt><dd>{count(riders, (r) => r.isOnline === true)} of {riders.length}</dd></div><div><dt>Milk Runs open</dt><dd>{count(runs, (r) => ['open', 'active'].includes(r.status))}</dd></div></>}</dl>
      {r.orders > 0 && <section className="stack" style={{ gap: 8 }}><h2>Completed orders</h2><dl className="stats"><div><dt>Orders</dt><dd>{r.orders}</dd></div><div><dt>Sales, with delivery</dt><dd>{rupees(r.sales)}</dd></div><div><dt>Produce sold</dt><dd>{r.kg.toLocaleString('en-IN')} kg</dd></div><div><dt>Farmers earned</dt><dd>{rupees(r.farmers)}</dd></div><div><dt>KhetFlow share</dt><dd>{rupees(r.share)}</dd></div><div><dt>Kitchens saved</dt><dd>{r.saving === null ? '–' : `${r.saving}%`}</dd></div><div><dt>Active farmers</dt><dd>{r.farms}</dd></div><div><dt>Active kitchens</dt><dd>{r.kitchens}</dd></div></dl><p className="small muted">Produce {rupees(r.produce)} and delivery {rupees(r.delivery)}.{r.drivers > 0 && ` Drivers earned ${rupees(r.drivers)}.`}{r.farmers > r.forProduce && ` Farmers earned ${rupees(r.forProduce)} for produce and ${rupees(Math.round((r.farmers - r.forProduce) * 100) / 100)} for bringing it.`} The saving compares the full cost with delivery to Grade A at the mandi.</p></section>}
      <div className="split">
        <section className="card"><h2 style={{ padding: '15px 16px 8px' }}>Needs attention</h2>{todo.length ? todo.map(([n, label, page, tone]) => <button key={label} className="todo" onClick={() => open(page)}><b>{n}</b><span className="grow">{label}</span><span className={`badge ${tone}`}>Open</span></button>) : <Empty title="Nothing is waiting for you" />}</section>
        <section className="card"><h2 style={{ padding: '15px 16px 8px' }}>Latest orders</h2>{orders.length ? orders.slice(0, 7).map((o) => <button key={o.id} className="todo" onClick={() => open('orders', o.id)}><span className="grow"><span className="strong">{o.items.map((i) => i.name).join(', ')} · {o.totalKg} kg</span><br /><span className="small muted">#{orderCode(o.id)} · {o.farmName} to {o.businessName} · {whenText(o.createdAt)}</span></span><StatusBadge status={o.status} /></button>) : <Empty title="No orders yet" />}</section>
      </div>
    </>
  );
}
