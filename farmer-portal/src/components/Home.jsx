// The farmer's first page: six small boxes, and the produce on sale.
import { useState } from 'react';
import { Clock, IndianRupee, MoreHorizontal, Package, Pause, Play, Plus, QrCode, ScanLine, Sun, CloudRain, Trash2, TrendingUp } from 'lucide-react';
import { rupees } from '../../../shared/api.js';
import { gradeText, isListingLive, sackPrice } from '../../../shared/orderRules.js';
import { cropIn, tx } from '../lib/text';

const GRADES = [['B', 'bg-emerald-500'], ['C', 'bg-amber-500'], ['R', 'bg-rose-500']];

export function ShareBar({ mix }) {
  return <div className="flex gap-0.5 h-1.5 rounded-full overflow-hidden" role="img" aria-label={gradeText({ mix })}>{GRADES.map(([g, tone]) => mix[g] > 0 && <span key={g} className={tone} style={{ width: `${mix[g]}%` }} />)}</div>;
}

function Lot({ l, lang, onPrice, onStock, onToggle, onCode, onRemove }) {
  const [more, setMore] = useState(false);
  const paused = l.status === 'paused';
  const state = l.hiddenByAdmin ? 'hidden' : paused ? 'paused' : !isListingLive(l) ? 'soldOut' : '';
  const canPause = l.quantity > 0 && ['active', 'paused'].includes(l.status) && !l.hiddenByAdmin;
  const all = l.initialQuantity || l.quantity || 1;
  const n = (kg) => Math.round((Number(kg) || 0) / l.sackKg);
  const main = canPause ? [tx(lang, paused ? 'resume' : 'pause'), onToggle, paused ? Play : Pause] : [tx(lang, 'addStock'), onStock, Plus];
  const [mainLabel, mainAct, MainIcon] = main;
  const small = 'flex items-center justify-center gap-1 min-h-[40px] md:min-h-[36px] rounded-lg border font-bold text-[11px] md:text-xs transition-colors';
  return (
    <article className="bg-white rounded-2xl md:rounded-3xl border border-slate-200/80 shadow-sm hover:shadow-md transition-all overflow-hidden flex flex-col">
      <div className="relative h-28 sm:h-36 md:h-44 m-1.5 md:m-2 rounded-xl md:rounded-2xl overflow-hidden bg-slate-100">
        {l.image ? <img src={l.image} alt="" loading="lazy" className="w-full h-full object-cover" /> : <span className="absolute inset-0 grid place-items-center text-sm font-bold text-slate-400">{cropIn(lang, l.name)}</span>}
        {state && <span className="absolute inset-0 bg-white/70 grid place-items-center"><span className="px-3 py-1 rounded-full bg-slate-900 text-white text-xs font-extrabold">{tx(lang, state)}</span></span>}
        <span className={`absolute top-1.5 right-1.5 md:top-2.5 md:right-2.5 text-[10px] md:text-[11px] font-black px-2 py-0.5 rounded-full shadow-sm ${l.grade === 'C' && !l.mix ? 'bg-amber-50 text-amber-800' : 'bg-white/95 text-slate-900'}`}>{l.mix ? `${l.mix.B}% B` : `Grade ${l.grade}`}</span>
        <span className="absolute bottom-1.5 left-1.5 md:bottom-2.5 md:left-2.5 bg-slate-900/90 text-white px-2 py-0.5 md:px-2.5 md:py-1 rounded-lg text-xs md:text-sm font-extrabold num">{rupees(l.sackKg ? sackPrice(l) : l.price)}<span className="text-slate-300 text-[10px] font-medium"> /{l.sackKg ? `${l.sackKg} kg` : 'kg'}</span></span>
      </div>
      <div className="px-2.5 pb-2.5 md:px-4 md:pb-4 flex-1 flex flex-col gap-2">
        <div><h3 className="font-extrabold text-slate-900 text-sm md:text-base leading-tight truncate">{cropIn(lang, l.name)}</h3><p className="hidden md:block text-slate-500 font-medium text-xs mt-0.5 line-clamp-2 leading-snug">{l.description}</p></div>
        {l.mix && <ShareBar mix={l.mix} />}
        <div className="mt-auto"><div className="h-1.5 bg-slate-200 rounded-full overflow-hidden"><div className="h-full bg-emerald-500 rounded-full transition-all" style={{ width: `${Math.min(100, ((l.quantity || 0) / all) * 100)}%` }} /></div><p className="text-[11px] font-bold text-slate-600 mt-1 num">{l.sackKg ? tx(lang, 'sacksLeft', { n: n(l.quantity), all: n(all) }) : `${l.quantity} kg`}</p></div>
        <div className="flex gap-1.5">
          {/* What this lot needs most, and the rest one tap away. */}
          {state && !l.hiddenByAdmin
            ? <button type="button" onClick={mainAct} className={`${small} flex-1 border-emerald-600 bg-emerald-600 text-white`}><MainIcon className="w-4 h-4" /> {mainLabel}</button>
            : <button type="button" onClick={onPrice} disabled={l.hiddenByAdmin} className={`${small} flex-1 border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-40`}>{tx(lang, 'changePrice')}</button>}
          <button type="button" onClick={() => setMore(true)} aria-label={tx(lang, 'more')} className={`${small} w-10 border-slate-200 text-slate-700 hover:bg-slate-50`}><MoreHorizontal className="w-4 h-4" /></button>
        </div>
      </div>
      {more && (
        <div className="phone-veil" onMouseDown={(e) => e.target === e.currentTarget && setMore(false)}>
          <div className="phone-sheet" role="dialog" aria-modal="true" aria-label={cropIn(lang, l.name)} onClick={(e) => e.target.closest('button') && setMore(false)}>
            <h2 className="text-lg font-black text-slate-900 px-1 mb-2">{cropIn(lang, l.name)}</h2>
            {!l.hiddenByAdmin && <><button type="button" className="item" onClick={onPrice}><IndianRupee className="w-5 h-5 text-emerald-700" /> {tx(lang, 'changePrice')}</button>
            <button type="button" className="item" onClick={mainAct}><MainIcon className="w-5 h-5 text-emerald-700" /> {mainLabel}</button></>}
            <button type="button" className="item" onClick={onCode}><QrCode className="w-5 h-5 text-emerald-700" /> {tx(lang, 'code')}</button>
            <button type="button" className="item out" onClick={onRemove}><Trash2 className="w-5 h-5" /> {tx(lang, 'remove')}</button>
          </div>
        </div>
      )}
    </article>
  );
}

