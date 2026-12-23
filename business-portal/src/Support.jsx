import { useState } from 'react';
import { callApi, whenText } from '../../shared/api.js';
import { orderCode } from '../../shared/orderRules.js';
import { compressImageFile } from '../../shared/imageTools.js';
import { Dialog, Empty, Field, toast, useAction } from '../../shared/ui/kit.jsx';
import { auth } from './firebase/config';

const KINDS = [['quality', 'Bad quality'], ['quantity', 'Wrong weight or product'], ['late', 'Late delivery'], ['payment', 'Payment or refund'], ['behaviour', 'Behaviour of a person'], ['app', 'App problem'], ['other', 'Something else']];
const STATE = { open: ['Open', 'warn'], in_progress: ['Being checked', 'info'], resolved: ['Solved', 'good'] };

export function ComplaintForm({ orderId = '', orders = [], onDone }) {
  const [form, setForm] = useState({ category: 'quality', description: '', orderId, photo: '' });
  const [busy, run] = useAction();
  const addPhoto = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try { setForm({ ...form, photo: await compressImageFile(file, { maxSide: 900, quality: 0.7, maxChars: 110000 }) }); } catch (err) { toast(err.message, 'bad'); }
  };
  return (
    <form className="stack" onSubmit={(e) => { e.preventDefault(); run(async () => { await callApi(auth, 'support', { action: 'create', ...form }); onDone(); }); }}>
      <Field label="What went wrong?"><select className="input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>{KINDS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></Field>
      {!orderId && orders.length > 0 && <Field label="Order"><select className="input" value={form.orderId} onChange={(e) => setForm({ ...form, orderId: e.target.value })}><option value="">Not about an order</option>{orders.slice(0, 30).map((o) => <option key={o.id} value={o.id}>#{orderCode(o.id)} · {o.items.map((i) => i.name).join(', ')} · {o.farmName}</option>)}</select></Field>}
      <Field label="Tell us what happened"><textarea className="input" required minLength={10} maxLength={1500} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
      <Field label="Photo (optional)"><input type="file" accept="image/*" onChange={addPhoto} /></Field>
      {form.photo && <img src={form.photo} alt="Your photo" style={{ maxHeight: 130, borderRadius: 8, justifySelf: 'start' }} />}
      <button className="btn" disabled={busy}>{busy ? 'Sending…' : 'Send complaint'}</button>
    </form>
  );
}

function Thread({ item, onClose }) {
  const [message, setMessage] = useState('');
  const [busy, run] = useAction();
  return (
    <Dialog title="Your complaint" onClose={onClose}>
      <p>{item.description}</p>{item.photo && <img src={item.photo} alt="Attached" style={{ maxHeight: 200, borderRadius: 8 }} />}
      {item.messages.map((m, i) => <div key={i} className={`note ${m.from === 'admin' ? 'good' : ''}`}><b>{m.from === 'admin' ? 'KhetFlow support' : 'You'}</b> <span className="small muted">{whenText(m.at)}</span><p>{m.text}</p></div>)}
      <form className="stack" onSubmit={(e) => { e.preventDefault(); run(async () => { await callApi(auth, 'support', { action: 'reply', complaintId: item.id, message }); setMessage(''); }, 'Message sent.'); }}><Field label={item.status === 'resolved' ? 'Not solved? Write to us again' : 'Add a message'}><textarea className="input" required maxLength={1000} value={message} onChange={(e) => setMessage(e.target.value)} /></Field><button className="btn" disabled={busy}>Send</button></form>
    </Dialog>
  );
}

export default function Support({ complaints, orders }) {
  const [open, setOpen] = useState('');
  const item = complaints.find((c) => c.id === open);
  return (
    <>
      <div className="page-head"><div><h1>Support</h1><p>Report a problem and follow our reply here.</p></div><button className="btn" onClick={() => setOpen('new')}>Report a problem</button></div>
      <div className="card">{!complaints.length ? <Empty title="No complaints"><p>If something is wrong with an order, tell us and we will check it.</p></Empty> : complaints.map((c) => <button key={c.id} className="order-item" onClick={() => setOpen(c.id)}><span className="row between"><b>{KINDS.find(([id]) => id === c.category)?.[1] || 'Problem'}</b><span className={`badge ${STATE[c.status]?.[1]}`}>{STATE[c.status]?.[0]}</span></span><span className="cut">{c.description}</span><span className="small muted">{whenText(c.createdAt)}{c.orderId && ` · Order #${orderCode(c.orderId)}`}{c.messages.length > 0 && ` · ${c.messages.length} message${c.messages.length > 1 ? 's' : ''}`}</span></button>)}</div>
      {open === 'new' && <Dialog title="Report a problem" onClose={() => setOpen('')}><ComplaintForm orders={orders} onDone={() => { setOpen(''); toast('We have received your complaint.'); }} /></Dialog>}
      {item && <Thread item={item} onClose={() => setOpen('')} />}
    </>
  );
}
