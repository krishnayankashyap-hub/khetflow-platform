import { useCallback, useEffect, useRef, useState } from 'react';
import { Bell, BellOff, BellRing } from 'lucide-react';
import { disableAlerts, enableAlerts } from '../../../shared/alerts.js';
import { callApi, rupees, toMs } from '../../../shared/api.js';
import { RIDER_RING_SECONDS } from '../../../shared/orderRules.js';
import { useCountdown } from '../../../shared/ui/kit.jsx';
import { useAlertState, useRing } from '../../../shared/ui/useAlerts.js';
import { auth } from '../firebase/config';
import { riderPay } from '../lib/riderPay';
import { tx } from '../lib/text';
import './rider.css';

export function SoundButton({ lang }) {
  const state = useAlertState();
  const on = state === 'on';
  const label = tx(lang, on ? 'soundOn' : state === 'blocked' ? 'soundTap' : 'soundOff');
  const Icon = on ? BellRing : state === 'blocked' ? Bell : BellOff;
  return <button type="button" className={`round ${on ? 'on' : 'off'}`} onClick={() => (on ? disableAlerts() : enableAlerts())} aria-pressed={on} aria-label={label} title={label}><Icon size={20} /></button>;
}

function Card({ job, run, small, lang, notify, onSkip, onTaken, onSee }) {
  const [until] = useState(() => Date.now() + RIDER_RING_SECONDS * 1000);
  const left = useCountdown(until);
  const [busy, setBusy] = useState(false);
  useRing(`job-${job.id}`, { seconds: RIDER_RING_SECONDS, title: tx(lang, 'newJob'), body: `${job.farmName} → ${job.businessName}, ${rupees(riderPay(job))}` });
  useEffect(() => { if (left === 0) onSkip(); }, [left, onSkip]);
  const take = async () => {
    setBusy(true);
    try {
      await callApi(auth, run ? 'runs' : 'orders', run ? { action: 'add', runId: run.id, orderId: job.id } : { action: 'rider_accept', orderId: job.id });
      onTaken(job);
    } catch (err) { notify(err.message, 'error'); onSkip(); }
  };
  // While the driver is planning a trip, a new job must not cover the screen.
  if (small) return (
    <div className="kf job-card" role="status">
      <div className="grow"><p><b>{tx(lang, 'newJob')}: {rupees(riderPay(job))}</b></p><p className="muted">{(job.farmAddress || job.farmName).split(',')[0]} → {(job.deliveryAddress || job.businessName).split(',')[0]}, {job.distanceKm} km</p></div>
      <button type="button" className="btn-secondary" onClick={onSkip}>{tx(lang, 'skip')}</button>
      <button type="button" className="btn-primary" onClick={() => { onSkip(); onSee(job); }}>{tx(lang, 'see')}</button>
    </div>
  );
  return (
    <div className="kf-veil" role="alertdialog" aria-modal="true" aria-label={tx(lang, 'newJob')}>
      <div className="kf-sheet kf">
        <div className="kf-bell"><div className="kf-ring"><svg viewBox="0 0 80 80" aria-hidden="true"><circle cx="40" cy="40" r="35" fill="none" stroke="rgb(255 255 255 / 25%)" strokeWidth="6" /><circle cx="40" cy="40" r="35" fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round" strokeDasharray="220" strokeDashoffset={220 * (1 - left / RIDER_RING_SECONDS)} /></svg><b>{left}</b></div><div><p>{run ? tx(lang, 'more') : tx(lang, 'newJob')}</p><p style={{ fontSize: '1.7rem', fontWeight: 800 }}>{rupees(riderPay(job))}</p></div></div>
        <div><h3>{job.farmName}</h3><p className="muted">{job.farmAddress}</p><p className="muted">↓ {job.distanceKm} km</p><h3>{job.businessName}</h3><p className="muted">{job.deliveryAddress}</p></div>
        <p><b>{job.items.map((i) => i.name).join(', ')}</b>, {job.totalKg} kg{job.payment.method === 'cod' && <>. {tx(lang, 'collect')}: <b>{rupees(job.totalAmount)}</b></>}</p>
        <div className="line"><button className="btn-secondary" disabled={busy} onClick={onSkip}>{tx(lang, 'skip')}</button><button className="btn-primary" style={{ flex: 2 }} disabled={busy} onClick={take}>{tx(lang, 'accept')}</button></div>
      </div>
    </div>
  );
}

// Rings once for each new job. Skipped and missed jobs stay in the list, but do not ring again.
export default function JobBell({ jobs, run, small, ready, lang, notify, onTaken, onSee }) {
  const seen = useRef(null);
  const [queue, setQueue] = useState([]);
  useEffect(() => {
    if (!ready) return;
    // Jobs older than two minutes when the app opens are only listed.
    seen.current ??= new Set(jobs.filter((j) => Date.now() - toMs(j.updatedAt) > 120_000).map((j) => j.id));
    const fresh = jobs.filter((j) => !seen.current.has(j.id));
    if (!fresh.length) return;
    fresh.forEach((j) => seen.current.add(j.id));
    setQueue((q) => [...q, ...fresh.map((j) => j.id)]);
  }, [jobs, ready]);
  const job = queue.map((id) => jobs.find((j) => j.id === id)).find(Boolean);
  const drop = useCallback((id) => setQueue((q) => q.filter((x) => x !== id)), []);
  return job ? <Ringing key={job.id} job={job} drop={drop} {...{ run, small, lang, notify, onTaken, onSee }} /> : null;
}

function Ringing({ job, drop, onTaken, ...rest }) {
  const skip = useCallback(() => drop(job.id), [drop, job.id]);
  return <Card job={job} {...rest} onSkip={skip} onTaken={(j) => { drop(j.id); onTaken(j); }} />;
}
