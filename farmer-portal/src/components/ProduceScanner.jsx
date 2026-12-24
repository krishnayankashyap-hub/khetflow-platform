// Photo of a few pieces: the grade comes from the photo, the number of sacks from the farmer. A whole heap goes to Heap Pass.
import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, Aperture, Apple, CheckCircle2, Info, Layers, Lock, ScanLine, UploadCloud, X } from 'lucide-react';
import { GRADE_STYLE } from '../lib/gradeStyle';
import { scanPhoto } from '../lib/scanApi';
import { tx } from '../lib/text';
import { useVoiceScreen, voiceScreen } from '../lib/voiceScreen';
import { captureVisibleFrame, compressImageFile, shrinkDataUrl } from '../../../shared/imageTools.js';
import { CROP_DATA } from '../../../shared/cropData.js';
import { splitSacks, USUAL_SACK_KG } from '../../../shared/orderRules.js';
import HeapPass from './HeapPass';
import PhotoWithGrades from './PhotoWithGrades';
import SackInput, { Count } from './SackInput';

const SCAN_PHOTO = { maxSide: 1280, quality: 0.85, maxChars: 2_400_000 };
const LISTING_PHOTO = { maxSide: 800, quality: 0.75, maxChars: 130_000 };

// demo: the photo of single pieces only shows how the grading works. Real selling always goes through the Heap Pass.
export default function ProduceScanner({ lang, demo = false, onClose, onComplete }) {
  const videoRef = useRef(null);
  const fileRef = useRef(null);
  const closedRef = useRef(false);
  const [few, setFew] = useState(false);
  const wholeHeap = !(demo && few);
  const [photo, setPhoto] = useState(null);
  const [cropChoice, setCropChoice] = useState('');
  const [sackKg, setSackKg] = useState(USUAL_SACK_KG);
  const [sacks, setSacks] = useState({ B: '1', C: '1' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => { closedRef.current = false; return () => { closedRef.current = true; }; }, []);
  useEffect(() => {
    if (photo || wholeHeap) return undefined;
    let stream = null;
    let gone = false;
    const stop = () => stream?.getTracks().forEach((t) => t.stop());
    (navigator.mediaDevices?.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } } }) || Promise.reject(new Error('no-camera')))
      .then((s) => { stream = s; if (gone) stop(); else if (videoRef.current) videoRef.current.srcObject = s; })
      .catch(() => { if (!gone) setError('The camera is not available. You can choose a photo instead.'); });
    return () => { gone = true; stop(); };
  }, [photo, wholeHeap]);

  const graded = photo?.items.filter((it) => it.checked) || [];
  // In a big photo only the clearest pieces are graded, and the rest follow the same share.
  const count = (g) => { const n = graded.filter((it) => it.grade === g).length; return photo && graded.length ? Math.round((n / graded.length) * photo.items.length) : 0; };
  const counts = { B: count('B'), C: count('C'), R: count('R') };
  const crop = cropChoice ? CROP_DATA[cropChoice].crop : '';
  const checked = graded.length > 0;
  const sellable = ['B', 'C'].filter((g) => counts[g] > 0);

  const scan = useCallback(async (image, chosen = '') => {
    setBusy(true);
    setError('');
    try {
      const found = await scanPhoto(image, chosen);
      if (closedRef.current) return;
      setPhoto({ image, items: found.items });
      setCropChoice(chosen || found.crop);
      const bad = found.items.filter((it) => it.checked);
      // One sack for every grade that was found. The farmer changes the number if there are more.
      const one = (g) => (bad.some((it) => it.grade === g) ? '1' : '0');
      setSacks({ B: one('B'), C: one('C') });
    } catch (err) {
      if (!closedRef.current) setError(err.message);
    } finally {
      if (!closedRef.current) setBusy(false);
    }
  }, []);
  const takePhoto = async () => {
    if (busy || !videoRef.current) return;
    try { await scan(captureVisibleFrame(videoRef.current, SCAN_PHOTO)); } catch (err) { setError(err.message); }
  };
  const upload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || busy) return;
    try { await scan(await compressImageFile(file, SCAN_PHOTO)); } catch (err) { setError(err.message); }
  };
  const restart = () => { setPhoto(null); setCropChoice(''); setError(''); };

  const confirm = async () => {
    if (!cropChoice) return setError('Choose the crop first.');
    if (!(sackKg > 0)) return setError('Say how many kg are in one sack.');
    const lots = sellable.filter((g) => Number(sacks[g]) > 0).map((grade) => ({ name: crop, grade, sacks: Number(sacks[grade]), sackKg, demo: true }));
    if (!lots.length) return setError(sellable.length ? 'Say how many sacks you have.' : 'Rejected produce cannot be sold.');
    setError('');
    try {
      const image = await shrinkDataUrl(photo.image, LISTING_PHOTO);
      return onComplete(lots.map((l) => ({ ...l, image })));
    } catch (err) { return setError(err.message); }
  };

  // What the farmer can say here. After a photo, the grades are read out.
  const now = useRef({});
  useEffect(() => { now.current = { error, checked, crop, n: photo?.items.length || 0, b: counts.B, c: counts.C, r: counts.R }; });
  const settle = () => new Promise((done) => { setTimeout(done, 150); });
  const problem = () => (now.current.error ? { key: 'failed', vars: { why: now.current.error } } : null);
  useVoiceScreen(wholeHeap ? null : photo ? {
    again: () => { restart(); return { key: 'sayScan' }; },
    close: () => { onClose(); return { key: 'stopped' }; },
    next: async () => { await confirm(); await settle(); return closedRef.current ? (voiceScreen() ? { key: 'sayPrice' } : null) : problem(); },
    fill: (r) => {
      const got = r.sacks > 0 ? { sacks: Math.round(r.sacks), sackKg: r.sackKg || sackKg } : r.kg > 0 ? splitSacks(r.kg, sackKg) : r.price > 0 ? { sacks: Math.round(r.price), sackKg } : null;
      if (!got) return null;
      setSackKg(got.sackKg);
      setSacks((s) => ({ ...s, [sellable[0] || 'B']: String(got.sacks) }));
      return { key: 'sayWeight', vars: { sacks: got.sacks, size: got.sackKg } };
    }
  } : {
    capture: async () => { await takePhoto(); await settle(); const s = now.current; return problem() || (s.checked && s.crop ? { key: 'sayGrades', vars: s } : { key: 'sayCannot' }); },
    heap: () => { setFew(false); return { key: 'askCrop' }; },
    close: () => { onClose(); return { key: 'stopped' }; }
  });

  if (wholeHeap) return <HeapPass lang={lang} onClose={onClose} onComplete={onComplete} onFew={demo ? () => setFew(true) : null} />;

  const problemBox = error && <div role="alert" className="bg-rose-50 border border-rose-200 text-rose-700 px-3 py-2 rounded-xl text-xs font-bold flex items-start gap-2 text-left"><AlertCircle className="w-4 h-4 shrink-0" /> <span>{error}</span></div>;

  if (!photo) return (
    <div className="fixed inset-0 z-[150] flex flex-col bg-black">
      <div className="relative flex-1 min-h-0 overflow-hidden">
        <video ref={videoRef} autoPlay playsInline muted className="absolute inset-0 w-full h-full object-cover" />
        <input ref={fileRef} type="file" accept="image/*" onChange={upload} className="hidden" />
        <div className="absolute top-0 inset-x-0 z-30 p-4 flex justify-between items-center gap-2 bg-gradient-to-b from-black/80 to-transparent">
          <div className="flex bg-black/60 rounded-full p-1 border border-white/20" role="group" aria-label="What are you scanning?">
            <button type="button" aria-pressed="true" className="min-h-[36px] px-3.5 rounded-full text-xs font-bold flex items-center gap-1.5 bg-emerald-600 text-white"><Apple className="w-3.5 h-3.5" /> {tx(lang, 'few')} ({tx(lang, 'demoOnly')})</button>
            <button type="button" aria-pressed="false" onClick={() => setFew(false)} className="min-h-[36px] px-3.5 rounded-full text-xs font-bold flex items-center gap-1.5 text-white/85"><Layers className="w-3.5 h-3.5" /> {tx(lang, 'heap')}</button>
          </div>
          <button type="button" aria-label="Close scanner" onClick={onClose} className="w-11 h-11 grid place-items-center bg-black/60 rounded-full text-white border border-white/20"><X className="w-5 h-5" /></button>
        </div>
        {busy && <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-black/60"><ScanLine className="w-10 h-10 text-emerald-400 mb-2 animate-pulse" /><span className="text-emerald-300 font-black text-sm">Checking each piece…</span></div>}
        <div className="absolute bottom-6 inset-x-0 z-30 grid grid-cols-3 items-center justify-items-center">
          <button type="button" onClick={() => fileRef.current?.click()} disabled={busy} className="bg-black/60 text-white border border-white/30 min-h-[44px] px-4 rounded-xl font-bold text-xs flex items-center gap-1.5"><UploadCloud className="w-4 h-4 text-emerald-300" /> {tx(lang, 'photo')}</button>
          <button type="button" aria-label="Take photo" onClick={takePhoto} disabled={busy} className="w-[68px] h-[68px] rounded-full border-4 border-white bg-white/20 grid place-items-center disabled:opacity-50 active:scale-95 transition-transform"><span className="w-12 h-12 rounded-full bg-white" /></button>
        </div>
      </div>
      <div className="bg-white p-4 text-center space-y-2 shrink-0">
        {problemBox}
        <h3 className="text-slate-900 font-black text-base">Scan your produce</h3>
        <p className="text-slate-500 font-medium text-xs max-w-sm mx-auto">Spread a few pieces apart, in good light. For a pile, choose Whole heap.</p>
      </div>
    </div>
  );

  const sure = graded.filter((it) => !it.look).length;
  return (
    <div className="fixed inset-0 z-[150] bg-slate-950 flex flex-col">
      <div className="px-4 py-2.5 flex justify-between items-center bg-slate-900 text-white border-b border-white/10 shrink-0">
        <div className="flex items-center gap-2.5"><Aperture className="w-5 h-5 text-emerald-400" /><div><span className="font-extrabold text-sm md:text-base block leading-tight">Photo check</span><span className="text-[11px] text-emerald-400 font-bold block">{busy ? 'Checking each piece…' : `About ${photo.items.length} pieces`}</span></div></div>
        <button type="button" aria-label="Close scanner" onClick={onClose} className="w-10 h-10 grid place-items-center bg-white/10 rounded-full"><X className="w-5 h-5" /></button>
      </div>
      {/* The photo takes exactly the room above the panel, so the panel never covers it. */}
      <div className="flex-1 min-h-[26dvh] m-3" style={{ containerType: 'size' }}><div className="w-full h-full grid place-items-center"><PhotoWithGrades photo={photo} fit /></div></div>
      <div className="bg-white rounded-t-3xl p-4 md:p-6 shadow-2xl min-h-0 overflow-y-auto"><div className="max-w-xl mx-auto">
        <div className="flex justify-between items-center gap-2 mb-3 pb-2 border-b border-slate-100"><h3 className="text-base md:text-lg font-black text-slate-900">{tx(lang, 'quality')}</h3><span className="text-[11px] font-bold text-slate-500 flex items-center gap-1"><Lock className="w-3 h-3" /> Grades locked</span></div>
        <div className="space-y-3 mb-4">
          {problemBox}
          <label className={`flex items-center justify-between gap-3 px-3 py-1.5 rounded-xl border text-xs font-bold ${cropChoice ? 'bg-slate-50 border-slate-200 text-slate-700' : 'bg-amber-50 border-amber-200 text-amber-800'}`}>{tx(lang, cropChoice ? 'crop' : 'askCrop')}<select value={cropChoice} disabled={busy} onChange={(e) => scan(photo.image, e.target.value)} className="rounded-lg px-2 min-h-[40px] text-sm font-black text-slate-900">{!cropChoice && <option value="">{tx(lang, 'choose')}</option>}{Object.entries(CROP_DATA).map(([key, c]) => <option key={key} value={key}>{c.crop}</option>)}</select></label>
          {!cropChoice ? <p className="text-xs font-medium text-slate-600">Choose the crop, and the quality check starts.</p> : busy ? <p className="text-xs font-bold text-emerald-700">Checking each piece…</p> : !checked ? <div className="bg-amber-50 border border-amber-200 text-amber-800 px-3 py-2 rounded-xl text-xs font-bold flex items-start gap-2"><Info className="w-4 h-4 shrink-0" /><span>We could not grade this photo. Take a closer one in good light.</span></div> : <>
            <p className="text-xs font-bold text-emerald-700 flex items-center gap-1.5"><CheckCircle2 className="w-4 h-4 shrink-0" /> {graded.length} {graded.length === 1 ? 'piece' : 'pieces'} checked, sure about {sure}</p>
            <SackInput lang={lang} sackKg={sackKg} onChange={(v) => setSackKg(v.sackKg)}>
              <div className="space-y-2">
                <span className="kl">{tx(lang, 'howMany')}</span>
                {sellable.map((g) => <div key={g} className={`flex items-center justify-between gap-3 px-3 py-2 rounded-2xl border ${g === 'B' ? 'bg-emerald-50/50 border-emerald-300' : 'bg-amber-50/50 border-amber-300'}`}><div><p className={`font-black text-sm ${GRADE_STYLE[g].text}`}>{GRADE_STYLE[g].label}</p><p className="text-[11px] font-medium text-slate-600">est. {counts[g]} {counts[g] === 1 ? 'piece' : 'pieces'}, {GRADE_STYLE[g].use}</p></div><Count label={`${GRADE_STYLE[g].label}, ${tx(lang, 'howMany')}`} value={sacks[g]} onChange={(v) => setSacks({ ...sacks, [g]: v })} /></div>)}
                {counts.R > 0 && <p className="bg-rose-50 border border-rose-200 text-rose-800 px-3 py-2 rounded-xl text-xs font-bold">{counts.R} {counts.R === 1 ? 'piece looks' : 'pieces look'} rotten. Please take out what is rotten. It cannot be sold.</p>}
              </div>
            </SackInput>
          </>}
        </div>
        <div className="flex gap-2.5"><button type="button" onClick={restart} className="kb soft">Retake</button><button type="button" onClick={confirm} disabled={busy || !checked || !cropChoice} className="kb flex-1"><CheckCircle2 className="w-4 h-4" /> {tx(lang, 'setPrice')}</button></div>
      </div></div>
    </div>
  );
}
