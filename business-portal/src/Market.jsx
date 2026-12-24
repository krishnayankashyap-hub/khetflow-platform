import { useMemo, useState } from 'react';
import { ArrowRight, LayoutGrid, PackageCheck, ShieldCheck, SlidersHorizontal } from 'lucide-react';
import { cropKey } from '../../shared/cropData.js';
import { mandiBadge } from '../../shared/mandiBadge.js';
import { amountText, gradeName, gradeText, sackPrice, stockLeft } from '../../shared/orderRules.js';
import { rupees } from '../../shared/api.js';
import { Dialog, Empty } from '../../shared/ui/kit.jsx';
import GradeShares from './GradeShares.jsx';
import HeapReport from './HeapReport.jsx';
import Stepper from './Stepper.jsx';

// Phones show a few lots first, so the page stays short.
const FIRST = window.innerWidth < 860 ? 6 : 15;
const shortPlace = (l) => [l.farmName, (l.farmLocation || '').split(',')[0]].filter(Boolean).join(', ');

function Price({ lot, less, mandi }) {
  return (
    <div className="lot-price">
      <p className="sack-price"><span className="price num">{rupees(lot.sackKg ? sackPrice(lot) : lot.price)}</span><span className="per">{lot.sackKg ? `for a ${lot.sackKg} kg sack` : 'for 1 kg'}</span></p>
      {lot.sackKg > 0 && <p className="kg num"><b>{rupees(lot.price)} per kg</b>{less > 0 && <small>Mandi <s>{rupees(mandi)}</s></small>}</p>}
    </div>
  );
}

function Lot({ lot, kg, setKg, less, mandi, onOpen, onReport }) {
  const left = stockLeft(lot);
  return (
    <article className={`lot ${kg > 0 ? 'has' : ''}`}>
      <button type="button" className="lot-open" onClick={onOpen} aria-label={`See details of ${lot.name} from ${lot.farmName}`}>
        {lot.image ? <img src={lot.image} alt="" loading="lazy" /> : <span>{lot.name}</span>}
        {less > 0 && <b className="off num">{less}% below mandi</b>}
        {lot.mix && <span className="tag"><ShieldCheck size={13} /> Heap checked</span>}
      </button>
      <div className="lot-body">
        <button type="button" className="lot-text" onClick={onOpen}>
          <span className="row between"><h3 className="cut">{lot.name}</h3><span className={`grade g${lot.grade}`}>{gradeName(lot)}</span></span>
          <span className="farm cut">{shortPlace(lot)}</span>
          {lot.mix && <GradeShares mix={lot.mix} />}
          <span className={`left num ${left.low ? 'low' : ''}`}>{left.text}</span>
        </button>
        <div className="lot-buy"><Price lot={lot} less={less} mandi={mandi} /><Stepper lot={lot} kg={kg} setKg={setKg} /></div>
        {lot.heapPass && <button type="button" className="pass-btn" onClick={onReport}><ShieldCheck size={15} /> Heap Pass report and photos</button>}
      </div>
    </article>
  );
}

function Details({ lot, kg, setKg, less, mandi, onClose, onReport }) {
  return (
    <Dialog wide title={lot.name} onClose={onClose}>
      <div className="details">
        <div className="details-pic">{lot.image ? <img src={lot.image} alt={`${lot.name} from ${lot.farmName}`} /> : <span>{lot.name}</span>}{less > 0 && <b className="off num">{less}% below mandi</b>}</div>
        <div className="stack">
          <Price lot={lot} less={less} mandi={mandi} />
          <dl className="facts">
            <div><dt>In one {lot.sackKg ? 'sack' : 'order'}</dt><dd>{lot.sackKg ? `${lot.sackKg} kg` : 'By weight'}</dd></div>
            <div><dt>Left</dt><dd>{amountText({ kg: lot.quantity, sackKg: lot.sackKg })}</dd></div>
            <div><dt>{lot.mix ? 'What is inside' : 'Quality'}</dt><dd>{gradeText(lot)}</dd></div>
            <div><dt>Farm</dt><dd>{lot.farmName}, {lot.farmLocation}</dd></div>
          </dl>
          {lot.mix && <><GradeShares mix={lot.mix} kg={lot.sackKg} /><p className="small muted">These sacks are not sorted. Every sack was checked on the ground and while it was filled.</p></>}
          {lot.heapPass && <button type="button" className="btn line" onClick={onReport}><PackageCheck size={17} /> See the Heap Pass report and photos</button>}
          {lot.simulated && <p className="small muted">Sample lot: you can try a whole order, but nothing is really delivered or paid. {lot.description}</p>}
          <div className="details-buy"><span><small className="muted">{kg > 0 ? amountText({ kg, sackKg: lot.sackKg }) : 'Choose how much'}</small><b className="num">{kg > 0 ? rupees(kg * lot.price) : rupees(lot.sackKg ? sackPrice(lot) : lot.price)}</b></span><Stepper big lot={lot} kg={kg} setKg={setKg} /></div>
        </div>
      </div>
    </Dialog>
  );
}

