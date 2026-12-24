import { useCallback, useEffect, useRef, useState } from 'react';
import { collection, getCountFromServer, limit, onSnapshot, query, where } from 'firebase/firestore';
import { GraduationCap, ImagePlus, Trash2 } from 'lucide-react';
import { callApi } from '../../shared/api.js';
import { CROP_DATA, cropInfo } from '../../shared/cropData.js';
import { compressImageFile, cutPieces } from '../../shared/imageTools.js';
import { Empty, Field, Loading, toast, useAction } from '../../shared/ui/kit.jsx';
import { auth, db } from './firebase/config';

// Crops that come with the app, with the result of the exam in docs/GRADING.md.
const BUILT_IN = { onion: 0.99, tomato: 0.99, lime: 0.99, banana: 0.99, potato: 0.95, apple: 0.94 };
const NEEDED = 25;
const BEST = 60;
const ask = (action, data) => callApi(auth, 'inspect', { action, ...data });
const pct = (n) => `${Math.round(n * 100)}%`;
const nameOf = (key) => cropInfo(key).crop || key;

// One photo with many pieces: choose good or bad, then tap each piece.
function Marker({ photo, onSave, onSkip, busy }) {
  const [label, setLabel] = useState('good');
  const [size, setSize] = useState(24);
  const [marks, setMarks] = useState([]);
  const add = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    if (marks.length < 48) setMarks([...marks, { x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100, size, label }]);
  };
  const box = (m) => { const h = (m.size * photo.width) / photo.height; return [m.x - m.size / 2, m.y - h / 2, m.x + m.size / 2, m.y + h / 2].map((v) => v * 10); };
  return (
    <div className="stack">
      <div className="row wrap">
        <div className="chips" role="group" aria-label="Mark as">{[['good', 'Good pieces'], ['bad', 'Bad pieces']].map(([id, text]) => <button key={id} type="button" className={`chip mark-${id}`} aria-pressed={label === id} onClick={() => setLabel(id)}>{text}</button>)}</div>
        <label className="row small grow" style={{ minWidth: 200 }}>Box size<input type="range" className="grow" min={6} max={90} value={size} onChange={(e) => setSize(Number(e.target.value))} /></label>
      </div>
      <p className="small muted">Tap the middle of each {label} piece. The box should just fit around it. Tap a box to remove it.</p>
      <div className="marker">
        <img src={photo.image} alt="Produce to mark" onClick={add} draggable={false} />
        {marks.map((m, i) => <button key={i} type="button" className={`mark ${m.label}`} aria-label={`${m.label} piece, remove`} style={{ left: `${m.x}%`, top: `${m.y}%`, width: `${m.size}%` }} onClick={() => setMarks(marks.filter((_, j) => j !== i))} />)}
      </div>
      <div className="row wrap"><button type="button" className="btn" disabled={busy || !marks.length} onClick={() => onSave(marks.map((m) => ({ label: m.label, box: box(m) })))}>{busy ? 'Saving...' : `Save ${marks.length} piece${marks.length === 1 ? '' : 's'}`}</button><button type="button" className="btn line" disabled={busy} onClick={onSkip}>Skip photo</button></div>
    </div>
  );
}

