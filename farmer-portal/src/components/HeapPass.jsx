// Heap Pass, sack by sack: the produce lies on the ground and the farmer walks around it, then it goes into the sack
// with a photo at every level. After the last sack there is one report for the buyer.
import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, Camera, CheckCircle2, ChevronRight, Footprints, Layers, Lock, PackageCheck, Plus, RotateCcw, ScanLine, X } from 'lucide-react';
import { doc, getDoc } from 'firebase/firestore';
import { callApi } from '../../../shared/api.js';
import { CROP_DATA } from '../../../shared/cropData.js';
import { WALK_SECONDS } from '../../../shared/heapPass.js';
import { captureVisibleFrame } from '../../../shared/imageTools.js';
import { auth, db } from '../firebase/config';
import { GRADE_STYLE } from '../lib/gradeStyle';
import { filmWalk, placeNow } from '../lib/heapWalk';
import { cropIn, tx } from '../lib/text';
import { useVoiceScreen } from '../lib/voiceScreen';
import { ShareBar } from './Home';
import PhotoWithGrades from './PhotoWithGrades';
import SackInput from './SackInput';

const PHOTO = { maxSide: 1280, quality: 0.85, maxChars: 2_400_000, square: true };
const GRADES = ['B', 'C', 'R'];
const heap = (action, body = {}) => callApi(auth, 'scan', { action: `heap_${action}`, ...body });

