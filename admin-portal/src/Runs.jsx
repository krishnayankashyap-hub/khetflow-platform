import { whenText } from '../../shared/api.js';
import { peakLoadKg } from '../../shared/milkRun.js';
import { Empty } from '../../shared/ui/kit.jsx';
import DeleteButton from './DeleteButton.jsx';

const STATE = { open: ['Open', 'info'], active: ['On the road', 'good'], completed: ['Finished', ''], cancelled: ['Cancelled', 'bad'] };
export default function Runs({ runs, open, act }) {
  return (
    <>
      <div className="page-head"><div><h1>Milk Runs</h1><p>Trucks, tempos and buses sharing their free space.</p></div></div>
      <div className="card table-wrap">{!runs.length ? <Empty title="No Milk Runs yet"><p>They appear when riders share a route in the rider app.</p></Empty> : <table><thead><tr><th>Route</th><th>Driver</th><th>Leaves</th><th className="r">Space used</th><th>Loads</th><th>Status</th><th /></tr></thead><tbody>{runs.map((r) => <tr key={r.id}><td className="strong">{r.fromName} to {r.toName}<div className="small muted">{r.distanceKm} km</div></td><td>{r.riderName}<div className="small muted">{r.vehicleType} {r.vehicleNumber}{r.mainRoadOnly && ', main road only'}</div></td><td className="small">{whenText(r.departAt)}</td><td className="r">{peakLoadKg(r.loads || [])} of {r.freeKg} kg</td><td><div className="row wrap">{(r.loads || []).some((l) => l.leg) && <span className="badge info">Shared with another vehicle</span>}{(r.orderIds || []).map((id) => <button key={id} className="btn line small" onClick={() => open('orders', id)}>#{id.slice(0, 6).toUpperCase()}</button>)}{!r.orderIds?.length && <span className="muted">None</span>}</div></td><td><span className={`badge ${STATE[r.status]?.[1]}`}>{STATE[r.status]?.[0]}</span></td><td>{!['open', 'active'].includes(r.status) && <DeleteButton act={act} kind="run" id={r.id} name={`${r.fromName} to ${r.toName}`} note="Its orders stay." />}</td></tr>)}</tbody></table>}</div>
    </>
  );
}
