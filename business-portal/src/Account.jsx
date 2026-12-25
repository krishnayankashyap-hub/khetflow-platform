import { useState } from 'react';
import { signOut } from 'firebase/auth';
import { doc, updateDoc } from 'firebase/firestore';
import { pinCoords, pinOf } from '../../shared/places.js';
import { Field, useAction } from '../../shared/ui/kit.jsx';
import PlaceInput from '../../shared/ui/PlaceInput.jsx';
import TripMap from '../../shared/ui/TripMap.jsx';
import { auth, db } from './firebase/config';

export default function Account({ user, profile, go }) {
  const [form, setForm] = useState({ businessName: profile.businessName || '', ownerName: profile.ownerName || '', phone: profile.phone || '', address: profile.address || '', pin: profile.pin || null, gstin: profile.gstin || '' });
  const [busy, run] = useAction();
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const spot = pinCoords(form.pin, form.address.trim());
  const save = (e) => { e.preventDefault(); run(async () => {
    const phone = form.phone.replace(/\D/g, '').slice(-10);
    if (!/^[6-9]\d{9}$/.test(phone)) throw new Error('Enter a valid 10-digit mobile number.');
    const gstin = form.gstin.trim().toUpperCase();
    if (gstin && !/^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/.test(gstin)) throw new Error('This GSTIN does not look right. It has 15 letters and numbers.');
    await updateDoc(doc(db, 'businesses', user.uid), { businessName: form.businessName.trim(), ownerName: form.ownerName.trim(), phone, businessPhone: phone, address: form.address.trim(), pin: spot ? form.pin : null, gstin });
  }, 'Saved.'); };
  return (
    <>
      <div className="page-head"><div><h1>Account</h1><p>These details are used for deliveries.</p></div><span className={`badge ${profile.verified ? 'good' : 'warn'}`}>{profile.verified ? 'Verified by KhetFlow' : 'Verification pending'}</span></div>
      <form className="card pad account-form" onSubmit={save}>
        <Field label="Business name"><input className="input" required maxLength={100} value={form.businessName} onChange={set('businessName')} /></Field>
        <Field label="Contact person"><input className="input" required maxLength={80} value={form.ownerName} onChange={set('ownerName')} /></Field>
        <Field label="Mobile number"><input className="input" required inputMode="tel" value={form.phone} onChange={set('phone')} /></Field>
        <Field label="Delivery address"><PlaceInput className="input" aria-label="Delivery address" required maxLength={300} value={form.address} onText={(address) => setForm((f) => ({ ...f, address }))} onPick={(p) => setForm((f) => ({ ...f, address: p.text, pin: pinOf(p) }))} /></Field>
        <Field label="GSTIN (optional)"><input className="input" maxLength={15} value={form.gstin} onChange={set('gstin')} /></Field>
        {spot && <div className="span account-map"><TripMap end={spot} height="220px" /></div>}
        <button className="btn span" disabled={busy}>Save changes</button>
      </form>
      <div className="row wrap"><button className="btn line" onClick={() => go('support')}>Help and complaints</button><button className="btn line" onClick={() => signOut(auth)}>Log out</button></div>
    </>
  );
}
