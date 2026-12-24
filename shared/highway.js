// Highway Milk Run: vehicles that never leave the main road, like a bus. The farmer brings the sacks to a stop on the
// highway, and the kitchen collects them at another stop. If no vehicle goes the whole way, two of them share the trip.
import { haversineKm } from './geoRouting.js';
import { fitsRun, locateOnRoute, passedKm } from './milkRun.js';

// Real places, each put on the highway itself (NH 17, NH 27, NH 15 and the Nalbari road), not in the middle of the town.
export const STOPS = [
  ['Goalpara', 26.166, 90.6251], ['Dudhnoi', 25.9806, 90.7904], ['Boko', 25.9775, 91.234], ['Chaygaon', 26.0477, 91.3857], ['Mirza', 26.0935, 91.5339], ['Azara', 26.1149, 91.6142],
  ['Jalukbari', 26.1555, 91.6625], ['Khanapara', 26.119, 91.8225], ['Jorabat', 26.0997, 91.8756], ['Sonapur', 26.1184, 91.98], ['Jagiroad', 26.1207, 92.205], ['Raha', 26.2324, 92.5206], ['Nagaon', 26.338, 92.68],
  ['Changsari', 26.2642, 91.698], ['Sipajhar', 26.3882, 91.8917], ['Mangaldoi', 26.4382, 92.0325], ['Kharupetia', 26.5171, 92.1469], ['Dhekiajuli', 26.7035, 92.4781], ['Tezpur', 26.6514, 92.7896],
  ['Rangia', 26.4358, 91.6171], ['Nalbari', 26.4201, 91.4403], ['Barpeta Road', 26.503, 90.9687]
].map(([name, lat, lon]) => ({ name, coords: [lat, lon] }));

export const PER_STOP = 50;
export const LOADING_PER_SACK = 10;
export const PER_KM = 0.6;
const FULL_SACK_KG = 50;
// People go this far to a stop, measured in a straight line.
export const REACH_KM = 14;
// A shorter ride than this is not worth two trips to a stop.
const SHORTEST_KM = 8;
export const WAIT_MINUTES = 10;
// The first driver keeps the sacks until the second vehicle comes, so this must stay short.
export const MOST_WAIT_AT_HANDOVER = 30;
const FEWEST_SACKS_FOR_HANDOVER = 2;
const SIMILAR_WAIT = 15;
const SHARE = 0.9;

export const stopNamed = (name) => STOPS.find((s) => s.name === name);
export const stopText = (stop) => `${stop.name} highway stop`;

// A fixed part and a part for each km, so that a longer trip always pays the driver more. Fixed: ₹50 because the vehicle
// stops, and ₹10 for loading each 50 kg sack. Road: 60 paise for each km and sack. Smaller sacks cost their share.
const fixed = (kg) => Math.round(PER_STOP + (kg / FULL_SACK_KG) * LOADING_PER_SACK);
const perKm = (kg) => (kg / FULL_SACK_KG) * PER_KM;
const road = (km, kg) => perKm(kg) * km;
export const highwayFee = (km, kg) => Math.round(fixed(kg) + road(km, kg));
export const highwayFeeParts = (km, kg) => ({ fixed: fixed(kg), km, perKm: Math.round(perKm(kg) * 100) / 100 });

export const nearStops = (coords, reach = REACH_KM) => STOPS.map((s) => ({ ...s, awayKm: Math.round(haversineKm(coords, s.coords) * 10) / 10 })).filter((s) => s.awayKm <= reach).sort((a, b) => a.awayKm - b.awayKm);

// The farmer's own stop, and up to two stops where the kitchen can collect.
export function stopsFor(farmCoords, kitchenCoords) {
  const from = nearStops(farmCoords)[0];
  if (!from) return null;
  const drops = nearStops(kitchenCoords).filter((s) => s.name !== from.name && haversineKm(s.coords, from.coords) >= SHORTEST_KM).slice(0, 2);
  return drops.length ? { from, drops } : null;
}

