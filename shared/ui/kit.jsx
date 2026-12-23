// Small building blocks shared by the business and admin portals.
import { useEffect, useRef, useState } from 'react';
import { buildTimeline, statusLabel, statusTone } from '../orderRules.js';
import { whenText } from '../api.js';

const toastFns = new Set();
export const toast = (message, kind = 'ok') => toastFns.forEach((fn) => fn({ id: Math.random(), message, kind }));

export function Toasts() {
  const [items, setItems] = useState([]);
  useEffect(() => {
    const add = (t) => {
      setItems((list) => [...list.slice(-2), t]);
      setTimeout(() => setItems((list) => list.filter((x) => x.id !== t.id)), t.kind === 'bad' ? 7000 : 4000);
    };
    toastFns.add(add);
    return () => toastFns.delete(add);
  }, []);
  return <div className="toasts" role="status" aria-live="polite">{items.map((t) => <div key={t.id} className={`toast ${t.kind}`}>{t.message}</div>)}</div>;
}

export function Dialog({ title, onClose, wide, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const before = document.activeElement;
    ref.current?.focus();
    const onKey = (e) => e.key === 'Escape' && onClose?.();
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('keydown', onKey); before?.focus?.(); };
  }, [onClose]);
  return (
    <div className="veil" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div className={`dialog ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={ref}>
        <div className="row between"><h2>{title}</h2><button type="button" className="icon-btn" aria-label="Close" onClick={onClose}>✕</button></div>
        {children}
      </div>
    </div>
  );
}

export const StatusBadge = ({ status }) => <span className={`badge ${statusTone(status)}`}>{statusLabel(status)}</span>;
export const Loading = () => <div className="center"><div className="spin" role="status" aria-label="Loading" /></div>;
export const Empty = ({ title, children }) => <div className="empty"><h2>{title}</h2>{children}</div>;
export const Field = ({ label, hint, children }) => <label className="field"><span>{label}</span>{children}{hint && <span className="hint">{hint}</span>}</label>;

export function Timeline({ order }) {
  return (
    <ol className="line-steps">
      {buildTimeline(order).map((s) => (
        <li key={s.key} className={s.done ? 'done' : s.current ? 'now' : ''}>
          <span>{s.label}{s.done && s.by && <span className="muted small"> · {s.by}</span>}</span>
          <span className="muted small num">{s.done ? whenText(s.at) : ''}</span>
        </li>
      ))}
    </ol>
  );
}

// Seconds left until a moment, updated every second.
export function useCountdown(untilMs) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!untilMs || untilMs < Date.now()) return undefined;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [untilMs]);
  return Math.max(0, Math.ceil(((untilMs || 0) - now) / 1000));
}
export const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

// Runs an action once at a time and shows its error.
export function useAction() {
  const [busy, setBusy] = useState(false);
  const run = async (fn, done) => {
    if (busy) return undefined;
    setBusy(true);
    try {
      const result = await fn();
      if (done) toast(done);
      return result;
    } catch (err) {
      toast(err.message || 'Something went wrong.', 'bad');
      return undefined;
    } finally {
      setBusy(false);
    }
  };
  return [busy, run];
}
