// The two times a farmer waits for: when the vehicle reaches the stop, and when the sacks reach the kitchen.
import * as firestore from 'firebase/firestore';
import { ArrowLeftRight, Bus, MapPin, Truck } from 'lucide-react';
import { stopNamed } from '../../../shared/highway.js';
import { arrivals, clockTime } from '../../../shared/live.js';
import { ORDER_STATUS as S, sackCount } from '../../../shared/orderRules.js';
import useTruck from '../../../shared/ui/useTruck.js';
import { db } from '../firebase/config';
import { tx } from '../lib/text';
import { vehicleOf } from '../lib/vehicle';

const { doc, onSnapshot } = firestore;
const STORE = { doc, onSnapshot };

function When({ label, when, lang, strong, place }) {
  if (!when) return null;
  return <div className={`rounded-xl px-3 py-2 ${strong ? 'bg-emerald-600 text-white' : 'bg-slate-50 border border-slate-200 text-slate-900'}`}><p className={`text-[11px] font-bold ${strong ? 'text-emerald-100' : 'text-slate-500'}`}>{label}</p><p className="text-lg font-black leading-tight num">{clockTime(when.at)}</p><p className={`text-[11px] font-bold ${strong ? 'text-emerald-100' : 'text-slate-500'}`}>{[when.minutes < 180 && tx(lang, 'inMin', { n: when.minutes }), place].filter(Boolean).join(', ')}</p></div>;
}

export default function Journey({ order: o, lang }) {
  const moving = [S.ASSIGNED, S.PICKED_UP].includes(o.status) && !o.selfDelivery;
  const truck = useTruck({ firestore: STORE, db, riderId: o.riderId, orderId: o.id, on: moving });
  const t = arrivals(o, truck);
  const stop = o.highway && stopNamed(o.highway.from);
  const waiting = [S.CONFIRMED, S.READY, S.ASSIGNED].includes(o.status);
  const Icon = (truck?.vehicle || vehicleOf(o)) === 'bus' ? Bus : Truck;
  if (!o.highway && !moving) return null;
  return (
    <div className="space-y-2 mb-3">
      {o.highway && waiting && <div className="flex gap-2.5 rounded-xl bg-amber-50 border border-amber-200 px-3 py-2.5"><MapPin className="w-5 h-5 mt-0.5 text-amber-600 shrink-0" /><div className="min-w-0"><p className="text-xs font-bold text-amber-900">{tx(lang, 'bringTo', { n: sackCount(o.items) })}</p><p className="font-black text-slate-900 leading-snug">{o.farmAddress}</p>{stop && <a href={`https://www.google.com/maps/dir/?api=1&destination=${stop.coords.join(',')}`} target="_blank" rel="noopener noreferrer" className="inline-block py-1 text-sm font-bold text-emerald-700 underline">{tx(lang, 'wayToStop')}{o.highway.farmKm ? `, ${o.highway.farmKm} km` : ''}</a>}</div></div>}
      {o.highway && o.status === S.READY && <p className="text-xs font-bold text-slate-600 flex items-center gap-1.5"><Truck className="w-4 h-4 text-emerald-600" /> {tx(lang, 'findRide')}</p>}
      {moving && (t.farm || t.kitchen) && <div className="grid grid-cols-2 gap-2"><When strong label={tx(lang, 'atStop')} when={t.farm} lang={lang} /><When strong={!t.farm} label={tx(lang, 'atKitchen')} when={t.kitchen} lang={lang} place={o.highway?.to} />{!t.farm && <div className="rounded-xl px-3 py-2 bg-slate-50 border border-slate-200 flex items-center gap-2"><Icon className="w-5 h-5 text-emerald-600" /><p className="text-xs font-bold text-slate-700">{tx(lang, 'onItsWay')}</p></div>}</div>}
      {o.highway && o.status === S.ASSIGNED && !o.selfDelivery && <p className="text-xs font-medium text-slate-600">{tx(lang, 'beEarly')}</p>}
      {o.relay && <p className="text-xs font-bold text-slate-600 flex items-center gap-1.5"><ArrowLeftRight className="w-4 h-4 text-blue-600" /> {tx(lang, 'handAt', { stop: o.relay.stop.name })}</p>}
    </div>
  );
}
