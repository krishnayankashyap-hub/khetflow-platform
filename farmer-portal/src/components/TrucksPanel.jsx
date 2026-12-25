import { useEffect, useState } from 'react';
import { MapPin, RefreshCw, Truck } from 'lucide-react';
import { callApi, whenText } from '../../../shared/api.js';
import { auth } from '../firebase/config';
import { clockTime } from '../../../shared/live.js';
import TripMap from '../../../shared/ui/TripMap.jsx';
import { tx } from '../lib/text';
import { vehicleWord } from '../lib/vehicle';

export default function TrucksPanel({ place, pin, lang, onFixPlace }) {
  const [trucks, setTrucks] = useState(null);
  const [spots, setSpots] = useState({ farm: null, stop: null });
  const [error, setError] = useState('');
  const load = () => callApi(auth, 'runs', { action: 'near_farm', place }).then((r) => { setTrucks(r.trucks); setSpots({ farm: r.farm, stop: r.stop }); setError(''); }).catch((err) => { setTrucks([]); setSpots({ farm: null, stop: null }); setError(err.message); });
  // Loads again whenever the farm address changes
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [place, pin?.lat, pin?.lon]);
  const { farm, stop } = spots;
  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-2xl p-5 flex justify-between items-start gap-3"><div><h2 className="text-lg font-black text-slate-900">{tx(lang, 'trucks')}</h2>{stop && <p className="text-sm font-bold text-emerald-700 mt-1">{tx(lang, 'yourStop', { stop: stop.name, km: stop.awayKm })}</p>}</div><button onClick={load} aria-label="Refresh" className="p-2.5 rounded-xl border border-slate-200"><RefreshCw className="w-4 h-4" /></button></div>
      {trucks !== null && !stop && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0"><MapPin className="w-5 h-5 mt-0.5 flex-none text-amber-700" /><div className="min-w-0"><h3 className="font-extrabold text-slate-900">{tx(lang, 'noStop')}</h3><p className="text-sm font-medium text-slate-700 mt-0.5 break-words">{error || place}</p></div></div>
          <button type="button" onClick={onFixPlace} className="min-h-[44px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm">{tx(lang, 'fixPlace')}</button>
        </div>
      )}
      {farm && stop && <div className="bg-white border border-slate-200 rounded-2xl p-2 overflow-hidden"><TripMap start={farm} end={stop.coords} height="min(42dvh, 340px)" /></div>}
      {trucks === null ? <p className="text-center font-bold text-slate-500 py-10">…</p> : !trucks.length ? (
        <p className="bg-white border border-slate-200 rounded-2xl p-5 flex items-center justify-center gap-3 font-bold text-slate-700"><Truck className="w-5 h-5 text-slate-400" />{tx(lang, 'noTrucks')}</p>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">{trucks.map((t) => (
          <div key={t.id} className="bg-white border border-slate-200 rounded-2xl p-4">
            <h3 className="font-extrabold text-slate-900">{t.from.split(',')[0]} → {t.to.split(',')[0]}</h3><p className="text-sm font-medium text-slate-600">{t.riderName}, {vehicleWord(t.vehicleType)}</p>{t.passAt > 0 && stop && <p className="mt-2 rounded-xl bg-emerald-50 text-emerald-800 px-3 py-2 text-sm font-bold num">{tx(lang, 'passes', { stop: stop.name })}: {clockTime(t.passAt)}</p>}
            <div className="flex justify-between items-baseline mt-3"><span className="text-2xl font-black text-emerald-800 tabular-nums">{t.spaceLeftKg} <span className="text-sm">{tx(lang, 'space')}</span></span><span className="text-sm font-bold text-slate-600">{tx(lang, 'leaves')} {whenText(t.departAt)}</span></div>
            <div className="h-2 rounded-full bg-emerald-100 mt-2 overflow-hidden"><div className="h-full bg-slate-400" style={{ width: `${Math.round((1 - t.spaceLeftKg / t.freeKg) * 100)}%` }} /></div>
          </div>))}</div>
      )}
    </div>
  );
}
