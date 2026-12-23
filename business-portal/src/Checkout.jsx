import { useEffect, useMemo, useRef, useState } from 'react';
import { Trash2, Truck } from 'lucide-react';
import { callApi, newRequestId, rupees, whenText } from '../../shared/api.js';
import { Empty, Field, toast, useAction } from '../../shared/ui/kit.jsx';
import { auth } from './firebase/config';
import { payCheckout } from './razorpay.js';

function Quantity({ line, setKg }) {
  const [typed, setTyped] = useState(null);
  const save = (v) => { const kg = Math.min(line.listing.quantity, Math.max(0, Math.round(Number(v) * 10) / 10 || 0)); if (kg > 0) setKg(line.id, kg); setTyped(null); };
  return (
    <span className="qty">
      <button type="button" aria-label="5 kg less" onClick={() => save(Math.max(1, line.kg - 5))}>−</button>
      <input type="number" aria-label={`${line.listing.name} in kg`} value={typed ?? line.kg} onChange={(e) => setTyped(e.target.value)} onBlur={() => typed !== null && save(typed)} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
      <button type="button" aria-label="5 kg more" onClick={() => save(line.kg + 5)}>+</button>
    </span>
  );
}

function FarmBlock({ farm, lines, setKg, pooled, setPooled }) {
  const cost = pooled && farm.pool ? farm.pool.landed : farm.landed;
  const grow = (toKg) => {
    const biggest = [...lines].sort((a, b) => (b.listing.quantity - b.kg) - (a.listing.quantity - a.kg))[0];
    const others = lines.filter((l) => l.id !== biggest.id).reduce((s, l) => s + l.kg, 0);
    setKg(biggest.id, Math.min(biggest.listing.quantity, toKg - others));
  };
  return (
    <section className="card pad stack">
      <div className="row between wrap"><div><h2>{farm.farmName}</h2><p className="small muted">{farm.farmAddress} · {farm.distanceKm} km by road{farm.distanceIsEstimate ? ' (estimate)' : ''}</p></div><span className="muted num">{farm.kg} kg</span></div>
      {lines.map((l) => (
        <div key={l.id} className="row wrap between cart-line">
          <div className="grow"><h3>{l.listing.name} <span className="badge">Grade {l.listing.grade}</span></h3><p className="small muted num">{rupees(l.listing.price)}/kg · {l.listing.quantity} kg available</p></div>
          <Quantity line={l} setKg={setKg} />
          <span className="strong num" style={{ minWidth: 82, textAlign: 'right' }}>{rupees(l.kg * l.listing.price)}</span>
          <button type="button" className="icon-btn" aria-label={`Remove ${l.listing.name}`} onClick={() => setKg(l.id, 0)}><Trash2 size={17} /></button>
        </div>
      ))}
      <div className="landed" aria-label="Cost per kg">
        <div><span>Produce</span><b>{rupees(cost.producePerKg)}</b></div>
        <div><span>Delivery</span><b>{rupees(cost.deliveryPerKg)}</b></div>
        <div><span>Your cost per kg</span><b>{rupees(cost.perKg)}</b></div>
        {cost.mandiPerKg && <div><span>Mandi per kg</span><b>{rupees(cost.mandiPerKg)}</b></div>}
      </div>
      {!farm.minimum.ok && <div className="note bad row between wrap"><span>{farm.minimum.message}</span><button type="button" className="btn small" onClick={() => grow(farm.minimum.needKg)}>Set to {farm.minimum.needKg} kg</button></div>}
      {farm.minimum.ok && cost.level === 'good' && <div className="note good">You pay {cost.savingPercent}% less than the mandi price, with delivery included.</div>}
      {farm.minimum.ok && ['near', 'high'].includes(cost.level) && (
        <div className="note warn row between wrap">
          <span>{cost.level === 'high' ? 'With delivery, this costs more than the mandi price.' : 'With delivery, this is close to the mandi price.'}{farm.bigger && ` Buying ${farm.bigger.kg} kg brings it to ${rupees(farm.bigger.perKg)}/kg (${farm.bigger.savePercent}% less).`}</span>
          {farm.bigger && <button type="button" className="btn small" onClick={() => grow(farm.bigger.kg)}>Change to {farm.bigger.kg} kg</button>}
        </div>
      )}
      <fieldset className="stack tight" style={{ border: 0, padding: 0 }}>
        <legend className="small strong" style={{ marginBottom: 6 }}>Delivery</legend>
        {farm.pool && (
          <label className="choice"><input type="radio" name={`d-${farm.farmerId}`} checked={pooled} onChange={() => setPooled(true)} /><span className="grow"><b>Milk Run: share a truck</b> <span className="badge good">Saves {rupees(farm.soloFee - farm.pool.fee)}</span><br /><span className="small muted">A {farm.pool.vehicleType || 'truck'} from {farm.pool.from} to {farm.pool.to} leaves {whenText(farm.pool.departAt)}</span></span><b className="num">{rupees(farm.pool.fee)}</b></label>
        )}
        <label className="choice"><input type="radio" name={`d-${farm.farmerId}`} checked={!pooled || !farm.pool} onChange={() => setPooled(false)} /><span className="grow"><b>Own delivery</b><br /><span className="small muted">A rider is found when the farmer has packed your order</span></span><b className="num">{rupees(farm.soloFee)}</b></label>
      </fieldset>
    </section>
  );
}

