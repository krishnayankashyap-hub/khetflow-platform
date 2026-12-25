import React, { useEffect, useRef, useState } from 'react';
import { Maximize2, Pause, Play, Sprout, Store, TrendingUp, Truck, Volume2, VolumeX } from 'lucide-react';

const PARTS = [
  {
    id: 'grading',
    icon: Sprout,
    label: 'Farmers',
    title: 'Scan the heap. Get a grade.',
    text: 'The farmer walks around the harvest with a phone, then takes photos while filling the sack. The app gives one report, and a fair price from the mandi rate.'
  },
  {
    id: 'kitchens',
    icon: Store,
    label: 'Kitchens',
    title: 'See the report before you buy.',
    text: 'One 50 kg sack of onions: about ₹21 per kg delivered, against ₹32 for perfect ones. Kitchens see the same photos and grades, then follow the sack on the live map.'
  },
  {
    id: 'logistics',
    icon: Truck,
    label: 'Logistics',
    title: 'Sacks ride where trucks already go.',
    text: 'A driver types the route and the free space. The app shows every sack on that road, and two codes prove each handover.'
  },
  {
    id: 'khetscore',
    icon: TrendingUp,
    label: 'KhetScore',
    title: 'Every sale builds a record.',
    text: 'Points grow from 300 up to 900 with completed sales. Our plan at 650 is a formal loan at a fair rate.'
  }
];

const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const small = () => window.innerWidth < 768 || Boolean(navigator.connection?.saveData);

