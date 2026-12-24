import { useEffect, useRef, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { Html5QrcodeScanner } from 'html5-qrcode';
import { Camera, Phone, X } from 'lucide-react';
import { callApi, rupees } from '../../../shared/api.js';
import { busGoodsKg } from '../../../shared/highway.js';
import { compressImageFile } from '../../../shared/imageTools.js';
import { amountText, orderCode, sackCount } from '../../../shared/orderRules.js';
import { auth, db } from '../firebase/config';
import { riderPay } from '../lib/riderPay';
import { tx } from '../lib/text';
import { Sheet } from './Dialogs.jsx';
import './rider.css';

const PHOTO = { maxSide: 900, quality: 0.7, maxChars: 110000 };
const CHECKS = [['freshness', 'Fresh'], ['packaging', 'Packed well'], ['quantity', 'Weight is right'], ['noticeable_damage', 'No damage'], ['temperature_check', 'Kept cool'], ['color_check', 'Natural colour'], ['no_pests', 'No insects'], ['labeling_correct', 'Label is right']];


export function PickupForm({ order, bus, lang, notify, onClose, onDone }) {
  const [roof, setRoof] = useState(false);
  const [code, setCode] = useState('');
  const [scan, setScan] = useState(false);
  const [checks, setChecks] = useState({});
  const [photos, setPhotos] = useState([]);
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!scan) return undefined;
    const reader = new Html5QrcodeScanner('pickup-qr', { fps: 10, qrbox: 220 }, false);
    reader.render((raw) => {
      let data = {};
      try { data = JSON.parse(raw); } catch { /* not our code */ }
      if (data.orderId !== order.id) return notify('This QR belongs to another order.', 'error');
      setCode(String(data.pickupCode || ''));
      return setScan(false);
    }, () => {});
    return () => { reader.clear().catch(() => {}); };
  }, [scan, order.id, notify]);
  const addPhotos = async (e) => {
    const files = [...(e.target.files || [])].slice(0, 4 - photos.length);
    e.target.value = '';
    try { const more = await Promise.all(files.map((f) => compressImageFile(f, PHOTO))); setPhotos((p) => [...p, ...more].slice(0, 4)); } catch (err) { notify(err.message, 'error'); }
  };
  const allChecked = CHECKS.every(([k]) => checks[k]);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try { await callApi(auth, 'orders', { action: 'pickup', orderId: order.id, code, checklist: checks, photos, notes }); onDone(); } catch (err) { notify(err.message, 'error'); setBusy(false); }
  };
  return (
    <Sheet title={`${tx(lang, 'pickup')} #${orderCode(order.id)}`} onClose={onClose}>
      <form className="kf" onSubmit={submit}>
        <p><b>{order.items.map((i) => `${i.name}, ${amountText(i)}`).join(', ')}</b><br /><span className="muted">{order.farmName}, {order.farmAddress}</span></p>
        <label className="f">{tx(lang, 'code')} (farmer)<input className="form-input kf-code" inputMode="numeric" maxLength={4} autoComplete="off" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} /></label>
        {scan ? <div id="pickup-qr" /> : <button type="button" className="btn-secondary" onClick={() => setScan(true)}>Scan the farmer's QR instead</button>}
        <div><div className="line" style={{ marginBottom: '.5rem' }}><h3>Check the goods</h3>{!allChecked && <button type="button" className="btn-secondary" style={{ minHeight: 34, padding: '0 .8rem' }} onClick={() => setChecks(Object.fromEntries(CHECKS.map(([k]) => [k, true])))}>All are fine</button>}</div><div className="two" style={{ gap: '.5rem', gridTemplateColumns: '1fr 1fr' }}>{CHECKS.map(([k, label]) => <label key={k} className="kf-check"><input type="checkbox" checked={Boolean(checks[k])} onChange={(e) => setChecks({ ...checks, [k]: e.target.checked })} />{label}</label>)}</div></div>
        <div className="line" style={{ justifyContent: 'flex-start' }}><label className="btn-secondary" style={{ cursor: 'pointer' }}><Camera size={17} /> Photo of the goods<input type="file" accept="image/*" capture="environment" multiple hidden onChange={addPhotos} /></label>{photos.map((p, i) => <img key={i} src={p} alt={`Goods ${i + 1}`} style={{ height: 52, borderRadius: 8 }} />)}</div>
        {bus && <label className="kf-check"><input type="checkbox" checked={roof} onChange={(e) => setRoof(e.target.checked)} />{tx(lang, 'roofCheck')}</label>}
        <input className="form-input" placeholder="Notes (optional)" aria-label="Notes" maxLength={500} value={notes} onChange={(e) => setNotes(e.target.value)} />
        <button className="btn-primary wide" disabled={busy || code.length !== 4 || !allChecked || !photos.length || (bus && !roof)}>{busy ? '…' : 'Goods are in my vehicle'}</button>
      </form>
    </Sheet>
  );
}