// A kitchen can type its own place on the highway. Vehicles stay on the main road, so the stop is put exactly where the
// road passes that place. road: the way from the farmer's stop, as { geometry, distanceKm, durationMin }.
export const NEAR_ROAD_KM = 2.5;
export function placeOnRoad(way, coords) {
  const { offKm, alongKm } = locateOnRoute(way.geometry, coords);
  const total = locateOnRoute(way.geometry, way.geometry.at(-1)).alongKm || 1;
  const geometry = [way.geometry[0]];
  let left = alongKm;
  for (let i = 0; i < way.geometry.length - 1 && left > 0; i++) {
    const [a, b] = [way.geometry[i], way.geometry[i + 1]];
    const long = haversineKm(a, b);
    geometry.push(long <= left ? b : a.map((v, n) => Math.round((v + (b[n] - v) * (left / long)) * 1e5) / 1e5));
    left -= long;
  }
  const part = Math.min(1, alongKm / total);
  return { offKm: Math.round(offKm * 10) / 10, coords: geometry.at(-1), geometry, distanceKm: Math.round(way.distanceKm * part * 10) / 10, durationMin: Math.max(1, Math.round(way.durationMin * part)) };
}
export const farEnough = (from, coords) => haversineKm(from, coords) >= SHORTEST_KM;
// "khanapara, guwahati" is the stop Khanapara. Every other place keeps the name that the kitchen gave it.
export function placeName(typed) {
  const name = String(typed || '').split(',')[0].replace(/\s+/g, ' ').replace(/ ?(highway stop|highway|stop)$/i, '').trim().slice(0, 40);
  return STOPS.find((s) => s.name.toLowerCase() === name.toLowerCase())?.name || name.charAt(0).toUpperCase() + name.slice(1);
}

// Two drivers share the money: the fixed part is shared equally, the road by the km each one drives.
export function splitPay(fee, firstKm, secondKm, kg) {
  const all = fixed(kg) + road(firstKm + secondKm, kg);
  const total = Math.floor(fee * SHARE);
  const first = Math.round(total * ((fixed(kg) / 2 + road(firstKm, kg)) / all));
  return [first, total - first];
}

// When a vehicle is at a point of its road, if it leaves on time and keeps the usual speed.
export function timeAt(run, alongKm) {
  const total = locateOnRoute(run.route, run.route.at(-1)).alongKm || 1;
  return Math.round((run.leavesAt || Date.now()) + (Math.min(alongKm, total) / total) * (run.durationMin || 0) * 60_000);
}

// Looks for a second vehicle that takes over at a stop which both of them pass. Only used when nobody goes the whole way.
export function planHandover(first, others, load) {
  if (!load.highway || (load.sacks || 0) < FEWEST_SACKS_FOR_HANDOVER || fitsRun(first, load)) return null;
  const open = others.filter((r) => r.id !== first.id && r.riderId !== first.riderId && r.acceptsPooled !== false && ['open', 'active'].includes(r.status));
  if (open.some((r) => fitsRun(r, load))) return null;
  const found = [];
  for (const second of open) for (const stop of STOPS) {
    const legA = fitsRun(first, { ...load, destCoords: stop.coords });
    const legB = legA && fitsRun(second, { ...load, farmCoords: stop.coords });
    if (!legB || legB.pickAt < passedKm(second)) continue;
    const firstKm = legA.dropAt - legA.pickAt;
    const secondKm = legB.dropAt - legB.pickAt;
    if (firstKm < SHORTEST_KM / 2 || secondKm < SHORTEST_KM / 2) continue;
    const [there, here] = [timeAt(second, legB.pickAt), timeAt(first, legA.dropAt)];
    const waitMin = Math.round((there - here) / 60_000);
    if (waitMin < 0 || waitMin > MOST_WAIT_AT_HANDOVER) continue;
    found.push({ stop, second, legA, legB, waitMin, firstKm: Math.round(firstKm * 10) / 10, secondKm: Math.round(secondKm * 10) / 10, at: here, takenAt: there, dropAt: timeAt(second, legB.dropAt) });
  }
  // Short waiting comes first. Between stops with nearly the same wait, both drivers should get a part that is worth it.
  const shortest = Math.min(...found.map((f) => f.waitMin));
  const part = (f) => Math.min(f.firstKm, f.secondKm);
  return found.filter((f) => f.waitMin <= shortest + SIMILAR_WAIT).sort((a, b) => part(b) - part(a) || a.waitMin - b.waitMin)[0] || null;
}

// Assam's rule of August 2024 for goods in passenger buses: a licence, nothing on the roof, and at most a tenth of the loaded weight.
export const busGoodsKg = (ladenKg) => Math.floor((Number(ladenKg) || 0) * 0.1);
export const VEHICLE_NAMES = { tempo: 'tempo', van: 'pickup van', truck: 'truck', auto: 'cargo auto', car: 'car', bus: 'bus', bike: 'motorbike', scooter: 'scooter' };
