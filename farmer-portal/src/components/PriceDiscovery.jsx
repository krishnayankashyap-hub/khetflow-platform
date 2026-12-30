// Live Price Discovery: the mandi price, the kitchens nearby and the grade become a fair price per kg and per sack.
import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, BarChart3, Camera, Clock, Lock, MapPin, ShoppingBag, UploadCloud, Wand2 } from 'lucide-react';
import { callApi, rupees } from '../../../shared/api.js';
import { cropInfo, cropKey } from '../../../shared/cropData.js';
import { agoText, mandiBadge } from '../../../shared/mandiBadge.js';
import { gradeName, gradeText, MOQ_KG, PLATFORM_FEE_RATE, splitSacks } from '../../../shared/orderRules.js';
import { auth } from '../firebase/config';
import { suggestedPrice } from '../lib/price';
import { cropIn, tx } from '../lib/text';
import { useVoiceScreen } from '../lib/voiceScreen';
import { ShareBar } from './Home';
import SackInput from './SackInput';

// Without an official lowest price, the middleman price is KhetFlow's own rough estimate, and the screen says so.
const MIDDLEMAN_SHARE = 0.28;

function Fact({ icon: Icon, tone, title, children, small }) {
  return <div className="bg-white border border-slate-200/80 rounded-xl p-2 md:p-2.5 min-w-0"><span className="text-[10px] font-bold text-slate-500 flex items-center gap-1 truncate"><Icon className={`w-3 h-3 shrink-0 ${tone}`} /> {title}</span><p className="text-xs font-black text-slate-800 truncate mt-0.5">{children}</p><p className="text-[10px] font-bold text-slate-500 truncate">{small}</p></div>;
}

