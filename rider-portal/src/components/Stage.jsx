// The driver's screen: the map fills it, and a panel over it slides up and down with a finger.
import { Children, useEffect, useRef, useState } from 'react';

const STEPS = ['low', 'half', 'full'];

export default function Stage({ map, foot, start = 'half', children }) {
  const [at, setAt] = useState(start);
  const [pull, setPull] = useState(0);
  const from = useRef(null);
  const move = (by) => setAt((now) => STEPS[Math.min(2, Math.max(0, STEPS.indexOf(now) + by))]);
  const down = (e) => { from.current = e.clientY; e.currentTarget.setPointerCapture?.(e.pointerId); };
  const drag = (e) => { if (from.current !== null) setPull(Math.max(-120, Math.min(160, e.clientY - from.current))); };
  const up = (e) => {
    if (from.current === null) return;
    const by = e.clientY - from.current;
    from.current = null;
    setPull(0);
    if (by > 36) move(-1); else if (by < -36) move(1); else if (Math.abs(by) < 6) setAt((now) => (now === 'low' ? 'half' : now === 'half' ? 'full' : 'half'));
  };
  return (
    <div className="stage" data-at={at}>
      <div className="stage-map">{map}</div>
      <section className="panel" style={pull ? { transform: `translateY(${pull}px)`, transition: 'none' } : undefined}>
        <button type="button" className="grip" aria-label={at === 'low' ? 'Open the panel' : 'Move the panel'} aria-expanded={at !== 'low'} onPointerDown={down} onPointerMove={drag} onPointerUp={up} onPointerCancel={up} onKeyDown={(e) => { if (e.key === 'ArrowUp') move(1); if (e.key === 'ArrowDown') move(-1); }}><i /></button>
        <div className="panel-in kf">{children}</div>
        {foot && <div className="panel-foot">{foot}</div>}
      </section>
    </div>
  );
}

// Cards side by side. The one in the middle is the chosen one, so swiping changes the map.
export function Swipe({ index = 0, onIndex, children }) {
  const row = useRef(null);
  const quiet = useRef(0);
  const count = Children.count(children);
  useEffect(() => {
    const box = row.current;
    const card = box?.children[index];
    if (!card || box.scrollWidth <= box.clientWidth) return;
    quiet.current = Date.now() + 500;
    box.scrollTo({ left: card.offsetLeft - (box.clientWidth - card.clientWidth) / 2, behavior: 'smooth' });
  }, [index, count]);
  const timer = useRef(0);
  const scrolled = () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const box = row.current;
      if (!box || !onIndex || Date.now() < quiet.current || box.scrollWidth <= box.clientWidth) return;
      const middle = box.scrollLeft + box.clientWidth / 2;
      const near = [...box.children].map((c, i) => [Math.abs(c.offsetLeft + c.clientWidth / 2 - middle), i]).sort((a, b) => a[0] - b[0])[0];
      if (near && near[1] !== index) onIndex(near[1]);
    }, 90);
  };
  return <div className={`swipe ${count === 1 ? 'one' : ''}`} ref={row} onScroll={scrolled}>{children}</div>;
}
