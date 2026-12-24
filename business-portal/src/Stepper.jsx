// ADD, which turns into − 2 +. Everything new is counted in whole sacks. Older listings are still counted in kg.
import { useState } from 'react';
import { Plus } from 'lucide-react';
import { MOQ_KG, toSacks } from '../../shared/orderRules.js';

const KG_STEP = 5;
const firstKg = (l) => toSacks(Math.min(MOQ_KG, l.quantity), l);

export default function Stepper({ lot, kg = 0, setKg, big }) {
  const [typed, setTyped] = useState(null);
  const size = lot.sackKg || 1;
  const count = lot.sackKg ? Math.round(kg / size) : kg;
  const most = lot.sackKg ? Math.floor(lot.quantity / size + 1e-6) : lot.quantity;
  const step = lot.sackKg ? 1 : KG_STEP;
  const put = (n) => { const c = Math.min(most, Math.max(0, Math.round(Number(n) * 10) / 10 || 0)); setKg(lot.id, c * size); setTyped(null); };
  const word = lot.sackKg ? 'sack' : 'kg';
  if (!(kg > 0)) return <button type="button" className={`add ${big ? 'big' : ''}`} onClick={() => setKg(lot.id, firstKg(lot))}>Add {big ? 'to cart' : <Plus size={15} strokeWidth={2.6} />}</button>;
  return (
    <span className={`step ${big ? 'big' : ''}`}>
      <button type="button" aria-label={`One ${word} less`} onClick={() => put(count - step)}>−</button>
      <input inputMode="numeric" aria-label={`${lot.name}, number of ${word}s`} value={typed ?? count} onChange={(e) => setTyped(e.target.value.replace(/[^\d.]/g, ''))} onBlur={() => typed !== null && put(typed)} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
      <button type="button" aria-label={`One ${word} more`} disabled={count >= most} onClick={() => put(count + step)}>+</button>
    </span>
  );
}
