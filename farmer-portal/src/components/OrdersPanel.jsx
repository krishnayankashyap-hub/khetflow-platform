import { useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { Camera, Map, Phone, QrCode } from 'lucide-react';
import { callApi, rupees, whenText } from '../../../shared/api.js';
import { compressImageFile } from '../../../shared/imageTools.js';
import { amountText, farmerEarning, isActiveOrder, orderCode, ORDER_STATUS as S, paymentLabel } from '../../../shared/orderRules.js';
import { auth, db } from '../firebase/config';
import { tx } from '../lib/text';
import Journey from './Journey';

const CHECKS = [['freshness', 'Fresh'], ['packaging', 'Packed well'], ['quantity', 'Weight is right'], ['noticeable_damage', 'No damage'], ['temperature_check', 'Kept cool'], ['color_check', 'Natural colour'], ['no_pests', 'No insects'], ['labeling_correct', 'Label is right']];
const PHOTO = { maxSide: 900, quality: 0.7, maxChars: 110000 };
const TONE = { completed: 'bg-emerald-50 text-emerald-800', delivered: 'bg-sky-50 text-sky-800', picked_up: 'bg-sky-50 text-sky-800', assigned: 'bg-indigo-50 text-indigo-800', cancelled: 'bg-rose-50 text-rose-800', expired: 'bg-rose-50 text-rose-800' };

// Used when the farmer delivers with their own vehicle.
function TripForm({ order, lang, onDone, onClose, notify }) {
  const start = order.status === S.ASSIGNED;
  const [checks, setChecks] = useState({});
  const [photo, setPhoto] = useState('');
  const [code, setCode] = useState('');
  const [cash, setCash] = useState(false);
  const [busy, setBusy] = useState(false);
  const cod = order.payment.method === 'cod';
  const ready = start ? CHECKS.every(([k]) => checks[k]) && photo : /^\d{4}$/.test(code) && (!cod || cash);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await callApi(auth, 'orders', start ? { action: 'farmer_pickup', orderId: order.id, checklist: checks, photos: [photo] } : { action: 'farmer_deliver', orderId: order.id, code, collected: cash });
      onDone();
    } catch (err) { notify(err.message, 'error'); setBusy(false); }
  };
  return (
    <div className="fixed inset-0 z-[130] bg-slate-900/60 flex items-center justify-center p-4 overflow-y-auto">
      <form onSubmit={submit} className="bg-white w-full max-w-md rounded-3xl p-5 space-y-4 my-auto">
        <h3 className="text-lg font-black text-slate-900">{tx(lang, start ? 'startTrip' : 'finishTrip')}</h3>
        {start ? <>
          <div className="grid grid-cols-2 gap-2">{CHECKS.map(([k, label]) => <label key={k} className={`flex items-center gap-2 p-2.5 rounded-xl border text-sm font-bold ${checks[k] ? 'border-emerald-400 bg-emerald-50' : 'border-slate-200'}`}><input type="checkbox" checked={Boolean(checks[k])} onChange={(e) => setChecks({ ...checks, [k]: e.target.checked })} />{label}</label>)}</div>
          <label className="flex items-center justify-center gap-2 p-4 rounded-xl border-2 border-dashed border-slate-300 font-bold text-sm cursor-pointer"><Camera className="w-5 h-5" />{photo ? <img src={photo} alt="Goods" className="h-16 rounded-lg" /> : 'Photo of the goods'}<input type="file" accept="image/*" capture="environment" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; if (f) try { setPhoto(await compressImageFile(f, PHOTO)); } catch (err) { notify(err.message, 'error'); } }} /></label>
        </> : <>
          <label className="block text-sm font-bold text-slate-700">4-digit code from the kitchen<input inputMode="numeric" maxLength={4} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} className="mt-1 w-full rounded-xl border px-4 py-3 text-2xl font-black tracking-[0.4em] text-center" /></label>
          {cod && <label className="flex items-center gap-2.5 p-3 rounded-xl bg-amber-50 font-bold text-sm"><input type="checkbox" checked={cash} onChange={(e) => setCash(e.target.checked)} />I collected {rupees(order.totalAmount)}</label>}
        </>}
        <div className="flex gap-2.5"><button type="button" onClick={onClose} className="flex-1 py-3 rounded-xl bg-slate-100 font-bold">Back</button><button disabled={!ready || busy} className="flex-[2] py-3 rounded-xl bg-emerald-600 text-white font-extrabold disabled:opacity-40">{tx(lang, start ? 'startTrip' : 'finishTrip')}</button></div>
      </form>
    </div>
  );
}

function PickupCode({ order, lang }) {
  const [code, setCode] = useState('');
  useEffect(() => onSnapshot(doc(db, 'orders', order.id, 'codes', 'farmer'), (s) => setCode(s.data()?.code || ''), () => {}), [order.id]);
  return code ? <div className="rounded-xl bg-indigo-50 border border-indigo-100 p-3 mb-3"><div className="flex justify-between items-center"><span className="text-sm font-bold text-indigo-900">{tx(lang, 'pickupCode')}</span><span className="text-2xl font-black tracking-[0.25em] text-indigo-950 tabular-nums">{code}</span></div><p className="text-xs font-medium text-indigo-900 mt-0.5">{tx(lang, 'codeHelp')}</p></div> : null;
}

