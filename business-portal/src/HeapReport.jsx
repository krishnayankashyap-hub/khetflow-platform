// The farmer's Heap Pass, as the buyer sees it: the shares, how sure they are, and every photo behind them.
import { useEffect, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { toMs } from '../../shared/api.js';
import { Dialog } from '../../shared/ui/kit.jsx';
import { db } from './firebase/config';

const GRADES = [['B', 'Grade B', '#1f9d63'], ['C', 'Grade C', '#d98a1f'], ['R', 'Reject', '#d0434b']];
const COLOR = Object.fromEntries(GRADES.map(([g, , c]) => [g, c]));
const time = (t) => new Date(toMs(t)).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

export default function HeapReport({ id, onClose }) {
  const [pass, setPass] = useState(null);
  const [photos, setPhotos] = useState([]);
  const [failed, setFailed] = useState(false);
  // The photos of one sack are loaded at a time. The weakest one comes first.
  const [sack, setSack] = useState(null);
  useEffect(() => {
    let on = true;
    (async () => {
      const p = (await getDoc(doc(db, 'heap_passes', id))).data();
      if (!on) return;
      if (!p?.report) { setFailed(true); return; }
      setPass(p);
      setSack(p.report.each ? [...p.report.each].sort((a, b) => a.B - b.B)[0].sack : 0);
    })().catch(() => on && setFailed(true));
    return () => { on = false; };
  }, [id]);
  useEffect(() => {
    if (!pass || sack === null) return undefined;
    let on = true;
    Promise.all(pass.photos.filter((p) => !pass.report.each || p.sack === sack).map(({ n }) => getDoc(doc(db, 'heap_photos', `${id}_${n}`)).then((s) => s.data(), () => null)))
      .then((list) => on && setPhotos(list.filter(Boolean)));
    return () => { on = false; };
  }, [id, pass, sack]);

  const r = pass?.report;
  return (
    <Dialog wide title={pass ? `Heap Pass: ${pass.cropName}` : 'Heap Pass'} onClose={onClose}>
      {failed ? <p>This report could not be opened. Please try again.</p> : !r ? <p className="muted">Loading…</p> : (
        <div className="stack">
          <div><span className="price num" style={{ fontSize: 30 }}>{r.percent.B}% Grade B</span> <span className="muted">give or take {r.margin} points</span></div>
          <div aria-hidden="true" style={{ display: 'flex', gap: 2, height: 12, borderRadius: 6, overflow: 'hidden' }}>{GRADES.map(([g, , c]) => r.percent[g] > 0 && <span key={g} style={{ width: `${r.percent[g]}%`, background: c }} />)}</div>
          <div className="bill num">
            {GRADES.map(([g, label, c]) => <div key={g}><span><span aria-hidden="true" style={{ display: 'inline-block', width: 9, height: 9, borderRadius: 9, background: c, marginRight: 7 }} />{label}</span><span>{r.percent[g]}%, about {r.kg[g].toLocaleString('en-IN')} kg</span></div>)}
            <div className="total"><span>{r.sacks} sacks of {r.kgEach} kg</span><span>{r.kg.total.toLocaleString('en-IN')} kg</span></div>
          </div>
          {r.each?.length > 0 && <div><p className="small strong">Every sack was checked{r.best !== r.weakest && `: the best has ${r.best}% Grade B, the weakest ${r.weakest}%`}</p><div className="sack-row">{r.each.map((s) => <button type="button" key={s.sack} aria-pressed={s.sack === sack} aria-label={`Photos of sack ${s.sack}`} className={`num ${s.B >= 80 ? 'good' : 'mid'}`} onClick={() => setSack(s.sack)}><i>{s.sack}</i>{s.B}%</button>)}</div><p className="small muted" style={{ marginTop: 5 }}>Tap a sack to see its photos.</p></div>}
          {r.worseInside && <div className="note warn">{r.outside ? `The inside of this heap is worse than the outside. The outside showed ${r.outside.B}% Grade B, the sacks ${r.percent.B}%.` : 'In one sack, the filling was worse than what lay on the ground.'}</div>}
          {r.samePlace === false && <div className="note warn">The sack photos were not all taken in one place.</div>}
          {(r.tries > 1 || r.redone > 0) && <div className="note">{r.tries > 1 && `The farmer started this check ${r.tries} times that day. `}{r.redone > 0 && `${r.redone} ${r.redone === 1 ? 'sack was' : 'sacks were'} done again.`}</div>}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(100px, 1fr))', gap: 10 }}>
            {[...photos].sort((a, b) => (a.sack || 0) - (b.sack || 0) || (a.step === b.step ? (a.level || a.side || 0) - (b.level || b.side || 0) : a.step === 'ground' ? -1 : 1)).map((p) => (
              <figure key={`${p.sack || 0}-${p.step || ''}-${p.level || 0}-${p.side || 0}`} style={{ margin: 0 }}>
                <div style={{ position: 'relative', borderRadius: 10, overflow: 'hidden' }}>
                  <img src={p.image} alt={p.sack ? `Sack ${p.sack}` : `Outside, side ${p.side}`} style={{ display: 'block', width: '100%' }} />
                  {p.marks.map((m, i) => <span key={i} title={GRADES.find(([g]) => g === m.g)[1]} style={{ position: 'absolute', left: `${m.x}%`, top: `${m.y}%`, width: 8, height: 8, margin: -4, borderRadius: 8, border: '1px solid #fff', background: COLOR[m.g] }} />)}
                </div>
                <figcaption className="small"><b>{p.step === 'ground' ? 'On the ground' : p.step ? `Filling ${p.level}` : p.sack ? `Sack ${p.sack}` : `Outside ${p.side}`}</b> <span className="muted">{time(p.at)}</span></figcaption>
              </figure>
            ))}
          </div>
          {pass.simulated ? <p className="note"><b>Sample report.</b> KhetFlow&apos;s real grader checked practice photos for it, not these sacks. A real report has the farmer&apos;s own live photos of every sack.</p> : <p className="small muted">{r.each ? 'For every sack the farmer walked around the produce on the ground, then took photos while filling it. The photos are live, not from the gallery.' : 'KhetFlow chose the sacks at random while they were being filled, and the farmer did not know which one was next.'} {r.pieces} pieces were graded in {r.checked} sacks, from {time(r.startedAt)} to {time(r.finishedAt)}. This is an estimate from photos: it cannot see rot hidden inside a piece, and the weight comes from the number of sacks.</p>}
        </div>
      )}
    </Dialog>
  );
}
