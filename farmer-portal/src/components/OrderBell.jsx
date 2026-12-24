import { useEffect, useState } from 'react';
import { Bell, BellOff, BellRing, Check, MapPin, X } from 'lucide-react';
import { disableAlerts, enableAlerts, stopRing } from '../../../shared/alerts.js';
import { callApi, rupees, toMs } from '../../../shared/api.js';
import { amountText, gradeText, farmerEarning, FARMER_RESPONSE_MINUTES, sackCount } from '../../../shared/orderRules.js';
import { clock, useCountdown } from '../../../shared/ui/kit.jsx';
import { useAlertState, useRing } from '../../../shared/ui/useAlerts.js';
import { auth } from '../firebase/config';
import { tx } from '../lib/text';

export function SoundButton({ lang, compact }) {
  const state = useAlertState();
  const on = state === 'on';
  const label = tx(lang, on ? 'soundOn' : state === 'blocked' ? 'soundTap' : 'soundOff');
  const Icon = on ? BellRing : state === 'blocked' ? Bell : BellOff;
  return (
    <button type="button" onClick={() => (on ? disableAlerts() : enableAlerts())} aria-pressed={on} title={label} aria-label={label}
      className={`flex items-center gap-1.5 rounded-lg border font-bold text-xs whitespace-nowrap ${compact ? 'p-1.5 min-w-[42px] min-h-[42px] justify-center md:min-w-0 md:min-h-0' : 'px-3 py-2'} ${on ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-amber-100 border-amber-300 text-amber-900'}`}>
      <Icon className="w-4 h-4" />{!compact && label}
    </button>
  );
}

function BellCard({ order, lang, notify, more }) {
  const left = useCountdown(toMs(order.respondBy));
  const [busy, setBusy] = useState(false);
  const total = FARMER_RESPONSE_MINUTES * 60;
  useRing(`order-${order.id}`, { seconds: left, title: tx(lang, 'newOrder'), body: `${order.items.map((i) => i.name).join(', ')}, ${order.totalKg} kg` });

  const answer = async (action, done) => {
    setBusy(true);
    try {
      await callApi(auth, 'orders', { action, orderId: order.id });
      notify(tx(lang, done), 'success');
    } catch (err) {
      notify(err.message, 'error');
    }
    setBusy(false);
  };

  return (
    <div className="fixed inset-0 z-[240] bg-slate-900/70 flex items-end sm:items-center justify-center p-3" role="alertdialog" aria-modal="true" aria-label={tx(lang, 'newOrder')}>
      <div className="bg-white w-full max-w-md rounded-3xl overflow-hidden shadow-2xl">
        <div className="bg-emerald-700 text-white p-5 flex items-center gap-4">
          <div className="relative w-20 h-20 shrink-0">
            <svg viewBox="0 0 80 80" className="w-20 h-20 -rotate-90" aria-hidden="true"><circle cx="40" cy="40" r="35" fill="none" stroke="rgb(255 255 255 / 25%)" strokeWidth="6" /><circle cx="40" cy="40" r="35" fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round" strokeDasharray="220" strokeDashoffset={220 * (1 - Math.min(1, left / total))} /></svg>
            <span className="absolute inset-0 grid place-items-center text-lg font-black tabular-nums">{clock(left)}</span>
          </div>
          <div className="min-w-0"><p className="text-sm font-bold text-emerald-100">{tx(lang, 'newOrder')}{more > 0 && ` (+${more})`}</p><h2 className="text-xl font-black leading-tight">{order.businessName}</h2><p className="text-sm text-emerald-100">{tx(lang, 'answerIn')} {clock(left)}</p></div>
        </div>
        <div className="p-5 space-y-3">
          {order.items.map((i) => <div key={i.listingId} className="flex justify-between font-extrabold text-slate-900"><span>{i.name}, {i.mix ? 'whole sacks' : gradeText(i)}</span><span className="tabular-nums">{amountText(i)} × {rupees(i.pricePerKg)}</span></div>)}
          <div className="flex justify-between items-baseline bg-emerald-50 rounded-xl p-3"><span className="font-bold text-slate-700">{tx(lang, 'youEarn')}</span><span className="text-2xl font-black text-emerald-800 tabular-nums">{rupees(farmerEarning(order))}</span></div>
          <p className="text-sm font-medium text-slate-600 flex gap-1.5"><MapPin className="w-4 h-4 mt-0.5 shrink-0" />{order.highway ? `${tx(lang, 'bringTo', { n: sackCount(order.items) })} ${order.farmAddress} (${order.highway.farmKm} km)` : `${tx(lang, 'deliverTo')}: ${order.deliveryAddress} (${order.distanceKm} km)`}</p>
          <p className="text-sm font-bold text-slate-600">{tx(lang, order.payment.state === 'ESCROW_LOCKED' ? 'onlinePaid' : 'cod')}{order.payment.testMode && ' (test)'}</p>
          <div className="grid grid-cols-[1fr_2fr] gap-2.5 pt-1">
            <button disabled={busy} onClick={() => answer('farmer_reject', 'rejected')} className="py-3.5 rounded-xl border border-rose-200 text-rose-700 font-extrabold disabled:opacity-50"><X className="w-4 h-4 inline -mt-0.5" /> {tx(lang, 'reject')}</button>
            <button disabled={busy} onClick={() => answer('farmer_accept', 'accepted')} className="py-3.5 rounded-xl bg-emerald-600 text-white font-extrabold text-lg disabled:opacity-50"><Check className="w-5 h-5 inline -mt-0.5" /> {tx(lang, 'accept')}</button>
          </div>
          <button onClick={() => stopRing(`order-${order.id}`)} className="w-full py-2 text-sm font-bold text-slate-500">{tx(lang, 'silence')}</button>
        </div>
      </div>
    </div>
  );
}

// Shows one unanswered order at a time, the most urgent first.
export default function OrderBell({ orders, lang, notify }) {
  const [now, setNow] = useState(() => Date.now());
  const placed = orders.filter((o) => o.status === 'placed');
  const watching = placed.length > 0;
  useEffect(() => {
    if (!watching) return undefined;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [watching]);
  const waiting = placed.filter((o) => toMs(o.respondBy) > now).sort((a, b) => toMs(a.respondBy) - toMs(b.respondBy));
  // When time runs out, the server closes the order and gives the stock back.
  const late = placed.length > waiting.length;
  useEffect(() => { if (late) callApi(auth, 'orders', { action: 'sweep' }).catch(() => {}); }, [late]);
  return waiting.length ? <BellCard key={waiting[0].id} order={waiting[0]} lang={lang} notify={notify} more={waiting.length - 1} /> : null;
}
