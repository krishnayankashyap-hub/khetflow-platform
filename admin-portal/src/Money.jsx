import { useState } from 'react';
import { rupees, whenText } from '../../shared/api.js';
import { orderCode } from '../../shared/orderRules.js';
import { Dialog, Empty, Field, useAction } from '../../shared/ui/kit.jsx';

// The first rider is the one who handed the sacks to another vehicle on the way.
const SIDE = { farmer: 'Farmer', rider: 'Rider', firstRider: 'First rider' };
const SIDES = Object.keys(SIDE);

export default function Money({ orders, payouts, riders, farmers, act, open }) {
  const [ask, setAsk] = useState(null);
  const [value, setValue] = useState('');
  const [busy, run] = useAction();
  const refunds = orders.filter((o) => o.payment?.state === 'REFUND_DUE');
  const due = payouts.flatMap((p) => [['farmer', p.farmerState, p.farmerName, p.farmerAmount, p.farmerId], ['rider', p.riderState, p.riderName, p.riderAmount, p.riderId], ['firstRider', p.firstRiderState, p.firstRiderName, p.firstRiderAmount, p.firstRiderId]].filter(([, state]) => state === 'due').map(([side, , name, amount, uid]) => ({ side, name, amount, uid, p, held: orders.find((o) => o.id === p.orderId)?.complaintOpen })));
  const cash = [...riders.map((r) => ({ ...r, role: 'rider', name: r.riderName })), ...farmers.map((f) => ({ ...f, role: 'farmer', name: f.farmerName }))].filter((x) => x.cashDue > 0);
  const upi = (side, uid) => (side === 'farmer' ? farmers : riders).find((x) => x.id === uid)?.upiId;
  const held = orders.filter((o) => ['ESCROW_LOCKED', 'RELEASE_DUE'].includes(o.payment?.state)).reduce((s, o) => s + o.totalAmount, 0);
  const start = (kind, data, first = '') => { setAsk({ kind, ...data }); setValue(first); };
  const submit = (e) => { e.preventDefault(); run(async () => {
    if (ask.kind === 'refund') await act('refund', { orderId: ask.id, reason: value });
    if (ask.kind === 'paid') await act('mark_paid', { orderId: ask.p.orderId, side: ask.side, reference: value });
    if (ask.kind === 'cash') await act('settle_cash', { uid: ask.id, role: ask.role, amount: Number(value) });
    setAsk(null);
  }, 'Saved.'); };
  const sum = (list, key) => rupees(Math.round(list.reduce((s, x) => s + x[key], 0)));
  return (
    <>
      <div className="page-head"><div><h1>Money</h1><p>Refunds go through Razorpay. Payouts are sent by you from the bank or UPI, then recorded here.</p></div></div>
      <dl className="stats"><div><dt>Held for open orders</dt><dd>{rupees(held)}</dd></div><div><dt>Refunds to send</dt><dd>{sum(refunds, 'totalAmount')}</dd></div><div><dt>Payouts to send</dt><dd>{sum(due, 'amount')}</dd></div><div><dt>Cash to collect</dt><dd>{sum(cash, 'cashDue')}</dd></div></dl>
      {refunds.length > 0 && <section className="card"><h2 style={{ padding: '14px 16px 6px' }}>Refunds to send</h2>{refunds.map((o) => <div key={o.id} className="todo"><span className="grow"><b style={{ fontSize: 15 }}>{rupees(o.totalAmount)}</b> to {o.businessName} {o.payment.testMode && <span className="badge warn">Test</span>}<br /><span className="small muted">Order #{orderCode(o.id)}, {o.status}</span></span><button className="btn small" onClick={() => start('refund', o)}>Refund</button></div>)}</section>}
      <section className="card table-wrap"><h2 style={{ padding: '14px 16px 6px' }}>Payouts to send</h2>{!due.length ? <Empty title="No payouts are due" /> : <table><thead><tr><th>Person</th><th>UPI ID</th><th>Order</th><th className="r">Amount</th><th /></tr></thead><tbody>{due.map((d) => <tr key={d.p.id + d.side}><td>{d.name || 'Unknown'} <span className="badge">{SIDE[d.side]}</span></td><td>{upi(d.side, d.uid) || <span className="muted">Not given</span>}</td><td><button className="btn line small" onClick={() => open('orders', d.p.orderId)}>#{orderCode(d.p.orderId)}</button></td><td className="r strong">{rupees(d.amount)} {d.p.testMode && <span className="badge warn">Test</span>}</td><td className="r">{d.held ? <span className="badge bad">Complaint open</span> : <button className="btn small" onClick={() => start('paid', d)}>Mark as paid</button>}</td></tr>)}</tbody></table>}</section>
      <section className="card table-wrap"><h2 style={{ padding: '14px 16px 6px' }}>Cash collected from kitchens</h2>{!cash.length ? <Empty title="Nobody is holding KhetFlow cash" /> : <table><thead><tr><th>Person</th><th>Phone</th><th className="r">To hand over</th><th /></tr></thead><tbody>{cash.map((c) => <tr key={c.id}><td>{c.name} <span className="badge">{c.role}</span></td><td>{c.phone}</td><td className="r strong">{rupees(c.cashDue)}</td><td className="r"><button className="btn small line" onClick={() => start('cash', c, String(c.cashDue))}>Record cash received</button></td></tr>)}</tbody></table>}</section>
      <section className="card table-wrap"><h2 style={{ padding: '14px 16px 6px' }}>Paid out</h2>{!payouts.some((p) => SIDES.some((s) => p[`${s}State`] === 'paid')) ? <Empty title="No payouts recorded yet" /> : <table><tbody>{payouts.flatMap((p) => SIDES.filter((s) => p[`${s}State`] === 'paid').map((s) => <tr key={p.id + s}><td>{p[`${s}Name`]}</td><td>#{orderCode(p.orderId)}</td><td className="muted small">Ref {p[`${s}Reference`]}, {whenText(p[`${s}PaidAt`])}</td><td className="r">{rupees(p[`${s}Amount`])}</td></tr>))}</tbody></table>}</section>
      {ask && <Dialog title={{ refund: `Refund ${rupees(ask.totalAmount)}`, paid: `Record payment of ${rupees(ask.amount)}`, cash: `Cash from ${ask.name}` }[ask.kind]} onClose={() => setAsk(null)}>
        <form className="stack" onSubmit={submit}>
          {ask.kind === 'refund' && <><p>Razorpay sends {rupees(ask.totalAmount)} back to {ask.businessName}. This cannot be undone.</p><Field label="Reason"><input className="input" required minLength={5} value={value} onChange={(e) => setValue(e.target.value)} /></Field></>}
          {ask.kind === 'paid' && <><p>First send {rupees(ask.amount)} to {ask.name} yourself. Then save the reference number here. KhetFlow does not move this money.</p><Field label="Bank or UPI reference"><input className="input" required minLength={4} value={value} onChange={(e) => setValue(e.target.value)} /></Field></>}
          {ask.kind === 'cash' && <Field label="Amount received (₹)"><input className="input" required type="number" min="1" max={ask.cashDue} step="0.01" value={value} onChange={(e) => setValue(e.target.value)} /></Field>}
          <button className="btn" disabled={busy}>{ask.kind === 'refund' ? 'Send refund' : 'Save'}</button>
        </form></Dialog>}
    </>
  );
}