// A sack that is filled up to the next line.
function SackPicture({ level, of }) {
  const top = 92 - (level / of) * 66;
  return (
    <svg viewBox="0 0 80 100" className="w-[74px] h-[92px] shrink-0" aria-hidden="true">
      <defs><clipPath id="sack"><path d="M18 14c6 4 38 4 44 0 3 10 12 26 12 48 0 22-8 32-34 32S6 84 6 62c0-22 9-38 12-48Z" /></clipPath></defs>
      <path d="M18 14c6 4 38 4 44 0 3 10 12 26 12 48 0 22-8 32-34 32S6 84 6 62c0-22 9-38 12-48Z" fill="#fdf6e7" stroke="#b98a45" strokeWidth="2.5" />
      <g clipPath="url(#sack)"><rect x="0" y={top} width="80" height="100" fill="#10b981" className="transition-all duration-500" />{Array.from({ length: of - 1 }, (_, i) => <path key={i} d={`M0 ${92 - ((i + 1) / of) * 66}h80`} stroke="#b98a45" strokeWidth="1" strokeDasharray="3 3" />)}</g>
      <path d="M16 12c8 5 40 5 48 0" fill="none" stroke="#b98a45" strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
}

export default function HeapPass({ lang, onClose, onComplete, onFew }) {
  const videoRef = useRef(null);
  const alive = useRef(true);
  const film = useRef(null);
  const [pass, setPass] = useState(undefined);
  const [form, setForm] = useState({ crop: '', sackKg: 50 });
  const [busy, setBusy] = useState('');
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [error, setError] = useState('');
  const [last, setLast] = useState(null);

  useEffect(() => {
    alive.current = true;
    heap('current').then((r) => alive.current && setPass(r.pass)).catch((err) => { if (alive.current) { setPass(null); setError(err.message); } });
    return () => { alive.current = false; film.current?.abort(); };
  }, []);

  // between: a sack was just finished, and the farmer chooses to go on or to end the heap.
  const step = pass === undefined ? 'loading' : !pass ? 'setup' : pass.status === 'done' ? 'report' : last?.finished ? 'between' : pass.walked ? 'fill' : 'ground';
  const needCamera = step === 'ground' || step === 'fill';

  useEffect(() => {
    if (!needCamera) return undefined;
    let stream = null;
    let gone = false;
    const stop = () => stream?.getTracks().forEach((t) => t.stop());
    (navigator.mediaDevices?.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } } }) || Promise.reject(new Error('no-camera')))
      .then((s) => { stream = s; if (gone) stop(); else if (videoRef.current) videoRef.current.srcObject = s; })
      .catch(() => { if (!gone) setError('The camera is not available. Every sack needs live photos, so buyers can trust it. Please allow the camera.'); });
    return () => { gone = true; stop(); };
  }, [needCamera]);

  // Runs one job at a time. Gives back true when it worked.
  const run = useCallback(async (label, job) => {
    setBusy(label);
    setError('');
    try {
      await job();
      return true;
    } catch (err) {
      if (alive.current) {
        setError(err.message);
        // Another phone or tab may have moved on, so the true state is read again.
        if (['gone', 'closed', 'step', 'busy'].includes(err.code)) heap('current').then((r) => alive.current && setPass(r.pass)).catch(() => {});
      }
      return false;
    } finally {
      if (alive.current) setBusy('');
    }
  }, []);

  const begin = () => run('Starting…', async () => {
    if (!form.crop) throw new Error('Choose the crop first.');
    const r = await heap('start', { crop: form.crop, kgEach: Number(form.sackKg) });
    if (alive.current) { setPass(r.pass); setLast(null); }
  });

  const walk = () => run('walk', async () => {
    film.current = new AbortController();
    const { signal } = film.current;
    const photos = await filmWalk(videoRef.current, { signal, onTick: setSecondsLeft });
    if (signal.aborted) return;
    setSecondsLeft(0);
    const place = await placeNow();
    let after = null;
    let problem = null;
    for (const [i, image] of photos.entries()) {
      if (!alive.current) return;
      setBusy(`Checking picture ${i + 1} of ${photos.length}`);
      try { after = (await heap('walk', { id: pass.id, image, place })).pass; } catch (err) {
        problem = err;
        // A picture without clear pieces, or one that looks like the last, is left out.
        if (!['empty', 'unclear', 'same', 'sack'].includes(err.code)) break;
      }
    }
    if (!after) throw problem || new Error('Please try again.');
    if (alive.current) { setPass(after); setLast(null); }
  });

  const shoot = () => run('Checking each piece…', async () => {
    const image = captureVisibleFrame(videoRef.current, PHOTO);
    const place = await placeNow();
    const r = await heap('fill', { id: pass.id, image, place });
    if (!alive.current) return;
    const items = r.pieces.filter((p) => p.grade).map((p) => ({ crop_name: r.pass.cropName, box: p.box.map((v) => v * 1000), grade: p.grade || 'B', checked: Boolean(p.grade), defect_tag: { C: 'damage seen', R: 'rot seen' }[p.grade] || 'no defect seen' }));
    const finished = r.pass.done.length > pass.done.length;
    setLast({ image, items, finished, moreAsked: !pass.planned && r.pass.plan === 5 && !finished });
    setPass(r.pass);
  });

  const redo = () => run('One moment…', async () => { const r = await heap('redo', { id: pass.id }); if (alive.current) { setPass(r.pass); setLast(null); } });
  const finish = () => run('Making the report…', async () => { const r = await heap('finish', { id: pass.id }); if (alive.current) { setPass(r.pass); setLast(null); } });
  const startOver = () => { if (window.confirm('Stop this heap check? The sacks that are checked are lost.')) run('Stopping…', async () => { await heap('stop', { id: pass.id }); if (alive.current) { setPass(null); setLast(null); } }); };

  // The heap is sold as it is, in whole sacks, with the checked shares shown to every buyer.
  const list = () => run('Preparing…', async () => {
    const { report, photos, id, cropName } = pass;
    if (!(report.kg.B + report.kg.C > 0)) throw new Error('There is no Grade B or Grade C produce in this heap. Rejected produce cannot be sold.');
    const front = [...photos].reverse().find((p) => p.step === 'sack') || photos[0];
    const image = (await getDoc(doc(db, 'heap_photos', `${id}_${front.n}`))).data()?.image || '';
    onComplete([{ name: cropName, grade: report.percent.B >= report.percent.C ? 'B' : 'C', sacks: report.sacks, sackKg: report.kgEach, mix: report.percent, heapPass: id, sacksChecked: report.checked, image }]);
  });

  // Voice: the same buttons, by keyword.
  const now = useRef({});
  useEffect(() => { now.current = { pass, error, step }; });
  const said = async (job, words) => { const ok = await job(); await new Promise((r) => { setTimeout(r, 80); }); return ok ? words(now.current.pass) : { key: 'failed', vars: { why: now.current.error } }; };
  const afterPhoto = (p) => (now.current.step === 'between' ? { key: 'saySackDone', vars: { n: p.done.length } } : { key: 'sayFillSacks' });
  const canDo = {
    setup: {
      crop: (r) => { const key = Object.keys(CROP_DATA).find((k) => CROP_DATA[k].crop === r.crop); if (key) setForm((f) => ({ ...f, crop: key })); return key ? { key: 'sayKg', vars: { crop: r.crop, kg: form.sackKg } } : { key: 'whyCrop' }; },
      fill: (r) => { const kg = r.sackKg || r.kg || r.price; if (kg > 0) setForm((f) => ({ ...f, sackKg: Math.min(100, Math.round(kg)) })); return form.crop ? { key: 'sayKg', vars: { crop: CROP_DATA[form.crop].crop, kg: kg > 0 ? Math.min(100, Math.round(kg)) : form.sackKg } } : { key: 'whyCrop' }; },
      next: () => said(begin, () => ({ key: 'sayWalk' }))
    },
    ground: { capture: () => said(walk, () => ({ key: 'sayFillSacks' })), next: () => said(walk, () => ({ key: 'sayFillSacks' })) },
    fill: { capture: () => said(shoot, afterPhoto), next: () => said(shoot, afterPhoto), again: () => said(redo, () => ({ key: 'sayWalk' })) },
    between: { next: () => { setLast(null); return { key: 'sayWalk' }; }, done: () => said(finish, (p) => ({ key: 'sayReport', vars: { b: p.report.percent.B, c: p.report.percent.C, r: p.report.percent.R } })) },
    report: { next: async () => { await list(); await new Promise((r) => { setTimeout(r, 150); }); return alive.current ? { key: 'failed', vars: { why: now.current.error } } : { key: 'sayPrice' }; } }
  }[step];
  // What the farmer has to do now. It is said when this screen opens, on "help", and when nothing is heard for a while.
  const guide = () => ({
    loading: null, setup: form.crop ? { key: 'sayKg', vars: { crop: CROP_DATA[form.crop].crop, kg: form.sackKg } } : { key: 'sayHeap' }, ground: { key: 'sayWalk' }, fill: { key: 'sayFillSacks' },
    between: { key: 'saySackDone', vars: { n: pass?.done.length } }, report: { key: 'sayReport', vars: { b: pass?.report?.percent.B, c: pass?.report?.percent.C, r: pass?.report?.percent.R } }
  })[step];
  const before = { ground: 'sayWalkNow' }[step];
  useVoiceScreen({ ...canDo, guide, before, busy: step === 'loading' || Boolean(busy), close: () => { onClose(); return { key: 'stopped' }; } });

  const errorBox = error && <div role="alert" className="bg-rose-50 border border-rose-200 text-rose-700 px-3 py-2 rounded-xl text-xs font-bold flex items-start gap-2 text-left"><AlertCircle className="w-4 h-4 shrink-0" /> <span>{error}</span></div>;
  const filming = busy === 'walk';
  const checked = pass?.done || [];
  const full = step === 'setup' || step === 'report' || step === 'between' || step === 'loading';
  const size = { width: 'min(100cqw, 100cqh)', height: 'min(100cqw, 100cqh)' };

  return (
    <div className="fixed inset-0 z-[150] bg-slate-950 flex flex-col">
      <div className="px-4 py-2.5 flex justify-between items-center bg-slate-900 text-white border-b border-white/10 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0"><Layers className="w-5 h-5 text-emerald-400 shrink-0" /><div className="min-w-0"><span className="font-extrabold text-sm md:text-base block leading-tight truncate">{needCamera ? tx(lang, 'sackNo', { n: pass.sack }) : 'Heap Pass'}</span><span className="text-[11px] text-emerald-400 font-bold block truncate">{pass ? `${cropIn(lang, pass.cropName)}, ${pass.kgEach} kg${checked.length ? `, ${tx(lang, 'sacksChecked', { n: checked.length })}` : ''}` : tx(lang, 'heapHow')}</span></div></div>
        <button type="button" aria-label="Close" onClick={onClose} className="w-10 h-10 shrink-0 grid place-items-center bg-white/10 rounded-full"><X className="w-5 h-5" /></button>
      </div>

      {needCamera && (
        <div className="relative flex-1 min-h-0 overflow-hidden" style={{ containerType: 'size' }}>
          <video ref={videoRef} data-heap-camera={step === 'ground' ? `ground-${pass.sack}` : `sack-${pass.sack}-${pass.filled + 1}`} autoPlay playsInline muted className="absolute inset-0 m-auto object-cover" style={size} />
          <div aria-hidden="true" className="absolute inset-0 m-auto border-2 border-dashed border-emerald-300 pointer-events-none" style={size} />
          {filming && <div className="absolute inset-0 z-20 grid place-items-center"><div className="w-24 h-24 rounded-full bg-black/60 border-4 border-emerald-400 grid place-items-center text-white"><span className="text-4xl font-black">{secondsLeft || WALK_SECONDS}</span></div></div>}
          {busy && !filming && <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-black/60"><ScanLine className="w-10 h-10 text-emerald-400 mb-2 animate-pulse" /><span className="text-emerald-300 font-black text-sm">{busy}</span></div>}
        </div>
      )}

      <div className={`bg-white p-4 md:p-6 shrink-0 overflow-y-auto ${full ? 'flex-1' : 'rounded-t-3xl shadow-2xl'}`}>
        <div className="max-w-xl mx-auto space-y-3">
          {errorBox}
          {step === 'loading' && <p className="text-sm font-bold text-slate-500 text-center py-4">Loading…</p>}

          {step === 'setup' && <>
            <ol className="grid grid-cols-3 gap-2">{[[Footprints, 'howGround'], [Camera, 'howFill'], [PackageCheck, 'howReport']].map(([Icon, key], i) => <li key={key} className="p-2.5 rounded-2xl border border-slate-200 bg-slate-50 text-center"><Icon className="w-6 h-6 text-emerald-600 mx-auto" /><p className="text-xs font-bold text-slate-700 mt-1.5 leading-snug">{i + 1}. {tx(lang, key)}</p></li>)}</ol>
            <label className="block"><span className="kl">{tx(lang, 'crop')}</span><select value={form.crop} onChange={(e) => setForm({ ...form, crop: e.target.value })} className="ki"><option value="">{tx(lang, 'choose')}</option>{Object.entries(CROP_DATA).map(([key, c]) => <option key={key} value={key}>{cropIn(lang, c.crop)}</option>)}</select></label>
            <SackInput lang={lang} sackKg={form.sackKg} onChange={(v) => setForm({ ...form, sackKg: v.sackKg })}><span /></SackInput>
            <button type="button" onClick={begin} disabled={Boolean(busy) || !(form.sackKg > 0)} className="kb full">{busy || <>{tx(lang, 'startSack')} <ChevronRight className="w-4 h-4" /></>}</button>
            {onFew && <button type="button" onClick={onFew} className="w-full min-h-[40px] text-slate-500 font-bold text-xs">{tx(lang, 'demoOnly')}: {tx(lang, 'few')}</button>}
          </>}

          {step === 'ground' && <>
            <div className="flex items-center gap-3"><span className="w-12 h-12 shrink-0 rounded-2xl bg-emerald-50 text-emerald-600 grid place-items-center"><Footprints className="w-6 h-6" /></span><div><h3 className="font-black text-slate-900">{tx(lang, filming ? 'keepWalking' : 'putDown')}</h3><p className="text-xs font-medium text-slate-600">{tx(lang, 'putDownHelp', { n: WALK_SECONDS })}</p></div></div>
            <button type="button" onClick={walk} disabled={Boolean(busy)} className="kb full"><Footprints className="w-4 h-4" /> {filming ? `${secondsLeft || WALK_SECONDS}` : busy || tx(lang, 'walkBtn')}</button>
            {!busy && checked.length > 0 && <button type="button" onClick={finish} className="w-full min-h-[40px] text-emerald-700 font-bold text-sm">{tx(lang, 'finishHeap', { n: checked.length })}</button>}
          </>}

          {step === 'fill' && <>
            <div className="flex items-center gap-3.5"><SackPicture level={pass.filled + 1} of={pass.plan} /><div className="min-w-0"><h3 className="font-black text-slate-900">{tx(lang, pass.filled + 1 === pass.plan ? 'fillFull' : 'fillLine')}</h3><p className="text-xs font-bold text-emerald-700 mt-0.5">{tx(lang, 'photoOf', { k: pass.filled + 1, n: pass.plan })}</p>{last?.moreAsked && <p className="text-xs font-medium text-amber-800 mt-1">{tx(lang, 'fivePhotos')}</p>}</div></div>
            <div className="flex gap-2.5"><button type="button" onClick={redo} disabled={Boolean(busy)} className="kb soft" aria-label={tx(lang, 'redoSack')} title={tx(lang, 'redoSack')}><RotateCcw className="w-4 h-4" /></button><button type="button" onClick={shoot} disabled={Boolean(busy)} className="kb flex-1"><Camera className="w-4 h-4" /> {tx(lang, 'takePhoto')}</button></div>
          </>}

          {step === 'between' && <>
            <div className="text-center"><CheckCircle2 className="w-9 h-9 text-emerald-600 mx-auto" /><h3 className="text-xl font-black text-slate-900 mt-1">{tx(lang, 'sackOk', { n: checked.length })}</h3><p className="text-sm font-bold text-slate-600 num">{checked.at(-1).percent.B}% Grade B, {checked.at(-1).percent.C}% Grade C, {checked.at(-1).percent.R}% reject</p></div>
            <div className="grid place-items-center"><PhotoWithGrades photo={last} /></div>
            <SackRow done={checked} />
            <button type="button" onClick={() => setLast(null)} disabled={Boolean(busy)} className="kb full"><Plus className="w-4 h-4" /> {tx(lang, 'nextSack', { n: checked.length + 1 })}</button>
            <button type="button" onClick={finish} disabled={Boolean(busy)} className="kb full !bg-slate-900 hover:!bg-black">{busy || tx(lang, 'finishHeap', { n: checked.length })}</button>
          </>}

          {(needCamera || step === 'between') && !busy && <p className="text-[11px] font-medium text-slate-500 text-center">{tx(lang, 'canClose')} <button type="button" onClick={startOver} className="underline">{tx(lang, 'stopHeap')}</button></p>}
          {step === 'report' && <Report lang={lang} pass={pass} busy={busy} onList={list} onNew={() => { setPass(null); setLast(null); }} />}
        </div>
      </div>
    </div>
  );
}

