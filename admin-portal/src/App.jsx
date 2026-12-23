import { useEffect, useState } from 'react';
import { onAuthStateChanged, sendPasswordResetEmail, signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import { ShieldCheck } from 'lucide-react';
import { Field, Loading, toast, Toasts, useAction } from '../../shared/ui/kit.jsx';
import Console from './Console.jsx';
import { auth, db } from './firebase/config';

function Login() {
  const [form, setForm] = useState({ email: '', password: '' });
  const [busy, run] = useAction();
  const submit = (e) => { e.preventDefault(); run(() => signInWithEmailAndPassword(auth, form.email.trim(), form.password).catch((err) => { throw new Error(/too-many/.test(err.code) ? 'Too many tries. Please wait a few minutes.' : /network/.test(err.code) ? 'No connection. Check your internet.' : 'Wrong email or password.'); })); };
  return (
    <div className="center"><form className="card pad stack" style={{ width: 'min(400px, calc(100vw - 32px))' }} onSubmit={submit}>
      <div><h1><ShieldCheck size={22} style={{ verticalAlign: '-3px' }} /> KhetFlow Admin</h1><p className="muted">For the KhetFlow team only.</p></div>
      <Field label="Email"><input className="input" name="email" type="email" required autoComplete="username" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
      <Field label="Password"><input className="input" name="password" type="password" required autoComplete="current-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></Field>
      <button className="btn" disabled={busy}>Log in</button>
      <button type="button" className="btn line small" onClick={() => run(async () => { if (!form.email) throw new Error('Type your email first.'); await sendPasswordResetEmail(auth, form.email.trim()).catch(() => {}); toast('If this email has an account, a reset link is on its way.'); })}>Forgot password</button>
    </form></div>
  );
}

export default function App() {
  const [user, setUser] = useState(undefined);
  const [admin, setAdmin] = useState(undefined);
  useEffect(() => onAuthStateChanged(auth, (u) => { setAdmin(undefined); setUser(u); }), []);
  useEffect(() => (user ? onSnapshot(doc(db, 'admins', user.uid), (s) => setAdmin(s.data() || null), () => setAdmin(null)) : undefined), [user]);
  let view = <Loading />;
  if (user === null) view = <Login />;
  else if (user && admin === null) view = <div className="center"><div className="card pad stack" style={{ maxWidth: 460 }}><h2>This account is not an admin yet</h2><p>The owner can add it in the Firebase console: Firestore → <b>admins</b> collection → a document with this ID:</p><code style={{ overflowWrap: 'anywhere' }}>{user.uid}</code><button className="btn" onClick={() => signOut(auth)}>Log out</button></div></div>;
  else if (user && admin) view = <Console admin={admin} />;
  return <>{view}<Toasts /></>;
}
