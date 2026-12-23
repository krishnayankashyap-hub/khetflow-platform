import { useMemo, useRef, useState } from 'react';
import { AlertCircle, Camera, CheckCircle2, RotateCcw, X } from 'lucide-react';
import { compressImageFile } from '../../../shared/imageTools.js';
import { bucketDensity, heapVolume, heapWeight, readView } from '../../../shared/heapScan.js';

const PHOTO = { maxSide: 1400, quality: 0.82 };
const START = {
  outline: [[0.12, 0.72], [0.2, 0.6], [0.3, 0.48], [0.4, 0.4], [0.5, 0.37], [0.6, 0.4], [0.7, 0.48], [0.8, 0.6], [0.88, 0.72]],
  stick: [[0.93, 0.72], [0.93, 0.42]]
};
const SHOTS = [
  { title: 'Photo 1: the long side', tip: 'Stand a stick straight up beside the middle of the heap. Walk back until the whole heap and stick fit. Crouch, and hold the phone level with the middle of the stick. Do not zoom.' },
  { title: 'Photo 2: the short side', tip: 'Walk a quarter of the way around. Move the stick beside the middle of the heap again. Stand just as far away, crouch, and take the photo.' }
];

// The photo with dots to drag: nine on the edge of the heap, two on the stick.
function Tracer({ shot, onChange }) {
  const box = useRef(null);
  const [held, setHeld] = useState(null);
  const move = (kind, i, x, y) => onChange({ ...shot, [kind]: shot[kind].map((p, j) => (j === i ? [Math.min(1, Math.max(0, x)), Math.min(1, Math.max(0, y))] : p)) });
  const drag = (e) => {
    if (!held) return;
    const r = box.current.getBoundingClientRect();
    move(held.kind, held.i, (e.clientX - r.left) / r.width + held.dx, (e.clientY - r.top) / r.height + held.dy);
  };
  const grab = (kind, i) => (e) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const r = box.current.getBoundingClientRect();
    const [x, y] = shot[kind][i];
    setHeld({ kind, i, dx: x - (e.clientX - r.left) / r.width, dy: y - (e.clientY - r.top) / r.height });
  };
  const keys = (kind, i) => (e) => {
    const step = { ArrowLeft: [-0.005, 0], ArrowRight: [0.005, 0], ArrowUp: [0, -0.005], ArrowDown: [0, 0.005] }[e.key];
    if (!step) return;
    e.preventDefault();
    move(kind, i, shot[kind][i][0] + step[0], shot[kind][i][1] + step[1]);
  };
  const line = (pts) => pts.map(([x, y]) => `${x * 100},${y * 100}`).join(' ');
  const zoomed = held && shot[held.kind][held.i];
  return (
    <div ref={box} className="relative inline-block select-none touch-none max-w-full" onPointerMove={drag} onPointerUp={() => setHeld(null)} onPointerCancel={() => setHeld(null)}>
      <img src={shot.image} alt="Your heap" draggable={false} className="block max-h-[50vh] max-w-full w-auto h-auto rounded-2xl" />
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden="true">
        <polygon points={line(shot.outline)} fill="#10b981" fillOpacity="0.22" stroke="#34d399" strokeWidth="2.5" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
        <polyline points={line(shot.stick)} fill="none" stroke="#fbbf24" strokeWidth="4" vectorEffect="non-scaling-stroke" />
      </svg>
      {['outline', 'stick'].flatMap((kind) => shot[kind].map(([x, y], i) => {
        const name = kind === 'stick' ? ['Bottom of the stick', 'Top of the stick'][i] : i === 0 ? 'Left foot of the heap' : i === 8 ? 'Right foot of the heap' : i === 4 ? 'Highest point of the heap' : `Edge of the heap, point ${i + 1}`;
        return (
          <button key={`${kind}${i}`} type="button" aria-label={`${name}. Drag, or use the arrow keys.`} onPointerDown={grab(kind, i)} onKeyDown={keys(kind, i)}
            className="absolute w-11 h-11 -translate-x-1/2 -translate-y-1/2 flex items-center justify-center touch-none" style={{ left: `${x * 100}%`, top: `${y * 100}%` }}>
            <span className={`w-5 h-5 rounded-full border-2 border-white shadow-lg ${kind === 'stick' ? 'bg-amber-500' : 'bg-emerald-600'}`} />
          </button>
        );
      }))}
      {zoomed && (
        <div aria-hidden="true" className={`absolute top-2 w-28 h-28 rounded-full border-4 border-white shadow-2xl overflow-hidden pointer-events-none bg-slate-900 ${zoomed[0] < 0.5 ? 'right-2' : 'left-2'}`}
          style={{ backgroundImage: `url(${shot.image})`, backgroundSize: '900% auto', backgroundPosition: `${((zoomed[0] * 9 - 0.5) / 8) * 100}% ${zoomed[1] * 100}%` }}>
          <span className="absolute inset-0 m-auto w-3 h-3 rounded-full border-2 border-amber-300" />
        </div>
      )}
    </div>
  );
}

