import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Banknote, Bus, ChevronDown, CreditCard, MapPin, Milestone, Trash2, Truck, Users } from 'lucide-react';
import { VEHICLE_NAMES } from '../../shared/highway.js';
import { clockTime } from '../../shared/live.js';
import { callApi, newRequestId, rupees, whenText } from '../../shared/api.js';
import { gradeName, sackPrice, stockLeft, toSacks } from '../../shared/orderRules.js';
import { pinCoords, pinOf } from '../../shared/places.js';
import { Empty, Field, toast, useAction } from '../../shared/ui/kit.jsx';
import PlaceInput from '../../shared/ui/PlaceInput.jsx';
import GradeShares from './GradeShares.jsx';
import Stepper from './Stepper.jsx';
import { auth } from './firebase/config';
import { payCheckout } from './razorpay.js';

const day = (ms) => (new Date(ms).toDateString() === new Date().toDateString() ? 'today' : new Date(ms).toLocaleDateString('en-IN', { weekday: 'short' }));

// The kitchen types where on the highway it collects. The nearest stop is filled in first, so there is always a price.
function CollectAt({ name, asked, problem, nearest, near, onSet }) {
  const [typed, setTyped] = useState(name);
  const set = () => { if (typed.trim().length > 2 && ![name, asked].includes(typed.trim())) onSet(typed.trim()); };
  return (
    <form className="collect-at" onSubmit={(e) => { e.preventDefault(); set(); }}>
      <Field label="Your place on the highway"><span className="collect-row"><PlaceInput className="input" stops near={near} aria-label="Your place on the highway" value={typed} maxLength={118} placeholder="For example Lokhra, Guwahati" enterKeyHint="done" onText={setTyped} onPick={(p) => { setTyped(p.text); onSet(p.text, p.coords); }} onBlur={set} />{![name, asked].includes(typed.trim()) && <button className="btn small line">Set</button>}</span></Field>
      {problem && <div className="problem" role="alert"><p className="small">{problem}</p><button type="button" className="btn small line" onMouseDown={(e) => e.preventDefault()} onClick={() => onSet(nearest.name)}>Use {nearest.name}, {nearest.awayKm} km from you</button></div>}
    </form>
  );
}

