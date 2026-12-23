import { useEffect, useState } from 'react';
import { collection, limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import { whenText } from '../../shared/api.js';
import { Empty, Loading } from '../../shared/ui/kit.jsx';
import { db } from './firebase/config';

export default function Log() {
  const [rows, setRows] = useState(null);
  useEffect(() => onSnapshot(query(collection(db, 'audit_log'), orderBy('at', 'desc'), limit(150)), (s) => setRows(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => setRows([])), []);
  if (!rows) return <Loading />;
  return (
    <>
      <div className="page-head"><div><h1>Activity log</h1><p>Everything admins have changed. It cannot be edited.</p></div></div>
      <div className="card table-wrap">{!rows.length ? <Empty title="No admin actions yet" /> : <table><thead><tr><th>When</th><th>Admin</th><th>Action</th><th>Details</th></tr></thead><tbody>{rows.map((r) => <tr key={r.id}><td className="small muted">{whenText(r.at)}</td><td>{r.adminName}</td><td className="strong">{r.action.replaceAll('_', ' ')}</td><td className="small">{Object.entries(r.details || {}).filter(([, v]) => v !== '').map(([k, v]) => `${k}: ${v}`).join(', ')} <span className="muted">{r.target}</span></td></tr>)}</tbody></table>}</div>
    </>
  );
}
