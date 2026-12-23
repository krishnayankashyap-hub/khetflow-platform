import { useEffect, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { callApi, toMs, whenText } from '../../../shared/api.js';
import { orderCode } from '../../../shared/orderRules.js';
import { auth, db } from '../firebase/config';
import { tx } from '../lib/text';

const KINDS = [['payment', 'Payment'], ['late', 'Rider is late'], ['behaviour', 'Behaviour of a person'], ['quantity', 'Weight or count'], ['app', 'App problem'], ['other', 'Something else']];
const STATE = { open: 'Open', in_progress: 'Being checked', resolved: 'Solved' };

export default function SupportPanel({ uid, orders, orderId, setOrderId, lang, notify }) {
  const [items, setItems] = useState([]);
  const [form, setForm] = useState({ category: 'payment', description: '' });
  const [reply, setReply] = useState({});
  const [busy, setBusy] = useState(false);
  useEffect(() => onSnapshot(query(collection(db, 'complaints'), where('uid', '==', uid)), (s) => setItems(s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => toMs(b.createdAt) - toMs(a.createdAt))), () => {}), [uid]);
  const send = async (body, done) => {
    setBusy(true);
    try { await callApi(auth, 'support', body); done(); notify('Sent to KhetFlow.', 'success'); } catch (err) { notify(err.message, 'error'); }
    setBusy(false);
  };
  return (
    <div className="grid lg:grid-cols-2 gap-5 items-start">
      <form className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3.5" onSubmit={(e) => { e.preventDefault(); send({ action: 'create', ...form, orderId }, () => { setForm({ ...form, description: '' }); setOrderId(''); }); }}>
        <h2 className="text-lg font-black text-slate-900">{tx(lang, 'report')}</h2>
        <label className="block text-sm font-bold text-slate-700">What is it about?<select className="mt-1 w-full rounded-xl border px-3 py-2.5" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>{KINDS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
        <label className="block text-sm font-bold text-slate-700">Order<select className="mt-1 w-full rounded-xl border px-3 py-2.5" value={orderId} onChange={(e) => setOrderId(e.target.value)}><option value="">Not about an order</option>{orders.slice(0, 30).map((o) => <option key={o.id} value={o.id}>#{orderCode(o.id)} {o.businessName}</option>)}</select></label>
        <label className="block text-sm font-bold text-slate-700">Tell us what happened<textarea required minLength={10} maxLength={1500} rows={4} className="mt-1 w-full rounded-xl border px-3 py-2.5 font-medium" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></label>
        <button disabled={busy} className="w-full py-3 rounded-xl bg-emerald-600 text-white font-extrabold disabled:opacity-50">Send</button>
      </form>
      <div className="space-y-3">{!items.length ? <p className="bg-white border border-slate-200 rounded-2xl p-8 text-center font-bold text-slate-500">You have no complaints. Our replies will appear here.</p> : items.map((c) => (
        <div key={c.id} className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2">
          <div className="flex justify-between text-sm"><b>{KINDS.find(([k]) => k === c.category)?.[1] || 'Problem'}</b><span className={`font-extrabold ${c.status === 'resolved' ? 'text-emerald-700' : 'text-amber-700'}`}>{STATE[c.status]}</span></div>
          <p className="text-sm font-medium text-slate-700">{c.description}</p>
          {c.messages.map((m, i) => <p key={i} className={`text-sm rounded-xl p-2.5 ${m.from === 'admin' ? 'bg-emerald-50' : 'bg-slate-50'}`}><b>{m.from === 'admin' ? 'KhetFlow' : 'You'}</b> <span className="text-xs text-slate-500">{whenText(m.at)}</span><br />{m.text}</p>)}
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); send({ action: 'reply', complaintId: c.id, message: reply[c.id] }, () => setReply({ ...reply, [c.id]: '' })); }}><input required aria-label="Reply" placeholder="Write a reply" className="flex-1 min-w-0 rounded-xl border px-3 py-2 text-sm" value={reply[c.id] || ''} onChange={(e) => setReply({ ...reply, [c.id]: e.target.value })} /><button disabled={busy} className="px-4 rounded-xl bg-slate-900 text-white font-bold text-sm">Send</button></form>
        </div>))}</div>
    </div>
  );
}