// locked: the grade came from the photo, so it cannot be changed here.
export default function PriceDiscovery({ lang, listing, setListing, mandi, location, locked, onClose, onConfirm, busy }) {
  const [nearby, setNearby] = useState(null);
  useEffect(() => {
    let on = true;
    callApi(auth, 'nearby', { action: 'kitchens' }).then((r) => on && setNearby(r)).catch(() => on && setNearby({ kitchens: null }));
    return () => { on = false; };
  }, []);

  const { mix, sackKg, heapPass } = listing;
  // A few single pieces are sold by the kilo: one lot, without sacks.
  const loose = Boolean(listing.demo);
  const rate = mandi?.rates.find((r) => r.key === cropKey(listing.name));
  const info = cropInfo(listing.name);
  const official = Boolean(rate?.official);
  const badge = mandiBadge(official ? mandi : null);
  const gradeA = rate?.gradeA ?? info.gradeA;
  const [gradeB, gradeC] = ['B', 'C'].map((g) => suggestedPrice(mandi, listing.name, g));
  // In an unsorted sack only the Grade B and C shares have a price. Rejects count as nothing.
  const fair = mix ? Math.max(1, Math.round((mix.B * gradeB + mix.C * gradeC) / 100)) : listing.grade === 'C' ? gradeC : gradeB;
  const edited = Boolean(listing.priceEditedByUser);
  useEffect(() => { if (!edited) setListing((l) => (l.priceEditedByUser ? l : { ...l, price: fair })); }, [fair, edited, setListing]);

  const price = Number(listing.price) || 0;
  const sacks = Number(listing.sacks) || 0;
  const kg = sacks * (Number(sackKg) || 0);
  const middleman = Math.max(1, Math.round(official && rate.min > 0 && rate.min < gradeA * 0.6 ? rate.min : gradeA * MIDDLEMAN_SHARE));
  const total = Math.round(kg * price);
  const perSack = Math.round(price * (Number(sackKg) || 0));
  const saves = Math.round(((gradeA - price) / gradeA) * 100);
  const timesMore = price / middleman;
  const longest = Math.max(gradeA, price, 1);
  const bars = [['Middleman (est.)', middleman, 'bg-rose-400', 'text-slate-600'], ['Local mandi, best', gradeA, 'bg-amber-400', 'text-slate-600'], ['Your price', price, 'bg-emerald-500', 'text-emerald-700']];

  // This screen closes by itself once the listing is saved.
  const closed = useRef(false);
  useEffect(() => { closed.current = false; return () => { closed.current = true; }; }, []);
  const latest = useRef(listing);
  useEffect(() => { latest.current = listing; });
  const guide = () => ({ key: 'sayPriceIs', vars: { price: latest.current.price || fair, sacks: latest.current.sacks } });
  useVoiceScreen({
    guide,
    no: () => ({ key: 'sayNewPrice' }),
    next: async () => {
      if (!(price > 0) || !(kg > 0)) return guide();
      await onConfirm();
      await new Promise((r) => { setTimeout(r, 300); });
      if (closed.current) return { key: 'listed', vars: { sacks, crop: listing.name }, more: true };
      // Still open: either the next lot is waiting for its price, or it could not be saved.
      return latest.current.grade !== listing.grade ? guide() : { key: 'sayTryAgain' };
    },
    close: () => { onClose(); return { key: 'stopped' }; },
    fill: (r) => {
      if (loose) {
        const kilos = r.kg > 0 ? Math.min(100, Math.max(1, Math.round(r.kg))) : sackKg;
        setListing({ ...listing, sacks: '1', sackKg: kilos, ...(r.price > 0 ? { price: String(r.price), priceEditedByUser: true } : {}) });
        return { key: 'sayPriceIs', vars: { price: r.price || price, sacks: 1 } };
      }
      const got = r.sacks > 0 ? { sacks: Math.round(r.sacks), sackKg: r.sackKg || sackKg } : r.kg > 0 ? splitSacks(r.kg, sackKg) : { sacks, sackKg };
      const size = heapPass ? sackKg : got.sackKg;
      setListing({ ...listing, sacks: String(heapPass ? Math.min(listing.heapSacks, got.sacks) : got.sacks), sackKg: size, ...(r.price > 0 ? { price: String(r.price), priceEditedByUser: true } : {}) });
      return { key: 'sayFilled', vars: { sacks: got.sacks, size, price: r.price || price } };
    }
  });

  return (
    <div className="sheet-veil !z-[200]">
      <div className="sheet !p-0 !overflow-hidden flex flex-col" role="dialog" aria-modal="true" aria-label="Live Price Discovery">
        <div className="p-3 md:p-4 border-b border-slate-100 flex items-center gap-2.5 shrink-0">
          <button type="button" onClick={onClose} aria-label="Back" className="round !bg-transparent hover:!bg-slate-100 text-slate-800"><ArrowLeft className="w-5 h-5" /></button>
          <div className="flex-1 min-w-0"><h2 className="text-base md:text-lg font-black text-slate-900 leading-tight">Live Price Discovery</h2><p className="text-slate-500 text-[11px] font-medium truncate">Mandi price, your place and kitchens nearby</p></div>
          <span className={`border text-[11px] font-extrabold px-2.5 py-1 rounded-full flex items-center gap-1.5 shrink-0 ${badge.live ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-slate-100 text-slate-600 border-slate-200'}`}><span className={`w-1.5 h-1.5 rounded-full ${badge.live ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'}`} />{badge.live ? 'Live' : official ? 'Saved' : 'Reference'}</span>
        </div>

        <div className="p-3 md:p-4 overflow-y-auto space-y-2.5 md:space-y-3.5 bg-slate-50 flex-1">
          <div className="grid grid-cols-3 gap-2">
            <Fact icon={MapPin} tone="text-emerald-600" title="Your place" small={official ? rate.market : `${mandi?.state || 'Assam'} mandi`}>{(location || 'Your farm').split(',')[0]}</Fact>
            <Fact icon={ShoppingBag} tone="text-blue-600" title="Kitchens near" small={nearby?.kitchens != null ? `within ${nearby.radiusKm} km` : 'OpenStreetMap'}>{!nearby ? 'Counting…' : nearby.kitchens === null ? 'Not available' : nearby.kitchens}</Fact>
            <Fact icon={Clock} tone="text-amber-500" title="Mandi price" small={official ? rate.date : 'KhetFlow guide'}>{official && mandi.syncedAt ? agoText(mandi.syncedAt) : 'Reference'}</Fact>
          </div>

          <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-3.5 flex items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <h3 className="font-extrabold text-slate-900 text-sm truncate">{cropIn(lang, listing.name) || 'Produce'}, {gradeName(listing)}</h3>
              <p className="text-3xl font-black text-slate-900 mt-0.5 num">₹{fair}<span className="text-sm font-bold text-slate-500"> /kg is fair</span></p>
              {mix ? <div className="mt-2 max-w-[220px]"><ShareBar mix={mix} /><p className="text-xs font-bold text-slate-900 mt-1">{gradeText(listing)}</p></div> : <p className="text-[11px] font-medium text-slate-600 mt-0.5 line-clamp-1">{listing.grade === 'C' ? info.bestUseC : info.bestUseB}</p>}
            </div>
            {!mix && <div className="flex flex-col gap-1 bg-white p-1 rounded-xl border border-emerald-200 shrink-0">{[['B', gradeB, 'bg-emerald-600'], ['C', gradeC, 'bg-amber-500']].map(([g, rs, tone]) => (
              <button key={g} type="button" disabled={locked} aria-pressed={listing.grade === g} onClick={() => setListing({ ...listing, grade: g, price: rs, priceEditedByUser: false })} className={`min-h-[30px] px-2.5 rounded-lg text-xs font-black flex items-center justify-center gap-1 num ${listing.grade === g ? `${tone} text-white` : 'text-slate-600'} ${locked && listing.grade !== g ? 'opacity-40' : ''}`}>{locked && listing.grade === g && <Lock className="w-3 h-3" />}Gr {g}: ₹{rs}</button>
            ))}</div>}
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-3.5">
            <div className="flex justify-between items-center mb-2.5"><h3 className="font-extrabold text-slate-800 text-sm">Price comparison</h3>{saves > 0 && <span className="text-xs hl-green">Kitchens save {saves}%</span>}</div>
            <div className="space-y-2">{bars.map(([label, value, tone, text]) => <div key={label} className="flex items-center gap-2.5"><span className={`w-[116px] text-xs font-bold ${text}`}>{label}</span><span className="flex-1 h-3 bg-slate-100 rounded-full overflow-hidden"><i className={`block h-full rounded-full transition-all duration-500 ${tone}`} style={{ width: `${Math.min(100, (value / longest) * 100)}%` }} /></span><b className={`w-9 text-right font-black text-xs num ${text}`}>₹{value}</b></div>)}</div>
            {price > gradeA ? <p className="mt-2.5 rounded-xl bg-amber-50 text-amber-900 text-xs font-bold p-2.5">This is above the mandi price for best quality. Kitchens may not buy at this price.</p>
              : timesMore > 1.05 && <p className="mt-2.5 text-xs text-slate-700 font-medium flex items-center gap-1.5"><BarChart3 className="w-4 h-4 text-emerald-600 shrink-0" /><span>About <b className="font-extrabold text-emerald-700">{timesMore.toFixed(1)} times</b> what a middleman pays (estimate)</span></p>}
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-3.5 space-y-3">
            <div className="flex gap-3 items-end">
              <div className="w-[68px] h-[68px] rounded-xl overflow-hidden shrink-0 bg-slate-100 border border-slate-200 grid place-items-center">{listing.imagePreview ? <img src={listing.imagePreview} alt="" className="w-full h-full object-cover" /> : <Camera className="w-6 h-6 text-slate-300" />}</div>
              <label className="flex-1 min-w-0"><span className="kl !text-emerald-700 flex items-center gap-1"><Wand2 className="w-3.5 h-3.5" /> Your price (you can change it)</span>
                <span className="relative block"><input type="number" inputMode="decimal" min="1" max="5000" step="0.5" aria-label="Price per kg" value={listing.price} onChange={(e) => setListing({ ...listing, price: e.target.value, priceEditedByUser: true })} className="w-full h-[46px] rounded-xl px-3.5 !text-xl font-black text-emerald-950 !bg-emerald-50/50 !border-emerald-300 num" /><span className="absolute right-3 top-1/2 -translate-y-1/2 text-emerald-700 font-bold text-xs num">{loose ? '/kg' : `/kg = ${rupees(perSack)} a sack`}</span></span>
              </label>
            </div>
            {loose ? <label className="block"><span className="kl">{tx(lang, 'howManyKg')}</span><input type="number" inputMode="numeric" min="1" max="100" step="1" value={sackKg} onChange={(e) => setListing({ ...listing, sacks: '1', sackKg: e.target.value === '' ? '' : Math.min(100, Math.max(0, Math.round(Number(e.target.value)))) })} className="ki num" /></label>
              : <SackInput lang={lang} sacks={listing.sacks} sackKg={sackKg} locked={Boolean(heapPass)} max={heapPass ? listing.heapSacks : undefined} onChange={(v) => setListing({ ...listing, ...v })} />}
            {!loose && kg > 0 && kg < MOQ_KG && <p className="text-xs text-sky-800 font-bold">Kitchens usually order {MOQ_KG} kg or more, so bigger lots sell faster.</p>}
          </div>
        </div>

        <div className="px-4 pt-2.5 pb-[calc(12px+env(safe-area-inset-bottom))] border-t border-slate-100 shrink-0">
          <p className="flex justify-between gap-2 mb-2 text-xs font-bold text-slate-500 num"><span>All sold: <b className="text-slate-900">{rupees(total)}</b></span><span>You get after {PLATFORM_FEE_RATE * 100}% fee: <b className="text-emerald-700">{rupees(Math.round(total * (1 - PLATFORM_FEE_RATE)))}</b></span></p>
          <button type="button" onClick={onConfirm} disabled={busy || !(price > 0) || !(kg > 0)} className="kb full !min-h-[48px]"><UploadCloud className="w-4 h-4" />{busy ? 'Publishing…' : tx(lang, loose ? 'sellLoose' : 'sellAt', { n: (loose ? price : perSack).toLocaleString('en-IN') })}</button>
        </div>
      </div>
    </div>
  );
}
