// Follows the truck of one order, for the farmer and the kitchen. db and the Firestore functions come from the app.
import { useEffect, useState } from 'react';
import { readLive } from '../live.js';

export default function useTruck({ firestore, db, riderId, orderId, on }) {
  const [data, setData] = useState(null);
  const [, tick] = useState(0);
  useEffect(() => {
    if (!on || !riderId) return undefined;
    let stop = () => {};
    let retry;
    // Before the driver's phone has named us as someone who waits, reading is refused. So it is tried again.
    const listen = () => { stop = firestore.onSnapshot(firestore.doc(db, 'live', riderId), (s) => setData(s.data({ serverTimestamps: 'estimate' }) || null), () => { setData(null); retry = setTimeout(listen, 8_000); }); };
    listen();
    const timer = setInterval(() => tick((n) => n + 1), 30_000);
    return () => { stop(); clearTimeout(retry); clearInterval(timer); setData(null); };
  }, [firestore, db, riderId, on]);
  return on ? readLive(data, orderId) : null;
}
