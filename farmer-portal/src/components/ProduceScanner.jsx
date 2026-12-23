import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, Aperture, Camera, Check, CheckCircle2, Eye, Info, Layers, Plus, Ruler, ScanLine, UploadCloud, X } from 'lucide-react';
import { cropInfo } from '../../../shared/cropData.js';
import { gradeOnePiece, gradePhoto, knownCrops, PIECE_BOX } from '../lib/gradeApi';
import { captureVisibleFrame, compressImageFile, shrinkDataUrl } from '../../../shared/imageTools.js';
import { countGrades, splitHeap } from '../../../shared/heapMath.js';
import { nextSample, ZONE_PLAN, ZONES } from '../../../shared/heapScan.js';
import HeapMeasure from './HeapMeasure.jsx';

const MAX_HEAP_PHOTOS = ZONE_PLAN.length;
const SCAN_PHOTO = { maxSide: 1600, quality: 0.86, maxChars: 2_800_000 };
const LISTING_PHOTO = { maxSide: 800, quality: 0.75, maxChars: 130_000 };

const GRADE_STYLE = {
  B: { dot: 'bg-emerald-500', box: 'border-emerald-400', text: 'text-emerald-700', label: 'Grade B', use: 'chopping' },
  C: { dot: 'bg-amber-500', box: 'border-amber-400', text: 'text-amber-700', label: 'Grade C', use: 'puree / gravy' },
  R: { dot: 'bg-rose-600', box: 'border-rose-500', text: 'text-rose-700', label: 'Reject', use: 'do not sell' },
  X: { dot: 'bg-slate-500', box: 'border-slate-300 border-dashed opacity-60', text: 'text-slate-600', label: 'Removed', use: '' }
};
const SCAN_MODES = [
  { value: 'items', label: 'Few items', icon: Camera },
  { value: 'heap', label: 'Big heap', icon: Layers }
];
const cropLabel = (key) => cropInfo(key).crop.replace(/^./, (c) => c.toUpperCase());
// X marks a box the farmer removed because it is not a piece of produce.
const NEXT_GRADE = { B: 'C', C: 'R', R: 'X', X: 'B' };

const ZONE_TIPS = {
  top: 'Go close to the top of the heap. Fill the whole square with about 20 pieces, no ground showing.',
  side: 'Go close to a side you have not photographed yet, near the bottom.',
  inside: 'Dig a hole or turn the heap, then photograph the pieces from inside. Hidden rot is usually here.'
};

function PhotoWithGrades({ photo, onToggle }) {
  return (
    <div className="relative inline-block rounded-2xl overflow-hidden border border-white/15 shrink-0">
      <img src={photo.image} alt="Scanned produce" className="block max-h-[38vh] max-w-[calc(100vw-2rem)] w-auto h-auto" />
      {photo.items.map((item, idx) => {
        const [x1, y1, x2, y2] = item.box;
        const style = GRADE_STYLE[item.grade];
        return (
          <button
            key={idx}
            type="button"
            onClick={() => onToggle(idx)}
            title={`${item.crop_name}, ${style.label}: ${item.defect_tag || 'no defect seen'}`}
            aria-label={`${item.crop_name}, ${style.label}. ${item.trust === 'look' ? 'Please look closely. ' : ''}Tap to change grade.`}
            className={`absolute border-2 rounded-lg flex items-center justify-center ${style.box} ${item.trust === 'look' ? 'ring-4 ring-sky-400' : ''}`}
            style={{ left: `${x1 / 10}%`, top: `${y1 / 10}%`, width: `${(x2 - x1) / 10}%`, height: `${(y2 - y1) / 10}%`, zIndex: 100 - Math.round(((x2 - x1) * (y2 - y1)) / 10000) }}
          >
            <span className={`w-5 h-5 rounded-full border-2 border-white text-[9px] font-black text-white flex items-center justify-center shadow-lg ${style.dot}`}>{item.grade}</span>
            {item.trust === 'look' && <span className="absolute -top-2 -right-2 w-5 h-5 rounded-full bg-sky-600 text-white flex items-center justify-center shadow"><Eye className="w-3 h-3" /></span>}
          </button>
        );
      })}
    </div>
  );
}

