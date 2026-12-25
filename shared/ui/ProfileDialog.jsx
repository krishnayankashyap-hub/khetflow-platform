// Profile editor for the farmer and rider apps, including the UPI ID used for payouts.
import { useState } from 'react';
import { pinOf } from '../places.js';
import PlaceInput from './PlaceInput.jsx';

const box = { width: '100%', marginTop: 4, minHeight: 46, padding: '8px 12px', border: '1px solid #cbd5e1', borderRadius: 10, fontSize: 16, background: '#fff', color: '#0f172a' };
const button = { flex: 1, minHeight: 48, borderRadius: 12, border: '1px solid #cbd5e1', background: '#fff', fontWeight: 700, fontSize: 15, cursor: 'pointer' };

export default function ProfileDialog({ title, profile, fields, onSave, onClose }) {
  const [form, setForm] = useState(() => Object.fromEntries(fields.map(([key]) => [key, profile?.[key] || ''])));
  const [pin, setPin] = useState(profile?.pin || null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const save = async (e) => {
    e.preventDefault();
    const clean = Object.fromEntries(Object.entries(form).map(([k, v]) => [k, String(v).trim()]));
    if ('phone' in clean) {
      clean.phone = clean.phone.replace(/\D/g, '').slice(-10);
      if (!/^[6-9]\d{9}$/.test(clean.phone)) return setError('Enter a valid 10-digit mobile number.');
    }
    if (clean.upiId && !/^[\w.-]{2,}@[a-zA-Z]{2,}$/.test(clean.upiId)) return setError('This UPI ID does not look right. Example: name@bank');
    // The exact spot counts only for the address it was picked with.
    if ('location' in clean) clean.pin = pin?.text === clean.location ? pin : null;
    setBusy(true);
    try { await onSave(clean); return onClose(); } catch { setError('Could not save. Check your internet and try again.'); return setBusy(false); }
  };
  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 10500, background: 'rgb(15 23 42 / 60%)', display: 'grid', placeItems: 'center', padding: 16, overflowY: 'auto' }}>
      <form onSubmit={save} role="dialog" aria-modal="true" aria-label={title} style={{ width: 'min(420px, 100%)', background: '#fff', borderRadius: 18, padding: 20, display: 'grid', gap: 14, color: '#0f172a' }}>
        <h2 style={{ fontSize: 19, fontWeight: 800, margin: 0 }}>{title}</h2>
        {fields.map(([key, label, hint, options]) => (
          <label key={key} style={{ fontSize: 14, fontWeight: 650 }}>{label}
            {options ? <select style={box} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })}>{options.map((o) => <option key={o} value={o}>{o}</option>)}</select>
              : key === 'location' ? <PlaceInput style={box} required maxLength={200} aria-label={label} value={form[key]} onText={(v) => setForm((f) => ({ ...f, [key]: v }))} onPick={(p) => { setForm((f) => ({ ...f, [key]: p.text })); setPin(pinOf(p)); }} />
              : <input style={box} required={key !== 'upiId'} maxLength={80} inputMode={key === 'phone' ? 'tel' : 'text'} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />}
            {hint && <span style={{ display: 'block', fontWeight: 400, color: '#526077', fontSize: 13, marginTop: 3 }}>{hint}</span>}
          </label>
        ))}
        {error && <p role="alert" style={{ margin: 0, color: '#a8261d', fontWeight: 600, fontSize: 14 }}>{error}</p>}
        <div style={{ display: 'flex', gap: 10 }}><button type="button" style={button} onClick={onClose}>Cancel</button><button disabled={busy} style={{ ...button, background: '#0f6b45', borderColor: '#0f6b45', color: '#fff' }}>Save</button></div>
      </form>
    </div>
  );
}
