// Heap Pass: a walk around the heap, surprise photos while the sacks are filled, and one report for the buyer.
import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, Camera, CheckCircle2, Footprints, Layers, Lock, PackageCheck, Plus, ScanLine, X } from 'lucide-react';
import { doc, getDoc } from 'firebase/firestore';
import { callApi } from '../../../shared/api.js';
import { CROP_DATA } from '../../../shared/cropData.js';
import { checksFor, MAX_SACKS, WALK_SECONDS } from '../../../shared/heapPass.js';
import { captureVisibleFrame } from '../../../shared/imageTools.js';
import { auth, db } from '../firebase/config';
import { GRADE_STYLE } from '../lib/gradeStyle';
import { filmWalk, placeNow } from '../lib/heapWalk';
import { useVoiceScreen } from '../lib/voiceScreen';
import PhotoWithGrades from './PhotoWithGrades';

const PHOTO = { maxSide: 1280, quality: 0.85, maxChars: 2_400_000, square: true };
const GRADES = ['B', 'C', 'R'];
const heap = (action, body = {}) => callApi(auth, 'scan', { action: `heap_${action}`, ...body });
const field = 'ki mt-1 font-semibold min-w-0';
const mainButton = 'kb full';

function ShareBar({ percent }) {
  return (
    <div>
      <div className="flex gap-0.5 h-3 rounded-full overflow-hidden" aria-hidden="true">{GRADES.map((g) => percent[g] > 0 && <span key={g} className={GRADE_STYLE[g].dot} style={{ width: `${percent[g]}%` }} />)}</div>
      <div className="flex gap-3 flex-wrap mt-1.5">{GRADES.map((g) => <span key={g} className="text-xs font-extrabold text-slate-700 flex items-center gap-1.5"><span className={`w-2 h-2 rounded-full ${GRADE_STYLE[g].dot}`} />{GRADE_STYLE[g].label} {percent[g]}%</span>)}</div>
    </div>
  );
}

const shareOf = (c) => { const n = c.B + c.C + c.R; return Math.round((c.B / n) * 100); };