export function DeliverForm({ order, lang, notify, onClose, onDone }) {
  const [code, setCode] = useState('');
  const [mode, setMode] = useState('');
  const [photo, setPhoto] = useState('');
  const [busy, setBusy] = useState(false);
  const cod = order.payment.method === 'cod';
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try { await callApi(auth, 'orders', { action: 'deliver', orderId: order.id, code, collected: cod && Boolean(mode), mode, photo }); onDone(); } catch (err) { notify(err.message, 'error'); setBusy(false); }
  };
  return (
    <Sheet title={`${tx(lang, 'drop')} #${orderCode(order.id)}`} onClose={onClose}>
      <form className="kf" onSubmit={submit}>
        <p><b>{order.items.map((i) => `${i.name}, ${amountText(i)}`).join(', ')}</b><br /><span className="muted">{order.businessName}, {order.deliveryAddress}</span></p>
        {cod ? <div className="say warn"><p>{tx(lang, 'collect')}: <b style={{ fontSize: '1.4rem' }}>{rupees(order.totalAmount)}</b></p><div className="chips" style={{ marginTop: '.6rem' }}>{[['cash', 'Got cash'], ['upi', 'Got UPI']].map(([id, label]) => <button key={id} type="button" aria-pressed={mode === id} onClick={() => setMode(id)}>{label}</button>)}</div></div> : <div className="say">Already paid online. Do not take money from the kitchen.</div>}
        <label className="f">{tx(lang, 'code')} (kitchen)<input className="form-input kf-code" inputMode="numeric" maxLength={4} autoComplete="off" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} /></label>
        <div className="line" style={{ justifyContent: 'flex-start' }}><label className="btn-secondary" style={{ cursor: 'pointer' }}><Camera size={17} /> Delivery photo (optional)<input type="file" accept="image/*" capture="environment" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (f) try { setPhoto(await compressImageFile(f, PHOTO)); } catch (err) { notify(err.message, 'error'); } }} /></label>{photo && <img src={photo} alt="Delivery" style={{ height: 52, borderRadius: 8 }} />}</div>
        <div className="line"><span>{tx(lang, 'pay')}</span><span className="money num">{rupees(riderPay(order))}</span></div>
        <button className="btn-primary wide" disabled={busy || code.length !== 4 || (cod && !mode)}>{busy ? '…' : tx(lang, 'drop')}</button>
      </form>
    </Sheet>
  );
}