export default function Grader() {
  const [crop, setCrop] = useState('brinjal');
  const [taught, setTaught] = useState(null);
  const [lessons, setLessons] = useState([]);
  const [counts, setCounts] = useState({ good: 0, bad: 0 });
  const [queue, setQueue] = useState([]);
  const [busy, run] = useAction();
  const file = useRef(null);
  const [state, setState] = useState(null);

  useEffect(() => { ask('selftest').then((r) => setState(r.working ? 'on' : 'off')).catch(() => setState('off')); }, []);
  useEffect(() => onSnapshot(collection(db, 'grader'), (s) => setTaught(Object.fromEntries(s.docs.map((d) => [d.id, d.data()]))), (err) => { console.error(err); setTaught({}); }), []);
  useEffect(() => onSnapshot(query(collection(db, 'grader_lessons'), where('crop', '==', crop), limit(60)), (s) => setLessons(s.docs.map((d) => ({ id: d.id, ...d.data() }))), (err) => console.error(err)), [crop]);
  const recount = useCallback(async () => {
    const [good, bad] = await Promise.all(['good', 'bad'].map((l) => getCountFromServer(query(collection(db, 'grader_lessons'), where('crop', '==', crop), where('label', '==', l)))));
    return { good: good.data().count, bad: bad.data().count };
  }, [crop]);
  useEffect(() => { let on = true; recount().then((c) => on && setCounts(c)).catch((err) => console.error(err)); return () => { on = false; }; }, [recount, lessons.length]);

  if (!taught) return <Loading />;
  const pick = async (e) => {
    const files = [...e.target.files].slice(0, 30);
    e.target.value = '';
    const next = [];
    for (const f of files) {
      try {
        const image = await compressImageFile(f, { maxSide: 1800, quality: 0.88 });
        const size = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok({ width: i.naturalWidth, height: i.naturalHeight }); i.onerror = no; i.src = image; });
        next.push({ id: crypto.randomUUID(), image, ...size });
      } catch { toast(`${f.name} could not be opened.`, 'bad'); }
    }
    setQueue((q) => [...q, ...next]);
  };
  const save = (marks) => run(async () => {
    const images = await cutPieces(queue[0].image, marks.map((m) => m.box), 224, 1);
    for (const label of ['good', 'bad']) {
      const mine = images.filter((_, i) => marks[i].label === label);
      for (let i = 0; i < mine.length; i += 12) await ask('add_lessons', { crop, label, images: mine.slice(i, i + 12) });
    }
    setQueue((q) => q.slice(1));
    setCounts(await recount());
  }, `Saved ${marks.length} piece${marks.length === 1 ? '' : 's'}.`);
  const teach = () => run(async () => {
    const { live, result } = await ask('teach', { crop });
    toast(live ? `Passed. The grader now checks ${nameOf(crop)}, and is ${pct(result.sure)} right when sure.` : `Not good enough yet: ${pct(result.sure)} right when sure. Add more different pieces.`, live ? 'ok' : 'bad');
  });
  const ready = counts.good >= NEEDED && counts.bad >= NEEDED;
  const now = taught[crop];
  const all = [...new Set([...Object.keys(BUILT_IN), ...Object.keys(taught)])];

  return (
    <>
      <div className="page-head"><div><h1>Teach the grader</h1><p>KhetFlow&apos;s own grader checks the pieces in every farmer photo. It only judges crops that it has learned.</p></div>{state && <span className={`badge ${state === 'on' ? 'good' : 'bad'}`}>{state === 'on' ? 'Grader is working' : 'Grader is not working'}</span>}</div>
      <section className="card table-wrap"><table><thead><tr><th>Crop</th><th>State</th><th className="r">Right when sure</th><th className="r">Pieces learned</th></tr></thead><tbody>
        {all.map((key) => { const t = taught[key]; const own = t?.live; return <tr key={key} className="click" onClick={() => setCrop(CROP_DATA[key] ? key : crop)}><td className="strong">{nameOf(key).replace(/^./, (c) => c.toUpperCase())}</td><td>{own ? <span className="badge good">Taught by you, live</span> : BUILT_IN[key] ? <span className="badge good">Built in, live</span> : <span className="badge warn">Needs more photos</span>}</td><td className="r num">{t && (own || !BUILT_IN[key]) ? pct(t.result.sure) : pct(BUILT_IN[key])}</td><td className="r num">{t && (own || !BUILT_IN[key]) ? `${t.result.good} good, ${t.result.bad} bad` : 'Open photo sets'}</td></tr>; })}
      </tbody></table></section>
      <section className="card pad stack">
        <div className="row between wrap"><div><h2>Teach a crop</h2><p className="muted">It needs {NEEDED} good and {NEEDED} bad pieces. {BEST} of each is better.</p></div>
          <Field label="Crop"><select value={crop} disabled={busy || queue.length > 0} onChange={(e) => setCrop(e.target.value)}>{Object.entries(CROP_DATA).map(([key, c]) => <option key={key} value={key}>{c.crop}</option>)}</select></Field></div>
        <ul className="plain small"><li>Photograph good and bad pieces in the <b>same place and light</b>. If not, it learns the table and not the crop.</li><li>Use many <b>different</b> pieces. Ten photos of one onion count as one onion.</li><li>Good means sound and firm. Bad means sprouted, cut, bruised, rotten or mouldy.</li></ul>
        <div className="row wrap">{['good', 'bad'].map((l) => <div key={l} className="grow" style={{ minWidth: 160 }}><div className="row between small"><b>{l === 'good' ? 'Good' : 'Bad'} pieces</b><span className="num">{counts[l]} of {BEST}</span></div><div className="meter"><i className={l} style={{ width: `${Math.min(100, (counts[l] / BEST) * 100)}%` }} /></div></div>)}</div>
        <input ref={file} type="file" accept="image/*" multiple hidden onChange={pick} />
        {queue.length ? <Marker key={queue[0].id} photo={queue[0]} busy={busy} onSave={save} onSkip={() => setQueue(queue.slice(1))} /> : <div className="row wrap"><button type="button" className="btn line" onClick={() => file.current.click()}><ImagePlus size={17} />Add photos of {nameOf(crop)}</button><button type="button" className="btn" disabled={busy || !ready} onClick={teach}><GraduationCap size={17} />{busy ? 'Working...' : 'Teach and test it'}</button>{!ready && <span className="small muted">Add {Math.max(0, NEEDED - counts.good)} more good and {Math.max(0, NEEDED - counts.bad)} more bad pieces first.</span>}</div>}
        {now && !queue.length && <div className={`note ${now.live ? '' : 'warn'}`}>{now.live ? <><b>{nameOf(crop)} is live.</b> In a test on pieces it had not seen, it was sure about {pct(now.result.sureShare)} of them, and right on {pct(now.result.sure)} of those. On other farms it can be lower, so keep adding pieces from new places.</> : <><b>{nameOf(crop)} is not live yet.</b> It was right on {pct(now.result.sure)} when sure, from {now.result.different} different pieces. It needs 90%. Add more different pieces and teach again.</>}</div>}
      </section>
      <section className="card pad stack"><h2>{nameOf(crop)} pieces you added</h2>
        {lessons.length ? <div className="lessons">{lessons.map((l) => <figure key={l.id}><img src={l.image} alt={`${l.label} ${nameOf(crop)}`} loading="lazy" /><figcaption><span className={`badge ${l.label === 'good' ? 'good' : 'bad'}`}>{l.label === 'good' ? 'Good' : 'Bad'}</span><button type="button" aria-label="Remove this piece" disabled={busy} onClick={() => run(() => ask('delete_lesson', { id: l.id }), 'Removed.')}><Trash2 size={15} /></button></figcaption></figure>)}</div> : <Empty title="No pieces yet"><p>Add photos to begin.</p></Empty>}
      </section>
    </>
  );
}
