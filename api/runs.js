// Milk Runs: a driver's route, free space and the loads that fit it.
import { haversineKm, isValidCoords, normalizeCoords } from '../shared/geoRouting.js';
import { DEFAULT_DETOUR_KM, fitsRun, matchLoad, nearbyLoads, otherRoutes, packRoute, planRun, runStops, spaceLeftKg, unpackRoute } from '../shared/milkRun.js';
import { amountText, normalizeOrder, ORDER_STATUS } from '../shared/orderRules.js';
import { locate, riderFee, stepOrder } from './_lib/orders.js';
import { findRoad } from './_lib/roads.js';
import { db, endpoint, number, requireRole, spendDailyAllowance, text, Timestamp, UserError } from './_lib/server.js';

const VEHICLE_MAX_KG = { bike: 60, scooter: 60, auto: 500, tempo: 1500, van: 1500, car: 300, truck: 15000, bus: 3000 };
const runs = () => db().collection('runs');

const toLoad = (o) => ({
  orderId: o.id, farmCoords: o.farmCoords, destCoords: o.destCoords, kg: o.totalKg, crop: o.items.map((i) => i.name).join(', '), amount: o.items.length === 1 ? amountText(o.items[0]) : `${o.totalKg} kg`,
  farmName: o.farmName || 'Farm', farmAddress: o.farmAddress || '', businessName: o.businessName || 'Kitchen', deliveryAddress: o.deliveryAddress || '',
  distanceKm: o.distanceKm || 0, pay: riderFee(o), paymentMethod: o.payment?.method || 'cod', collect: o.payment?.method === 'cod' ? o.totalAmount : 0
});

async function openLoads() {
  const snap = await db().collection('orders').where('dispatch', '==', 'open').limit(150).get();
  return snap.docs.map((d) => normalizeOrder({ id: d.id, ...d.data() })).filter((o) => o.status === ORDER_STATUS.READY && o.farmCoords && o.destCoords && !o.runId).map(toLoad);
}

const asRun = (id, r) => ({ id, ...r, route: unpackRoute(r.routeText), loads: r.loads || [] });

async function ownRun(actor, runId) {
  const ref = runs().doc(text(runId, 60) || '-');
  const data = (await ref.get()).data();
  if (data?.riderId !== actor.uid) throw new UserError('Milk Run not found.', 404);
  return { ref, run: asRun(ref.id, data) };
}

function options(run, loads) {
  const plan = planRun(run, loads);
  return {
    loads: plan.chosen, tooHeavy: plan.tooHeavy, usedKg: plan.usedKg, spaceLeftKg: Math.max(0, Math.round((run.freeKg - plan.usedKg) * 10) / 10),
    pay: plan.chosen.reduce((s, l) => s + l.pay, 0),
    near: nearbyLoads(run, loads),
    otherRoutes: plan.chosen.length ? [] : otherRoutes(loads, run.fromCoords, run.freeKg)
  };
}

async function readTrip(actor, body) {
  const fromName = text(body.from, 120);
  const toName = text(body.to, 120);
  const max = VEHICLE_MAX_KG[actor.profile.vehicleType] || 15000;
  const freeKg = number(body.freeKg, { min: 5, max: 15000, name: 'free space in kg' });
  if (freeKg > max) throw new UserError(`A ${actor.profile.vehicleType} can carry at most ${max} kg. Please check the free space.`);
  // With "use my location" the exact place is known, so it is not looked up by name again.
  const here = isValidCoords(body.fromCoords) ? normalizeCoords(body.fromCoords) : null;
  const [fromCoords, toCoords] = await Promise.all([here || locate(fromName, 'your start place'), locate(toName, 'your end place')]);
  if (haversineKm(fromCoords, toCoords) < 1) throw new UserError('The start and end are the same place. Please check them.');
  const route = await findRoad([fromCoords, toCoords]);
  return { fromName, toName, freeKg, fromCoords, toCoords, maxDetourKm: number(body.maxDetourKm ?? DEFAULT_DETOUR_KM, { min: 1, max: 40, name: 'detour' }), distanceKm: route.distanceKm, durationMin: route.durationMin, routeText: packRoute(route.geometry), routeSource: route.source };
}

