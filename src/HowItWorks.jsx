import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { IndianRupee, Maximize2, Pause, Play, RotateCcw, RotateCw, Sprout, Store, TrendingUp, Truck, Volume2, VolumeX } from 'lucide-react';

const PARTS = [
  {
    id: 'grading',
    icon: Sprout,
    label: 'Farmers',
    who: 'For farmers',
    title: 'Scan the heap. Get a grade.',
    text: 'The farmer walks around the harvest with a phone, then takes photos while filling the sack. Our AI checks the onions one by one and gives one report.'
  },
  {
    id: 'price',
    icon: IndianRupee,
    label: 'Price',
    who: 'Price discovery',
    title: 'A fair price, not a guess.',
    text: 'The app reads the mandi rate from Agmarknet, then works out a fair price from the grades. In this example, ₹17 per kg: ₹850 for one 50 kg sack.'
  },
  {
    id: 'kitchens',
    icon: Store,
    label: 'Kitchens',
    who: 'For hotels, restaurants and cafés',
    title: 'See the report before you buy.',
    text: 'One 50 kg sack of onions: about ₹21 per kg delivered, against ₹32 for perfect ones. Kitchens see the same photos and grades, then follow the sack on the live map.'
  },
  {
    id: 'logistics',
    icon: Truck,
    label: 'Logistics',
    who: 'Logistics',
    title: 'Sacks ride where trucks already go.',
    text: 'A driver types the route and the free space. The app shows every sack on that road, and two codes prove each handover.'
  },
  {
    id: 'khetscore',
    icon: TrendingUp,
    label: 'KhetScore',
    who: 'KhetScore',
    title: 'Every sale builds a record.',
    text: 'Points grow from 300 up to 900 with completed sales. Our plan at 650 is a formal loan at a fair rate.'
  }
];

const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const small = () => window.innerWidth < 768 || Boolean(navigator.connection?.saveData);

const desktop = window.matchMedia('(min-width: 1024px)');
const useDesktop = () => useSyncExternalStore((tell) => {
  desktop.addEventListener('change', tell);
  return () => desktop.removeEventListener('change', tell);
}, () => desktop.matches);