// One player for the four parts, so the whole story fits on one screen
export default function HowItWorks() {
  const box = useRef(null);
  const video = useRef(null);
  const bars = useRef([]);
  const visible = useRef(false);
  const stopped = useRef(false); // the visitor paused it, so scrolling must not start it again
  const [now, setNow] = useState(0);
  const [size, setSize] = useState(null); // null until the section is near: nothing loads before that
  const [loud, setLoud] = useState(false);
  const [playing, setPlaying] = useState(false);
  const part = PARTS[now];

  const start = () => video.current?.play().catch(() => {});

  useEffect(() => {
    const near = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      stopped.current = calm();
      setSize(small() ? '-small' : '');
      near.disconnect();
    }, { rootMargin: '300px 0px' });
    const seen = new IntersectionObserver(([e]) => {
      visible.current = e.intersectionRatio >= 0.5;
      if (visible.current && !stopped.current) start();
      else if (e.intersectionRatio < 0.3) video.current?.pause();
    }, { threshold: [0, 0.3, 0.5, 0.8] });
    near.observe(box.current);
    seen.observe(box.current);
    return () => { near.disconnect(); seen.disconnect(); };
  }, []);

  useEffect(() => { if (video.current) video.current.muted = !loud; }, [loud]);

  // The same video element plays every part, so the sound stays on when the next part starts
  useEffect(() => {
    if (size === null) return;
    video.current.load();
    if (visible.current && !stopped.current) start();
  }, [now, size]);

  const show = (i) => { stopped.current = false; if (i === now) { video.current.currentTime = 0; start(); } else setNow(i); };
  const toggle = () => {
    stopped.current = !video.current.paused;
    if (stopped.current) video.current.pause(); else start();
  };
  const sound = () => {
    video.current.muted = loud;
    if (!loud) { video.current.currentTime = 0; stopped.current = false; start(); }
    setLoud(!loud);
  };
  const full = () => (video.current.requestFullscreen ? video.current.requestFullscreen() : video.current.webkitEnterFullscreen?.());
  const progress = () => {
    const v = video.current;
    bars.current.forEach((bar, i) => { if (bar) bar.style.transform = `scaleX(${i === now && v.duration ? v.currentTime / v.duration : 0})`; });
  };
  const button = 'h-11 px-4 inline-flex items-center justify-center gap-2 rounded-full bg-white hover:bg-[#F6FAF1] border border-[#D5E2CB] text-[#17513B] text-[13px] font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#17513B]';

  return (
    <section id="how-it-works" className="py-8 md:py-14 px-4 sm:px-6 bg-[#EEF5E6] border-y border-[#E0EAD4] text-left">
      <div className="max-w-7xl mx-auto">
        <h2 className="text-[28px] sm:text-4xl lg:text-[44px] font-black tracking-[-0.025em] text-[#18221D] leading-[1.15]">
          See how it{' '}
          <span className="inline-block bg-[#CFEAB1] text-[#154834] px-1.5 md:px-2.5 py-0.5 rounded-md md:rounded-lg leading-tight">works.</span>
        </h2>
        <p className="mt-1.5 mb-4 md:mt-2 md:mb-6 text-[14px] md:text-[16px] text-[#4C5851] font-semibold">Click to see the real working.</p>

        <div className="grid lg:grid-cols-12 gap-3 lg:gap-8 items-start">
          <div className="lg:col-span-4 lg:order-2 grid grid-cols-4 lg:grid-cols-1 gap-2 lg:gap-3" role="group" aria-label="Parts of KhetFlow">
            {PARTS.map((p, i) => {
              const Icon = p.icon;
              const on = i === now;
              return (
                <button
                  key={p.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => show(i)}
                  className={`relative overflow-hidden rounded-xl lg:rounded-2xl border px-1 py-2.5 lg:px-5 lg:py-4 text-center lg:text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#17513B] ${on ? 'bg-white border-[#BFD8AE] shadow-[0_8px_24px_rgba(20,50,30,0.10)]' : 'bg-white/45 border-[#DCE6D3] hover:bg-white/80'}`}
                >
                  <span className={`flex flex-col lg:flex-row items-center gap-1 lg:gap-2.5 text-[12px] lg:text-[13px] font-extrabold ${on ? 'text-[#17513B]' : 'text-[#5C6A62]'}`}>
                    <Icon className="w-5 h-5" aria-hidden="true" />
                    {p.label}
                  </span>
                  <span className={`hidden lg:block mt-1.5 text-[19px] font-black tracking-[-0.015em] leading-[1.25] ${on ? 'text-[#18221D]' : 'text-[#4C5851]'}`}>{p.title}</span>
                  {on && <span className="hidden lg:block mt-1.5 text-[15px] text-[#4C5851] font-medium leading-[1.55]">{p.text}</span>}
                  <span className="absolute left-0 bottom-0 h-[3px] w-full bg-[#00A870] origin-left scale-x-0" ref={(el) => { bars.current[i] = el; }} style={{ transform: 'scaleX(0)' }} aria-hidden="true" />
                </button>
              );
            })}
          </div>

          <div className="lg:col-span-8 lg:order-1 min-w-0">
            <div ref={box} className="relative aspect-video w-full overflow-hidden rounded-2xl md:rounded-3xl bg-[#06231B] shadow-[0_18px_50px_rgba(20,50,30,0.18)]">
              <video
                ref={video}
                src={size === null ? undefined : `/how/${part.id}${size}.mp4`}
                poster={size === null ? undefined : `/how/${part.id}.jpg`}
                aria-label={`${part.label}: ${part.title}`}
                muted
                playsInline
                preload="metadata"
                onClick={toggle}
                onPlay={() => setPlaying(true)}
                onPause={() => setPlaying(false)}
                onTimeUpdate={progress}
                onEnded={() => setNow((now + 1) % PARTS.length)}
                className="absolute inset-0 h-full w-full scale-[1.006] object-cover cursor-pointer"
              />
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" onClick={toggle} aria-label={playing ? 'Pause the video' : 'Play the video'} className={button}>
                {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                {playing ? 'Pause' : 'Play'}
              </button>
              <button type="button" onClick={sound} aria-pressed={loud} aria-label={loud ? 'Turn the sound off' : 'Turn the sound on'} className={`${button} ${loud ? '!bg-[#17513B] !text-white !border-[#17513B]' : ''}`}>
                {loud ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                {loud ? 'Sound on' : 'Sound'}
              </button>
              <button type="button" onClick={full} aria-label="Show the video full screen" className={button}>
                <Maximize2 className="w-4 h-4" />
                Full screen
              </button>
            </div>
            <div className="lg:hidden mt-4 min-h-[128px]">
              <h3 className="text-[20px] font-black tracking-[-0.015em] text-[#18221D] leading-[1.25] mb-1">{part.title}</h3>
              <p className="text-[15px] text-[#4C5851] font-medium leading-[1.55]">{part.text}</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
