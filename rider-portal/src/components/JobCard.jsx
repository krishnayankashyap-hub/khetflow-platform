import { Navigation, Phone, Undo2 } from 'lucide-react';
import { rupees } from '../../../shared/api.js';
import { amountText, orderCode, ORDER_STATUS as S } from '../../../shared/orderRules.js';
import { riderPay } from '../lib/riderPay';
import { tx } from '../lib/text';

const short = (address = '') => address.split(',').slice(0, 2).join(',');
const Place = ({ kind, name, address, phone }) => (
  <div className={`job-place ${kind}`}><i aria-hidden="true" /><div><b>{name}</b><p>{short(address)}</p></div>{phone && <a href={`tel:${phone}`} aria-label={`Call ${name}`}><Phone size={16} /></a>}</div>
);

export default function JobCard({ order: o, lang, busy, chosen, onPick, onTake, onGiveBack, onPickup, onDeliver }) {
  const maps = `https://www.google.com/maps/dir/?api=1&travelmode=driving&${o.status === S.PICKED_UP ? `destination=${o.destCoords?.join(',') || encodeURIComponent(o.deliveryAddress)}` : o.status === S.ASSIGNED ? `destination=${o.farmCoords?.join(',') || encodeURIComponent(o.farmAddress)}` : `origin=${encodeURIComponent(o.farmAddress)}&destination=${encodeURIComponent(o.deliveryAddress)}`}`;
  const open = [S.READY, S.ASSIGNED, S.PICKED_UP].includes(o.status);
  const cod = o.payment.method === 'cod' && open;
  return (
    <article className={`job ${chosen ? 'on' : ''}`} onClick={onPick}>
      <header><b className="job-pay num">{rupees(riderPay(o))}</b><span className="tagline num">{o.distanceKm} km</span><span className="tagline">{o.totalKg} kg</span>{o.highway && <span className="tagline road">{tx(lang, 'onRoadSell')}</span>}<small className="num">#{orderCode(o.id).slice(0, 5)}</small></header>
      <div className="job-way"><Place kind="from" name={o.farmName || 'Farm'} address={o.farmAddress} phone={o.farmerPhone} /><Place kind="to" name={o.businessName || 'Kitchen'} address={o.deliveryAddress} phone={o.businessPhone} /></div>
      <p className="job-goods">{o.items.map((i) => `${i.name}, ${amountText(i)}`).join('. ')}{cod && <span className="num">{tx(lang, 'collect')} <b>{rupees(o.totalAmount)}</b></span>}</p>
      {open && (
        <footer>
          <a className="round" href={maps} target="_blank" rel="noopener noreferrer" aria-label={tx(lang, 'navigate')} title={tx(lang, 'navigate')} onClick={(e) => e.stopPropagation()}><Navigation size={18} /></a>
          {o.status === S.ASSIGNED && <button type="button" className="round" aria-label={tx(lang, 'giveBack')} title={tx(lang, 'giveBack')} onClick={onGiveBack}><Undo2 size={18} /></button>}
          {o.status === S.READY && <button type="button" className="btn-primary" disabled={busy} onClick={onTake}>{tx(lang, 'accept')}</button>}
          {o.status === S.ASSIGNED && <button type="button" className="btn-primary" onClick={onPickup}>{tx(lang, 'pickup')}</button>}
          {o.status === S.PICKED_UP && <button type="button" className="btn-primary" onClick={onDeliver}>{tx(lang, 'drop')}</button>}
        </footer>
      )}
      {o.status === S.DELIVERED && <p className="job-wait">{tx(lang, 'waitKitchen')}</p>}
    </article>
  );
}
