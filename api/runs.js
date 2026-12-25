// Milk Runs: a driver's route, free space and the loads that fit it.
import crypto from 'node:crypto';
import { haversineKm, isValidCoords, normalizeCoords } from '../shared/geoRouting.js';
import { busGoodsKg, nearStops, planHandover, splitPay, stopText, timeAt } from '../shared/highway.js';
import { pinCoords } from '../shared/places.js';
import { DEFAULT_DETOUR_KM, fitsRun, locateOnRoute, matchLoad, nearbyLoads, otherRoutes, packRoute, planRun, runStops, spaceLeftKg } from '../shared/milkRun.js';
import { amountText, normalizeOrder, ORDER_STATUS, sackCount } from '../shared/orderRules.js';
import { locate, riderFee, stepOrder } from './_lib/orders.js';
import { findRoad } from './_lib/roads.js';
import { asRun, checkVehicle, runsOnTheRoad, vehicleMaxKg, withoutOrder } from './_lib/trips.js';
import { db, endpoint, number, photo, requireRole, spendDailyAllowance, text, Timestamp, UserError } from './_lib/server.js';

const runs = () => db().collection('runs');

const toLoad = (o) => ({
  orderId: o.id, farmCoords: o.farmCoords, destCoords: o.destCoords, kg: o.totalKg, crop: o.items.map((i) => i.name).join(', '), amount: o.items.length === 1 ? amountText(o.items[0]) : `${o.totalKg} kg`,
  farmName: o.farmName || 'Farm', farmAddress: o.farmAddress || '', businessName: o.businessName || 'Kitchen', deliveryAddress: o.deliveryAddress || '',
  distanceKm: o.distanceKm || 0, pay: riderFee(o), paymentMethod: o.payment?.method || 'cod', collect: o.payment?.method === 'cod' ? o.totalAmount : 0,
  highway: Boolean(o.highway), sacks: sackCount(o.items), fee: o.deliveryFee
});

async function openLoads() {
  const snap = await db().collection('orders').where('dispatch', '==', 'open').limit(150).get();
  return snap.docs.map((d) => normalizeOrder({ id: d.id, ...d.data() })).filter((o) => o.status === ORDER_STATUS.READY && o.farmCoords && o.destCoords && !o.runId).map(toLoad);
}

async function ownRun(actor, runId) {
  const ref = runs().doc(text(runId, 60) || '-');
  const data = (await ref.get()).data();
  if (data?.riderId !== actor.uid) throw new UserError('Milk Run not found.', 404);
  return { ref, run: asRun(ref.id, data) };
}

// Highway sacks that need a second vehicle, because nobody goes the whole way.
function handovers(run, loads, others) {
  return loads.flatMap((load) => {
    const plan = planHandover(run, others, load);
    if (!plan) return [];
    const [pay] = splitPay(load.fee, plan.firstKm, plan.secondKm, load.kg);
    return [{ ...load, destCoords: plan.stop.coords, businessName: plan.second.riderName, deliveryAddress: stopText(plan.stop), pickAt: plan.legA.pickAt, dropAt: plan.legA.dropAt, detourKm: 0, pay, collect: 0, relay: { stop: plan.stop.name, name: plan.second.riderName, vehicleType: plan.second.vehicleType || '', waitMin: plan.waitMin, km: plan.firstKm } }];
  });
}

function options(run, loads, others = []) {
  const plan = planRun(run, loads);
  return {
    loads: plan.chosen, tooHeavy: plan.tooHeavy, usedKg: plan.usedKg, spaceLeftKg: Math.max(0, Math.round((run.freeKg - plan.usedKg) * 10) / 10),
    pay: plan.chosen.reduce((s, l) => s + l.pay, 0),
    near: nearbyLoads(run, loads), handovers: handovers(run, loads, others),
    otherRoutes: plan.chosen.length || run.mainRoadOnly ? [] : otherRoutes(loads, run.fromCoords, run.freeKg)
  };
}

async function readTrip(actor, body) {
  const fromName = text(body.from, 120);
  const toName = text(body.to, 120);
  const max = vehicleMaxKg(actor.profile);
  const freeKg = number(body.freeKg, { min: 5, max: 15000, name: 'free space in kg' });
  if (freeKg > max) throw new UserError(`${actor.profile.vehicleType === 'bus' ? 'This bus' : `A ${actor.profile.vehicleType}`} can carry at most ${max} kg of goods. Please check the free space.`);
  // With "use my location" or a picked place the exact spot is known, so it is not looked up by name again.
  const spot = (coords) => (isValidCoords(coords) ? normalizeCoords(coords) : null);
  const [fromCoords, toCoords] = await Promise.all([spot(body.fromCoords) || locate(fromName, 'your start place'), spot(body.toCoords) || locate(toName, 'your end place')]);
  if (haversineKm(fromCoords, toCoords) < 1) throw new UserError('The start and end are the same place. Please check them.');
  const route = await findRoad([fromCoords, toCoords]);
  return { fromName, toName, freeKg, fromCoords, toCoords, maxDetourKm: number(body.maxDetourKm ?? DEFAULT_DETOUR_KM, { min: 1, max: 40, name: 'detour' }), distanceKm: route.distanceKm, durationMin: route.durationMin, routeText: packRoute(route.geometry), routeSource: route.source, mainRoadOnly: actor.profile.vehicleType === 'bus' || body.mainRoadOnly === true };
}