const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// One video with its timeline and buttons. It loads when it is near and plays while it is on screen.
function Clip({ part, loud, onLoud, onEnd, onProgress }) {
  const box = useRef(null);
  const video = useRef(null);
  const visible = useRef(false);
  const stopped = useRef(false); // the visitor paused it, so scrolling must not start it again
  const [size, setSize] = useState(null); // null until the video is near: nothing loads before that
  const [playing, setPlaying] = useState(false);
  const [length, setLength] = useState(0);
  const [left, setLeft] = useState(0); // whole seconds, so the text changes once a second
  const bar = useRef(null);
  const fill = useRef(null);
  const dot = useRef(null);
  const line = useRef({ shown: 0, next: null, drag: false, resume: false, frame: 0, sent: 0 });
  const latest = useRef(null);
  const [whole, setWhole] = useState(false); // full screen: the browser shows its own timeline there
  const start = () => video.current?.play().catch(() => {});

  useEffect(() => {
    const near = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      stopped.current = calm();
      setSize(small() ? '-small' : '');
      near.disconnect();
    }, { rootMargin: '400px 0px' });
    const seen = new IntersectionObserver(([e]) => {
      visible.current = e.intersectionRatio >= 0.55;
      if (visible.current && !stopped.current) start();
      else if (e.intersectionRatio < 0.3) video.current?.pause();
    }, { threshold: [0, 0.3, 0.55, 0.8] });
    near.observe(box.current);
    seen.observe(box.current);
    return () => { near.disconnect(); seen.disconnect(); };
  }, []);

  useEffect(() => { if (video.current) video.current.muted = !loud; }, [loud]);

  useEffect(() => {
    const change = () => setWhole(document.fullscreenElement === video.current);
    document.addEventListener('fullscreenchange', change);
    return () => document.removeEventListener('fullscreenchange', change);
  }, []);

  // On phones the same video element plays every part, so the sound stays on when the next part starts
  useEffect(() => {
    if (size === null) return; // a new src loads by itself
    if (visible.current && !stopped.current) start();
  }, [part.id, size]);

  const toggle = () => {
    if (whole) return; // the browser's own controls handle the click
    stopped.current = !video.current.paused;
    if (stopped.current) video.current.pause(); else start();
  };
  const sound = () => {
    video.current.muted = loud;
    if (!loud) { video.current.currentTime = 0; stopped.current = false; start(); }
    onLoud(!loud);
  };
  const full = () => (video.current.requestFullscreen ? video.current.requestFullscreen().catch(() => {}) : video.current.webkitEnterFullscreen?.());

  // The timeline is drawn on every screen frame, outside React, so it glides instead of jumping
  const wake = () => { if (!line.current.frame) line.current.frame = requestAnimationFrame(() => { line.current.frame = 0; latest.current?.(); }); };
  const draw = () => {
    const v = video.current;
    if (!v) return;
    const total = v.duration || 0;
    const goal = line.current.next ?? v.currentTime;
    const gap = goal - line.current.shown;
    line.current.shown = line.current.drag || Math.abs(gap) < 0.12 || calm() ? goal : line.current.shown + gap * 0.25;
    const share = total ? line.current.shown / total : 0;
    fill.current.style.transform = `scaleX(${share})`;
    dot.current.style.transform = `translateX(${share * 100}%)`;
    if (!line.current.drag) bar.current.value = goal;
    setLeft(Math.max(0, Math.ceil(total - goal)));
    onProgress?.(share);
    if (!v.paused || line.current.drag || line.current.next !== null || line.current.shown !== goal) wake();
  };
  useEffect(() => { latest.current = draw; });
  useEffect(() => { const l = line.current; return () => { cancelAnimationFrame(l.frame); l.frame = 0; }; }, []);

  const jump = () => { line.current.sent = performance.now(); video.current.currentTime = line.current.next; };
  // While dragging, a jump may finish before the next one starts, but on a slow network it gives way after 0.4 seconds
  const seek = (to) => {
    const v = video.current;
    if (!v.duration) return;
    line.current.next = Math.min(Math.max(to, 0), v.duration - 0.05);
    if (!line.current.drag || !v.seeking || performance.now() - line.current.sent > 400) jump();
    wake();
  };
  const arrived = () => {
    const v = video.current;
    if (line.current.next !== null && Math.abs(line.current.next - v.currentTime) > 0.02) jump();
    else line.current.next = null;
    wake();
  };
  const skip = (by) => seek((line.current.next ?? video.current.currentTime) + by);
  const grab = () => {
    if (line.current.drag || !length) return;
    line.current.drag = true;
    line.current.resume = !video.current.paused;
    video.current.pause();
    const drop = () => {
      window.removeEventListener('pointerup', drop);
      window.removeEventListener('pointercancel', drop);
      line.current.drag = false;
      if (line.current.next !== null && video.current) jump(); // where the finger let go always wins
      if (line.current.resume) video.current?.play().catch(() => setPlaying(false));
      latest.current?.();
    };
    window.addEventListener('pointerup', drop);
    window.addEventListener('pointercancel', drop);
  };
  const keys = (e) => {
    const by = { ArrowLeft: -5, ArrowDown: -5, ArrowRight: 5, ArrowUp: 5 }[e.key];
    if (by) { e.preventDefault(); skip(by); }
  };
  const round = 'relative h-11 w-11 shrink-0 inline-flex items-center justify-center rounded-full bg-white hover:bg-[#F6FAF1] border border-[#D5E2CB] text-[#17513B] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#17513B]';
  const button = 'h-11 px-3 min-[380px]:px-4 inline-flex items-center justify-center gap-1.5 min-[380px]:gap-2 rounded-full bg-white hover:bg-[#F6FAF1] border border-[#D5E2CB] text-[#17513B] text-[13px] font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#17513B]';

  return (
    <>
      <div ref={box} className="relative aspect-video w-full overflow-hidden rounded-2xl md:rounded-3xl bg-[#06231B] shadow-[0_18px_50px_rgba(20,50,30,0.18)]">
        <video
          ref={video}
          src={size === null ? undefined : `/how/${part.id}${size}.mp4`}
          poster={size === null ? undefined : `/how/${part.id}.jpg`}
          aria-label={`${part.who}: ${part.title}`}
          muted
          playsInline
          preload="metadata"
          controls={whole}
          onClick={toggle}
          onPlay={() => { setPlaying(true); wake(); if (whole) stopped.current = false; }}
          onPause={() => { if (line.current.drag) return; setPlaying(false); if (whole && !video.current.ended) stopped.current = true; }}
          onVolumeChange={() => { if (whole) onLoud(!video.current.muted); }}
          onEmptied={() => { line.current.shown = 0; line.current.next = null; setLength(0); wake(); }}
          onLoadedMetadata={() => { setLength(video.current.duration); wake(); }}
          onSeeked={arrived}
          onEnded={() => { if (onEnd) onEnd(); else { onLoud(false); start(); } }}
          className="absolute inset-0 h-full w-full scale-[1.006] object-cover cursor-pointer"
        />
      </div>
      <div className="mt-2 flex items-center gap-2">
        <button type="button" onClick={() => skip(-5)} aria-label={`Back 5 seconds: ${part.who}`} className={round}>
          <RotateCcw className="w-7 h-7" strokeWidth={1.6} aria-hidden="true" />
          <span className="absolute text-[10px] font-extrabold" aria-hidden="true">5</span>
        </button>
        <div className="relative h-11 min-w-0 flex-1">
          <input
            ref={bar}
            type="range"
            min="0"
            max={length || 1}
            step="any"
            defaultValue="0"
            disabled={!length}
            onPointerDown={grab}
            onChange={(e) => seek(Number(e.target.value))}
            onKeyDown={keys}
            aria-label={`Timeline: ${part.who}`}
            aria-valuetext={`${clock(left)} left of ${clock(length)}`}
            className="how-seek peer absolute inset-0 h-full w-full"
          />
          <div className="pointer-events-none absolute inset-x-[9px] top-1/2 -mt-[3px] h-1.5 rounded-full bg-[#CBDCBF] overflow-hidden" aria-hidden="true">
            <div ref={fill} className="h-full w-full origin-left bg-[#00A870]" style={{ transform: 'scaleX(0)' }} />
          </div>
          <div ref={dot} className="pointer-events-none absolute inset-x-[9px] top-1/2 will-change-transform peer-focus-visible:[&>span]:ring-2 peer-focus-visible:[&>span]:ring-[#17513B]" style={{ transform: 'translateX(0%)' }} aria-hidden="true">
            <span className="absolute -left-[9px] -top-[9px] h-[18px] w-[18px] rounded-full border-[3px] border-white bg-[#17513B] shadow-[0_1px_5px_rgba(20,50,30,0.35)]" />
          </div>
        </div>
        <button type="button" onClick={() => skip(5)} aria-label={`Forward 5 seconds: ${part.who}`} className={round}>
          <RotateCw className="w-7 h-7" strokeWidth={1.6} aria-hidden="true" />
          <span className="absolute text-[10px] font-extrabold" aria-hidden="true">5</span>
        </button>
        <span className="w-[58px] shrink-0 text-right text-[13px] font-bold tabular-nums text-[#17513B]">{length ? `${clock(left)} left` : ''}</span>
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="button" onClick={toggle} aria-label={`${playing ? 'Pause' : 'Play'} the video: ${part.who}`} className={button}>
          {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
          {playing ? 'Pause' : 'Play'}
        </button>
        <button type="button" onClick={sound} aria-pressed={loud} aria-label={`Turn the sound ${loud ? 'off' : 'on'}: ${part.who}`} className={`${button} ${loud ? '!bg-[#17513B] !text-white !border-[#17513B]' : ''}`}>
          {loud ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          {loud ? 'Sound on' : 'Sound'}
        </button>
        <button type="button" onClick={full} aria-label={`Full screen: ${part.who}`} className={button}>
          <Maximize2 className="w-4 h-4" />
          Full screen
        </button>
      </div>
    </>
  );
}

// Laptop and desktop: all the videos together, one below the other
function AllClips() {
  const [loud, setLoud] = useState(null); // only one video may speak
  return (
    <div className="space-y-16">
      {PARTS.map((part, i) => (
        <article key={part.id} className="grid grid-cols-12 gap-12 items-center">
          <div className={`col-span-7 ${i % 2 ? 'order-2' : ''}`}>
            <Clip part={part} loud={loud === part.id} onLoud={(on) => setLoud((was) => (on ? part.id : was === part.id ? null : was))} />
          </div>
          <div className="col-span-5">
            <p className="text-xs font-extrabold tracking-[0.1em] uppercase text-[#17513B] mb-3">{part.who}</p>
            <h3 className="text-[34px] font-black tracking-[-0.02em] text-[#18221D] leading-[1.2] mb-4 text-balance">{part.title}</h3>
            <p className="text-[17px] text-[#4C5851] font-medium leading-[1.6] max-w-[46ch]">{part.text}</p>
          </div>
        </article>
      ))}
    </div>
  );
}

// Phone and tablet: one player with five buttons, so the section fits on one screen
function OnePlayer() {
  const [now, setNow] = useState(0);
  const [loud, setLoud] = useState(false);
  const bars = useRef([]);
  const part = PARTS[now];
  const progress = (share) => bars.current.forEach((bar, i) => { if (bar) bar.style.transform = `scaleX(${i === now ? share : 0})`; });

  return (
    <>
      <div className="mb-3 grid grid-cols-5 gap-1.5 sm:gap-2" role="group" aria-label="Parts of KhetFlow">
        {PARTS.map((p, i) => {
          const Icon = p.icon;
          const on = i === now;
          return (
            <button
              key={p.id}
              type="button"
              aria-pressed={on}
              onClick={() => setNow(i)}
              className={`relative overflow-hidden rounded-xl border px-0.5 py-2.5 flex flex-col items-center gap-1 text-[10px] min-[380px]:text-[11px] sm:text-[12px] font-extrabold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#17513B] ${on ? 'bg-white border-[#BFD8AE] text-[#17513B] shadow-[0_8px_24px_rgba(20,50,30,0.10)]' : 'bg-white/45 border-[#DCE6D3] text-[#5C6A62]'}`}
            >
              <Icon className="w-5 h-5" aria-hidden="true" />
              {p.label}
              <span ref={(el) => { bars.current[i] = el; }} style={{ transform: 'scaleX(0)' }} className="absolute left-0 bottom-0 h-[3px] w-full bg-[#00A870] origin-left" aria-hidden="true" />
            </button>
          );
        })}
      </div>
      <Clip part={part} loud={loud} onLoud={setLoud} onEnd={() => setNow((now + 1) % PARTS.length)} onProgress={progress} />
      <div className="mt-4 min-h-[122px] sm:min-h-0">
        <h3 className="text-[20px] font-black tracking-[-0.015em] text-[#18221D] leading-[1.25] mb-1">{part.title}</h3>
        <p className="text-[15px] text-[#4C5851] font-medium leading-[1.55]">{part.text}</p>
      </div>
    </>
  );
}

export default function HowItWorks() {
  const wide = useDesktop();
  return (
    <section id="how-it-works" className="py-8 md:py-14 lg:py-20 px-4 sm:px-6 bg-[#EEF5E6] border-y border-[#E0EAD4] text-left">
      <div className="max-w-7xl mx-auto">
        <h2 className="text-[28px] sm:text-4xl lg:text-[52px] font-black tracking-[-0.025em] text-[#18221D] leading-[1.15]">
          See how it{' '}
          <span className="inline-block bg-[#CFEAB1] text-[#154834] px-1.5 md:px-2.5 py-0.5 rounded-md md:rounded-lg leading-tight">works.</span>
        </h2>
        <p className="mt-1.5 mb-4 md:mt-2 md:mb-6 lg:mt-3 lg:mb-12 text-[14px] md:text-[16px] lg:text-[18px] text-[#4C5851] font-semibold">Click to see the real working.</p>
        {wide ? <AllClips /> : <OnePlayer />}
      </div>
    </section>
  );
}
