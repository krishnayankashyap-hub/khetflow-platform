// The driver app: language, login and pages. The work itself is in Dashboard.jsx.
import { createContext, useContext, useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { createUserWithEmailAndPassword, onAuthStateChanged, signInWithEmailAndPassword } from 'firebase/auth';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { Globe } from 'lucide-react';
import Mark from '../../shared/ui/Mark.jsx';
import Splash from '../../shared/ui/Splash.jsx';
import Dashboard from './components/Dashboard.jsx';
import { auth, db } from './firebase/config';
import { LANGUAGES, tx } from './lib/text';
import { VEHICLES } from './lib/riderPay';
import './components/rider.css';

const Language = createContext({ lang: 'en', setLang: () => {} });

export function LanguagePick() {
  const { lang, setLang } = useContext(Language);
  return <label className="pick"><Globe size={18} /><select aria-label={tx(lang, 'language')} value={lang} onChange={(e) => setLang(e.target.value)}>{LANGUAGES.map(([code, name]) => <option key={code} value={code}>{name}</option>)}</select></label>;
}

function Login({ isNew }) {
  const go = useNavigate();
  const { lang } = useContext(Language);
  const [form, setForm] = useState({ id: '', password: '', name: '', phone: '', vehicle: 'tempo', plate: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    const id = form.id.trim();
    const digits = id.replace(/\D/g, '');
    const byPhone = !id.includes('@') && digits.length === 10;
    if (!byPhone && !/\S+@\S+\.\S+/.test(id)) return setError(tx(lang, 'badId'));
    const email = byPhone ? `${digits}@rider.khetflow.com` : id;
    const phone = byPhone ? digits : form.phone.replace(/\D/g, '').slice(-10);
    if (isNew && phone.length < 10) return setError(tx(lang, 'badPhone'));
    setBusy(true);
    try {
      if (isNew) {
        const { user } = await createUserWithEmailAndPassword(auth, email, form.password);
        await setDoc(doc(db, 'riders', user.uid), { riderName: form.name.trim() || 'KhetFlow driver', email, phone, vehicleType: form.vehicle, vehicleNumber: form.plate.trim().toUpperCase(), userType: 'rider', totalDeliveries: 0, totalEarnings: 0, createdAt: serverTimestamp(), isOnline: true });
      } else await signInWithEmailAndPassword(auth, email, form.password);
      return go('/dashboard');
    } catch (err) {
      setError(/invalid-credential|wrong-password|user-not-found/.test(err.code || '') ? tx(lang, 'badLogin') : (err.message || '').replace('Firebase: ', ''));
      return setBusy(false);
    }
  };

  const field = (key, label, props) => <label className="f"><span>{tx(lang, label)}</span><input className="form-input" value={form[key]} onChange={set(key)} {...props} /></label>;
  return (
    <div className="login kf">
      <section className="login-pitch"><svg className="login-road" viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><path d="M-10 250C70 250 60 170 130 165s70 60 140 40S330 90 410 70" /><path className="dash" d="M-10 250C70 250 60 170 130 165s70 60 140 40S330 90 410 70" /><circle cx="130" cy="165" r="9" /><circle cx="270" cy="205" r="9" /></svg><div className="logo"><Mark size={32} light /><b>KhetFlow <small>Driver</small></b></div><h1>{tx(lang, 'pitch')}</h1><p>{tx(lang, 'pitchHelp')}</p></section>
      <section className="login-form">
        <form onSubmit={submit}>
          <div className="line" style={{ flexWrap: 'nowrap' }}><h2>{tx(lang, isNew ? 'signUp' : 'logIn')}</h2><LanguagePick /></div>
          {error && <div role="alert" className="say bad">{error}</div>}
          {isNew && field('name', 'yourName', { required: true, maxLength: 80, autoComplete: 'name' })}
          {field('id', 'idField', { required: true, autoComplete: 'username' })}
          {isNew && form.id.includes('@') && field('phone', 'mobile', { required: true, inputMode: 'tel', autoComplete: 'tel' })}
          {field('password', 'password', { type: 'password', required: true, minLength: 6, autoComplete: isNew ? 'new-password' : 'current-password' })}
          {isNew && <div className="two"><label className="f"><span>{tx(lang, 'vehicle')}</span><select className="form-input" value={form.vehicle} onChange={set('vehicle')}>{VEHICLES.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>{field('plate', 'plate', { required: true, maxLength: 15, placeholder: 'AS01 AB 1234' })}</div>}
          <button className="btn-primary wide big" disabled={busy}>{busy ? '…' : tx(lang, isNew ? 'signUp' : 'logIn')}</button>
          <p className="muted" style={{ textAlign: 'center' }}>{tx(lang, isNew ? 'haveAcc' : 'noAcc')} <button type="button" className="as-link" onClick={() => { setError(''); go(isNew ? '/login' : '/register'); }}>{tx(lang, isNew ? 'logIn' : 'signUp')}</button></p>
        </form>
      </section>
    </div>
  );
}

function OnlyDrivers({ children }) {
  const [user, setUser] = useState(undefined);
  useEffect(() => onAuthStateChanged(auth, setUser), []);
  if (user === undefined) return <Splash />;
  return user ? children : <Navigate to="/login" replace />;
}

const KEEP = 'khetflow_rider_lang';
const savedLanguage = () => { try { const l = localStorage.getItem(KEEP); return LANGUAGES.some(([code]) => code === l) ? l : 'en'; } catch { return 'en'; } };

export default function App() {
  const [lang, setLang] = useState(savedLanguage);
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ur' ? 'rtl' : 'ltr';
    try { localStorage.setItem(KEEP, lang); } catch { /* private mode */ }
  }, [lang]);
  return (
    <Language.Provider value={{ lang, setLang }}>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Login key="new" isNew />} />
          <Route path="/dashboard" element={<OnlyDrivers><Dashboard lang={lang} languagePick={<LanguagePick />} /></OnlyDrivers>} />
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </BrowserRouter>
    </Language.Provider>
  );
}