export default function HeapMeasure({ cropName, onClose, onDone }) {
  const [shots, setShots] = useState([]);
  const [step, setStep] = useState(0);
  const [stickCm, setStickCm] = useState('100');
  const [bucket, setBucket] = useState({ litres: '', kg: '' });
  const [error, setError] = useState('');
  const file = useRef(null);
  const shot = shots[step];

  const addPhoto = async (e) => {
    const picked = e.target.files?.[0];
    e.target.value = '';
    if (!picked) return;
    setError('');
    try {
      const image = await compressImageFile(picked, PHOTO);
      const size = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok({ width: i.naturalWidth, height: i.naturalHeight }); i.onerror = no; i.src = image; });
      setShots((list) => { const next = [...list]; next[step] = { image, ...size, ...START }; return next; });
    } catch {
      setError('This photo could not be opened. Please try another one.');
    }
  };

  const stickM = Number(stickCm) / 100;
  const views = useMemo(() => shots.map((s) => (stickM >= 0.2 && stickM <= 5 ? readView({ ...s, stickM }) : null)), [shots, stickM]);
  const volume = step === 2 ? heapVolume(views[0], views[1]) : null;
  const weight = heapWeight(volume, cropName, bucket);
  const badBucket = bucket.litres && bucket.kg && !bucketDensity(bucket.litres, bucket.kg);

  const next = () => {
    if (!views[step]) {
      setError(stickM >= 0.2 && stickM <= 5 ? 'Put the green dots along the edge of the heap, and the yellow dots on both ends of the stick.' : 'Enter the length of the stick, from 20 to 500 cm.');
      return;
    }
    setError('');
    setStep(step + 1);
  };

  return (
    <div className="fixed inset-0 z-[160] bg-slate-950 flex flex-col" role="dialog" aria-modal="true" aria-label="Measure the heap">
      <div className="px-4 py-3 flex justify-between items-center bg-slate-900 text-white shrink-0">
        <span className="font-extrabold text-base">{step < 2 ? SHOTS[step].title : 'Your heap'}</span>
        <button type="button" aria-label="Close measuring" onClick={onClose} className="p-2 bg-white/10 rounded-full"><X className="w-5 h-5" /></button>
      </div>
      <input ref={file} type="file" accept="image/*" capture="environment" onChange={addPhoto} className="hidden" />

      {step < 2 && (
        <div className="flex-1 min-h-0 overflow-auto flex items-center justify-center p-3">
          {shot ? <Tracer shot={shot} onChange={(s) => setShots((list) => list.map((x, i) => (i === step ? s : x)))} /> : (
            <svg viewBox="0 0 320 190" className="w-full max-w-sm" role="img" aria-label="A heap with a stick beside it and a person crouching with a phone">
              <path d="M40 160 Q110 60 150 58 Q190 60 250 160Z" fill="#a16207" /><path d="M40 160 Q110 60 150 58 Q190 60 250 160" fill="none" stroke="#34d399" strokeWidth="4" strokeDasharray="8 7" />
              <line x1="268" y1="160" x2="268" y2="86" stroke="#fbbf24" strokeWidth="7" strokeLinecap="round" /><line x1="16" y1="161" x2="304" y2="161" stroke="#64748b" strokeWidth="3" />
              <text x="268" y="76" textAnchor="middle" fill="#fde68a" fontSize="14" fontWeight="700">stick</text><text x="145" y="182" textAnchor="middle" fill="#cbd5e1" fontSize="14">whole heap in the photo</text>
            </svg>
          )}
        </div>
      )}

      <div className={`bg-white rounded-t-3xl p-4 md:p-6 space-y-3 overflow-y-auto ${step === 2 ? 'flex-1' : 'shrink-0 max-h-[46vh]'}`}>
        {error && <div role="alert" className="bg-rose-50 border border-rose-200 text-rose-700 px-3 py-2 rounded-xl text-sm font-bold flex items-start gap-2"><AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />{error}</div>}
        {step < 2 && !shot && <p className="text-sm font-medium text-slate-700">{SHOTS[step].tip}</p>}
        {step < 2 && shot && <p className="text-sm font-medium text-slate-700">Drag the <b className="text-emerald-700">green dots</b> onto the edge of the heap, and the <b className="text-amber-700">yellow dots</b> onto the bottom and top of the stick.</p>}
        {step === 0 && shot && (
          <label className="block text-sm font-bold text-slate-700">Length of the stick (cm)
            <input type="number" inputMode="decimal" min="20" max="500" value={stickCm} onChange={(e) => setStickCm(e.target.value)} className="mt-1 w-full border border-slate-300 rounded-xl px-3 py-2 text-base font-black text-slate-900" />
          </label>
        )}
        {step === 2 && !volume && <p className="text-sm font-bold text-rose-700">The heap could not be measured. Go back and check the dots.</p>}
        {volume && !volume.steady && (
          <div className="bg-amber-50 border border-amber-200 text-amber-900 px-3 py-2 rounded-xl text-sm font-bold flex items-start gap-2"><AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />The two photos show different heights. The stick was probably too near or too far. Stand it beside the middle of the heap and take the photos again.</div>
        )}
        {volume?.steady && (
          <>
            <div className="text-center py-2">
              <p className="text-sm font-bold text-slate-600">About</p>
              <p className="text-4xl font-black text-slate-900">{weight.kg.toLocaleString('en-IN')} kg</p>
              <p className="text-sm font-bold text-slate-600">Likely between {weight.low.toLocaleString('en-IN')} and {weight.high.toLocaleString('en-IN')} kg</p>
              <p className="text-xs font-medium text-slate-500 mt-1">{volume.length.toFixed(1)} m long, {volume.width.toFixed(1)} m wide, {volume.top.toFixed(1)} m high, {volume.m3.toFixed(2)} cubic metres</p>
            </div>
            <div className="p-3 rounded-2xl border border-slate-200 bg-slate-50 space-y-2">
              <p className="text-sm font-black text-slate-900">Bucket test, for a closer weight</p>
              <p className="text-xs font-medium text-slate-600">Fill one bucket loosely from the heap, level at the top. Weigh only the produce in it.</p>
              <div className="grid grid-cols-2 gap-2">
                <label className="text-xs font-bold text-slate-700">Bucket size (litres)<input type="number" inputMode="decimal" min="0" value={bucket.litres} onChange={(e) => setBucket({ ...bucket, litres: e.target.value })} className="mt-1 w-full border border-slate-300 rounded-xl px-3 py-2 text-base font-black text-slate-900" /></label>
                <label className="text-xs font-bold text-slate-700">Weight inside (kg)<input type="number" inputMode="decimal" min="0" value={bucket.kg} onChange={(e) => setBucket({ ...bucket, kg: e.target.value })} className="mt-1 w-full border border-slate-300 rounded-xl px-3 py-2 text-base font-black text-slate-900" /></label>
              </div>
              {badBucket && <p className="text-xs font-bold text-rose-700">These numbers do not fit together. Check the bucket size and weight.</p>}
              {weight.measured && <p className="text-xs font-bold text-emerald-700 flex items-center gap-1"><CheckCircle2 className="w-4 h-4" /> Bucket test used</p>}
            </div>
            <p className="text-xs font-medium text-slate-600">KhetFlow lists the lower weight, {weight.low.toLocaleString('en-IN')} kg, so you never sell more than you have. Weigh it before delivery.</p>
          </>
        )}
        <div className="flex gap-2.5 pt-1">
          {(shot || step > 0) && <button type="button" onClick={() => { setError(''); if (step === 2) { setShots([]); setStep(0); } else if (shot) file.current?.click(); else setStep(step - 1); }} className="px-4 py-3 bg-slate-100 text-slate-700 font-black rounded-xl text-sm flex items-center gap-1.5"><RotateCcw className="w-4 h-4" />{step === 2 ? 'Start again' : shot ? 'New photo' : 'Back'}</button>}
          {step < 2 && !shot && <button type="button" onClick={() => file.current?.click()} className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white font-black py-3 rounded-xl flex items-center justify-center gap-2 text-sm"><Camera className="w-5 h-5" /> Take photo</button>}
          {step < 2 && shot && <button type="button" onClick={next} className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white font-black py-3 rounded-xl text-sm">{step ? 'See the weight' : 'Next photo'}</button>}
          {volume?.steady && <button type="button" onClick={() => onDone(weight)} className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white font-black py-3 rounded-xl text-sm">Use this weight</button>}
        </div>
      </div>
    </div>
  );
}