export default function HeapPass({ onBack, onClose, onComplete }) {
  const videoRef = useRef(null);
  const alive = useRef(true);
  const walk = useRef(null);
  const [pass, setPass] = useState(undefined);
  const [form, setForm] = useState({ crop: '', sacks: '', kgEach: '50' });
  const [skipWalk, setSkipWalk] = useState(false);
  const [busy, setBusy] = useState('');
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [error, setError] = useState('');
  const [last, setLast] = useState(null);

  useEffect(() => {
    alive.current = true;
    heap('current').then((r) => alive.current && setPass(r.pass)).catch((err) => { if (alive.current) { setPass(null); setError(err.message); } });
    return () => { alive.current = false; walk.current?.abort(); };
  }, []);

  const step = pass === undefined ? 'loading' : !pass ? 'setup' : pass.status === 'done' ? 'report' : !pass.filled && !pass.outside.length && !skipWalk ? 'walk' : 'sacks';
  const needCamera = step === 'walk' || (step === 'sacks' && pass.photoNow);

  useEffect(() => {
    if (!needCamera) return undefined;
    let stream = null;
    let gone = false;
    const stop = () => stream?.getTracks().forEach((t) => t.stop());
    (navigator.mediaDevices?.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } } }) || Promise.reject(new Error('no-camera')))
      .then((s) => { stream = s; if (gone) stop(); else if (videoRef.current) videoRef.current.srcObject = s; })
      .catch(() => { if (!gone) setError('The camera is not available. Heap Pass needs live photos, so buyers can trust it. Please allow the camera.'); });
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
        if (['gone', 'closed', 'wait', 'count', 'photo'].includes(err.code)) heap('current').then((r) => alive.current && setPass(r.pass)).catch(() => {});
      }
      return false;
    } finally {
      if (alive.current) setBusy('');
    }
  }, []);

  const begin = () => run('Starting…', async () => {
    if (!form.crop) throw new Error('Choose the crop first.');
    const r = await heap('start', { crop: form.crop, sacks: Number(form.sacks), kgEach: Number(form.kgEach) });
    if (alive.current) { setPass(r.pass); setSkipWalk(false); setLast(null); }
  });

  const startWalk = () => run('walk', async () => {
    walk.current = new AbortController();
    const { signal } = walk.current;
    const photos = await filmWalk(videoRef.current, { signal, onTick: setSecondsLeft });
    if (signal.aborted) return;
    setSecondsLeft(0);
    let good = 0;
    let problem = null;
    let after = null;
    for (const [i, image] of photos.entries()) {
      if (!alive.current) return;
      setBusy(`Checking side ${i + 1} of ${photos.length}`);
      try {
        after = (await heap('outside', { id: pass.id, image })).pass;
        good += 1;
      } catch (err) {
        // A side without clear pieces is left out.
        if (!['empty', 'unclear'].includes(err.code)) { problem = err; break; }
        problem = err;
      }
    }
    if (!good) throw problem || new Error('Please try again.');
    if (alive.current) setPass(after);
  });

  const fill = () => run('Saving…', async () => {
    const r = await heap('fill', { id: pass.id, filled: pass.filled + 1 });
    if (alive.current) { setPass(r.pass); setLast(null); }
  });

  const checkSack = () => run('Checking each piece…', async () => {
    const image = captureVisibleFrame(videoRef.current, PHOTO);
    const place = await placeNow();
    const r = await heap('sack', { id: pass.id, image, place });
    if (!alive.current) return;
    setLast({ image, items: r.pieces.map((p) => ({ crop_name: r.pass.cropName, box: p.box.map((v) => v * 1000), grade: p.grade || 'B', checked: Boolean(p.grade), defect_tag: { C: 'damage seen', R: 'rot seen' }[p.grade] || 'no defect seen' })) });
    setPass(r.pass);
  });

  const finish = () => run('Making the report…', async () => {
    const r = await heap('finish', { id: pass.id });
    if (alive.current) { setPass(r.pass); setLast(null); }
  });

  const startOver = () => run('Stopping…', async () => {
    await heap('stop', { id: pass.id });
    if (alive.current) { setPass(null); setLast(null); setSkipWalk(false); }
  });

  // The heap is sold as it is, in whole sacks, with the checked shares shown to every buyer.
  const list = () => run('Preparing…', async () => {
    const { report, photos, id, cropName } = pass;
    if (!(report.kg.B + report.kg.C > 0)) throw new Error('There is no Grade B or Grade C produce in this heap. Rejected produce cannot be sold.');
    const front = photos.find((p) => p.sack) || photos[0];
    const image = (await getDoc(doc(db, 'heap_photos', `${id}_${front.n}`))).data()?.image || '';
    onComplete([{ name: cropName, grade: report.percent.B >= report.percent.C ? 'B' : 'C', sacks: report.sacks, sackKg: report.kgEach, mix: report.percent, heapPass: id, sacksChecked: report.checked, image }]);
  });

  // Voice: the same buttons, by keyword.
  const now = useRef({});
  useEffect(() => { now.current = { pass, error, step }; });
  const said = async (job, words) => { const ok = await job(); await new Promise((r) => { setTimeout(r, 80); }); return ok ? words(now.current.pass) : { key: 'failed', vars: { why: now.current.error } }; };
  const afterSack = (p) => (p.photoNow ? { key: 'sayPhotoNow', vars: { n: p.filled } } : { key: 'saySack', vars: { n: p.filled } });
  const readReport = (p) => (p.report ? { key: 'sayReport', vars: { b: p.report.percent.B, c: p.report.percent.C, r: p.report.percent.R } } : { key: 'sayPhotoNow', vars: { n: p.filled } });
  const canDo = {
    setup: {
      crop: (r) => { const key = Object.keys(CROP_DATA).find((k) => CROP_DATA[k].crop === r.crop); if (key) setForm((f) => ({ ...f, crop: key })); return { key: 'askSacks' }; },
      fill: (r) => { setForm((f) => (r.kg > 0 ? { ...f, kgEach: String(r.kg) } : { ...f, sacks: String(r.price || f.sacks) })); return { key: 'sayStartHeap' }; },
      next: () => said(begin, () => ({ key: 'sayWalk' }))
    },
    walk: { capture: () => said(startWalk, () => ({ key: 'sayFillSacks' })), next: () => said(startWalk, () => ({ key: 'sayFillSacks' })) },
    sacks: pass?.photoNow
      ? { capture: () => said(checkSack, (p) => ({ key: 'saySackDone', vars: { n: p.filled } })) }
      : { next: () => said(fill, afterSack), done: () => said(finish, readReport) },
    report: { next: async () => { await list(); await new Promise((r) => { setTimeout(r, 150); }); return alive.current ? { key: 'failed', vars: { why: now.current.error } } : { key: 'sayPrice' }; } }
  }[step];
  useVoiceScreen({ ...canDo, close: () => { onClose(); return { key: 'stopped' }; } });

  const errorBox = error && (
    <div role="alert" className="bg-rose-50 border border-rose-200 text-rose-700 px-3 py-2 rounded-xl text-xs font-bold flex items-start gap-2 text-left"><AlertCircle className="w-4 h-4 shrink-0" /> <span>{error}</span></div>
  );
  const filming = busy === 'walk';
  const sacksKg = (Number(form.sacks) || 0) * (Number(form.kgEach) || 0);
  const title = { loading: 'Heap Pass', setup: 'Heap Pass', walk: 'Step 1 of 3: walk around', sacks: 'Step 2 of 3: fill the sacks', report: 'Step 3 of 3: the report' }[step];

  return (
    <div className="fixed inset-0 z-[150] bg-slate-950 flex flex-col">
      <div className="px-4 py-3 flex justify-between items-center bg-slate-900 text-white border-b border-white/10 shrink-0">
        <div className="flex items-center gap-2.5">
          <Layers className="w-5 h-5 text-emerald-400" />
          <div>
            <span className="font-extrabold text-sm md:text-base block leading-tight">{title}</span>
            <span className="text-[10px] text-emerald-400 font-bold block">{pass ? `${pass.cropName}, sacks of ${pass.kgEach} kg` : 'Checks the outside and the inside of the heap'}</span>
          </div>
        </div>
        <button type="button" aria-label="Close" onClick={step === 'setup' ? onBack : onClose} className="p-2 bg-white/10 rounded-full"><X className="w-5 h-5" /></button>
      </div>

      <div className={`relative flex-1 min-h-0 overflow-hidden ${step === 'report' || step === 'setup' ? 'hidden' : ''}`} style={{ containerType: 'size' }}>
        {needCamera && <video ref={videoRef} data-heap-camera={step === 'walk' ? 'walk' : `sack-${pass.checks.length + 1}`} autoPlay playsInline muted className="absolute inset-0 m-auto object-cover" style={{ width: 'min(100cqw, 100cqh)', height: 'min(100cqw, 100cqh)' }} />}
        {needCamera && <div aria-hidden="true" className="absolute inset-0 m-auto border-2 border-dashed border-emerald-300 pointer-events-none" style={{ width: 'min(100cqw, 100cqh)', height: 'min(100cqw, 100cqh)' }} />}
        {filming && <div className="absolute inset-0 z-20 grid place-items-center"><div className="w-24 h-24 rounded-full bg-black/60 border-4 border-emerald-400 grid place-items-center text-white"><span className="text-4xl font-black">{secondsLeft || WALK_SECONDS}</span></div></div>}
        {busy && !filming && busy !== 'Saving…' && <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-black/60"><ScanLine className="w-10 h-10 text-emerald-400 mb-2 animate-pulse" /><span className="text-emerald-300 font-black text-sm">{busy}</span></div>}
        {step === 'sacks' && !pass.photoNow && (last
          ? <div className="absolute inset-0 grid place-items-center p-3 overflow-auto"><PhotoWithGrades photo={last} /></div>
          : <div className="absolute inset-0 grid place-items-center text-center text-white"><div><p className="text-7xl font-black leading-none">{pass.filled}</p><p className="text-sm font-bold text-emerald-300 mt-2">{pass.filled === 1 ? 'sack' : 'sacks'} filled, {(pass.filled * pass.kgEach).toLocaleString('en-IN')} kg</p></div></div>)}
        {step === 'sacks' && pass.photoNow && !busy && (
          <button type="button" aria-label="Take photo" onClick={checkSack} className="absolute bottom-6 inset-x-0 mx-auto z-30 w-16 h-16 rounded-full border-4 border-white bg-white/20 flex items-center justify-center"><span className="w-11 h-11 rounded-full bg-white" /></button>
        )}
      </div>

      <div className={`bg-white p-4 md:p-6 shadow-2xl shrink-0 overflow-y-auto ${step === 'report' || step === 'setup' ? 'flex-1' : 'rounded-t-3xl max-h-[54vh]'}`}>
        <div className="max-w-xl mx-auto space-y-3">
          {errorBox}

          {step === 'loading' && <p className="text-sm font-bold text-slate-500 text-center py-4">Loading…</p>}

          {step === 'setup' && (
            <>
              <ol className="space-y-2">
                {[[Footprints, 'Walk around the heap', `${WALK_SECONDS} seconds of filming checks the outside.`], [Camera, 'Fill the sacks as usual', 'At surprise sacks you take one photo. That checks the inside.'], [PackageCheck, 'Get the report', 'Buyers see the share of each grade, with the photos.']].map(([Icon, head, line], i) => (
                  <li key={head} className="flex items-center gap-3 p-3 rounded-2xl border border-slate-200 bg-slate-50"><Icon className="w-5 h-5 text-emerald-600 shrink-0" /><div><p className="font-black text-sm text-slate-900">{i + 1}. {head}</p><p className="text-[11px] font-medium text-slate-600">{line}</p></div></li>
                ))}
              </ol>
              <label className="block text-xs font-bold text-slate-700">Crop
                <select value={form.crop} onChange={(e) => setForm({ ...form, crop: e.target.value })} className={field}><option value="">Choose</option>{Object.entries(CROP_DATA).map(([key, c]) => <option key={key} value={key}>{c.crop}</option>)}</select>
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className="text-xs font-bold text-slate-700">About how many sacks?<input type="number" inputMode="numeric" min="1" max={MAX_SACKS} value={form.sacks} onChange={(e) => setForm({ ...form, sacks: e.target.value })} placeholder="40" className={field} /></label>
                <label className="text-xs font-bold text-slate-700">Kg in one sack<input type="number" inputMode="numeric" min="1" max="100" value={form.kgEach} onChange={(e) => setForm({ ...form, kgEach: e.target.value })} className={field} /></label>
              </div>
              {Number(form.sacks) >= 1 && sacksKg > 0 && <p className="text-xs font-bold text-emerald-700">About {sacksKg.toLocaleString('en-IN')} kg. You will take {checksFor(Number(form.sacks))} sack photos.</p>}
              <button type="button" onClick={begin} disabled={Boolean(busy)} className={mainButton}>{busy || 'Start'}</button>
            </>
          )}

          {step === 'walk' && (
            <>
              <p className="text-sm font-black text-slate-900 text-center">{filming ? 'Keep walking slowly. Keep the heap inside the square.' : 'Stand close to the heap, then walk all the way around it.'}</p>
              <button type="button" onClick={startWalk} disabled={Boolean(busy)} className={mainButton}><Footprints className="w-4 h-4" /> {filming ? `Filming, ${secondsLeft || WALK_SECONDS} seconds` : busy || 'Start walking'}</button>
              {!busy && <button type="button" onClick={() => { setError(''); setSkipWalk(true); }} className="w-full text-slate-500 font-bold text-xs py-1">Skip the walk</button>}
            </>
          )}

          {step === 'sacks' && (
            <>
              <div className="flex justify-between items-center gap-2">
                <p className="text-sm font-black text-slate-900">{pass.photoNow ? `Stop at sack ${pass.filled}. Photo of the open sack` : last ? `Sack ${pass.filled} is checked` : 'Tap once for every full sack'}</p>
                <span className="text-[11px] font-bold text-slate-500 whitespace-nowrap">{pass.checks.length} of {pass.planned} checks</span>
              </div>
              <div className="flex gap-1.5 flex-wrap">
                {pass.outside.length > 0 && <span className="px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 text-[11px] font-bold text-slate-600">Outside checked</span>}
                {pass.checks.map((c) => <span key={c.sack} className="px-2.5 py-1 rounded-lg border border-emerald-200 bg-emerald-50 text-[11px] font-bold text-emerald-800">Sack {c.sack}: {shareOf(c)}% B</span>)}
              </div>
              {pass.photoNow
                ? <p className="text-xs font-medium text-slate-600">Fill the square with the pieces at the top of the sack. Photos from the gallery cannot be used.</p>
                : <button type="button" onClick={fill} disabled={Boolean(busy)} className={`${mainButton} !min-h-[64px] !text-lg`}><Plus className="w-5 h-5" /> Sack {pass.filled + 1} is full</button>}
              <div className="flex gap-2.5">
                <button type="button" onClick={startOver} disabled={Boolean(busy)} className="px-4 py-3 bg-slate-100 text-slate-700 font-black rounded-xl text-sm">Start over</button>
                <button type="button" onClick={finish} disabled={Boolean(busy) || pass.photoNow || !pass.filled} className="flex-1 bg-slate-900 text-white font-black py-3 rounded-xl text-sm disabled:opacity-40">The heap is finished</button>
              </div>
              <p className="text-[11px] font-medium text-slate-500 text-center">You can close this and come back later. Your count is saved.</p>
            </>
          )}

          {step === 'report' && <Report pass={pass} busy={busy} onList={list} onNew={() => { setPass(null); setLast(null); setSkipWalk(false); setForm({ crop: '', sacks: '', kgEach: '50' }); }} />}
        </div>
      </div>
    </div>
  );
}

