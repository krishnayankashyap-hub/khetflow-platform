import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { callApi, rupees, toMs, whenText } from '../../../shared/api.js';
import { orderCode, ORDER_STATUS as S } from '../../../shared/orderRules.js';
import { auth, db } from '../firebase/config';
import { riderPay } from '../lib/riderPay';
import { tx } from '../lib/text';

export function Sheet({ title, onClose, children }) {
  return (
    <div className="kf-veil" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="kf-sheet kf" role="dialog" aria-modal="true" aria-label={title}>
        <div className="line" style={{ flexWrap: 'nowrap' }}><h2>{title}</h2><button type="button" className="round" aria-label="Close" onClick={onClose}><X size={20} /></button></div>
        {children}
      </div>
    </div>
  );
}

export function Money({ rider, orders, lang, onClose }) {
  const done = orders.filter((o) => [S.DELIVERED, S.COMPLETED].includes(o.status)).sort((a, b) => toMs(b.updatedAt) - toMs(a.updatedAt));
  return (
    <Sheet title={tx(lang, 'money')} onClose={onClose}>
      <div className="sums num"><div><span>{tx(lang, 'earned')}</span><b>{rupees(rider?.totalEarnings || 0)}</b></div><div><span>{tx(lang, 'cashDue')}</span><b>{rupees(rider?.cashDue || 0)}</b></div></div>
      {!done.length ? <p className="muted">{tx(lang, 'noneDone')}</p> : <div>{done.map((o) => <div key={o.id} className="line entry"><div className="grow"><b>{o.businessName}</b><p className="muted">#{orderCode(o.id)}, {whenText(o.updatedAt || o.createdAt)}{o.status === S.DELIVERED && `, ${tx(lang, 'waitKitchen')}`}</p></div><b className="num">{rupees(riderPay(o))}</b></div>)}</div>}
    </Sheet>
  );
}

const KINDS = [['breakdown', 'Vehicle breakdown'], ['accident', 'Accident'], ['shop_closed', 'Farm or kitchen was closed'], ['wrong_location', 'Wrong address'], ['other', 'Something else']];

export function Report({ uid, orders, lang, notify, onClose }) {
  const [form, setForm] = useState({ category: 'breakdown', description: '', orderId: '' });
  const [busy, setBusy] = useState(false);
  const [mine, setMine] = useState([]);
  useEffect(() => onSnapshot(query(collection(db, 'complaints'), where('uid', '==', uid)), (s) => setMine(s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => toMs(b.createdAt) - toMs(a.createdAt)).slice(0, 5)), () => {}), [uid]);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const send = async (e) => {
    e.preventDefault();
    setBusy(true);
    try { await callApi(auth, 'support', { action: 'create', ...form, description: form.description.trim() }); notify(tx(lang, 'sentMsg')); setForm({ ...form, description: '' }); } catch (err) { notify(err.message, 'error'); }
    setBusy(false);
  };
  return (
    <Sheet title={tx(lang, 'report')} onClose={onClose}>
      <form className="kf" onSubmit={send}>
        <label className="f"><span>{tx(lang, 'whatWrong')}</span><select className="form-input" value={form.category} onChange={set('category')}>{KINDS.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
        <label className="f"><span>{tx(lang, 'aboutOrder')}</span><select className="form-input" value={form.orderId} onChange={set('orderId')}><option value="">{tx(lang, 'notOrder')}</option>{orders.slice(0, 20).map((o) => <option key={o.id} value={o.id}>#{orderCode(o.id)} {o.businessName}</option>)}</select></label>
        <label className="f"><span>{tx(lang, 'tellMore')}</span><textarea className="form-input" rows={3} required minLength={10} maxLength={1000} value={form.description} onChange={set('description')} /></label>
        <button className="btn-primary wide" disabled={busy}>{tx(lang, 'send')}</button>
      </form>
      {mine.length > 0 && <div><h3>{tx(lang, 'yourReports')}</h3>{mine.map((c) => <div key={c.id} className="entry"><p>{c.messages?.[0]?.text || c.description}</p>{c.messages?.filter((m) => m.from === 'admin').map((m, i) => <p key={i} className="say" style={{ marginTop: 6 }}>KhetFlow: {m.text}</p>)}</div>)}</div>}
    </Sheet>
  );
}