export default function OrdersPanel({ orders, farmer, lang, notify, onTrack, onQr, onReport }) {
  const [tab, setTab] = useState('active');
  const [trip, setTrip] = useState(null);
  const [busy, setBusy] = useState('');
  const shown = orders.filter((o) => (tab === 'active' ? isActiveOrder(o) : !isActiveOrder(o)) && o.status !== S.AWAITING_PAYMENT);
  const step = async (o, action, extra, done) => {
    setBusy(o.id);
    try { await callApi(auth, 'orders', { action, orderId: o.id, ...extra }); notify(tx(lang, done), 'success'); } catch (err) { notify(err.message, 'error'); }
    setBusy('');
  };
  return (
    <div className="space-y-4">
      <div className="flex gap-2">{[['active', orders.filter((o) => isActiveOrder(o) && o.status !== S.AWAITING_PAYMENT).length], ['completed', null]].map(([id, n]) => <button key={id} onClick={() => setTab(id)} className={`px-4 py-2 rounded-full text-sm font-extrabold border ${tab === id ? 'bg-slate-900 text-white border-slate-900' : 'bg-white border-slate-200 text-slate-600'}`}>{tx(lang, id)}{n > 0 && ` ${n}`}</button>)}</div>
      {!shown.length ? <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center font-bold text-slate-500">{tx(lang, 'noOrders')}</div> : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 items-start">{shown.map((o) => (
          <article key={o.id} className="bg-white rounded-2xl border border-slate-200 p-4">
            <div className="flex justify-between gap-2 items-start mb-3"><div className="min-w-0"><h3 className="font-black text-slate-900 truncate">{o.businessName}</h3><p className="text-xs font-medium text-slate-500">#{orderCode(o.id)}, {whenText(o.createdAt)}</p></div><span className={`px-2.5 py-1 rounded-full text-xs font-extrabold whitespace-nowrap ${TONE[o.status] || 'bg-amber-50 text-amber-800'}`}>{tx(lang, o.status)}</span></div>
            {o.items.map((i) => <div key={i.listingId || i.name} className="flex justify-between text-sm font-bold text-slate-700"><span>{i.name}, {amountText(i)}</span><span className="tabular-nums">{rupees(i.kg * i.pricePerKg)}</span></div>)}
            <div className="flex justify-between items-baseline my-3 bg-slate-50 rounded-xl px-3 py-2"><span className="text-sm font-bold text-slate-600">{tx(lang, 'youEarn')}</span><span className="text-lg font-black text-emerald-800 tabular-nums">{rupees(farmerEarning(o))}</span></div>
            <Journey order={o} lang={lang} />
            {o.status === S.ASSIGNED && !o.selfDelivery && <PickupCode order={o} lang={lang} />}
            {o.riderName && isActiveOrder(o) && !o.selfDelivery && <p className="text-sm font-bold text-slate-700 mb-3 flex justify-between items-center">{o.riderName}{o.riderPhone && <a href={`tel:${o.riderPhone}`} className="inline-flex items-center gap-1 text-emerald-700"><Phone className="w-4 h-4" />{o.riderPhone}</a>}</p>}
            {o.status === S.CONFIRMED && <div className="space-y-2 mb-2"><button disabled={busy === o.id} onClick={() => step(o, 'mark_ready', {}, 'readied')} className="w-full bg-emerald-600 text-white font-extrabold py-3 rounded-xl disabled:opacity-50">{tx(lang, 'markReady')}</button>{farmer?.hasTransport && !o.runId && !o.highway && <button disabled={busy === o.id} onClick={() => step(o, 'mark_ready', { selfDelivery: true }, 'assigned')} className="w-full border border-slate-300 font-bold py-2.5 rounded-xl text-sm">{tx(lang, 'selfDeliver')}</button>}</div>}
            {o.selfDelivery && [S.ASSIGNED, S.PICKED_UP].includes(o.status) && <button onClick={() => setTrip(o)} className="w-full bg-emerald-600 text-white font-extrabold py-3 rounded-xl mb-2">{tx(lang, o.status === S.ASSIGNED ? 'startTrip' : 'finishTrip')}</button>}
            <p className="text-xs font-medium text-slate-500 mb-2">{paymentLabel(o.payment)}</p>
            <div className="flex gap-2 text-sm font-bold text-slate-700">{isActiveOrder(o) && <button onClick={() => onTrack(o)} className="flex-1 border border-slate-200 rounded-xl py-2 inline-flex justify-center items-center gap-1"><Map className="w-4 h-4" />Map</button>}{isActiveOrder(o) && <button onClick={() => onQr(o)} className="flex-1 border border-slate-200 rounded-xl py-2 inline-flex justify-center items-center gap-1"><QrCode className="w-4 h-4" />QR</button>}<button onClick={() => onReport(o.id)} className="flex-1 border border-slate-200 rounded-xl py-2">{tx(lang, 'report')}</button></div>
          </article>))}</div>
      )}
      {trip && <TripForm order={orders.find((o) => o.id === trip.id) || trip} lang={lang} notify={notify} onClose={() => setTrip(null)} onDone={() => setTrip(null)} />}
    </div>
  );
}