const SackRow = ({ done }) => <div className="flex gap-1.5 flex-wrap justify-center">{done.map((d) => <span key={d.sack} className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold num ${d.percent.B >= 80 ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-amber-200 bg-amber-50 text-amber-800'}`}>{d.sack}: {d.percent.B}% B</span>)}</div>;

function Report({ lang, pass, busy, onList, onNew }) {
  const { report: r, cropName, done } = pass;
  return (
    <>
      <div className="flex justify-between items-center gap-2 pb-2 border-b border-slate-100"><h3 className="text-base md:text-lg font-black text-slate-900 flex items-center gap-2"><CheckCircle2 className="w-5 h-5 text-emerald-600" /> Heap Pass</h3><span className="text-[11px] font-bold text-slate-500 flex items-center gap-1"><Lock className="w-3 h-3" /> Report locked</span></div>
      <div className="text-center"><p className="text-4xl font-black text-slate-900">{r.percent.B}% <span className="text-emerald-700">Grade B</span></p><p className="text-xs font-bold text-slate-500 mt-1">Give or take {r.margin} points</p></div>
      <ShareBar mix={r.percent} />
      {GRADES.filter((g) => r.kg[g] > 0).map((g) => (
        <div key={g} className="flex justify-between items-center px-3 py-2 rounded-2xl border border-slate-200 bg-slate-50"><div><span className={`font-black text-sm ${GRADE_STYLE[g].text}`}>{cropIn(lang, cropName)}, {GRADE_STYLE[g].label}</span><p className="text-[11px] text-slate-600 font-medium">{r.percent[g]}% of the heap, {g === 'R' ? 'counted as ₹0 in the price' : GRADE_STYLE[g].use}</p></div><span className="font-black text-slate-900 num"><small className="text-[10px] font-semibold mr-0.5">est.</small>{r.kg[g].toLocaleString('en-IN')} kg</span></div>
      ))}
      <SackRow done={done} />
      <p className="text-xs font-medium text-slate-600 text-center">All {r.sacks} {r.sacks === 1 ? 'sack' : 'sacks'} checked: {r.pieces} pieces in {r.photos} photos, {r.kg.total.toLocaleString('en-IN')} kg.</p>
      {r.worseInside && <div className="bg-amber-50 border border-amber-200 text-amber-800 px-3 py-2 rounded-xl text-xs font-bold flex items-start gap-2"><AlertCircle className="w-4 h-4 shrink-0" /> In one sack the inside is worse than what lay on the ground. Buyers will see this too.</div>}
      <button type="button" onClick={onList} disabled={Boolean(busy)} className="kb full"><PackageCheck className="w-5 h-5" /> {busy || tx(lang, 'sellSacks', { n: r.sacks, kg: r.kgEach })}</button>
      <button type="button" onClick={onNew} disabled={Boolean(busy)} className="w-full min-h-[40px] text-slate-500 font-bold text-xs">{tx(lang, 'otherHeap')}</button>
    </>
  );
}
