// How many sacks, and how much is in one sack. Every sale starts here.
import { SACK_SIZES } from '../../../shared/orderRules.js';
import { tx } from '../lib/text';

export function Count({ value, onChange, min = 0, max = 1000, label }) {
  const put = (n) => onChange(String(Math.min(max, Math.max(min, Math.round(Number(n)) || 0))));
  return (
    <span className="step-in">
      <button type="button" aria-label={`${label} −1`} onClick={() => put(Number(value) - 1)}>−</button>
      <input type="number" inputMode="numeric" min={min} max={max} aria-label={label} value={value} placeholder="0" onChange={(e) => onChange(e.target.value.replace(/\D/g, ''))} onBlur={() => value !== '' && put(value)} />
      <button type="button" aria-label={`${label} +1`} onClick={() => put(Number(value) + 1)}>+</button>
    </span>
  );
}

export default function SackInput({ lang, sacks, sackKg, onChange, max, locked, children }) {
  const own = !SACK_SIZES.includes(Number(sackKg));
  const kg = (Number(sacks) || 0) * (Number(sackKg) || 0);
  return (
    <div className="space-y-3">
      <div>
        <span className="kl">{tx(lang, 'oneSack')}</span>
        {locked ? <p className="text-sm font-black num">{sackKg} kg</p> : (
          <div className="grid grid-cols-[repeat(6,minmax(0,1fr))_66px] md:flex md:flex-wrap gap-1.5">
            {SACK_SIZES.map((n) => <button key={n} type="button" className="size num" aria-pressed={Number(sackKg) === n} onClick={() => onChange({ sacks, sackKg: n })}>{n}</button>)}
            <input type="number" inputMode="numeric" min="1" max="100" aria-label={tx(lang, 'otherSize')} placeholder={tx(lang, 'otherSize')} value={own ? sackKg : ''} onChange={(e) => onChange({ sacks, sackKg: Math.min(100, Math.round(Number(e.target.value)) || 0) })} className="w-full md:w-[76px] h-10 px-2 rounded-lg text-xs font-bold" />
          </div>
        )}
      </div>
      {children || <div className="flex items-center justify-between gap-3"><span className="kl !mb-0">{tx(lang, 'howMany')}{kg > 0 && <span className="block font-medium text-slate-500 num">= {kg.toLocaleString('en-IN')} kg</span>}</span><Count label={tx(lang, 'howMany')} value={sacks} max={max} onChange={(v) => onChange({ sacks: v, sackKg })} /></div>}
    </div>
  );
}
