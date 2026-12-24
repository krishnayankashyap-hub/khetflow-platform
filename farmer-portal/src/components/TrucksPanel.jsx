import { useEffect, useState } from 'react';
import { RefreshCw, Truck } from 'lucide-react';
import { callApi, whenText } from '../../../shared/api.js';
import { auth } from '../firebase/config';
import { clockTime } from '../../../shared/live.js';
import { tx } from '../lib/text';
import { vehicleWord } from '../lib/vehicle';

export default function TrucksPanel({ place, lang }) {
  const [trucks, setTrucks] = useState(null);
  const [stop, setStop] = useState(null);
  const [error, setError] = useState('');
  const load = () => callApi(auth, 'runs', { action: 'near_farm', place }).then((r) => { setTrucks(r.trucks); setStop(r.stop); setError(''); }).catch((err) => { setTrucks([]); setError(err.message); });
  // Loads again whenever the farm address changes
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [place]);
  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-2xl p-5 flex justify-between items-start gap-3"><div><h2 className="text-lg font-black text-slate-900">{tx(lang, 'trucks')}</h2><p className="text-sm font-medium text-slate-600 mt-1 max-w-2xl">{tx(lang, 'trucksHelp')}</p>{stop && <p className="text-sm font-bold text-emerald-700 mt-2">{tx(lang, 'yourStop', { stop: stop.name, km: stop.awayKm })}</p>}</div><button onClick={load} aria-label="Refresh" className="p-2.5 rounded-xl border border-slate-200"><RefreshCw className="w-4 h-4" /></button></div>
      {error && <p className="bg-rose-50 text-rose-800 font-bold text-sm rounded-xl p-3">{error}</p>}
      {trucks === null ? <p className="text-center font-bold text-slate-500 py-10">…</p> : !trucks.length ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center"><Truck className="w-10 h-10 mx-auto text-slate-300 mb-2" /><h3 className="font-black text-slate-900">{tx(lang, 'noTrucks')}</h3><p className="text-sm font-medium text-slate-600 mt-1">{tx(lang, 'noTrucksHelp')}</p></div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">{trucks.map((t) => (
          <div key={t.id} className="bg-white border border-slate-200 rounded-2xl p-4">
            <h3 className="font-extrabold text-slate-900">{t.from} → {t.to}</h3><p className="text-sm font-medium text-slate-600">{t.riderName}, {vehicleWord(t.vehicleType)}</p>{t.passAt > 0 && stop && <p className="mt-2 rounded-xl bg-emerald-50 text-emerald-800 px-3 py-2 text-sm font-bold num">{tx(lang, 'passes', { stop: stop.name })}: {clockTime(t.passAt)}</p>}
            <div className="flex justify-between items-baseline mt-3"><span className="text-2xl font-black text-emerald-800 tabular-nums">{t.spaceLeftKg} <span className="text-sm">{tx(lang, 'space')}</span></span><span className="text-sm font-bold text-slate-600">{tx(lang, 'leaves')} {whenText(t.departAt)}</span></div>
            <div className="h-2 rounded-full bg-emerald-100 mt-2 overflow-hidden"><div className="h-full bg-slate-400" style={{ width: `${Math.round((1 - t.spaceLeftKg / t.freeKg) * 100)}%` }} /></div>
          </div>))}</div>
      )}
    </div>
  );
}