// Passing goods to another rider, for example after a breakdown.
export function TransferForm({ carrying, notify, onClose, onDone }) {
  const [offer, setOffer] = useState(null);
  const [form, setForm] = useState({ orderCode: '', code: '' });
  const [busy, setBusy] = useState(false);
  const run = async (fn) => { setBusy(true); try { await fn(); } catch (err) { notify(err.message, 'error'); } setBusy(false); };
  return (
    <Sheet title="Hand over goods" onClose={onClose}>
      {carrying.length > 0 && <div className="box"><h3>Give my goods to another rider</h3>{offer ? <div className="say"><p>Tell the other rider, within 15 minutes:</p><p>Order <b>#{orderCode(offer.id)}</b>, code</p><p className="num" style={{ fontSize: '2rem', fontWeight: 800, letterSpacing: '.2em' }}>{offer.code}</p></div> : carrying.map((o) => <button key={o.id} className="btn-secondary" disabled={busy} onClick={() => run(async () => setOffer({ id: o.id, code: (await callApi(auth, 'orders', { action: 'offer_transfer', orderId: o.id })).code }))}>#{orderCode(o.id)} to {o.businessName}</button>)}</div>}
      <form className="box" onSubmit={(e) => { e.preventDefault(); run(async () => { await callApi(auth, 'orders', { action: 'accept_transfer', ...form }); onDone(); }); }}>
        <h3>Take goods from another rider</h3>
        <label className="f">Order number<input className="form-input" required minLength={6} value={form.orderCode} onChange={(e) => setForm({ ...form, orderCode: e.target.value })} /></label>
        <label className="f">6-digit handover code<input className="form-input" required inputMode="numeric" pattern="\d{6}" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} /></label>
        <button className="btn-primary wide" disabled={busy}>I have the goods</button>
      </form>
    </Sheet>
  );
}

// Two vehicles share a trip. The first driver shows a code, or goes on alone if the second one does not come.
export function GiveForm({ order, lang, notify, onClose, onDone }) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const { second, stop } = order.relay;
  useEffect(() => onSnapshot(doc(db, 'orders', order.id, 'codes', 'relay'), (s) => setCode(s.data()?.code || ''), () => {}), [order.id]);
  // The sheet closes by itself as soon as the second driver has the sacks.
  const finish = useRef(onDone);
  useEffect(() => { finish.current = onDone; });
  useEffect(() => onSnapshot(doc(db, 'orders', order.id), (s) => { if (s.data()?.relay?.state === 'handed') finish.current(); }, () => {}), [order.id]);
  const goOn = async () => {
    if (!window.confirm(tx(lang, 'carryAsk'))) return;
    setBusy(true);
    try { await callApi(auth, 'orders', { action: 'carry_on', orderId: order.id, reason: `${second.riderName} did not come` }); onDone(); } catch (err) { notify(err.message, 'error'); setBusy(false); }
  };
  return (
    <Sheet title={tx(lang, 'giveCode')} onClose={onClose}>
      <div className="line" style={{ flexWrap: 'nowrap' }}><div className="grow"><h3>{second.riderName}</h3><p className="muted">{stop.name}, {tx(lang, 'highwayStop')}. {order.items.map((i) => `${i.name}, ${amountText(i)}`).join('. ')}</p></div>{second.phone && <a className="round" href={`tel:${second.phone}`} aria-label={`Call ${second.riderName}`}><Phone size={18} /></a>}</div>
      <div className="say" style={{ textAlign: 'center' }}><p>{tx(lang, 'giveCodeHelp', { name: second.riderName })}</p><p className="num" style={{ fontSize: 40, fontWeight: 750, letterSpacing: '.2em', lineHeight: 1.3 }}>{code || '…'}</p></div>
      <div className="line"><span>{tx(lang, 'pay')}</span><span className="money num">{rupees(riderPay(order))}</span></div>
      <p className="muted small" style={{ marginTop: 4 }}>{tx(lang, 'notCome', { name: second.riderName })}?</p>
      <button type="button" className="btn-secondary wide" disabled={busy} onClick={goOn}>{tx(lang, 'carryOn')}</button>
    </Sheet>
  );
}

