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
  return { coords: [data.lat, data.lon], minutes: data.eta?.[orderId] ?? null, old: age > LIVE_FRESH_MS, ageMs: Math.max(0, age) };
}
