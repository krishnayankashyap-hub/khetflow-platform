// What orders and Milk Runs both need to know about a trip and its vehicle.
import { busGoodsKg } from '../../shared/highway.js';
import { unpackRoute } from '../../shared/milkRun.js';
import { db, UserError } from './server.js';

const MAX_KG = { bike: 60, scooter: 60, auto: 500, tempo: 1500, van: 1500, car: 300, truck: 15000 };
export const vehicleMaxKg = (profile) => (profile.vehicleType === 'bus' ? Number(profile.busGoodsKg) || busGoodsKg(10_000) : MAX_KG[profile.vehicleType] || 15000);

// A bus carries passengers, so KhetFlow first looks at its licence and photo. Other vehicles need nothing extra.
export function checkVehicle(profile) {
  if (profile.vehicleType !== 'bus') return;
  if (profile.busCheck === 'ok' && profile.busNumber === profile.vehicleNumber) return;
  throw new UserError(profile.busCheck === 'waiting' ? 'KhetFlow is still checking the papers of this bus.' : 'Please register this bus first: its licence number and a photo.', 409, 'bus');
}

export const asRun = (id, r) => ({
  id, ...r, route: unpackRoute(r.routeText), loads: r.loads || [],
  leavesAt: (r.startedAt || r.departAt)?.toMillis?.() || Number(r.leavesAt) || Date.now()
});

// Trips that are planned or on the road now.
export async function runsOnTheRoad() {
  const snap = await db().collection('runs').where('status', 'in', ['open', 'active']).limit(80).get();
  return snap.docs.map((d) => asRun(d.id, d.data())).filter((r) => r.route.length > 1 && r.leavesAt > Date.now() - 12 * 3600_000);
}

export const withoutOrder = (run, orderId) => ({ loads: (run.loads || []).filter((l) => l.orderId !== orderId), orderIds: (run.orderIds || []).filter((id) => id !== orderId) });