export default function Market({ listings, mandi, lines, setKg, go, search, setSearch }) {
  const [crop, setCrop] = useState('');
  const [checked, setChecked] = useState(false);
  const [all, setAll] = useState(false);
  const [sort, setSort] = useState('best');
  const [openId, setOpenId] = useState('');
  const [passId, setPassId] = useState('');
  const badge = mandiBadge(mandi);
  // One round photo for each crop on sale, the most common first.
  const crops = useMemo(() => {
    const found = {};
    listings.forEach((l) => { const c = (found[cropKey(l.name)] ||= { key: cropKey(l.name), name: l.name, n: 0, image: '' }); c.n += 1; c.image ||= l.image; });
    return Object.values(found).sort((a, b) => b.n - a.n);
  }, [listings]);
  const rate = (name) => mandi?.rates.find((r) => r.key === cropKey(name));
  const lessOf = (l) => { const r = rate(l.name); return r ? Math.round((1 - l.price / r.gradeA) * 100) : 0; };

  const shown = useMemo(() => {
    const words = search.toLowerCase().split(/\s+/).filter(Boolean);
    const newest = (a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0);
    return listings
      .filter((l) => (!crop || cropKey(l.name) === crop) && (!checked || Boolean(l.mix)) && words.every((w) => `${l.name} ${l.farmName} ${l.farmLocation}`.toLowerCase().includes(w)))
      .sort((a, b) => (sort === 'price' ? a.price - b.price : sort === 'stock' ? b.quantity - a.quantity : sort === 'new' ? newest(a, b) : Number(Boolean(b.mix)) - Number(Boolean(a.mix)) || newest(a, b)));
  }, [listings, search, crop, checked, sort]);

  const kgOf = (id) => lines.find((x) => x.id === id)?.kg || 0;
  const open = listings.find((l) => l.id === openId);
  const total = lines.reduce((s, l) => s + l.kg * l.listing.price, 0);
  const sacks = lines.reduce((s, l) => s + (l.listing.sackKg ? Math.round(l.kg / l.listing.sackKg) : 0), 0);
  const inCart = sacks > 0 ? `${sacks} ${sacks === 1 ? 'sack' : 'sacks'}` : `${lines.length} ${lines.length === 1 ? 'item' : 'items'}`;
  return (
    <>
      <div className="crops" role="group" aria-label="Choose a crop">
        <button type="button" aria-pressed={!crop} onClick={() => setCrop('')}><i><LayoutGrid size={22} /></i>All</button>
        {crops.map((c) => <button key={c.key} type="button" aria-pressed={crop === c.key} onClick={() => setCrop(crop === c.key ? '' : c.key)}><i>{c.image ? <img src={c.image} alt="" /> : c.name[0]}</i>{c.name}</button>)}
      </div>
      <div className="filters">
        <h1>{crop ? crops.find((c) => c.key === crop)?.name : <>Fresh<span className="wide-only"> from farms</span></>} <small className="num">{shown.length}</small></h1>
        <button type="button" className="chip" aria-pressed={checked} onClick={() => setChecked(!checked)}><ShieldCheck size={15} /> Heap checked</button>
        <label className="sort"><SlidersHorizontal size={15} /><select aria-label="Sort" value={sort} onChange={(e) => setSort(e.target.value)}><option value="best">Best first</option><option value="price">Lowest price</option><option value="new">Newest</option><option value="stock">Most stock</option></select></label>
        <span className={`badge ${badge.live ? 'good' : ''}`} title={badge.detail}>{badge.label}</span>
      </div>
      {shown.some((l) => l.simulated) && <p className="small muted samples">{shown.every((l) => l.simulated) ? 'These are sample lots.' : 'Some of these are sample lots.'} You can try a whole order with them. Nothing is delivered or paid.</p>}
      {!shown.length ? (
        <Empty title={listings.length ? 'Nothing matches your search' : 'No produce is listed right now'}><p>{listings.length ? 'Try another crop or clear the filters.' : 'New lots appear here as soon as farmers list them.'}</p>{listings.length > 0 && <button className="btn line" onClick={() => { setSearch(''); setCrop(''); setChecked(false); }}>Clear filters</button>}</Empty>
      ) : (
        <div className="market">{(all ? shown : shown.slice(0, FIRST)).map((l) => <Lot key={l.id} lot={l} kg={kgOf(l.id)} setKg={setKg} less={lessOf(l)} mandi={rate(l.name)?.gradeA} onOpen={() => setOpenId(l.id)} onReport={() => setPassId(l.heapPass)} />)}</div>
      )}
      {!all && shown.length > FIRST && <button type="button" className="btn line more" onClick={() => setAll(true)}>Show {shown.length - FIRST} more</button>}
      {lines.length > 0 && !open && <button type="button" className="cart-bar" onClick={() => go('cart')}><span className="cart-pics" aria-hidden="true">{lines.slice(0, 3).map((l) => l.listing.image && <img key={l.id} src={l.listing.image} alt="" />)}</span><span><b className="num">{inCart}, {rupees(total)}</b><small>plus delivery</small></span><strong>View cart <ArrowRight size={17} /></strong></button>}
      {open && !passId && <Details lot={open} kg={kgOf(open.id)} setKg={setKg} less={lessOf(open)} mandi={rate(open.name)?.gradeA} onClose={() => setOpenId('')} onReport={() => setPassId(open.heapPass)} />}
      {passId && <HeapReport key={passId} id={passId} onClose={() => setPassId('')} />}
    </>
  );
}