function CountStepper({ grade, value, onChange }) {
  const style = GRADE_STYLE[grade];
  return (
    <div className={`flex items-center gap-1.5 bg-white px-2 py-1 rounded-xl border ${style.box}`}>
      <button type="button" aria-label={`Fewer ${style.label}`} onClick={() => onChange(-1)} className="w-7 h-7 rounded bg-slate-100 text-slate-700 font-black text-sm">-</button>
      <span className={`text-sm font-black min-w-[16px] text-center ${style.text}`}>{value}</span>
      <button type="button" aria-label={`More ${style.label}`} onClick={() => onChange(1)} className="w-7 h-7 rounded bg-slate-100 text-slate-700 font-black text-sm">+</button>
      <span className={`text-[10px] font-extrabold ${style.text}`}>{grade === 'R' ? 'Reject' : `Gr ${grade}`}</span>
    </div>
  );
}

export default function ProduceScanner({ onClose, onComplete, onManual, getUnitWeightKg }) {
  const videoRef = useRef(null);
  const fileInputRef = useRef(null);
  const streamRef = useRef(null);
  const closedRef = useRef(false);
  const [mode, setMode] = useState('items');
  const [photos, setPhotos] = useState([]);
  const [reviewing, setReviewing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [failedPhoto, setFailedPhoto] = useState(null);
  const [countEdits, setCountEdits] = useState({});
  const [skippedCrops, setSkippedCrops] = useState({});
  const [heapKg, setHeapKg] = useState('');
  const [learned, setLearned] = useState([]);
  // Set when the farmer checks single pieces with only the KhetFlow grader.
  const [soloCrop, setSoloCrop] = useState('');
  const [measured, setMeasured] = useState(null);
  const [measuring, setMeasuring] = useState(false);

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  }, []);

  useEffect(() => {
    closedRef.current = false;
    knownCrops().then((list) => { if (!closedRef.current) setLearned(list); });
    return () => { closedRef.current = true; };
  }, []);

  useEffect(() => {
    if (reviewing) return undefined;
    let cancelled = false;
    navigator.mediaDevices?.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } } })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) videoRef.current.srcObject = stream;
      })
      .catch(() => {
        if (!cancelled) setError('Camera is not available. You can upload a photo instead.');
      });
    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [reviewing, stopCamera]);

  const kept = photos.map((p) => ({ zone: p.zone, items: p.items.filter((it) => it.grade !== 'X') }));
  const allItems = kept.flatMap((p) => p.items.map((it) => ({ ...it, zone: p.zone })));
  const counted = countGrades(allItems);
  const crops = Object.keys(counted);
  const countOf = (crop, grade) => Math.max(0, counted[crop][grade] + (countEdits[crop]?.[grade] || 0));

  const mainCrop = crops.reduce((best, crop) => {
    const total = (c) => counted[c].B + counted[c].C + counted[c].R;
    return !best || total(crop) > total(best) ? crop : best;
  }, '');
  // Without a scale, the lower measured weight is listed, so the farmer never sells more than there is.
  const totalHeapKg = Number(heapKg) > 0 ? Number(heapKg) : measured?.low || 0;
  const sample = nextSample(kept);
  const zone = ZONE_PLAN[photos.length] && photos.length < 3 ? ZONE_PLAN[photos.length] : sample.zone;
  const heapRows = mode === 'heap' ? splitHeap(allItems, totalHeapKg) : [];

  const square = mode === 'heap' || Boolean(soloCrop);
  const part = soloCrop ? (PIECE_BOX[2] - PIECE_BOX[0]) / 1000 : 1;
  const guide = `calc(min(100cqw, 100cqh) * ${part})`;
  const toLook = allItems.filter((it) => it.trust === 'look').length;
  const agreed = allItems.filter((it) => it.trust === 'double').length;

  const scan = async (image) => {
    setBusy(true);
    setError('');
    setFailedPhoto(null);
    try {
      if (soloCrop) {
        const piece = await gradeOnePiece(image, cropLabel(soloCrop));
        if (closedRef.current) return;
        setPhotos((prev) => [...prev, { image, items: [piece] }]);
        setReviewing(true);
        return;
      }
      const { items, cutOff } = await gradePhoto(image, mode);
      if (closedRef.current) return;
      if (items.length === 0) {
        setError('No fruit or vegetable found. Move closer, use good light and try again.');
        return;
      }
      setPhotos((prev) => (mode === 'heap' ? [...prev, { image, items, zone }] : [{ image, items, cutOff }]));
      setCountEdits({});
      setSkippedCrops({});
      setReviewing(true);
    } catch (err) {
      if (closedRef.current) return;
      setError(err.message);
      setFailedPhoto(image);
    } finally {
      if (!closedRef.current) setBusy(false);
    }
  };

  const takePhoto = () => {
    if (busy || !videoRef.current) return;
    try {
      scan(captureVisibleFrame(videoRef.current, { ...SCAN_PHOTO, square }));
    } catch (err) {
      setError(err.message);
    }
  };

  const uploadPhoto = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || busy) return;
    try {
      await scan(await compressImageFile(file, { ...SCAN_PHOTO, square }));
    } catch (err) {
      setError(err.message);
    }
  };

  const changeMode = (next) => {
    if (busy || (next === mode && !soloCrop)) return;
    setMode(next);
    setSoloCrop('');
    setPhotos([]);
    setError('');
    setFailedPhoto(null);
  };

  const restart = () => {
    setPhotos([]);
    setMeasured(null);
    setCountEdits({});
    setSkippedCrops({});
    setError('');
    setReviewing(false);
  };

  const toggleGrade = (photoIdx, itemIdx) => {
    setPhotos((prev) => prev.map((p, i) => (i !== photoIdx ? p : {
      ...p,
      items: p.items.map((it, j) => (j !== itemIdx ? it : { ...it, grade: NEXT_GRADE[it.grade], defect_tag: 'Set by farmer', trust: 'farmer' }))
    })));
  };

  const editCount = (crop, grade, delta) => {
    if (countOf(crop, grade) + delta < 0) return;
    setCountEdits((prev) => ({ ...prev, [crop]: { ...prev[crop], [grade]: (prev[crop]?.[grade] || 0) + delta } }));
  };

  const confirm = async () => {
    setError('');
    let lots;
    if (mode === 'heap') {
      if (!(totalHeapKg > 0)) {
        setError('Enter the total weight of the heap, or measure it with 2 photos, to continue.');
        return;
      }
      lots = heapRows
        .filter((row) => row.grade !== 'R' && !skippedCrops[row.crop] && row.kg > 0)
        .map((row) => ({ name: row.crop, grade: row.grade, count: row.count, weight: row.kg, sampled: true }));
    } else {
      lots = crops.filter((crop) => !skippedCrops[crop]).flatMap((crop) => ['B', 'C'].map((grade) => ({
        name: crop,
        grade,
        count: countOf(crop, grade),
        weight: Number((countOf(crop, grade) * getUnitWeightKg(crop)).toFixed(2))
      }))).filter((lot) => lot.count > 0);
    }
    if (lots.length === 0) {
      setError('There is no Grade B or Grade C produce to list. Rejected produce cannot be sold.');
      return;
    }
    try {
      const image = await shrinkDataUrl(photos[0].image, LISTING_PHOTO);
      onComplete(lots.map((lot) => ({ ...lot, image })));
    } catch (err) {
      setError(err.message);
    }
  };

  const errorBox = error && (
    <div role="alert" className="bg-rose-50 border border-rose-200 text-rose-700 px-3 py-2 rounded-xl text-xs font-bold flex items-start gap-2 text-left">
      <AlertCircle className="w-4 h-4 shrink-0" /> <span>{error}</span>
    </div>
  );

  if (measuring) {
    return <HeapMeasure cropName={mainCrop} onClose={() => setMeasuring(false)} onDone={(weight) => { setMeasured(weight); setMeasuring(false); setError(''); }} />;
  }

  if (reviewing) {
    const rejected = allItems.filter((it) => it.grade === 'R').length;
    const morePhotos = soloCrop ? photos.length < 30 : mode === 'heap' && photos.length < MAX_HEAP_PHOTOS;
    return (
      <div className="fixed inset-0 z-[150] bg-slate-950 flex flex-col">
        <div className="px-4 py-3 flex justify-between items-center bg-slate-900 text-white border-b border-white/10 shrink-0">
          <div className="flex items-center gap-2.5">
            <Aperture className="w-5 h-5 text-emerald-400" />
            <div>
              <span className="font-extrabold text-sm md:text-base block leading-tight">{mode === 'heap' ? 'Heap Sample' : 'AI Batch Audit'}</span>
              <span className="text-[10px] text-emerald-400 font-bold block">{allItems.length} piece(s) graded in {photos.length} photo(s)</span>
            </div>
          </div>
          <button type="button" aria-label="Close scanner" onClick={onClose} className="p-2 bg-white/10 rounded-full"><X className="w-5 h-5" /></button>
        </div>

        <div className="flex-1 min-h-0 overflow-auto flex items-center gap-3 p-3">
          <div className="flex gap-3 m-auto">
            {photos.map((photo, idx) => <PhotoWithGrades key={idx} photo={photo} onToggle={(itemIdx) => toggleGrade(idx, itemIdx)} />)}
          </div>
        </div>

        <div className="bg-white rounded-t-3xl p-4 md:p-6 shadow-2xl shrink-0 max-h-[54vh] overflow-y-auto">
          <div className="flex justify-between items-center gap-2 mb-3 pb-2 border-b border-slate-100">
            <h3 className="text-base md:text-lg font-black text-slate-900">Check the grades</h3>
            <span className="text-[11px] font-bold text-slate-500 text-right">Tap a box: B → C → Reject → X (remove)</span>
          </div>

          <div className="space-y-2.5 mb-4">
            {errorBox}
            {rejected > 0 && (
              <div className="bg-rose-50 border border-rose-200 text-rose-800 px-3 py-2 rounded-xl text-xs font-bold flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" /> {rejected} piece(s) look rotten or unsafe. Remove them. They will not be listed.
              </div>
            )}

            {toLook > 0 && (
              <div className="bg-sky-50 border border-sky-200 text-sky-900 px-3 py-2 rounded-xl text-xs font-bold flex items-start gap-2">
                <Eye className="w-4 h-4 shrink-0" /> <span>Look closely at {toLook} piece(s) with a blue ring. {soloCrop ? 'The grader is not sure.' : 'The two checks did not agree, so the lower grade is used.'} Tap to set the right grade.</span>
              </div>
            )}
            {soloCrop && allItems.some((it) => it.grade === 'C') && (
              <div className="bg-amber-50 border border-amber-200 text-amber-800 px-3 py-2 rounded-xl text-xs font-bold flex items-start gap-2">
                <Info className="w-4 h-4 shrink-0" /> Damaged pieces are marked C. If a piece is rotten, mouldy or leaking, tap it to set Reject.
              </div>
            )}
            {agreed > 0 && (
              <p className="text-xs font-bold text-emerald-700 flex items-center gap-1.5"><CheckCircle2 className="w-4 h-4 shrink-0" /> {agreed} of {allItems.length} pieces: both checks agree</p>
            )}

            {photos[0]?.cutOff && (
              <div className="bg-amber-50 border border-amber-200 text-amber-800 px-3 py-2 rounded-xl text-xs font-bold flex items-start gap-2">
                <Info className="w-4 h-4 shrink-0" /> Too many pieces for one photo, so some are not counted. Use Big heap, or scan fewer at a time.
              </div>
            )}

            {mode === 'heap' && (
              <>
                <div className={`border px-3 py-2 rounded-xl text-xs font-bold flex items-start gap-2 ${sample.enough ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-amber-50 border-amber-200 text-amber-800'}`}>
                  {sample.enough ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <Info className="w-4 h-4 shrink-0" />}
                  <span>{sample.enough ? 'Enough photos for a fair result.' : photos.length < MAX_HEAP_PHOTOS ? `One more photo makes this fairer. ${ZONES[zone].label}: ${ZONE_TIPS[zone]}` : 'This heap is very mixed. Sort it before selling if you can.'}</span>
                </div>
                <label className="block text-xs font-bold text-slate-700">
                  Total weight of the heap (kg)
                  <input type="number" inputMode="decimal" min="0" value={heapKg} onChange={(e) => setHeapKg(e.target.value)} placeholder="Best: use a weighing scale" className="mt-1 w-full border border-slate-300 rounded-xl px-3 py-2 text-base font-black text-slate-900" />
                </label>
                {!(Number(heapKg) > 0) && (
                  <button type="button" onClick={() => setMeasuring(true)} className="w-full flex items-center gap-3 p-3 rounded-2xl border border-emerald-300 bg-emerald-50 text-left">
                    <Ruler className="w-6 h-6 text-emerald-700 shrink-0" />
                    <span>
                      <span className="block text-sm font-black text-slate-900">{measured ? `Measured: about ${measured.kg.toLocaleString('en-IN')} kg` : 'No scale? Measure the heap with 2 photos'}</span>
                      <span className="block text-xs font-medium text-slate-600">{measured ? `Likely ${measured.low.toLocaleString('en-IN')} to ${measured.high.toLocaleString('en-IN')} kg. Listing ${measured.low.toLocaleString('en-IN')} kg to be safe. Weigh before delivery.` : 'You need a stick of known length.'}</span>
                    </span>
                  </button>
                )}
                {heapRows.map((row) => (
                  <div key={`${row.crop}-${row.grade}`} className="flex justify-between items-center p-3 rounded-2xl border border-slate-200 bg-slate-50">
                    <div>
                      <span className={`font-black text-sm ${GRADE_STYLE[row.grade].text}`}>{row.crop} · {GRADE_STYLE[row.grade].label}</span>
                      <p className="text-[11px] text-slate-600 font-medium">{row.percent}% of the heap (likely {row.low}–{row.high}%) · {GRADE_STYLE[row.grade].use}</p>
                    </div>
                    <span className="font-black text-slate-900">{totalHeapKg > 0 ? `${row.kg} kg` : '—'}</span>
                  </div>
                ))}
              </>
            )}

            {mode === 'items' && crops.map((crop) => {
              const selected = !skippedCrops[crop];
              const kg = ((countOf(crop, 'B') + countOf(crop, 'C')) * getUnitWeightKg(crop)).toFixed(2);
              return (
                <div key={crop} className={`flex flex-col sm:flex-row sm:justify-between sm:items-center gap-2.5 p-3 rounded-2xl border ${selected ? 'bg-emerald-50/50 border-emerald-300' : 'bg-slate-50 border-slate-200 opacity-60'}`}>
                  <button type="button" aria-pressed={selected} onClick={() => setSkippedCrops({ ...skippedCrops, [crop]: selected })} className="flex items-center gap-3 text-left">
                    <span className={`w-5 h-5 rounded flex items-center justify-center border shrink-0 ${selected ? 'bg-emerald-600 border-emerald-600 text-white' : 'bg-white border-slate-300'}`}>
                      {selected && <Check className="w-3.5 h-3.5" />}
                    </span>
                    <span>
                      <span className="font-black text-slate-900 text-sm md:text-base">{crop}</span>
                      <span className="ml-2 text-xs font-bold text-slate-500">(~{kg} kg est.)</span>
                    </span>
                  </button>
                  <div className="flex items-center gap-2 flex-wrap">
                    {['B', 'C', 'R'].map((grade) => <CountStepper key={grade} grade={grade} value={countOf(crop, grade)} onChange={(delta) => editCount(crop, grade, delta)} />)}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex gap-2.5">
            <button type="button" onClick={restart} className="px-4 py-3 bg-slate-100 text-slate-700 font-black rounded-xl text-sm">Retake</button>
            {morePhotos && (
              <button type="button" onClick={() => { setError(''); setReviewing(false); }} className="px-4 py-3 bg-slate-900 text-white font-black rounded-xl text-sm flex items-center gap-1.5"><Plus className="w-4 h-4" /> Photo</button>
            )}
            <button type="button" onClick={confirm} className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white font-black py-3 rounded-xl flex items-center justify-center gap-2 text-sm">
              <CheckCircle2 className="w-4 h-4" /> List B &amp; C
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[150] flex flex-col bg-black">
      <div className="relative flex-1 min-h-0 overflow-hidden" style={{ containerType: 'size' }}>
        <video ref={videoRef} autoPlay playsInline muted className="absolute inset-0 w-full h-full object-cover" />
        <input ref={fileInputRef} type="file" accept="image/*" onChange={uploadPhoto} className="hidden" />
        {square && (
          <div aria-hidden="true" className="absolute inset-0 m-auto border-2 border-dashed border-emerald-300 pointer-events-none shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]" style={{ width: guide, height: guide }} />
        )}

        <div className="absolute top-0 inset-x-0 z-30 p-4 flex justify-between items-center gap-2 bg-gradient-to-b from-black/80 to-transparent">
          <div className="flex bg-black/60 rounded-full p-1 border border-white/20" role="group" aria-label="What are you scanning?">
            {SCAN_MODES.map((option) => (
              <button key={option.value} type="button" aria-pressed={mode === option.value} onClick={() => changeMode(option.value)} className={`px-3 py-1.5 rounded-full text-xs font-bold flex items-center gap-1.5 ${mode === option.value ? 'bg-emerald-600 text-white' : 'text-white/80'}`}>
                <option.icon className="w-3.5 h-3.5" /> {option.label}
              </button>
            ))}
          </div>
          <button type="button" aria-label="Close scanner" onClick={photos.length ? () => setReviewing(true) : onClose} className="bg-black/60 p-2 rounded-full text-white border border-white/20"><X className="w-5 h-5" /></button>
        </div>

        {busy && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-black/60">
            <ScanLine className="w-10 h-10 text-emerald-400 mb-2 animate-pulse" />
            <span className="text-emerald-300 font-black text-sm">Checking each piece...</span>
          </div>
        )}

        <div className="absolute bottom-6 inset-x-0 flex items-center justify-center gap-5 z-30">
          <button type="button" onClick={() => fileInputRef.current?.click()} disabled={busy} className="bg-black/60 text-white border border-white/30 px-4 py-2.5 rounded-xl font-bold text-xs flex items-center gap-1.5">
            <UploadCloud className="w-4 h-4 text-emerald-300" /> Upload Photo
          </button>
          <button type="button" aria-label="Take photo" onClick={takePhoto} disabled={busy} className="w-16 h-16 rounded-full border-4 border-white bg-white/20 flex items-center justify-center disabled:opacity-50">
            <span className="w-11 h-11 rounded-full bg-white" />
          </button>
        </div>
      </div>

      <div className="bg-white p-4 text-center space-y-2 shrink-0">
        {errorBox}
        {error && (
          <div className="flex justify-center flex-wrap gap-2">
            {!soloCrop && mode === 'items' && learned.length > 0 && <button type="button" onClick={() => { setSoloCrop(learned[0]); setError(''); setFailedPhoto(null); setPhotos([]); }} className="px-4 py-2 rounded-xl bg-sky-700 text-white text-xs font-black">Use KhetFlow grader</button>}
            {failedPhoto && <button type="button" disabled={busy} onClick={() => scan(failedPhoto)} className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-black">Try again</button>}
            <button type="button" onClick={onManual} className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-black">Add by hand</button>
          </div>
        )}
        {soloCrop && (
          <label className="block text-xs font-bold text-slate-700 max-w-sm mx-auto text-left">Crop
            <select value={soloCrop} disabled={photos.length > 0} onChange={(e) => setSoloCrop(e.target.value)} className="mt-1 w-full border border-slate-300 rounded-xl px-3 py-2 text-base font-black text-slate-900 bg-white">
              {learned.map((key) => <option key={key} value={key}>{cropLabel(key)}</option>)}
            </select>
          </label>
        )}
        <h3 className="text-slate-900 font-black text-base">{soloCrop ? `KhetFlow grader: piece ${photos.length + 1}` : mode === 'heap' ? `Heap photo ${photos.length + 1}: ${ZONES[zone].label}` : 'Scan your produce'}</h3>
        <p className="text-slate-500 font-medium text-xs max-w-sm mx-auto">
          {soloCrop ? 'Put one piece on a plain surface and fill the small square with it.' : mode === 'heap' ? ZONE_TIPS[zone] : 'Spread pieces apart on a plain surface, in good light. For a pile, choose Big heap.'}
        </p>
      </div>
    </div>
  );
}