export default endpoint({
  // Shows what fits before the driver commits to anything.
  preview: async (user, body) => {
    const trip = await readTrip(await requireRole(user, 'rider'), body);
    return { trip, ...options(asRun('', trip), await openLoads()) };
  },

  create: async (user, body) => {
    const actor = await requireRole(user, 'rider');
    const departMs = Number(body.departAt);
    if (!(departMs > Date.now() - 10 * 60_000) || departMs > Date.now() + 7 * 86400_000) throw new UserError('Please choose a start time in the next 7 days.');
    const trip = await readTrip(actor, body);
    const mine = await runs().where('riderId', '==', actor.uid).get();
    if (mine.docs.some((d) => ['open', 'active'].includes(d.data().status))) throw new UserError('Finish or cancel your current Milk Run first.', 409, 'busy');
    const ref = runs().doc();
    await ref.set({
      ...trip, riderId: actor.uid, riderName: actor.name, vehicleType: actor.profile.vehicleType || '', vehicleNumber: actor.profile.vehicleNumber || '',
      departAt: Timestamp.fromMillis(departMs), acceptsPooled: body.acceptsPooled !== false, status: 'open', loads: [], orderIds: [], doneStops: [], createdAt: Timestamp.now(), updatedAt: Timestamp.now()
    });
    return { runId: ref.id };
  },

  matches: async (user, body) => {
    const { run } = await ownRun(await requireRole(user, 'rider'), body.runId);
    return { ...options(run, await openLoads()), freeNowKg: spaceLeftKg(run) };
  },

  add: async (user, body) => {
    const actor = await requireRole(user, 'rider');
    const { ref } = await ownRun(actor, body.runId);
    const orderRef = db().collection('orders').doc(text(body.orderId, 60) || '-');
    // Space is reserved first, then the job is taken. If someone else was faster, the space is given back.
    await db().runTransaction(async (tx) => {
      const [runSnap, orderSnap] = await tx.getAll(ref, orderRef);
      const run = asRun(ref.id, runSnap.data());
      const order = orderSnap.exists && normalizeOrder({ id: orderRef.id, ...orderSnap.data() });
      if (!['open', 'active'].includes(run.status)) throw new UserError('This Milk Run is closed.', 409);
      if (order?.status !== ORDER_STATUS.READY || order.runId) throw new UserError('Another rider already took this load.', 409, 'taken');
      const load = toLoad(order);
      const fit = fitsRun(run, load);
      if (!fit) throw new UserError(matchLoad(run, load) ? 'There is not enough space for this load.' : 'This load is not on your route.', 409, 'space');
      tx.update(ref, { loads: [...run.loads, { ...load, pickAt: fit.pickAt, dropAt: fit.dropAt, detourKm: fit.detourKm }], orderIds: [...(run.orderIds || []), order.id], updatedAt: Timestamp.now() });
      tx.update(orderRef, { runId: ref.id });
    });
    try {
      await stepOrder(actor, orderRef.id, 'rider_accept');
    } catch (err) {
      await db().runTransaction(async (tx) => {
        const run = (await tx.get(ref)).data();
        tx.update(ref, { loads: run.loads.filter((l) => l.orderId !== orderRef.id), orderIds: run.orderIds.filter((i) => i !== orderRef.id) });
        tx.update(orderRef, { runId: '' });
      });
      throw err;
    }
    return { runId: ref.id };
  },

  // The road through the lots a driver is thinking of taking, before the trip starts.
  road: async (user, body) => {
    const actor = await requireRole(user, 'rider');
    const points = Array.isArray(body.points) ? body.points : [];
    if (points.length < 2 || points.length > 24 || !points.every(isValidCoords)) throw new UserError('This route could not be read.');
    await spendDailyAllowance(actor.uid, 'road', 300);
    const road = await findRoad(points);
    return { routeText: packRoute(road.geometry), distanceKm: road.distanceKm, durationMin: road.durationMin, sure: road.source === 'osrm' };
  },

  // Works out the road through every stop of a trip and saves it, so the driver's phone only has to draw it.
  // The app asks for it in the background after lots are added.
  path: async (user, body) => {
    const actor = await requireRole(user, 'rider');
    const { ref, run } = await ownRun(actor, body.runId);
    const pathFor = [...(run.orderIds || [])].sort().join();
    if (!run.loads.length || run.pathFor === pathFor) return { sure: true };
    await spendDailyAllowance(actor.uid, 'road', 300);
    const road = await findRoad([run.fromCoords, ...runStops(run.loads).map((s) => s.coords), run.toCoords]);
    if (road.source !== 'osrm') return { sure: false };
    await ref.update({ pathText: packRoute(road.geometry), pathKm: road.distanceKm, pathMin: road.durationMin, pathFor });
    return { sure: true };
  },

  start: async (user, body) => {
    const { ref, run } = await ownRun(await requireRole(user, 'rider'), body.runId);
    if (run.status !== 'open') throw new UserError('This Milk Run has already started.', 409);
    await ref.update({ status: 'active', startedAt: Timestamp.now(), updatedAt: Timestamp.now() });
    return {};
  },

  // Cancelling gives loads that are not picked up yet back to other riders.
  cancel: async (user, body) => {
    const actor = await requireRole(user, 'rider');
    const { ref, run } = await ownRun(actor, body.runId);
    if (!['open', 'active'].includes(run.status)) throw new UserError('This Milk Run is already closed.', 409);
    const snaps = run.orderIds?.length ? await db().getAll(...run.orderIds.map((id) => db().collection('orders').doc(id))) : [];
    if (snaps.some((s) => s.data()?.status === ORDER_STATUS.PICKED_UP)) throw new UserError('Deliver the goods you are carrying first.', 409, 'carrying');
    await ref.update({ status: 'cancelled', updatedAt: Timestamp.now() });
    for (const s of snaps) {
      if (s.data()?.status === ORDER_STATUS.ASSIGNED) await stepOrder(actor, s.id, 'rider_release', { reason: 'Milk Run cancelled' });
      else if (s.data()?.runId === ref.id) await s.ref.update({ runId: '', updatedAt: Timestamp.now() });
    }
    return {};
  },

  // For farmers: trucks with space that will pass their farm.
  near_farm: async (user, body) => {
    const actor = await requireRole(user, 'farmer');
    const coords = await locate(text(body.place, 120) || actor.profile.location, 'your farm');
    const snap = await runs().where('status', '==', 'open').limit(60).get();
    const trucks = snap.docs.map((d) => asRun(d.id, d.data())).map((r) => {
      const near = matchLoad(r, { farmCoords: coords, destCoords: r.toCoords });
      return near && { id: r.id, from: r.fromName, to: r.toName, departAt: r.departAt.toMillis(), vehicleType: r.vehicleType, riderName: r.riderName, spaceLeftKg: spaceLeftKg(r), freeKg: r.freeKg, detourKm: near.detourKm };
    }).filter((t) => t && t.spaceLeftKg > 0 && t.departAt > Date.now() - 3600_000).sort((a, b) => a.departAt - b.departAt);
    return { trucks };
  }
});
