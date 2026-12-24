import { agoText } from '../../shared/mandiBadge.js';
import { Loading, toast, useAction } from '../../shared/ui/kit.jsx';

export default function System({ health, settings, checkHealth, act }) {
  const demo = settings.singlePhoto === true;
  const samples = settings.sampleLots === true;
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
      <section className="card pad stack"><h2>Photo of single pieces</h2><p>Farmers sell only by heap scan: every sack is checked on the ground and while it is filled. For a demo you can also allow the photo of a few pieces. Its listings are marked as demo.</p><div className="row"><span className={`badge ${demo ? 'warn' : 'good'}`}>{demo ? 'Demo photo is on' : 'Heap scan only'}</span><button className="btn line small" disabled={busy} onClick={() => run(() => act('set_demo', { on: !demo }), demo ? 'Only the heap scan is allowed now.' : 'The demo photo is on.')}>{demo ? 'Turn off' : 'Turn on for a demo'}</button></div></section>
      <section className="card pad stack"><h2>Sample lots in the kitchen app</h2><p>Puts the sacks of the simulated trial on the market, marked as samples. Kitchens can try a whole order with them. No driver, no money and no real totals are touched. Showing them again fills up the stock.</p><div className="row"><span className={`badge ${samples ? 'warn' : 'good'}`}>{samples ? 'Sample lots are shown' : 'Only real lots'}</span><button className="btn line small" disabled={busy} onClick={() => run(() => act('set_samples', { on: !samples }), samples ? 'The market shows only real lots now.' : 'Kitchens see the sample lots now.')}>{samples ? 'Hide sample lots' : 'Show sample lots'}</button></div></section>
      <section className="card pad stack"><h2>Old data</h2><p>Orders and listings made in the old app need one upgrade before the new apps can use them. It is safe to press this more than once.</p><button className="btn line" style={{ justifySelf: 'start' }} disabled={busy} onClick={() => run(async () => { const r = await act('upgrade_old_data'); toast(`Upgraded ${r.orders} orders and ${r.listings} listings.`); })}>Upgrade old data</button></section>
    </>
  );
}