export function TakeOverForm({ order, bus, lang, notify, onClose, onDone }) {
  const [code, setCode] = useState('');
  const [counted, setCounted] = useState(false);
  const [roof, setRoof] = useState(false);
  const [photo, setPhoto] = useState('');
  const [busy, setBusy] = useState(false);
  const { first, stop } = order.relay;
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try { await callApi(auth, 'orders', { action: 'handover', orderId: order.id, code, checklist: { quantity: counted }, photos: [photo] }); onDone(); } catch (err) { notify(err.message, 'error'); setBusy(false); }
  };
  return (
    <Sheet title={tx(lang, 'takeFrom', { name: first.riderName })} onClose={onClose}>
      <form className="kf" onSubmit={submit}>
        <div className="line" style={{ flexWrap: 'nowrap' }}><p className="grow"><b>{order.items.map((i) => `${i.name}, ${amountText(i)}`).join(', ')}</b><br /><span className="muted">{stop.name}, {tx(lang, 'highwayStop')}</span></p>{first.phone && <a className="round" href={`tel:${first.phone}`} aria-label={`Call ${first.riderName}`}><Phone size={18} /></a>}</div>
        <label className="f">{tx(lang, 'code')} ({first.riderName})<input className="form-input kf-code" inputMode="numeric" maxLength={4} autoComplete="off" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} /></label>
        <label className="kf-check"><input type="checkbox" checked={counted} onChange={(e) => setCounted(e.target.checked)} />{tx(lang, 'countOk', { n: sackCount(order.items) })}</label>
        {bus && <label className="kf-check"><input type="checkbox" checked={roof} onChange={(e) => setRoof(e.target.checked)} />{tx(lang, 'roofCheck')}</label>}
        <div className="line" style={{ justifyContent: 'flex-start' }}><label className="btn-secondary" style={{ cursor: 'pointer' }}><Camera size={17} /> Photo of the sacks<input type="file" accept="image/*" capture="environment" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (f) try { setPhoto(await compressImageFile(f, PHOTO)); } catch (err) { notify(err.message, 'error'); } }} /></label>{photo && <img src={photo} alt="Sacks" style={{ height: 52, borderRadius: 8 }} />}</div>
        <button className="btn-primary wide" disabled={busy || code.length !== 4 || !counted || !photo || (bus && !roof)}>{busy ? '…' : tx(lang, 'takeOver')}</button>
      </form>
    </Sheet>
  );
}

// A bus carries passengers, so its licence and photo are checked by KhetFlow once.
export function BusForm({ rider, lang, notify, onClose }) {
  const [form, setForm] = useState({ licence: rider.busLicence || '', vehicleNumber: rider.vehicleNumber || '', ladenKg: rider.busGoodsKg ? String(rider.busGoodsKg * 10) : '' });
  const [photo, setPhoto] = useState('');
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const send = async (e) => {
    e.preventDefault();
    setBusy(true);
    try { await callApi(auth, 'runs', { action: 'register_bus', ...form, ladenKg: Number(form.ladenKg), photo, noRoof: agree }); notify(tx(lang, 'busWait')); onClose(); } catch (err) { notify(err.message, 'error'); setBusy(false); }
  };
  return (
    <Sheet title={tx(lang, 'busTitle')} onClose={onClose}>
      <form className="kf" onSubmit={send}>
        <p className="muted">{tx(lang, 'busHelp')}</p>
        <label className="bus-photo">{photo ? <img src={photo} alt="Your bus" /> : <span><Camera size={24} />{tx(lang, 'busPhoto')}</span>}<input type="file" accept="image/*" capture="environment" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (f) try { setPhoto(await compressImageFile(f, PHOTO)); } catch (err) { notify(err.message, 'error'); } }} /></label>
        <label className="f">{tx(lang, 'busLicence')}<input className="form-input" required minLength={4} maxLength={40} value={form.licence} onChange={set('licence')} /></label>
        <div className="two"><label className="f">{tx(lang, 'plate')}<input className="form-input" required minLength={6} maxLength={15} placeholder="AS01 AB 1234" value={form.vehicleNumber} onChange={set('vehicleNumber')} /></label><label className="f">{tx(lang, 'busWeight')}<input className="form-input" required type="number" inputMode="numeric" min="2000" max="25000" placeholder="16200" value={form.ladenKg} onChange={set('ladenKg')} /></label></div>
        {Number(form.ladenKg) >= 2000 && <p className="say">{tx(lang, 'busGoods', { n: busGoodsKg(form.ladenKg).toLocaleString('en-IN') })}</p>}
        <label className="kf-check"><input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />{tx(lang, 'noRoof')}</label>
        <button className="btn-primary wide" disabled={busy || !photo || !agree}>{busy ? '…' : tx(lang, 'busSend')}</button>
      </form>
    </Sheet>
  );
}