function Report({ pass, busy, onList, onNew }) {
  const { report: r, cropName } = pass;
  return (
    <>
      <div className="flex justify-between items-center gap-2 pb-2 border-b border-slate-100">
        <h3 className="text-base md:text-lg font-black text-slate-900 flex items-center gap-2"><CheckCircle2 className="w-5 h-5 text-emerald-600" /> Heap Pass</h3>
        <span className="text-[11px] font-bold text-slate-500 flex items-center gap-1"><Lock className="w-3 h-3" /> Report locked</span>
      </div>
      <div className="text-center py-2">
        <p className="text-4xl font-black text-slate-900">{r.percent.B}% <span className="text-emerald-700">Grade B</span></p>
        <p className="text-xs font-bold text-slate-500 mt-1">Give or take {r.margin} points</p>
      </div>
      <ShareBar percent={r.percent} />
      {GRADES.filter((g) => r.kg[g] > 0).map((g) => (
        <div key={g} className="flex justify-between items-center p-3 rounded-2xl border border-slate-200 bg-slate-50">
          <div><span className={`font-black text-sm ${GRADE_STYLE[g].text}`}>{cropName} · {GRADE_STYLE[g].label}</span><p className="text-[11px] text-slate-600 font-medium">{r.percent[g]}% of the heap · {g === 'R' ? 'counted as ₹0 in the price' : GRADE_STYLE[g].use}</p></div>
          <span className="font-black text-slate-900"><small className="text-[9px] font-semibold mr-0.5">est.</small>{r.kg[g].toLocaleString('en-IN')} kg</span>
        </div>
      ))}
      <p className="text-xs font-medium text-slate-600">{r.sacks} sacks of {r.kgEach} kg make {r.kg.total.toLocaleString('en-IN')} kg. {r.pieces} pieces were checked in {r.checked} sacks{r.outside ? `, and the outside showed ${r.outside.B}% Grade B` : ''}.</p>
      {r.worseInside && <div className="bg-amber-50 border border-amber-200 text-amber-800 px-3 py-2 rounded-xl text-xs font-bold flex items-start gap-2"><AlertCircle className="w-4 h-4 shrink-0" /> The inside is worse than the outside. Buyers will see this too.</div>}
      <button type="button" onClick={onList} disabled={Boolean(busy)} className={mainButton}><PackageCheck className="w-5 h-5" /> {busy || `Sell ${r.sacks} sacks of ${r.kgEach} kg`}</button>
      <p className="text-slate-600 text-center">No sorting needed. Buyers see these shares and buy whole sacks.</p>
      <button type="button" onClick={onNew} disabled={Boolean(busy)} className="w-full text-slate-500 font-bold text-xs py-1">Check another heap</button>
    </>
  );
}
