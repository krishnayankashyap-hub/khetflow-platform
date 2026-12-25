import { useState } from 'react';
import { createUserWithEmailAndPassword, sendPasswordResetEmail, signInWithEmailAndPassword } from 'firebase/auth';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { ShieldCheck, Truck, Wallet } from 'lucide-react';
import Mark from '../../shared/ui/Mark.jsx';
import { pinOf } from '../../shared/places.js';
import { Field, toast, useAction } from '../../shared/ui/kit.jsx';
import PlaceInput from '../../shared/ui/PlaceInput.jsx';
import { auth, db } from './firebase/config';

const PHONE_DOMAIN = '@khetflow-phone.com';
const friendly = (err) => {
  const code = err.code || '';
  if (/invalid-credential|wrong-password|user-not-found/.test(code)) return 'Wrong email, mobile number or password.';
  if (code.includes('email-already-in-use')) return 'This account already exists. Please log in.';
  if (code.includes('weak-password')) return 'Please use at least 8 characters for the password.';
  if (code.includes('too-many-requests')) return 'Too many tries. Please wait a few minutes.';
  if (code.includes('network')) return 'No connection. Check your internet and try again.';
  return err.message.replace('Firebase: ', '');
};

export default function Auth() {
  const [isNew, setIsNew] = useState(false);
  const [form, setForm] = useState({ id: '', password: '', businessName: '', ownerName: '', phone: '', address: '', pin: null });
  const [busy, run] = useAction();
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  const readId = () => {
    const raw = form.id.trim();
    const digits = raw.replace(/\D/g, '').slice(-10);
    if (!raw.includes('@') && /^[6-9]\d{9}$/.test(digits)) return { email: `${digits}${PHONE_DOMAIN}`, phone: digits };
    if (/^\S+@\S+\.\S+$/.test(raw)) return { email: raw, phone: form.phone.replace(/\D/g, '').slice(-10) };
    throw new Error('Enter a valid email or 10-digit mobile number.');
  };

  const submit = (e) => {
    e.preventDefault();
    run(async () => {
      const { email, phone } = readId();
      try {
        if (!isNew) return await signInWithEmailAndPassword(auth, email, form.password);
        if (!/^[6-9]\d{9}$/.test(phone)) throw new Error('Enter a valid 10-digit mobile number.');
        if (form.password.length < 8) throw new Error('Please use at least 8 characters for the password.');
        const { user } = await createUserWithEmailAndPassword(auth, email, form.password);
        await setDoc(doc(db, 'businesses', user.uid), { email, businessName: form.businessName.trim(), ownerName: form.ownerName.trim(), phone, businessPhone: phone, address: form.address.trim(), pin: form.pin, userType: 'business', createdAt: serverTimestamp() });
      } catch (err) {
        throw new Error(friendly(err));
      }
      return undefined;
    });
  };

  const reset = () => run(async () => {
    const { email } = readId();
    if (email.endsWith(PHONE_DOMAIN)) throw new Error('For mobile-number accounts, contact KhetFlow support to reset the password.');
    await sendPasswordResetEmail(auth, email).catch(() => {});
    toast('If this email has an account, a reset link is on its way.');
  });

  return (
    <div className="auth">
      <section className="auth-pitch">
        <div className="brand"><Mark size={34} light /> <span>KhetFlow<small>for Business</small></span></div>
        <h1>Buy Grade B and C produce straight from farms</h1>
        <p className="pitch-big"><b>30 to 40% less</b><span>Grade B usually costs 30 to 40% less per kg than Grade A at the mandi, before delivery.</span></p>
        <ul>
          <li><ShieldCheck size={18} /> See what is in the sack before you buy</li>
          <li><Truck size={18} /> Follow the truck to your kitchen</li>
          <li><Wallet size={18} /> The farmer is paid only after you check the goods</li>
        </ul>
      </section>
      <section className="auth-form">
        <form onSubmit={submit}>
          <div><h1>{isNew ? 'Create a business account' : 'Log in'}</h1><p className="muted">{isNew ? 'For hotels, restaurants, caterers and food makers.' : 'Welcome back to your buying desk.'}</p></div>
          {isNew && <>
            <Field label="Business name"><input className="input" name="businessName" required maxLength={100} autoComplete="organization" value={form.businessName} onChange={set('businessName')} /></Field>
            <Field label="Contact person"><input className="input" name="ownerName" required maxLength={80} autoComplete="name" value={form.ownerName} onChange={set('ownerName')} /></Field>
          </>}
          <Field label="Email or mobile number"><input className="input" name="identifier" required autoComplete="username" value={form.id} onChange={set('id')} /></Field>
          {isNew && form.id.includes('@') && <Field label="Mobile number"><input className="input" name="phone" required inputMode="tel" autoComplete="tel" value={form.phone} onChange={set('phone')} /></Field>}
          {isNew && <Field label="Delivery address" hint="Include the area and city, for example: Paltan Bazar, Guwahati"><PlaceInput className="input" name="address" aria-label="Delivery address" required minLength={5} maxLength={300} value={form.address} onText={(address) => setForm((f) => ({ ...f, address, pin: null }))} onPick={(p) => setForm((f) => ({ ...f, address: p.text, pin: pinOf(p) }))} /></Field>}
          <Field label="Password" hint={isNew ? 'At least 8 characters' : ''}><input className="input" name="password" type="password" required autoComplete={isNew ? 'new-password' : 'current-password'} value={form.password} onChange={set('password')} /></Field>
          <button className="btn full" disabled={busy}>{busy ? 'Please wait…' : isNew ? 'Create account' : 'Log in'}</button>
          <div className="row between wrap">
            <button type="button" className="btn line small" onClick={() => setIsNew(!isNew)}>{isNew ? 'I have an account' : 'Create an account'}</button>
            {!isNew && <button type="button" className="btn line small" onClick={reset}>Forgot password</button>}
          </div>
        </form>
      </section>
    </div>
  );
}
