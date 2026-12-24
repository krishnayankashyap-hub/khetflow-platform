// Milk Run: a driver says where they are going and how much space is free. Loads that lie along the road,
// in the driving direction, are matched to that space.
import { haversineKm } from './geoRouting.js';

export { MAX_ROUTE_POINTS, packRoute, thinRoute, unpackRoute } from './geoRouting.js';

export const DEFAULT_DETOUR_KM = 6;

// Nearest place on the route: how far off the road it is, and how many km along the route.
export function locateOnRoute(route, point) {
  let best = { offKm: Infinity, alongKm: 0 };
  let along = 0;
  const kx = 111.32 * Math.cos((point[0] * Math.PI) / 180);
  const ky = 110.57;
  for (let i = 0; i < route.length - 1; i++) {
    const [a, b] = [route[i], route[i + 1]];
    const segKm = haversineKm(a, b);
    const vx = (b[1] - a[1]) * kx;
    const vy = (b[0] - a[0]) * ky;
    const px = (point[1] - a[1]) * kx;
    const py = (point[0] - a[0]) * ky;
    const len2 = vx * vx + vy * vy;
    const f = len2 ? Math.max(0, Math.min(1, (px * vx + py * vy) / len2)) : 0;
    const offKm = Math.hypot(px - f * vx, py - f * vy);
    if (offKm < best.offKm) best = { offKm, alongKm: along + f * segKm };
    along += segKm;
  }
  return best;
}

const ROAD_FACTOR = 1.3;
// A highway stop counts as passed when the road runs this close to it. Saved roads are a little simplified.
const ON_ROAD_KM = 1.2;

// How far along the road the truck is known to be: the last stop that is done.
export function passedKm({ loads = [], doneStops = [] }) {
  return Math.max(0, ...loads.flatMap((l) => [doneStops.includes(`${l.orderId}:pickup`) ? l.pickAt : 0, doneStops.includes(`${l.orderId}:drop`) ? l.dropAt : 0]));
}

// Returns null when the load is not on the way.
export function matchLoad(run, load) {
  const pick = locateOnRoute(run.route, load.farmCoords);
  const drop = locateOnRoute(run.route, load.destCoords);
  if (drop.alongKm - pick.alongKm < 0.3) return null;
  // The truck has already driven past this farm.
  if (pick.alongKm < passedKm(run) - 0.5) return null;
  // Highway sacks wait on the road itself. A vehicle that keeps to the main road takes nothing else.
  if (load.highway) return pick.offKm <= ON_ROAD_KM && drop.offKm <= ON_ROAD_KM ? { detourKm: 0, pickAt: pick.alongKm, dropAt: drop.alongKm } : null;
  if (run.mainRoadOnly) return null;
  const detourKm = Math.round((pick.offKm + drop.offKm) * 2 * ROAD_FACTOR * 10) / 10;
  if (detourKm > (run.maxDetourKm ?? DEFAULT_DETOUR_KM)) return null;
  return { detourKm, pickAt: pick.alongKm, dropAt: drop.alongKm };
}

// The heaviest the truck gets at any point. Space opens up again after each drop.
export function peakLoadKg(stops) {
  const moves = stops.flatMap((s) => [{ at: s.pickAt, kg: s.kg }, { at: s.dropAt, kg: -s.kg }]);
  moves.sort((a, b) => a.at - b.at || a.kg - b.kg);
  let now = 0;
  let peak = 0;
  moves.forEach((m) => { now += m.kg; peak = Math.max(peak, now); });
  return Math.round(peak * 10) / 10;
}

export const spaceLeftKg = (run) => Math.max(0, Math.round((run.freeKg - peakLoadKg(run.loads || [])) * 10) / 10);

export function fitsRun(run, load) {
  const match = matchLoad(run, load);
  if (!match) return null;
  const peak = peakLoadKg([...(run.loads || []), { ...match, kg: load.kg }]);
  return peak <= run.freeKg ? { ...match, peakKg: peak } : null;
}

// Best loads first: most pay for the least extra driving, stopping when the space is used.
export function planRun(run, loads) {
  const taken = [...(run.loads || [])];
  const ranked = loads
    .map((load) => ({ load, match: matchLoad(run, load) }))
    .filter((x) => x.match)
    .sort((a, b) => b.load.pay / (b.match.detourKm + 1) - a.load.pay / (a.match.detourKm + 1));
  const chosen = [];
  const tooHeavy = [];
  ranked.forEach(({ load, match }) => {
    const next = { ...match, kg: load.kg };
    if (peakLoadKg([...taken, next]) <= run.freeKg) {
      taken.push(next);
      chosen.push({ ...load, ...match });
    } else tooHeavy.push({ ...load, ...match });
  });
  return { chosen, tooHeavy, usedKg: peakLoadKg(taken) };
}

// Lots a little too far off the road for the driver's own limit. They are shown, but never chosen for the driver.
export function nearbyLoads(run, loads, reachKm = 30) {
  return loads
    .filter((l) => !l.highway && l.kg <= run.freeKg && !matchLoad(run, l))
    .map((l) => ({ ...l, ...matchLoad({ ...run, maxDetourKm: reachKm }, l) }))
    .filter((l) => l.detourKm !== undefined)
    .sort((a, b) => a.detourKm - b.detourKm)
    .slice(0, 8);
}

export function runStops(loads) {
  return loads
    .flatMap((l) => [
      { type: 'pickup', at: l.pickAt, orderId: l.orderId, place: l.farmName, address: l.farmAddress, coords: l.farmCoords, kg: l.kg, crop: l.crop, handover: l.leg === 2, highway: Boolean(l.highway) },
      { type: 'drop', at: l.dropAt, orderId: l.orderId, place: l.businessName, address: l.deliveryAddress, coords: l.destCoords, kg: l.kg, crop: l.crop, handover: l.leg === 1, highway: Boolean(l.highway) }
    ])
    .sort((a, b) => a.at - b.at || (a.type === 'pickup' ? -1 : 1));
}

// Plan B: when nothing is on the driver's route, group the open loads into other routes worth driving.
export function otherRoutes(loads, start, freeKg) {
  const groups = [];
  loads.filter((l) => l.kg <= freeKg && !l.highway).forEach((l) => {
    const group = groups.find((g) => haversineKm(g.from, l.farmCoords) < 6 && haversineKm(g.to, l.destCoords) < 6);
    if (group) group.loads.push(l);
    else groups.push({ from: l.farmCoords, to: l.destCoords, fromName: l.farmAddress, toName: l.deliveryAddress, loads: [l] });
  });
  return groups.map((g) => {
    let kg = 0;
    const loadsThatFit = g.loads.sort((a, b) => b.pay - a.pay).filter((l) => (kg + l.kg <= freeKg ? ((kg += l.kg), true) : false));
    const pay = loadsThatFit.reduce((s, l) => s + l.pay, 0);
    const emptyKm = Math.round(haversineKm(start, g.from) * ROAD_FACTOR * 10) / 10;
    const tripKm = Math.max(...loadsThatFit.map((l) => l.distanceKm));
    return { fromName: g.fromName, toName: g.toName, from: g.from, to: g.to, orderIds: loadsThatFit.map((l) => l.orderId), kg, pay, emptyKm, tripKm, payPerKm: Math.round((pay / Math.max(1, emptyKm + tripKm)) * 10) / 10 };
  }).sort((a, b) => b.payPerKm - a.payPerKm).slice(0, 5);
}
