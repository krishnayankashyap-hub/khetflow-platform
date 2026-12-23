import { useState } from 'react';
import { rupees, whenText } from '../../shared/api.js';
import { Dialog, Empty, Field, useAction } from '../../shared/ui/kit.jsx';
import DeleteButton from './DeleteButton.jsx';

const KIND = { farmer: ['Farmers', 'farmerName', 'location'], business: ['Businesses', 'businessName', 'address'], rider: ['Riders', 'riderName', 'vehicleType'] };

export default function People({ farmers, businesses, riders, orders, act }) {
  const [kind, setKind] = useState('business');
  const [search, setSearch] = useState('');
  const [pause, setPause] = useState(null);
  const [reason, setReason] = useState('');
  const [busy, run] = useAction();
  const [, nameKey, infoKey] = KIND[kind];
  const all = { farmer: farmers, business: businesses, rider: riders };
  const rows = all[kind].filter((p) => `${p[nameKey]} ${p.phone} ${p.email} ${p[infoKey]} ${p.farmName || ''}`.toLowerCase().includes(search.toLowerCase()));
  const ordersOf = (uid) => orders.filter((o) => o[`${kind}Id`] === uid).length;
  const set = (p, change, done) => run(() => act('set_account', { role: kind, uid: p.id, ...change }), done);
  return (
    <>
      <div className="page-head"><div><h1>People</h1><p>Verify real accounts and pause the ones that break the rules.</p></div></div>
      <div className="row wrap"><div className="chips">{Object.entries(KIND).map(([id, [label]]) => <button key={id} className="chip" aria-pressed={kind === id} onClick={() => setKind(id)}>{label} {all[id].length}</button>)}</div><input className="input" style={{ maxWidth: 300 }} placeholder="Search name, phone or place" aria-label="Search people" value={search} onChange={(e) => setSearch(e.target.value)} /></div>
      <div className="card table-wrap">{!rows.length ? <Empty title="Nobody found" /> : <table><thead><tr><th>Name</th><th>Contact</th><th>{kind === 'rider' ? 'Vehicle' : 'Place'}</th><th className="r">Orders</th><th className="r">{kind === 'business' ? 'GSTIN' : 'Earned'}</th><th>Joined</th><th>Account</th><th /></tr></thead><tbody>{rows.map((p) => <tr key={p.id}><td className="strong">{p[nameKey] || 'No name'}{p.farmName && <div className="small muted">{p.farmName}</div>}</td><td className="small">{p.phone && <a href={`tel:${p.phone}`}>{p.phone}</a>}<div className="muted">{/phone\.com|khetflow\.com/.test(p.email || '') ? '' : p.email}</div></td><td className="small">{p[infoKey]} {p.vehicleNumber}</td><td className="r">{ordersOf(p.id)}</td><td className="r">{kind === 'business' ? p.gstin || <span className="muted">Not given</span> : rupees(p.totalEarnings)}</td><td className="small muted">{whenText(p.createdAt)}</td><td>{p.suspended ? <span className="badge bad">Paused</span> : p.verified ? <span className="badge good">Verified</span> : <span className="badge warn">Not verified</span>}</td><td><div className="row">{!p.suspended && <button className="btn small line" disabled={busy} onClick={() => set(p, { verified: !p.verified }, p.verified ? 'Verification removed.' : 'Verified.')}>{p.verified ? 'Unverify' : 'Verify'}</button>}{p.suspended ? <button className="btn small line" disabled={busy} onClick={() => set(p, { suspended: false }, 'Account is active again.')}>Activate</button> : <button className="btn small line bad" onClick={() => { setPause(p); setReason(''); }}>Pause</button>}<DeleteButton act={act} kind="person" role={kind} id={p.id} name={p[nameKey] || 'this account'} note={`Their profile and login are deleted${kind === 'farmer' ? ', and all their listings' : ''}. Finished orders stay.`} /></div></td></tr>)}</tbody></table>}</div>
      {pause && <Dialog title={`Pause ${pause[nameKey]}?`} onClose={() => setPause(null)}><form className="stack" onSubmit={(e) => { e.preventDefault(); run(async () => { await act('set_account', { role: kind, uid: pause.id, suspended: true, reason }); setPause(null); }, 'Account paused.'); }}><p>They can still log in, but cannot sell, order or take jobs.{kind === 'farmer' && ' Their listings are hidden.'}</p><Field label="Reason (saved in the log)"><input className="input" required minLength={5} value={reason} onChange={(e) => setReason(e.target.value)} /></Field><button className="btn bad" disabled={busy}>Pause account</button></form></Dialog>}
    </>
  );
}
