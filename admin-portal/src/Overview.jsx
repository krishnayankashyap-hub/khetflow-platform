import { rupees, toMs, whenText } from '../../shared/api.js';
import { farmerEarning, isActiveOrder, ORDER_STATUS as S, isStuck, orderCode, riderEarning } from '../../shared/orderRules.js';
import { Empty, StatusBadge } from '../../shared/ui/kit.jsx';

export default function Overview({ buses, orders, complaints, payouts, listings, runs, riders, farmers, businesses, health, open }) {
  const day = new Date(); day.setHours(0, 0, 0, 0);
  const today = orders.filter((o) => toMs(o.createdAt) >= day.getTime());
  const done = orders.filter((o) => o.status === S.COMPLETED);
  const sales = done.reduce((s, o) => s + o.totalAmount, 0);
  const fee = done.reduce((s, o) => s + o.totalAmount - farmerEarning(o) - riderEarning(o), 0);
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
      <dl className="stats"><div><dt>Orders today</dt><dd>{today.length}</dd></div><div><dt>In progress</dt><dd>{count(orders, isActiveOrder)}</dd></div><div><dt>Completed sales</dt><dd>{rupees(Math.round(sales))}</dd></div><div><dt>KhetFlow share</dt><dd>{rupees(Math.round(fee))}</dd></div><div><dt>Produce on sale</dt><dd>{Math.round(listings.filter((l) => l.status === 'active').reduce((s, l) => s + (l.quantity || 0), 0)).toLocaleString('en-IN')} kg</dd></div><div><dt>Riders online</dt><dd>{count(riders, (r) => r.isOnline === true)} of {riders.length}</dd></div><div><dt>Milk Runs open</dt><dd>{count(runs, (r) => ['open', 'active'].includes(r.status))}</dd></div></dl>
      <div className="split">
        <section className="card"><h2 style={{ padding: '15px 16px 8px' }}>Needs attention</h2>{todo.length ? todo.map(([n, label, page, tone]) => <button key={label} className="todo" onClick={() => open(page)}><b>{n}</b><span className="grow">{label}</span><span className={`badge ${tone}`}>Open</span></button>) : <Empty title="Nothing is waiting for you" />}</section>
        <section className="card"><h2 style={{ padding: '15px 16px 8px' }}>Latest orders</h2>{orders.length ? orders.slice(0, 7).map((o) => <button key={o.id} className="todo" onClick={() => open('orders', o.id)}><span className="grow"><span className="strong">{o.items.map((i) => i.name).join(', ')} · {o.totalKg} kg</span><br /><span className="small muted">#{orderCode(o.id)} · {o.farmName} to {o.businessName} · {whenText(o.createdAt)}</span></span><StatusBadge status={o.status} /></button>) : <Empty title="No orders yet" />}</section>
      </div>
    </>
  );
}
