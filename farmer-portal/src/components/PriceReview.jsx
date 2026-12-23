import { useEffect } from 'react';
import { ArrowLeft, Camera } from 'lucide-react';
import { cropInfo, cropKey } from '../../../shared/cropData.js';
import { mandiBadge } from '../../../shared/mandiBadge.js';
import { MOQ_KG, PLATFORM_FEE_RATE } from '../../../shared/orderRules.js';
import { rupees } from '../../../shared/api.js';
import { suggestedPrice } from '../lib/price';

export default function PriceReview({ listing, setListing, mandi, onClose, onConfirm, busy }) {
  const rate = mandi?.rates.find((r) => r.key === cropKey(listing.name));
  const info = cropInfo(listing.name);
  const badge = mandiBadge(rate?.official ? mandi : null);
  const gradeA = rate?.gradeA ?? info.gradeA;
  const advice = suggestedPrice(mandi, listing.name, listing.grade);
  const edited = Boolean(listing.priceEditedByUser);
  useEffect(() => { if (!edited) setListing((l) => (l.priceEditedByUser ? l : { ...l, price: advice })); }, [advice, edited, setListing]);
  const price = Number(listing.price) || 0;
  const kg = Number(listing.quantity) || 0;
  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-900/60 p-3">
      <div className="bg-white w-full max-w-lg rounded-3xl flex flex-col max-h-[92vh] overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex items-center gap-3"><button onClick={onClose} aria-label="Back" className="p-2 rounded-full hover:bg-slate-100"><ArrowLeft className="w-5 h-5" /></button><div className="flex-1"><h2 className="text-lg font-black text-slate-900">Set your price</h2><p className="text-sm font-medium text-slate-600">{listing.name}, {kg} kg</p></div><span className={`text-xs font-bold px-2.5 py-1 rounded-full ${badge.live ? 'bg-emerald-50 text-emerald-800' : 'bg-slate-100 text-slate-700'}`}>{badge.label}</span></div>
        <div className="p-4 space-y-4 overflow-y-auto">
          <div className="grid grid-cols-2 gap-2">{['B', 'C'].map((g) => <button key={g} type="button" onClick={() => setListing({ ...listing, grade: g, price: suggestedPrice(mandi, listing.name, g), priceEditedByUser: false })} className={`p-3 rounded-xl border-2 text-left ${listing.grade === g ? 'border-emerald-600 bg-emerald-50' : 'border-slate-200'}`}><b className="block">Grade {g}: {rupees(suggestedPrice(mandi, listing.name, g))}/kg</b><span className="text-xs font-medium text-slate-600">{g === 'B' ? info.bestUseB : info.bestUseC}</span></button>)}</div>
          <div className="flex gap-3 items-center"><div className="w-20 h-20 rounded-xl overflow-hidden bg-slate-100 grid place-items-center shrink-0">{listing.imagePreview ? <img src={listing.imagePreview} alt="Your produce" className="w-full h-full object-cover" /> : <Camera className="w-6 h-6 text-slate-400" />}</div><label className="flex-1 text-sm font-bold text-slate-700">Your price per kg (₹)<input type="number" min="1" max="5000" step="0.5" value={listing.price} onChange={(e) => setListing({ ...listing, price: e.target.value, priceEditedByUser: true })} className="mt-1 w-full rounded-xl border border-emerald-300 px-3.5 py-2.5 text-2xl font-black" /></label></div>
          <div className="space-y-2.5">{[['Mandi price, best quality', gradeA, 'bg-amber-400'], ['Your price', price, 'bg-emerald-500']].map(([label, value, tone]) => <div key={label}><div className="flex justify-between text-sm font-bold text-slate-700"><span>{label}</span><span className="tabular-nums">{rupees(value)}</span></div><div className="h-2.5 mt-1 rounded-full bg-slate-100 overflow-hidden"><div className={`h-full ${tone}`} style={{ width: `${Math.min(100, (value / Math.max(gradeA, price, 1)) * 100)}%` }} /></div></div>)}</div>
          {price > gradeA && <p className="rounded-xl bg-amber-50 text-amber-900 text-sm font-bold p-3">This is above the mandi price for best quality. Kitchens may not buy at this price.</p>}
          {kg > 0 && kg < MOQ_KG && <p className="rounded-xl bg-sky-50 text-sky-900 text-sm font-bold p-3">Kitchens usually order {MOQ_KG} kg or more. Larger lots sell faster because delivery costs less per kg.</p>}
          <dl className="text-sm font-bold text-slate-700 space-y-1.5 border-t border-slate-100 pt-3"><div className="flex justify-between"><dt>If everything sells</dt><dd className="tabular-nums">{rupees(Math.round(kg * price))}</dd></div><div className="flex justify-between"><dt>KhetFlow fee ({PLATFORM_FEE_RATE * 100}%)</dt><dd className="tabular-nums">−{rupees(Math.round(kg * price * PLATFORM_FEE_RATE))}</dd></div><div className="flex justify-between text-lg text-emerald-800"><dt>You get</dt><dd className="tabular-nums">{rupees(Math.round(kg * price * (1 - PLATFORM_FEE_RATE)))}</dd></div></dl>
        </div>
        <div className="p-4 border-t border-slate-100"><button onClick={onConfirm} disabled={busy || !(price > 0) || !(kg > 0)} className="w-full bg-emerald-600 text-white font-extrabold py-3.5 rounded-xl disabled:opacity-40">{busy ? 'Listing…' : `List at ${rupees(price)}/kg`}</button></div>
      </div>
    </div>
  );
}