// way: 'own', 'pool' or 'highway'.
function FarmBlock({ farm, lines, setKg, way, setWay, collectAt, setCollectAt }) {
  const drop = way === 'highway' ? farm.highway?.drops[0] : null;
  // The typed place does not work. No price is shown until the kitchen has chosen another one.
  const wrong = drop ? farm.highway.problem : '';
  const pooled = way === 'pool';
  const cost = drop ? drop.landed : pooled && farm.pool ? farm.pool.landed : farm.landed;
  const dropShown = drop || farm.highway?.drops[0];
  const biggest = [...lines].sort((a, b) => (b.listing.quantity - b.kg) - (a.listing.quantity - a.kg))[0];
  const others = lines.filter((l) => l.id !== biggest?.id).reduce((s, l) => s + l.kg, 0);
  // Sacks are never opened, so the suggestion goes up to whole sacks.
  const reach = (toKg) => others + (biggest ? toSacks(Math.min(biggest.listing.quantity, toKg - others), biggest.listing) : 0);
  const grow = (toKg) => setKg(biggest.id, reach(toKg) - others);
  const tone = cost.level === 'good' ? 'good' : cost.level === 'unknown' ? '' : 'warn';
  return (
    <section className="card farm-card">
      <header><div className="grow"><h2 className="cut">{farm.farmName}</h2><p className="small muted cut">{(farm.farmAddress || '').split(',').slice(0, 2).join(',')}, {farm.distanceKm} km by road{farm.distanceIsEstimate ? ' (estimate)' : ''}</p></div><button type="button" className="icon-btn" aria-label={`Remove everything from ${farm.farmName}`} title="Remove" onClick={() => lines.forEach((l) => setKg(l.id, 0))}><Trash2 size={17} /></button></header>
      {lines.map((l) => (
        <div key={l.id} className="cart-line">
          <div className="cart-pic">{l.listing.image ? <img src={l.listing.image} alt="" /> : null}</div>
          <div className="grow"><h3 className="cut">{l.listing.name}, {gradeName(l.listing)}</h3><p className="cart-price num"><b>{rupees(l.listing.price)} per kg</b>{l.listing.sackKg > 0 && `, ${rupees(sackPrice(l.listing))} for a ${l.listing.sackKg} kg sack`}</p>{l.listing.mix && <GradeShares mix={l.listing.mix} />}<p className={`left num ${stockLeft(l.listing).low ? 'low' : ''}`}>{stockLeft(l.listing).text}</p></div>
          <div className="cart-set"><Stepper lot={l.listing} kg={l.kg} setKg={setKg} /><b className="num">{rupees(l.kg * l.listing.price)}</b></div>
        </div>
      ))}
      {!farm.minimum.ok && <div className="note bad row between"><span>{farm.minimum.message}</span><button type="button" className="btn small" onClick={() => grow(farm.minimum.needKg)}>Set to {reach(farm.minimum.needKg)} kg</button></div>}
      {farm.minimum.ok && ['near', 'high'].includes(cost.level) && farm.bigger && (
        <div className="note warn row between"><span>Buy {farm.bigger.kg} kg and pay {rupees(farm.bigger.perKg)}/kg, {farm.bigger.savePercent}% less.</span><button type="button" className="btn small" onClick={() => grow(farm.bigger.kg)}>Change to {reach(farm.bigger.kg)} kg</button></div>
      )}
      <fieldset className="ways">
        <legend>Delivery</legend>
        {dropShown && <label className="way highway"><input type="radio" name={`d-${farm.farmerId}`} checked={Boolean(drop)} onChange={() => setWay('highway')} /><Milestone size={18} /><b>Highway, you collect</b>{!wrong && <span className="num price">{rupees(dropShown.fee)}</span>}
          <small>A bus, tempo or truck on the main road brings it. {wrong ? 'Please choose where you collect.' : <>You collect at <b>{dropShown.name}</b>, {dropShown.awayKm} km from you.</>}</small>
          {!wrong && <><small className="num">{rupees(dropShown.parts.fixed)} fixed + {dropShown.parts.km} km × ₹{dropShown.parts.perKm.toFixed(2)} = <b>{rupees(dropShown.fee)}</b></small>
          {dropShown.next ? <small className="next-ride">{dropShown.next.vehicleType === 'bus' ? <Bus size={14} /> : <Truck size={14} />} Next {VEHICLE_NAMES[dropShown.next.vehicleType] || 'vehicle'} reaches {dropShown.name} {day(dropShown.next.dropAt)}, {clockTime(dropShown.next.dropAt)}</small> : <small className="next-ride">We tell you the time as soon as a vehicle is found.</small>}
          <em>Saves {rupees(farm.soloFee - dropShown.fee)}</em></>}</label>}
        {drop && <CollectAt key={`${drop.name}${wrong || ''}`} name={wrong ? collectAt : drop.name} asked={collectAt} problem={wrong} nearest={drop} near={farm.destCoords} onSet={setCollectAt} />}
        {farm.pool && <label className="way"><input type="radio" name={`d-${farm.farmerId}`} checked={pooled} onChange={() => setWay('pool')} /><Users size={18} /><b>Share a truck</b><span className="num price">{rupees(farm.pool.fee)}</span><small>{farm.pool.vehicleType || 'Truck'} from {farm.pool.from}, leaves {whenText(farm.pool.departAt)}</small><em>Saves {rupees(farm.soloFee - farm.pool.fee)}</em></label>}
        <label className={`way ${farm.pool ? '' : 'highway'}`}><input type="radio" name={`d-${farm.farmerId}`} checked={!drop && !(pooled && farm.pool)} onChange={() => setWay('own')} /><Truck size={18} /><b>To your door</b><span className="num price">{rupees(farm.soloFee)}</span><small>A driver comes when the farmer has packed</small></label>
      </fieldset>
      {!wrong && <details className="landed"><summary><span>With delivery <b className="num">{rupees(cost.perKg)}/kg</b></span>{cost.mandiPerKg > 0 && <span className={`badge ${tone}`}>{cost.savingPercent > 0 ? `${cost.savingPercent}% below mandi` : 'Not cheaper than mandi'}</span>}<ChevronDown size={17} className="turn" /></summary>
        <dl><div><dt>Produce</dt><dd>{rupees(cost.producePerKg)}</dd></div><div><dt>Delivery</dt><dd>{rupees(cost.deliveryPerKg)}</dd></div><div><dt>Your cost</dt><dd>{rupees(cost.perKg)}</dd></div>{cost.mandiPerKg && <div><dt>Mandi</dt><dd>{rupees(cost.mandiPerKg)}</dd></div>}</dl>
      </details>}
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
  const [editing, setEditing] = useState(!profile.address || !profile.phone);
  const [ways, setWays] = useState({});
  const [pin, setPin] = useState(profile.pin || null);
  // Where the kitchen collects on the highway: the words, and the exact spot when it was picked from the list.
  const [{ collectAt, collectPin }, setCollect] = useState({ collectAt: '', collectPin: null });
  const setCollectAt = (text, coords = null) => setCollect({ collectAt: text, collectPin: coords });
  const [busy, run] = useAction();
  const request = useRef(newRequestId());
  const items = useMemo(() => lines.map((l) => ({ listingId: l.id, kg: l.kg })), [lines]);
  const cartKey = JSON.stringify([items, lines.map((l) => l.listing.price), address.trim(), collectAt, collectPin, pin]);
  const where = { address, pin: pinCoords(pin, address.trim()), collectAt, collectPin };

  useEffect(() => {
    if (!items.length) return undefined;
    let live = true;
    setPricing(true);
    const timer = setTimeout(async () => {
      try {
        const q = await callApi(auth, 'orders', { action: 'quote', items, ...where });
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
  // The highway is by far the cheapest way, so it is chosen first. The card says clearly that the kitchen collects.
  const wayOf = (f) => ways[f.farmerId] ?? (f.highway ? 'highway' : 'own');
  const dropOf = (f) => (wayOf(f) === 'highway' ? f.highway?.drops[0] : null);
  const feeOf = (f) => dropOf(f)?.fee ?? (wayOf(f) === 'pool' && f.pool ? f.pool.fee : f.soloFee);
  const produce = farms.reduce((s, f) => s + f.produceValue, 0);
  const delivery = farms.reduce((s, f) => s + feeOf(f), 0);
  const noPlace = farms.some((f) => dropOf(f) && f.highway.problem);
  const ready = quote && !pricing && !noPlace && farms.every((f) => f.minimum.ok);
  const unsure = pricing || noPlace;

  const order = () => run(async () => {
    try {
      const made = await callApi(auth, 'orders', { action: 'place', items, ...where, phone, paymentMethod: method, requestId: request.current, pooledFarmers: farms.filter((f) => wayOf(f) === 'pool' && f.pool).map((f) => f.farmerId), highway: Object.fromEntries(farms.filter(dropOf).map((f) => [f.farmerId, dropOf(f).name])) });
      request.current = newRequestId();
      setCart({});
      showOrder(made.orderIds[0]);
      if (method === 'online') await payCheckout(auth, made.checkoutId, profile);
      else toast(farms.every((f) => f.farmerId.startsWith('sample-')) ? 'Sample order placed. The farm has accepted it.' : 'Order placed. The farmer has 15 minutes to accept it.');
    } catch (err) {
      if (['stock', 'price', 'pool'].includes(err.code)) { request.current = newRequestId(); if (err.data?.listingId) setKg(err.data.listingId, err.data.available || 0); }
      throw err;
    }
  });

  return (
    <>
      <div className="page-head"><h1>Cart</h1>{farms.length > 1 && <p className="muted">{farms.length} farms, so {farms.length} orders</p>}</div>
      <div className="checkout">
        <div className="stack">
          {problem && <div className="note bad">{problem.message}</div>}
          {!quote && !problem && <div className="card pad row"><div className="spin" /> Working out the road and the delivery…</div>}
          {problem && <section className="card pad stack">{lines.map((l) => <div key={l.id} className="row between wrap"><h3 className="grow">{l.listing.name}</h3><Stepper lot={l.listing} kg={l.kg} setKg={setKg} /></div>)}</section>}
          {farms.map((f) => <FarmBlock key={f.farmerId} farm={f} lines={lines.filter((l) => l.listing.farmerId === f.farmerId)} setKg={setKg} way={wayOf(f)} setWay={(v) => setWays({ ...ways, [f.farmerId]: v })} collectAt={collectAt} setCollectAt={setCollectAt} />)}
        </div>
        <aside className="card summary">
          {editing ? <div className="stack">
            <Field label="Delivery address" hint="Include the area and city"><PlaceInput className="input" aria-label="Delivery address" value={address} maxLength={200} onText={setAddress} onPick={(p) => { setAddress(p.text); setPin(pinOf(p)); }} /></Field>
            <Field label="Mobile number for the driver"><input className="input" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} /></Field>
            {address.trim().length >= 5 && phone.replace(/\D/g, '').length >= 10 && <button type="button" className="btn line small" onClick={() => setEditing(false)}>Done</button>}
          </div> : <div className="row to"><MapPin size={19} /><div className="grow"><b className="cut">{address}</b><p className="small muted num">{phone}</p></div><button type="button" className="link" onClick={() => setEditing(true)}>Change</button></div>}
          <div className="ways" role="radiogroup" aria-label="Payment">
            <label className="way"><input type="radio" name="pay" checked={method === 'cod'} onChange={() => setMethod('cod')} /><Banknote size={18} /><b>On delivery</b><small>Cash or UPI to the driver</small></label>
            <label className="way"><input type="radio" name="pay" disabled={!payConfig.online} checked={method === 'online'} onChange={() => setMethod('online')} /><CreditCard size={18} /><b>Pay now</b><small>{!payConfig.online ? 'Not available yet' : payConfig.testMode ? 'Test mode, no real money' : 'UPI, card or net banking'}</small></label>
          </div>
          <div className="bill num" aria-live="polite">
            <div><span>Produce</span><span>{rupees(produce)}</span></div>
            <div><span>Delivery</span><span>{unsure ? '…' : rupees(delivery)}</span></div>
            <div className="total"><span>Total</span><span>{unsure ? '…' : rupees(produce + delivery)}</span></div>
          </div>
          <div className="pay-bar"><span className="phone-only"><small>Total</small><b className="num">{unsure ? '…' : rupees(produce + delivery)}</b></span><button className="btn full pay" disabled={!ready || busy || editing} onClick={order}>{busy ? 'Placing order…' : noPlace ? 'Choose your highway place' : method === 'online' ? 'Place order and pay' : 'Place order'} <ArrowRight size={17} /></button></div>
        </aside>
      </div>
    </>
  );
}
