// Selling without a photo check: the farmer says what it is.
import { useState } from 'react';
import { UploadCloud, X } from 'lucide-react';
import { cropIn, tx } from '../lib/text';
import SackInput from './SackInput';

export default function SellForm({ lang, t, crops, listing, setListing, onPhoto, onSubmit, onClose, busy }) {
  const [group, setGroup] = useState('Vegetables');
  const set = (over) => setListing((l) => ({ ...l, ...over }));
  const known = Object.values(crops).flat();
  return (
    <form onSubmit={onSubmit} className="bg-white border border-slate-200 rounded-2xl md:rounded-3xl p-4 md:p-7 shadow-md mb-4 md:mb-6">
      <div className="flex justify-between items-center mb-3.5"><h2 className="text-base md:text-xl font-black text-slate-900">{t('addNewListing')}</h2><button type="button" onClick={onClose} aria-label={t('cancel')} className="round"><X className="w-4 h-4" /></button></div>
      <div className="grid lg:grid-cols-2 gap-4 md:gap-8">
        <div className="space-y-3">
          <div className="flex gap-3">
            <label className="w-24 h-24 md:w-40 md:h-40 shrink-0 relative border-2 border-dashed border-slate-300 rounded-2xl hover:border-emerald-500 transition-colors cursor-pointer bg-slate-50 overflow-hidden grid place-items-center text-center">
              <input type="file" accept="image/*" onChange={onPhoto} className="hidden" />
              {listing.imagePreview ? <img src={listing.imagePreview} alt="" className="absolute inset-0 w-full h-full object-cover" /> : <span className="text-xs font-bold text-slate-600"><UploadCloud className="w-6 h-6 text-emerald-600 mx-auto mb-1" />{tx(lang, 'photo')}</span>}
            </label>
            <div className="flex-1 min-w-0">
              <div className="flex gap-1 p-1 bg-slate-100 rounded-lg mb-2">{Object.keys(crops).map((c) => <button key={c} type="button" onClick={() => setGroup(c)} className={`flex-1 py-1.5 rounded-md text-[11px] font-bold transition-all ${group === c ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'}`}>{c}</button>)}</div>
              <label><span className="sr-only">{t('prodName')}</span><select className="ki" required value={known.includes(listing.name) ? listing.name : ''} onChange={(e) => set({ name: e.target.value })}><option value="">{t('prodName')}</option>{(crops[group].includes(listing.name) || !listing.name ? crops[group] : [listing.name, ...crops[group]]).map((n) => <option key={n} value={n}>{cropIn(lang, n)}</option>)}</select></label>
            </div>
          </div>
          <div><span className="kl">{t('grade')}</span><div className="grid grid-cols-2 gap-2">{[['B', 'goodCut'], ['C', 'goodPuree']].map(([g, key]) => <button key={g} type="button" aria-pressed={listing.grade === g} onClick={() => set({ grade: g })} className={`min-h-[44px] px-2.5 py-2 rounded-xl border font-bold text-xs transition-all ${listing.grade === g ? 'bg-emerald-50 border-emerald-500 text-emerald-700' : 'bg-white border-slate-200 text-slate-600'}`}>{tx(lang, key)}</button>)}</div></div>
        </div>
        <div className="space-y-3">
          <SackInput lang={lang} sacks={listing.sacks} sackKg={listing.sackKg} onChange={set} />
          <input className="ki font-medium" aria-label={t('desc')} placeholder={tx(lang, 'note')} maxLength={500} value={listing.description} onChange={(e) => set({ description: e.target.value })} />
          <button disabled={busy || !listing.name || !(Number(listing.sacks) > 0)} className="kb full">{tx(lang, 'setPrice')}</button>
        </div>
      </div>
    </form>
  );
}
