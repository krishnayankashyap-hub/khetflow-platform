// Real roads between places. A road that was found once is remembered, because the same farms and kitchens come back
// every day. That is faster, and it is kind to the free map services.
import { createHash } from 'node:crypto';
import { fetchRoadRoute, normalizeCoords, packRoute, unpackRoute } from '../../shared/geoRouting.js';
import { db, Timestamp } from './server.js';

const KEEP_MS = 180 * 86_400_000;

export async function findRoad(points) {
  const key = points.map((p) => normalizeCoords(p).map((n) => n.toFixed(4)).join()).join('|');
  const ref = db().collection('road_cache').doc(createHash('sha256').update(key).digest('hex').slice(0, 40));
  const known = await ref.get().then((s) => s.data(), () => null);
  if (known && Date.now() - known.at.toMillis() < KEEP_MS) return { distanceKm: known.distanceKm, durationMin: known.durationMin, geometry: unpackRoute(known.routeText), source: 'osrm' };
  const road = await fetchRoadRoute(points);
  if (road.source === 'osrm') await ref.set({ routeText: packRoute(road.geometry), distanceKm: road.distanceKm, durationMin: road.durationMin, at: Timestamp.now() }).catch(() => {});
  return road;
}