export default endpoint({
  // Shows what fits before the driver commits to anything.
  preview: async (user, body) => {
    const actor = await requireRole(user, 'rider');
    const [trip, loads, others] = await Promise.all([readTrip(actor, body), openLoads(), runsOnTheRoad()]);
    return { trip, ...options(asRun('', { ...trip, riderId: actor.uid, leavesAt: Number(body.departAt) || Date.now() }), loads, others) };
  },

  create: async (user, body) => {
    const actor = await requireRole(user, 'rider');
    checkVehicle(actor.profile);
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
    const [loads, others] = await Promise.all([openLoads(), runsOnTheRoad()]);
    return { ...options(run, loads, others), freeNowKg: spaceLeftKg(run) };
  },

  add: async (user, body) => {
    const actor = await requireRole(user, 'rider');
    const { ref, run: mine } = await ownRun(actor, body.runId);
    const orderRef = db().collection('orders').doc(text(body.orderId, 60) || '-');
    // If this vehicle does not go the whole way, a second one is looked for first.
    const early = normalizeOrder({ id: orderRef.id, ...((await orderRef.get()).data() || {}) });
    const needsSecond = Boolean(early.highway) && early.status === ORDER_STATUS.READY && !fitsRun(mine, toLoad(early));
    const secondPlan = needsSecond ? planHandover(mine, await runsOnTheRoad(), toLoad(early)) : null;
    const secondRef = secondPlan ? runs().doc(secondPlan.second.id) : null;
    const secondPhone = secondPlan ? (await db().collection('riders').doc(secondPlan.second.riderId).get()).data()?.phone || '' : '';
    // Space is reserved first, in both vehicles, then the job is taken. If someone else was faster, the space is given back.
    await db().runTransaction(async (tx) => {
      const [runSnap, orderSnap, secondSnap] = await tx.getAll(ref, orderRef, ...(secondRef ? [secondRef] : []));
      const run = asRun(ref.id, runSnap.data());
      const order = orderSnap.exists && normalizeOrder({ id: orderRef.id, ...orderSnap.data() });
      if (!['open', 'active'].includes(run.status)) throw new UserError('This Milk Run is closed.', 409);
      if (order?.status !== ORDER_STATUS.READY || order.runId) throw new UserError('Another rider already took this load.', 409, 'taken');
      const load = toLoad(order);
      const fit = fitsRun(run, load);
      const time = (ms) => Timestamp.fromMillis(ms);
      const now = { updatedAt: Timestamp.now() };
      if (fit) {
        tx.update(ref, { loads: [...run.loads, { ...load, pickAt: fit.pickAt, dropAt: fit.dropAt, detourKm: fit.detourKm }], orderIds: [...(run.orderIds || []), order.id], ...now });
        tx.update(orderRef, { runId: ref.id, times: { pickup: time(timeAt(run, fit.pickAt)), drop: time(timeAt(run, fit.dropAt)) } });
        return;
      }
      const plan = secondSnap?.exists ? planHandover(run, [asRun(secondSnap.id, secondSnap.data())], load) : null;
      if (!plan) throw new UserError(needsSecond ? 'No second vehicle is free for these sacks right now.' : matchLoad(run, load) ? 'There is not enough space for this load.' : 'This load is not on your route.', 409, 'space');
      const { second, stop } = plan;
      const [payFirst, paySecond] = splitPay(order.deliveryFee, plan.firstKm, plan.secondKm, load.kg);
      const place = { name: stop.name, coords: stop.coords };
      tx.update(ref, { loads: [...run.loads, { ...load, leg: 1, destCoords: stop.coords, businessName: second.riderName, deliveryAddress: stopText(stop), pickAt: plan.legA.pickAt, dropAt: plan.legA.dropAt, detourKm: 0, pay: payFirst, collect: 0 }], orderIds: [...(run.orderIds || []), order.id], ...now });
      tx.update(secondRef, { loads: [...second.loads, { ...load, leg: 2, farmCoords: stop.coords, farmName: actor.name, farmAddress: stopText(stop), pickAt: plan.legB.pickAt, dropAt: plan.legB.dropAt, detourKm: 0, pay: paySecond }], orderIds: [...(second.orderIds || []), order.id], ...now });
      tx.update(orderRef, {
        runId: ref.id, times: { pickup: time(timeAt(run, plan.legA.pickAt)), handover: time(plan.takenAt), drop: time(plan.dropAt) }, relayRiders: [actor.uid, second.riderId],
        relay: {
          state: 'planned', stop: place, waitMin: plan.waitMin,
          first: { riderId: actor.uid, riderName: actor.name, phone: actor.profile.phone || '', vehicleType: actor.profile.vehicleType || '', runId: ref.id, pay: payFirst, km: plan.firstKm },
          second: { riderId: second.riderId, riderName: second.riderName, phone: secondPhone, vehicleType: second.vehicleType || '', runId: second.id, pay: paySecond, km: plan.secondKm }
        }
      });
      tx.set(orderRef.collection('codes').doc('relay'), { code: String(crypto.randomInt(1000, 10000)), uid: actor.uid });
    });
    try {
      await stepOrder(actor, orderRef.id, 'rider_accept');
    } catch (err) {
      await db().runTransaction(async (tx) => {
        const snaps = await tx.getAll(ref, ...(secondRef ? [secondRef] : []));
        snaps.forEach((s) => tx.update(s.ref, withoutOrder(s.data(), orderRef.id)));
        tx.update(orderRef, { runId: '', times: null, relay: null, relayRiders: [] });
      });
      throw err;
    }
    return { runId: ref.id, handover: secondPlan ? { stop: secondPlan.stop.name, name: secondPlan.second.riderName } : null };
  },

  // A bus carries passengers. Its licence number, loaded weight and photo go to KhetFlow, and an admin looks at them.
  register_bus: async (user, body) => {
    const actor = await requireRole(user, 'rider');
    const licence = text(body.licence, 40);
    const vehicleNumber = text(body.vehicleNumber, 15).toUpperCase();
    const ladenKg = Math.round(number(body.ladenKg, { min: 2000, max: 25_000, name: 'loaded weight from the registration paper, in kg' }));
    const picture = photo(body.photo);
    if (licence.length < 4) throw new UserError('Please enter the licence number for carrying goods.');
    if (vehicleNumber.length < 6) throw new UserError('Please enter the number plate of the bus.');
    if (!picture) throw new UserError('Please take a photo of the bus, with its number plate.');
    if (body.noRoof !== true) throw new UserError('Please agree that no sacks go on the roof.');
    const now = Timestamp.now();
    await db().collection('bus_papers').doc(actor.uid).set({ uid: actor.uid, riderName: actor.name, licence, vehicleNumber, ladenKg, goodsKg: busGoodsKg(ladenKg), photo: picture, state: 'waiting', createdAt: now, updatedAt: now });
    await db().collection('riders').doc(actor.uid).set({ vehicleType: 'bus', vehicleNumber, busNumber: vehicleNumber, busLicence: licence, busGoodsKg: busGoodsKg(ladenKg), busCheck: 'waiting' }, { merge: true });
    return { goodsKg: busGoodsKg(ladenKg) };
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
    // Sacks that another driver brings are not in this vehicle yet.
    const later = (s) => s.data()?.relay?.state === 'planned' && s.data().relay.second.runId === ref.id;
    if (snaps.some((s) => s.data()?.status === ORDER_STATUS.PICKED_UP && s.data().riderId === actor.uid)) throw new UserError('Deliver the goods you are carrying first.', 409, 'carrying');
    await ref.update({ status: 'cancelled', updatedAt: Timestamp.now() });
    const desk = { uid: 'system', role: 'admin', name: 'KhetFlow' };
    for (const s of snaps) {
      // The first driver finishes alone if the sacks are on board already, or the sacks wait for another vehicle.
      if (later(s)) await stepOrder(desk, s.id, s.data().status === ORDER_STATUS.PICKED_UP ? 'carry_on' : 'rider_release', { reason: `${actor.name} cannot take over` });
      else if (s.data()?.status === ORDER_STATUS.ASSIGNED) await stepOrder(actor, s.id, 'rider_release', { reason: 'Milk Run cancelled' });
      else if (s.data()?.runId === ref.id) await s.ref.update({ runId: '', updatedAt: Timestamp.now() });
    }
    return {};
  },

  // For farmers: trucks with space that will pass their farm.
  near_farm: async (user, body) => {
    const actor = await requireRole(user, 'farmer');
    const place = text(body.place, 200) || actor.profile.location;
    const coords = await locate(place, 'your farm', pinCoords(actor.profile.pin, place));
    const stop = nearStops(coords)[0] || null;
    const trucks = (await runsOnTheRoad()).map((r) => {
      const atStop = stop && locateOnRoute(r.route, stop.coords);
      const passes = atStop && atStop.offKm < 1.2;
      const near = !r.mainRoadOnly && matchLoad(r, { farmCoords: coords, destCoords: r.toCoords });
      return (passes || near) && { id: r.id, from: r.fromName, to: r.toName, departAt: r.departAt.toMillis(), passAt: passes ? timeAt(r, atStop.alongKm) : 0, vehicleType: r.vehicleType, riderName: r.riderName, spaceLeftKg: spaceLeftKg(r), freeKg: r.freeKg, detourKm: near ? near.detourKm : 0 };
    }).filter((t) => t && t.spaceLeftKg > 0 && (t.passAt || t.departAt) > Date.now() - 5 * 60_000).sort((a, b) => (a.passAt || a.departAt) - (b.passAt || b.departAt));
    return { trucks, farm: coords, stop: stop && { name: stop.name, awayKm: stop.awayKm, coords: stop.coords } };
  }
});
