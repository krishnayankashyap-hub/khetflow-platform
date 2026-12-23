import { useMemo, useState } from 'react';
import { MapPin, Search } from 'lucide-react';
import { cropInfo, cropKey } from '../../shared/cropData.js';
import { mandiBadge } from '../../shared/mandiBadge.js';
import { MOQ_KG } from '../../shared/orderRules.js';
import { rupees } from '../../shared/api.js';
import { Empty, toast } from '../../shared/ui/kit.jsx';

const FRUIT = ['apple', 'banana', 'mango', 'orange', 'grapes', 'papaya', 'pomegranate', 'guava', 'watermelon', 'muskmelon', 'pineapple', 'strawberry', 'custard apple'];
const kindOf = (name) => (FRUIT.includes(cropKey(name)) ? 'fruit' : /millet|bajra|jowar|ragi/i.test(name) ? 'millet' : 'vegetable');
const KINDS = [['all', 'All'], ['vegetable', 'Vegetables'], ['fruit', 'Fruits'], ['millet', 'Millets']];

export default function Market({ listings, mandi, lines, setKg, go, profile }) {
  const [search, setSearch] = useState('');
  const [kind, setKind] = useState('all');
  const [grade, setGrade] = useState('all');
  const [sort, setSort] = useState('price');
  const badge = mandiBadge(mandi);
  const rate = (name) => mandi?.rates.find((r) => r.key === cropKey(name));

  const shown = useMemo(() => {
    const words = search.toLowerCase().split(/\s+/).filter(Boolean);
    return listings
      .filter((l) => (kind === 'all' || kindOf(l.name) === kind) && (grade === 'all' || l.grade === grade))
      .filter((l) => words.every((w) => `${l.name} ${l.farmName} ${l.farmLocation}`.toLowerCase().includes(w)))
      .sort((a, b) => (sort === 'price' ? a.price - b.price : sort === 'stock' ? b.quantity - a.quantity : (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0)));
  }, [listings, search, kind, grade, sort]);

  const add = (l) => {
    setKg(l.id, Math.min(MOQ_KG, l.quantity));
    toast(`${l.name} added to your cart.`);
  };

  return (
    <>
      <div className="page-head">
        <div><h1>Farm market</h1><p>{listings.length} lots available now. Delivering to {profile.address || 'your address'}.</p></div>
        <span className={`badge ${badge.live ? 'good' : ''}`} title={badge.detail}>{badge.label}</span>
      </div>
      <div className="filters">
        <label className="search row" style={{ position: 'relative' }}><Search size={17} style={{ position: 'absolute', left: 12 }} className="muted" /><input className="input" style={{ paddingLeft: 38, width: '100%' }} placeholder="Search crop, farm or place" aria-label="Search" value={search} onChange={(e) => setSearch(e.target.value)} /></label>
        <div className="chips">{KINDS.map(([id, label]) => <button key={id} className="chip" aria-pressed={kind === id} onClick={() => setKind(id)}>{label}</button>)}</div>
        <select className="input" aria-label="Grade" value={grade} onChange={(e) => setGrade(e.target.value)}><option value="all">Grade B and C</option><option value="B">Grade B: chopping</option><option value="C">Grade C: puree, gravy</option></select>
        <select className="input" aria-label="Sort" value={sort} onChange={(e) => setSort(e.target.value)}><option value="price">Lowest price</option><option value="new">Newest</option><option value="stock">Most stock</option></select>
      </div>
      {!shown.length ? (
        <div className="card"><Empty title={listings.length ? 'Nothing matches your search' : 'No produce is listed right now'}><p>{listings.length ? 'Try another crop or clear the filters.' : 'New lots appear here as soon as farmers list them.'}</p>{listings.length > 0 && <button className="btn line" onClick={() => { setSearch(''); setKind('all'); setGrade('all'); }}>Clear filters</button>}</Empty></div>
      ) : (
        <div className="market">
          {shown.map((l) => {
            const r = rate(l.name);
            const inCart = lines.find((x) => x.id === l.id);
            const less = r ? Math.round((1 - l.price / r.gradeA) * 100) : 0;
            return (
              <article key={l.id} className="card lot">
                <div className="lot-img"><span aria-hidden="true">{cropInfo(l.name).icon}</span>{l.image && <img src={l.image} alt={`${l.name} from ${l.farmName}`} loading="lazy" />}<span className="badge">Grade {l.grade}</span></div>
                <div className="lot-body">
                  <h3>{l.name}</h3>
                  <div><span className="price num">{rupees(l.price)}</span><span className="muted">/kg</span></div>
                  {r && <p className="small muted">Mandi {rupees(r.gradeA)}/kg{r.official ? '' : ' (reference)'}{less > 0 && <b style={{ color: 'var(--brand)' }}> · {less}% less</b>}</p>}
                  <p className="small cut" title={l.farmLocation}><MapPin size={13} style={{ verticalAlign: '-2px' }} /> {l.farmName}, {l.farmLocation}</p>
                  <p className="small muted num">{l.quantity} kg left</p>
                  {inCart ? <button className="btn line" onClick={() => go('cart')}>{inCart.kg} kg in cart</button> : <button className="btn" onClick={() => add(l)}>Add {Math.min(MOQ_KG, l.quantity)} kg</button>}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </>
  );
}
