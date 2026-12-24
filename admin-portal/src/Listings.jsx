import { useState } from 'react';
import { rupees } from '../../shared/api.js';
import { gradeText, listingBadge } from '../../shared/orderRules.js';
import { Dialog, Empty, Field, useAction } from '../../shared/ui/kit.jsx';
import DeleteButton from './DeleteButton.jsx';

export default function Listings({ listings, act }) {
  const [tab, setTab] = useState('Active');
  const [ask, setAsk] = useState(null);
  const [reason, setReason] = useState('');
  const [busy, run] = useAction();
  const shown = listings.filter((l) => tab === 'All' || listingBadge(l).label === tab);
  return (
    <>
      <div className="page-head"><div><h1>Listings</h1><p>Hide produce that looks wrong or unsafe.</p></div></div>
      <div className="chips">{['Active', 'Paused', 'Sold out', 'Removed', 'All'].map((t) => <button key={t} className="chip" aria-pressed={tab === t} onClick={() => setTab(t)}>{t}</button>)}</div>
      <div className="card table-wrap">{!shown.length ? <Empty title="No listings here" /> : <table><thead><tr><th>Photo</th><th>Produce</th><th>Farm</th><th className="r">Price per kg</th><th className="r">Stock</th><th>Status</th><th /></tr></thead><tbody>{shown.map((l) => { const b = listingBadge(l); return <tr key={l.id}><td>{l.image ? <img src={l.image} alt="" style={{ width: 54, height: 42, objectFit: 'cover', borderRadius: 6 }} /> : <span className="muted small">None</span>}</td><td className="strong">{l.name} <span className="badge">{gradeText(l)}</span>{l.simulated && <span className="badge warn">Simulated</span>}{l.demo ? <span className="badge warn">Demo photo</span> : l.heapPass && <span className="badge good">Heap Pass</span>}</td><td>{l.farmName}<div className="small muted">{l.farmLocation}</div></td><td className="r">{rupees(l.price)}</td><td className="r">{l.quantity} kg</td><td><span className={`badge ${b.tone}`}>{b.label}</span>{l.hiddenByAdmin && <span className="badge bad">Hidden by admin</span>}</td><td><div className="row">{!act.readOnly && ['Active', 'Paused'].includes(b.label) && <button className="btn small line" onClick={() => { setAsk(l); setReason(''); }}>{b.label === 'Active' ? 'Hide' : 'Show again'}</button>}<DeleteButton act={act} kind="listing" id={l.id} name={`${l.name}, ${l.quantity} kg`} note="It disappears for the farmer and all kitchens." /></div></td></tr>; })}</tbody></table>}</div>
      {ask && <Dialog title={`${ask.status === 'active' ? 'Hide' : 'Show'} ${ask.name}`} onClose={() => setAsk(null)}><form className="stack" onSubmit={(e) => { e.preventDefault(); run(async () => { await act('set_listing', { listingId: ask.id, status: ask.status === 'active' ? 'paused' : 'active', reason }); setAsk(null); }, 'Saved.'); }}><Field label="Reason (saved in the log)"><input className="input" required minLength={5} value={reason} onChange={(e) => setReason(e.target.value)} /></Field><button className="btn" disabled={busy}>Save</button></form></Dialog>}
    </>
  );
}
