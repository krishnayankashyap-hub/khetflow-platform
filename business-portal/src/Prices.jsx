import { useState } from 'react';
import { mandiBadge } from '../../shared/mandiBadge.js';
import { rupees } from '../../shared/api.js';
import { Loading } from '../../shared/ui/kit.jsx';

export default function Prices({ mandi, listings }) {
  const [search, setSearch] = useState('');
  const [all, setAll] = useState(false);
  if (!mandi) return <Loading />;
  const badge = mandiBadge(mandi);
  const rows = mandi.rates.filter((r) => r.crop.toLowerCase().includes(search.toLowerCase())).sort((a, b) => Number(b.official) - Number(a.official) || a.crop.localeCompare(b.crop));
  const best = (crop) => Math.min(...listings.filter((l) => l.name.toLowerCase().includes(crop.toLowerCase())).map((l) => l.price));
  return (
    <>
      <div className="page-head"><div><h1>Mandi prices</h1><p>{badge.live ? `Official wholesale prices for ${mandi.state}, updated every 6 hours.` : badge.detail + '.'}</p></div><span className={`badge ${badge.live ? 'good' : 'warn'}`}>{badge.label}</span></div>
      <input className="input" style={{ maxWidth: 320 }} placeholder="Search crop" aria-label="Search crop" value={search} onChange={(e) => setSearch(e.target.value)} />
      <div className="card table-wrap"><table><thead><tr><th>Crop</th><th className="r">Mandi /kg</th><th className="r">KhetFlow /kg</th><th className="wide-only">Source</th></tr></thead>
        <tbody>{(all || search ? rows : rows.slice(0, 10)).map((r) => { const b = best(r.crop); return <tr key={r.key}><td>{r.crop}</td><td className="r strong">{rupees(r.gradeA)}</td><td className="r">{Number.isFinite(b) ? <b className={b < r.gradeA ? 'cheaper' : ''}>{rupees(b)}</b> : <span className="muted">None</span>}</td><td className="small muted wide-only">{r.official ? `Agmarknet, ${r.market}, ${r.date}` : 'KhetFlow reference rate'}</td></tr>; })}</tbody></table>{!all && !search && rows.length > 10 && <button type="button" className="see-all" onClick={() => setAll(true)}>Show all {rows.length} crops</button>}</div>
    </>
  );
}
