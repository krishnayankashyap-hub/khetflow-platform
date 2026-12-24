// "The truck is coming": a card and a short ring, 30 minutes before, 10 minutes before, and when it is there.
// side: 'farm' watches vehicles on the way to the farmer, 'kitchen' those that bring the goods.
import { useCallback, useEffect, useRef, useState } from 'react';
import { ring, stopRing } from '../alerts.js';
import { ORDER_STATUS as S } from '../orderRules.js';
import useTruck from './useTruck.js';
import './arrivals.css';

const STAGES = [30, 10, 2];
const SHOW_MS = 45_000;
const NEWS_MS = 12_000;

function Watch({ order, firestore, db, tell }) {
  const truck = useTruck({ firestore, db, riderId: order.riderId, orderId: order.id, on: true });
  const minutes = truck && !truck.old ? truck.minutes : null;
  // A shared trip: the first driver only brings the sacks to the second one.
  const mine = order.status !== S.PICKED_UP || order.relay?.state !== 'planned';
  const stage = minutes === null || !mine ? 0 : STAGES.filter((m) => minutes <= m).length;
  const told = useRef(0);
  useEffect(() => { if (stage > told.current) { told.current = stage; tell(order, stage === 3 ? 'here' : 'soon', minutes); } }, [stage, order, minutes, tell]);
  return null;
}

// words(kind, order, minutes) gives { title, body } in the language of the app. kind: found, moving, soon or here.
export default function Arrivals({ orders, side, firestore, db, words, onOpen }) {
  const [cards, setCards] = useState([]);
  const speak = useRef(words);
  useEffect(() => { speak.current = words; });
  const drop = useCallback((key) => { stopRing(key); setCards((list) => list.filter((c) => c.key !== key)); }, []);
  const tell = useCallback((order, kind, minutes = null) => {
    const text = speak.current(kind, order, minutes);
    if (!text) return;
    const key = `arrival-${order.id}`;
    stopRing(key);
    ring(key, { seconds: 5, title: text.title, body: text.body });
    // One card at a time, so the screen stays free. A vehicle that is close matters more than other news.
    const near = kind === 'soon' || kind === 'here';
    setCards((list) => (list.some((c) => c.near && c.key !== key) && !near ? list : [{ key, id: order.id, kind, near, ...text }]));
    setTimeout(() => setCards((list) => list.filter((c) => c.key !== key || c.title !== text.title)), near ? SHOW_MS : NEWS_MS);
  }, []);

  // Steps that happen while the app is open.
  const before = useRef(null);
  useEffect(() => {
    const now = Object.fromEntries(orders.map((o) => [o.id, o.status]));
    if (before.current) orders.forEach((o) => {
      const was = before.current[o.id];
      if (!was || was === o.status || o.selfDelivery) return;
      if (o.status === S.ASSIGNED) tell(o, 'found');
      if (o.status === S.PICKED_UP) tell(o, 'moving');
    });
    before.current = now;
  }, [orders, tell]);

  const watched = orders.filter((o) => o.riderId && !o.selfDelivery && o.status === (side === 'farm' ? S.ASSIGNED : S.PICKED_UP));
  return (
    <>
      {watched.map((o) => <Watch key={`${o.id}${o.riderId}`} order={o} firestore={firestore} db={db} tell={tell} />)}
      <div className="arrivals" role="status" aria-live="polite">
        {cards.map((c) => <div key={c.key} className={`arrival ${c.kind}`}><button type="button" className="arrival-go" onClick={() => { drop(c.key); onOpen?.(c.id); }}><b>{c.title}</b><span>{c.body}</span></button><button type="button" className="arrival-x" aria-label="Close" onClick={() => drop(c.key)}>×</button></div>)}
      </div>
    </>
  );
}
