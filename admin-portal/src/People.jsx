import { useState } from 'react';
import { rupees, whenText } from '../../shared/api.js';
import { Dialog, Empty, Field, useAction } from '../../shared/ui/kit.jsx';
import DeleteButton from './DeleteButton.jsx';

const KIND = { farmer: ['Farmers', 'farmerName', 'location'], business: ['Businesses', 'businessName', 'address'], rider: ['Riders', 'riderName', 'vehicleType'] };

const BUS = { waiting: ['Bus: check papers', 'warn'], ok: ['Bus approved', 'good'], refused: ['Bus refused', 'bad'] };

// Passenger buses may carry sacks only after someone here has seen the licence number and the photo.
function BusCheck({ paper: p, act, onClose }) {
  const [reason, setReason] = useState('');
  const [busy, run] = useAction();
  const answer = (good) => run(async () => { await act('check_bus', { uid: p.id, good, reason }); onClose(); }, good ? 'The bus is approved.' : 'The driver sees your reason.');
  return (
    <Dialog title={`Bus ${p.vehicleNumber}`} onClose={onClose}>
      <img src={p.photo} alt={`Bus ${p.vehicleNumber}`} style={{ width: '100%', maxHeight: 340, objectFit: 'contain', borderRadius: 12, background: '#f1f5f9' }} />
      <dl className="kv"><dt>Driver</dt><dd>{p.riderName}</dd><dt>Licence number</dt><dd>{p.licence}</dd><dt>Number plate</dt><dd>{p.vehicleNumber}</dd><dt>Loaded weight</dt><dd>{p.ladenKg.toLocaleString('en-IN')} kg</dd><dt>Goods allowed</dt><dd>{p.goodsKg.toLocaleString('en-IN')} kg, 10% of the loaded weight</dd><dt>Roof</dt><dd>The driver agreed to put nothing on the roof</dd></dl>
      <div className="note">Compare the plate in the photo with the number above, and ask the State Transport Authority if you are not sure about the licence. KhetFlow cannot check it automatically.</div>
      <Field label="Reason, only if you refuse"><input className="input" maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="The number plate cannot be read" /></Field>
      <div className="row"><button className="btn" disabled={busy} onClick={() => answer(true)}>Approve bus</button><button className="btn line bad" disabled={busy || reason.trim().length < 5} onClick={() => answer(false)}>Refuse</button></div>
    </Dialog>
  );
}

