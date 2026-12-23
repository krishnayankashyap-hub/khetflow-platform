import { useState } from 'react';
import { whenText } from '../../shared/api.js';
import { orderCode } from '../../shared/orderRules.js';
import { Dialog, Empty, Field, useAction } from '../../shared/ui/kit.jsx';
import DeleteButton from './DeleteButton.jsx';

const STATE = { open: ['Open', 'warn'], in_progress: ['Being checked', 'info'], resolved: ['Solved', 'good'] };
const NAME = { quality: 'Bad quality', quantity: 'Wrong weight or product', late: 'Late', payment: 'Payment', behaviour: 'Behaviour', breakdown: 'Vehicle breakdown', accident: 'Accident', shop_closed: 'Place was closed', wrong_location: 'Wrong address', app: 'App problem', other: 'Other' };
const ROLE = { farmer: 'Farmer', business: 'Kitchen', rider: 'Rider' };

function Detail({ item: c, act, onClose, open }) {
  const [message, setMessage] = useState('');
  const [busy, run] = useAction();
  const save = (status, done) => run(async () => { await act('update_complaint', { complaintId: c.id, status, message }); setMessage(''); }, done);
  return (
    <Dialog title={NAME[c.category] || 'Complaint'} onClose={onClose} wide>
      <div className="row wrap"><span className={`badge ${STATE[c.status][1]}`}>{STATE[c.status][0]}</span>{c.priority === 'urgent' && <span className="badge bad">Urgent</span>}<span className="muted small">{ROLE[c.role]}: {c.name}, {whenText(c.createdAt)}</span>{c.phone && <a className="btn line small" href={`tel:${c.phone}`}>Call {c.phone}</a>}{c.orderId && <button className="btn line small" onClick={() => open('orders', c.orderId)}>Order #{orderCode(c.orderId)}</button>}</div>
      <p style={{ whiteSpace: 'pre-wrap' }}>{c.description}</p>{c.photo && <img src={c.photo} alt="Sent with the complaint" style={{ maxHeight: 260, borderRadius: 8, justifySelf: 'start' }} />}
      {c.messages.map((m, i) => <div key={i} className={`note ${m.from === 'admin' ? 'good' : ''}`}><b>{m.from === 'admin' ? `KhetFlow (${m.name})` : m.name}</b> <span className="small muted">{whenText(m.at)}</span><p>{m.text}</p></div>)}
      <Field label="Reply" hint={`The ${ROLE[c.role]?.toLowerCase()} sees this in their app.`}><textarea className="input" maxLength={1000} value={message} onChange={(e) => setMessage(e.target.value)} /></Field>
      <div className="row wrap"><button className="btn" disabled={busy || !message.trim()} onClick={() => save('in_progress', 'Reply sent.')}>Send reply</button>{c.status !== 'resolved' && <button className="btn line" disabled={busy || !message.trim()} onClick={() => save('resolved', 'Complaint closed.')}>Send and mark solved</button>}<DeleteButton act={act} kind="complaint" id={c.id} name="this complaint" note={`The ${ROLE[c.role]?.toLowerCase()} will no longer see it either.`} onDone={onClose} /></div>
    </Dialog>
  );
}

export default function Complaints(props) {
  const { complaints, focus, setFocus } = props;
  const [tab, setTab] = useState('open');
  const shown = complaints.filter((c) => (tab === 'open' ? c.status !== 'resolved' : tab === 'resolved' ? c.status === 'resolved' : true)).sort((a, b) => (b.priority === 'urgent') - (a.priority === 'urgent'));
  const selected = complaints.find((c) => c.id === focus);
  return (
    <>
      <div className="page-head"><div><h1>Complaints</h1><p>From farmers, kitchens and riders. An open complaint holds the payout for that order.</p></div></div>
      <div className="chips">{[['open', 'Open'], ['resolved', 'Solved'], ['all', 'All']].map(([id, label]) => <button key={id} className="chip" aria-pressed={tab === id} onClick={() => setTab(id)}>{label}</button>)}</div>
      <div className="card">{!shown.length ? <Empty title="No complaints here" /> : shown.map((c) => <button key={c.id} className="todo" onClick={() => setFocus(c.id)}><span className="grow"><span className="strong">{NAME[c.category]}</span> <span className="muted small">{ROLE[c.role]}: {c.name}, {whenText(c.createdAt)}</span><br /><span className="cut" style={{ display: 'block' }}>{c.description}</span></span>{c.priority === 'urgent' && c.status !== 'resolved' && <span className="badge bad">Urgent</span>}<span className={`badge ${STATE[c.status][1]}`}>{STATE[c.status][0]}</span></button>)}</div>
      {selected && <Detail key={selected.id} {...props} item={selected} onClose={() => setFocus('')} />}
    </>
  );
}