const box = 'bg-white p-2.5 md:p-5 rounded-xl md:rounded-2xl border border-slate-200/80 shadow-sm flex flex-col justify-between min-h-[68px] md:min-h-[116px] text-left min-w-0';
function Box({ icon: Icon, tone, value, label, onClick }) {
  return (
    <button type="button" onClick={onClick} className={`${box} hover:border-emerald-300 transition-colors`}>
      <span className={`w-6 h-6 md:w-9 md:h-9 rounded-lg grid place-items-center ${tone}`}><Icon className="w-3.5 h-3.5 md:w-4 md:h-4" /></span>
      <span className="block mt-1 w-full"><b className="block text-base md:text-2xl font-black text-slate-900 leading-none truncate num">{value}</b><span className="block text-slate-500 font-bold text-[10px] md:text-xs mt-0.5 truncate">{label}</span></span>
    </button>
  );
}

export default function Home({ lang, t, weather, listings, orders, earned, pending, score, onScan, onHand, onTrack, go, lotActions, children }) {
  return (
    <div className="animate-in fade-in duration-300">
      <div className={`${children ? 'hidden md:grid' : 'grid'} grid-cols-3 md:grid-cols-5 gap-2 md:gap-4 mb-3 md:mb-6`}>
        <div className={`${box} md:hidden`}>
          <span className="w-6 h-6 rounded-lg grid place-items-center bg-amber-50 text-amber-500">{weather?.rain ? <CloudRain className="w-3.5 h-3.5 text-blue-500" /> : <Sun className="w-3.5 h-3.5" />}</span>
          <span className="block mt-1"><b className="block text-base font-black text-slate-900 leading-none num">{weather ? `${weather.temp}°C` : '…'}</b><span className="block text-slate-500 font-bold text-[10px] mt-0.5 truncate">{weather ? tx(lang, weather.rain ? 'rainSoon' : 'noRain') : ''}</span></span>
        </div>
        <button type="button" onClick={() => go('khetscore')} className="bg-white p-2.5 md:p-5 rounded-xl md:rounded-2xl border border-slate-200/80 shadow-sm hover:border-purple-300 transition-colors flex flex-col items-center justify-center min-h-[68px] md:min-h-[116px]">
          <svg viewBox="0 0 80 44" className="w-14 md:w-24" aria-hidden="true"><path d="M8 40a32 32 0 0 1 64 0" fill="none" stroke="#f1f5f9" strokeWidth="8" strokeLinecap="round" /><path d="M8 40a32 32 0 0 1 64 0" fill="none" stroke="#a855f7" strokeWidth="8" strokeLinecap="round" strokeDasharray="100.5" strokeDashoffset={100.5 * (1 - Math.min(900, score) / 900)} className="transition-all duration-1000" /></svg>
          <b className="text-base md:text-2xl font-black text-slate-900 leading-none -mt-1.5 md:-mt-2.5 num">{score}</b><span className="text-[10px] font-extrabold text-purple-600 mt-0.5">{t('khetScore')}</span>
        </button>
        <Box icon={Package} tone="bg-emerald-50 text-emerald-600" value={listings.filter(isListingLive).length} label={t('active')} onClick={() => document.getElementById('produce')?.scrollIntoView({ behavior: 'smooth' })} />
        <Box icon={IndianRupee} tone="bg-emerald-50 text-emerald-600" value={rupees(Math.round(earned))} label={tx(lang, 'earnedNow')} onClick={() => go('transactions')} />
        <Box icon={Clock} tone="bg-amber-50 text-amber-500" value={rupees(Math.round(pending))} label={tx(lang, 'onWay')} onClick={() => go('orders')} />
        <Box icon={TrendingUp} tone="bg-blue-50 text-blue-600" value={orders.length} label={t('orders')} onClick={() => go('orders')} />
      </div>

      {children || (
        <div id="produce" className="flex justify-between items-center gap-2 mb-3 md:mb-6 bg-white border border-slate-200/80 px-3 py-2 md:px-5 md:py-3 rounded-xl md:rounded-2xl shadow-sm">
          <h2 className="text-sm md:text-xl font-black text-slate-900 truncate">{t('yourHarvest')}</h2>
          <div className="flex items-center gap-1.5 md:gap-2.5 shrink-0">
            <button type="button" onClick={onTrack} className="kb line !min-h-[40px] !px-3 !text-xs">{tx(lang, 'track')}</button>
            <button type="button" onClick={onScan} className="kb !min-h-[40px] !px-3.5 !text-xs !hidden md:!inline-flex"><ScanLine className="w-4 h-4" />{tx(lang, 'scan')}</button>
            <button type="button" onClick={onHand} className="kb !min-h-[40px] !px-3 !text-xs !bg-slate-900 hover:!bg-black"><Plus className="w-4 h-4" />{tx(lang, 'add')}</button>
          </div>
        </div>
      )}

      {!listings.length ? !children && (
        <div className="panel p-8 md:p-10 text-center">
          <Package className="w-12 h-12 text-slate-300 mx-auto mb-2.5" /><h3 className="text-base md:text-lg font-black text-slate-900">{t('noListings')}</h3><p className="text-slate-500 font-medium mt-1 mb-4 text-sm">{tx(lang, 'noLotsHelp')}</p>
          <button type="button" onClick={onScan} className="kb"><ScanLine className="w-4 h-4" /> {tx(lang, 'scanBtn')}</button>
        </div>
      ) : <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 md:gap-5">{listings.map((l) => <Lot key={l.id} l={l} lang={lang} {...lotActions(l)} />)}</div>}
    </div>
  );
}