export default function Checkout({ lines, setKg, setCart, profile, payConfig, go, showOrder }) {
  const [address, setAddress] = useState(profile.address || '');
  const [phone, setPhone] = useState(profile.phone || '');
  const [method, setMethod] = useState('cod');
  const [quote, setQuote] = useState(null);
  const [problem, setProblem] = useState(null);
  const [pricing, setPricing] = useState(false);
  const [pooled, setPooled] = useState({});
  const [busy, run] = useAction();
  const request = useRef(newRequestId());
  const items = useMemo(() => lines.map((l) => ({ listingId: l.id, kg: l.kg })), [lines]);
  const cartKey = JSON.stringify([items, lines.map((l) => l.listing.price), address.trim()]);

  useEffect(() => {
    if (!items.length) return undefined;
    let live = true;
    setPricing(true);
    const timer = setTimeout(async () => {
      try {
        const q = await callApi(auth, 'orders', { action: 'quote', items, address });
        if (live) { setQuote(q); setProblem(null); }
      } catch (err) {
        if (live) { setQuote(null); setProblem(err); }
      } finally {
        if (live) setPricing(false);
      }
    }, 500);
    return () => { live = false; clearTimeout(timer); };
    // cartKey holds everything that changes the price
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cartKey]);

  if (!lines.length) return <><div className="page-head"><h1>Cart</h1></div><div className="card"><Empty title="Your cart is empty"><p>Add produce from the market to see its full cost with delivery.</p><button className="btn" onClick={() => go('market')}>Go to market</button></Empty></div></>;

  const farms = quote?.farms || [];
  const feeOf = (f) => (pooled[f.farmerId] && f.pool ? f.pool.fee : f.soloFee);
  const produce = farms.reduce((s, f) => s + f.produceValue, 0);
  const delivery = farms.reduce((s, f) => s + feeOf(f), 0);
  const ready = quote && !pricing && farms.every((f) => f.minimum.ok);

  const order = () => run(async () => {
    try {
      const made = await callApi(auth, 'orders', { action: 'place', items, address, phone, paymentMethod: method, requestId: request.current, pooledFarmers: farms.filter((f) => pooled[f.farmerId] && f.pool).map((f) => f.farmerId) });
      request.current = newRequestId();
      setCart({});
      showOrder(made.orderIds[0]);
      if (method === 'online') await payCheckout(auth, made.checkoutId, profile);
      else toast('Order placed. The farmer has 15 minutes to accept it.');
    } catch (err) {
      if (['stock', 'price', 'pool'].includes(err.code)) { request.current = newRequestId(); if (err.data?.listingId) setKg(err.data.listingId, err.data.available || 0); }
      throw err;
    }
  });

  return (
    <>
      <div className="page-head"><div><h1>Cart</h1><p>One order is made for each farm.</p></div></div>
      <div className="checkout">
        <div className="stack">
          {problem && <div className="note bad">{problem.message}</div>}
          {!quote && !problem && <div className="card pad row"><div className="spin" /> Working out distance, delivery and cost per kg…</div>}
          {problem && <section className="card pad stack">{lines.map((l) => <div key={l.id} className="row between wrap"><h3 className="grow">{l.listing.name}</h3><Quantity line={l} setKg={setKg} /><button className="icon-btn" aria-label={`Remove ${l.listing.name}`} onClick={() => setKg(l.id, 0)}><Trash2 size={17} /></button></div>)}</section>}
          {farms.map((f) => <FarmBlock key={f.farmerId} farm={f} lines={lines.filter((l) => l.listing.farmerId === f.farmerId)} setKg={setKg} pooled={Boolean(pooled[f.farmerId])} setPooled={(v) => setPooled({ ...pooled, [f.farmerId]: v })} />)}
        </div>
        <aside className="card pad stack summary">
          <h2>Delivery and payment</h2>
          <Field label="Delivery address" hint="Include the area and city"><input className="input" value={address} maxLength={200} onChange={(e) => setAddress(e.target.value)} /></Field>
          <Field label="Mobile number for the rider" hint="Shown to the rider only after they take the job"><input className="input" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} /></Field>
          <div className="stack tight">
            <label className="choice"><input type="radio" name="pay" checked={method === 'cod'} onChange={() => setMethod('cod')} /><span><b>Pay on delivery</b><br /><span className="small muted">Cash or UPI to the rider</span></span></label>
            <label className="choice"><input type="radio" name="pay" disabled={!payConfig.online} checked={method === 'online'} onChange={() => setMethod('online')} /><span><b>Pay now</b> {payConfig.testMode && <span className="badge warn">Test mode</span>}<br /><span className="small muted">{!payConfig.online ? 'Not available yet' : payConfig.testMode ? 'UPI or card through Razorpay. No real money is taken.' : 'UPI, card or net banking through Razorpay'}</span></span></label>
          </div>
          <div className="bill num" aria-live="polite">
            <div><span>Produce</span><span>{rupees(produce)}</span></div>
            <div><span><Truck size={15} style={{ verticalAlign: '-2px' }} /> Delivery</span><span>{rupees(delivery)}</span></div>
            <div className="total"><span>Total</span><span>{pricing ? '…' : rupees(produce + delivery)}</span></div>
          </div>
          <button className="btn full" disabled={!ready || busy} onClick={order}>{busy ? 'Placing order…' : method === 'online' ? 'Place order and pay' : 'Place order'}</button>
        </aside>
      </div>
    </>
  );
}
