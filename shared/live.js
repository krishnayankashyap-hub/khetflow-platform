// Live truck positions. A driver's phone shares its place only while it has a job, and only with that job's farmer and
// kitchen. Nothing is kept afterwards.
import { haversineKm } from './geoRouting.js';
import { locateOnRoute } from './milkRun.js';

export const LIVE_FRESH_MS = 3 * 60_000;
const SEND_EVERY_MS = 12_000;
const REST_MS = 60_000;
const MOVED_KM = 0.05;
const TOWN_KMH = 26;

// Sends when the truck really moved, and once a minute while it stands, to save the free limits.
export const shouldSend = (last, now, coords) => !last || now - last.at >= REST_MS || (now - last.at >= SEND_EVERY_MS && haversineKm(last.coords, coords) >= MOVED_KM);

// Minutes until the truck reaches a place. road is the real road it follows, minutes how long that whole road takes.
export function minutesTo(coords, place, road = [], minutes = 0) {
  if (road.length > 1 && minutes > 0) {
    const total = locateOnRoute(road, road.at(-1)).alongKm;
    const here = locateOnRoute(road, coords);
    const there = locateOnRoute(road, place);
    // Off this road, for example on the way to the farm, the plain distance is a better guide.
    if (here.offKm < 1.5 && there.offKm < 1.5 && there.alongKm >= here.alongKm && total > 0) return Math.max(1, Math.round(((there.alongKm - here.alongKm) / total) * minutes));
  }
  const km = haversineKm(coords, place) * 1.35;
  return km < 0.15 ? 0 : Math.max(1, Math.round((km / TOWN_KMH) * 60));
}

// What the people waiting see: { coords, minutes, old } or null when nothing useful is known.
export function readLive(data, orderId, now = Date.now()) {
  if (!data || !Number.isFinite(data.lat) || !Number.isFinite(data.lon)) return null;
  const at = data.at?.toMillis?.() ?? (Number(data.at) || 0);
  const age = now - (at || now);
  return { coords: [data.lat, data.lon], minutes: data.eta?.[orderId] ?? null, dropMinutes: data.drop?.[orderId] ?? null, vehicle: data.vehicle || '', old: age > LIVE_FRESH_MS, ageMs: Math.max(0, age) };
}

// When a vehicle reaches the farmer (or the highway stop) and the kitchen. The live place counts first, the plan second.
// { farm, kitchen }: each { at, minutes, live } or null when nothing is known yet.
export function arrivals(order, truck, now = Date.now()) {
  const plan = (t) => { const at = t?.toMillis?.() ?? (t?.seconds ? t.seconds * 1000 : 0); return at ? { at, minutes: Math.max(0, Math.round((at - now) / 60_000)), live: false } : null; };
  const live = (minutes) => (truck && !truck.old && Number.isFinite(minutes) ? { at: now + minutes * 60_000, minutes, live: true } : null);
  const toFarm = order.status === 'assigned';
  const onBoard = order.status === 'picked_up';
  // Until the second driver has the sacks, the first one cannot know when they reach the kitchen.
  const shared = order.relay?.state === 'planned';
  return {
    farm: toFarm ? live(truck?.minutes) || plan(order.times?.pickup) : null,
    handover: shared ? (onBoard ? live(truck?.minutes) : null) || plan(order.times?.handover) : null,
    kitchen: (onBoard && !shared ? live(truck?.minutes) : null) || (toFarm && !shared ? live(truck?.dropMinutes) : null) || (toFarm || onBoard ? plan(order.times?.drop) : null)
  };
}
export const clockTime = (ms) => new Date(ms).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