export default function People({ farmers, businesses, riders, buses, orders, act }) {
  const waiting = buses.filter((b) => b.state === 'waiting');
  const [kind, setKind] = useState(waiting.length ? 'rider' : 'business');
  const [bus, setBus] = useState('');
  const paper = buses.find((b) => b.id === bus);
  const [search, setSearch] = useState('');
  const [pause, setPause] = useState(null);
  const [reason, setReason] = useState('');
  const [busy, run] = useAction();
  const [, nameKey, infoKey] = KIND[kind];
  const all = { farmer: farmers, business: businesses, rider: riders };
  const rows = all[kind].filter((p) => `${p[nameKey]} ${p.phone} ${p.email} ${p[infoKey]} ${p.farmName || ''}`.toLowerCase().includes(search.toLowerCase()));
  const ordersOf = (uid) => orders.filter((o) => o[`${kind}Id`] === uid || (kind === 'rider' && o.relay?.first.riderId === uid)).length;
  const set = (p, change, done) => run(() => act('set_account', { role: kind, uid: p.id, ...change }), done);
  return (
    <>
      <div className="page-head"><div><h1>People</h1><p>Verify real accounts and pause the ones that break the rules.</p></div></div>
      {waiting.length > 0 && <section className="card"><h2 style={{ padding: '14px 16px 6px' }}>Buses to check</h2>{waiting.map((b) => <button key={b.id} className="todo" onClick={() => setBus(b.id)}><img src={b.photo} alt="" style={{ width: 62, height: 44, objectFit: 'cover', borderRadius: 8 }} /><span className="grow"><span className="strong">{b.riderName}</span><br /><span className="small muted">{b.vehicleNumber}, licence {b.licence}</span></span><span className="badge warn">Check</span></button>)}</section>}
      <div className="row wrap"><div className="chips">{Object.entries(KIND).map(([id, [label]]) => <button key={id} className="chip" aria-pressed={kind === id} onClick={() => setKind(id)}>{label} {all[id].length}</button>)}</div><input className="input" style={{ maxWidth: 300 }} placeholder="Search name, phone or place" aria-label="Search people" value={search} onChange={(e) => setSearch(e.target.value)} /></div>
      <div className="card table-wrap">{!rows.length ? <Empty title="Nobody found" /> : <table><thead><tr><th>Name</th><th>Contact</th><th>{kind === 'rider' ? 'Vehicle' : 'Place'}</th><th className="r">Orders</th><th className="r">{kind === 'business' ? 'GSTIN' : 'Earned'}</th><th>Joined</th><th>Account</th><th /></tr></thead><tbody>{rows.map((p) => <tr key={p.id}><td className="strong">{p[nameKey] || 'No name'}{p.farmName && <div className="small muted">{p.farmName}</div>}</td><td className="small">{p.phone && <a href={`tel:${p.phone}`}>{p.phone}</a>}<div className="muted">{/phone\.com|khetflow\.com/.test(p.email || '') ? '' : p.email}</div></td><td className="small">{p[infoKey]} {p.vehicleNumber}{kind === 'rider' && p.vehicleType === 'bus' && <div>{buses.some((b) => b.id === p.id) ? <button className={`badge ${BUS[p.busCheck]?.[1] || 'warn'}`} style={{ border: 0 }} onClick={() => setBus(p.id)}>{BUS[p.busCheck]?.[0] || 'Bus: papers'}</button> : <span className="badge">No bus papers yet</span>}</div>}</td><td className="r">{ordersOf(p.id)}</td><td className="r">{kind === 'business' ? p.gstin || <span className="muted">Not given</span> : rupees(p.totalEarnings)}</td><td className="small muted">{whenText(p.createdAt)}</td><td>{p.suspended ? <span className="badge bad">Paused</span> : p.verified ? <span className="badge good">Verified</span> : <span className="badge warn">Not verified</span>}</td><td>{!act.readOnly && <div className="row">{kind === 'farmer' && !p.suspended && <button className="btn small line" disabled={busy} title="A marked sample lot with a heap report. Its orders ring in this farmer's app." onClick={() => run(() => act('give_sample', { uid: p.id }), `${p[nameKey]} has a sample heap lot now.`)}>Give sample heap</button>}{!p.suspended && <button className="btn small line" disabled={busy} onClick={() => set(p, { verified: !p.verified }, p.verified ? 'Verification removed.' : 'Verified.')}>{p.verified ? 'Unverify' : 'Verify'}</button>}{p.suspended ? <button className="btn small line" disabled={busy} onClick={() => set(p, { suspended: false }, 'Account is active again.')}>Activate</button> : <button className="btn small line bad" onClick={() => { setPause(p); setReason(''); }}>Pause</button>}<DeleteButton act={act} kind="person" role={kind} id={p.id} name={p[nameKey] || 'this account'} note={`Their profile and login are deleted${kind === 'farmer' ? ', and all their listings' : ''}. Finished orders stay.`} /></div>}</td></tr>)}</tbody></table>}</div>
      {paper && <BusCheck paper={paper} act={act} onClose={() => setBus('')} />}
      {pause && <Dialog title={`Pause ${pause[nameKey]}?`} onClose={() => setPause(null)}><form className="stack" onSubmit={(e) => { e.preventDefault(); run(async () => { await act('set_account', { role: kind, uid: pause.id, suspended: true, reason }); setPause(null); }, 'Account paused.'); }}><p>They can still log in, but cannot sell, order or take jobs.{kind === 'farmer' && ' Their listings are hidden.'}</p><Field label="Reason (saved in the log)"><input className="input" required minLength={5} value={reason} onChange={(e) => setReason(e.target.value)} /></Field><button className="btn bad" disabled={busy}>Pause account</button></form></Dialog>}
    </>
  );
}
