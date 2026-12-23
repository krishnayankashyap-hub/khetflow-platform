import { agoText } from '../../shared/mandiBadge.js';
import { Loading, toast, useAction } from '../../shared/ui/kit.jsx';
import CleanData from './CleanData.jsx';

export default function System({ health, checkHealth, act }) {
  const [busy, run] = useAction();
  if (!health) return <Loading />;
  const rows = health.error ? [] : [
    ['Online payment', health.payments === 'live' ? ['Live, real money', 'good'] : health.payments === 'test' ? ['Test mode, no real money', 'warn'] : ['Off: Razorpay keys are missing', 'bad'], 'RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET'],
    ['Payment safety net (webhook)', health.webhook ? ['On', 'good'] : ['Off', 'warn'], 'RAZORPAY_WEBHOOK_SECRET'],
    ['AI grading and voice', health.ai ? ['On', 'good'] : ['Off: Groq key is missing', 'bad'], 'GROQ_API_KEY'],
    ['Official mandi prices', !health.mandi.key ? ['Off: showing reference rates', 'warn'] : health.mandi.source === 'agmarknet' ? [`${health.mandi.crops} crops, synced ${agoText(health.mandi.syncedAt)}`, 'good'] : ['Key is set, but no prices received yet', 'bad'], 'DATA_GOV_API_KEY']
  ];
  return (
    <>
      <div className="page-head"><div><h1>System</h1><p>Which services are working. Keys are set in Vercel, never here.</p></div><button className="btn line" disabled={busy} onClick={() => run(checkHealth, 'Checked.')}>Check again</button></div>
      {health.error && <div className="note bad">{health.error}</div>}
      {rows.length > 0 && <div className="card table-wrap"><table><thead><tr><th>Service</th><th>State</th><th>Vercel setting</th></tr></thead><tbody>{rows.map(([name, [label, tone], key]) => <tr key={name}><td className="strong">{name}</td><td><span className={`badge ${tone}`}>{label}</span></td><td className="small muted">{key}</td></tr>)}</tbody></table></div>}
      <section className="card pad stack"><h2>Old data</h2><p>Orders and listings made in the old app need one upgrade before the new apps can use them. It is safe to press this more than once.</p><button className="btn line" style={{ justifySelf: 'start' }} disabled={busy} onClick={() => run(async () => { const r = await act('upgrade_old_data'); toast(`Upgraded ${r.orders} orders and ${r.listings} listings.`); })}>Upgrade old data</button></section>
      <CleanData act={act} />
    </>
  );
}
