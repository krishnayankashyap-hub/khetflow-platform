// Orders: pricing, stock and every status change. All changes run inside a database transaction.
import crypto from 'node:crypto';
import process from 'node:process';
import { calculateDeliveryFee, calculatePooledFee, findOnMap, geocodeStrict, haversineKm, isValidCoords, normalizeCoords } from '../../shared/geoRouting.js';
import { calculateKhetScore } from '../../shared/khetScore.js';
import { farEnough, highwayFee, highwayFeeParts, NEAR_ROAD_KM, nearStops, placeName, placeOnRoad, stopNamed, stopsFor, stopText, timeAt } from '../../shared/highway.js';
import { findRoad } from './roads.js';
import { checkVehicle, runsOnTheRoad, withoutOrder } from './trips.js';
import { fitsRun, packRoute, unpackRoute } from '../../shared/milkRun.js';
import {
  checkMinimumOrder, checkTransition, farmerEarning, FARMER_RESPONSE_MINUTES, isWholeSacks, landedCost, LISTING_STATUS, nextPaymentState,
  normalizeOrder, ORDER_STATUS, payFor, PAYMENT_STATE, PAYMENT_WINDOW_MINUTES, PLATFORM_FEE_RATE, riderEarning as riderFee, SCHEMA_VERSION, suggestBiggerOrder
} from '../../shared/orderRules.js';
import { pinCoords } from '../../shared/places.js';
import { getMandi, mandiPerKg } from './mandi.js';
import { db, event, FieldValue, text, Timestamp, UserError } from './server.js';

const S = ORDER_STATUS;
const MAX_LINES = 20;
// Fresh produce does not ride further than this. A longer way means that the address was found in the wrong place.
const FARTHEST_KM = 500;
export const paymentsReady = () => Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);
export const paymentsTestMode = () => String(process.env.RAZORPAY_KEY_ID || '').startsWith('rzp_test_');

const orders = () => db().collection('orders');
const inMinutes = (m) => Timestamp.fromMillis(Date.now() + m * 60_000);
const code4 = () => String(crypto.randomInt(1000, 10000));
const driverShare = (fee) => Math.floor(fee * (1 - PLATFORM_FEE_RATE));

const MAP_HEADERS = { 'User-Agent': 'KhetFlow/1.0 (+https://khetflow.com)' };

// A place that was picked from the suggestions brings its exact spot. It counts only when it lies near the written
// address, so nobody gets a cheap delivery with a spot somewhere else.
const PIN_KM = 15;
export async function locate(address, what, pin = null) {
  const coords = await geocodeStrict(address, MAP_HEADERS);
  if (isValidCoords(pin)) {
    const spot = normalizeCoords(pin).map((n) => Math.round(n * 1e5) / 1e5);
    const fits = (c) => c && haversineKm(spot, c) <= PIN_KM;
    if (!coords || fits(coords) || fits(await findOnMap(address, MAP_HEADERS))) return spot;
  }
  if (!coords) throw new UserError(`We could not find ${what} on the map. Please add the area and city.`, 400, 'address');
  return coords;
}

function readLines(items) {
  if (!Array.isArray(items) || !items.length) throw new UserError('Your cart is empty.');
  if (items.length > MAX_LINES) throw new UserError(`Please order at most ${MAX_LINES} products at once.`);
  const seen = new Set();
  return items.map((i) => {
    const listingId = text(i?.listingId, 60);
    const kg = Math.round(Number(i?.kg) * 10) / 10;
    if (!/^[\w-]+$/.test(listingId) || seen.has(listingId)) throw new UserError('Your cart has a product twice. Please refresh.');
    if (!(kg > 0) || kg > 50_000) throw new UserError('Please enter a valid weight in kg.');
    seen.add(listingId);
    return { listingId, kg };
  });
}

function checkStock(snap, kg) {
  const l = snap.exists ? snap.data() : null;
  if (!l || (l.status && l.status !== LISTING_STATUS.ACTIVE) || !(Number(l.quantity) > 0)) {
    throw new UserError(`${l?.name || 'This product'} is sold out.`, 409, 'stock', { listingId: snap.id, available: 0 });
  }
  if (Number(l.quantity) < kg) {
    throw new UserError(`Only ${l.quantity} kg of ${l.name} is left.`, 409, 'stock', { listingId: snap.id, available: Number(l.quantity) });
  }
  if (!isWholeSacks(kg, l.sackKg)) throw new UserError(`${l.name} is sold in whole sacks of ${l.sackKg} kg.`, 400, 'sacks');
  if (!l.farmerId || !(Number(l.price) > 0)) throw new UserError(`${l.name} cannot be ordered right now.`, 409, 'stock');
  return l;
}

// The place on the highway that the kitchen typed, or what is wrong with it. The road to the stops around that place shows
// where the main road passes it.
async function typedStop(typed, pin, from, destCoords) {
  const name = placeName(typed);
  const awayKm = (coords) => Math.round(haversineKm(destCoords, coords) * 10) / 10;
  const known = stopNamed(name);
  const coords = known?.coords || pin || await findOnMap(typed, MAP_HEADERS);
  if (!coords) return { problem: `We could not find "${name}" on the map. Please add the area, for example "Lokhra, Guwahati".` };
  if (!farEnough(from.coords, coords)) return { problem: `${name} is next to the farmer's own stop. Please type a place nearer to you.` };
  if (known) return { stop: { name, coords, awayKm: awayKm(coords) } };
  const ends = nearStops(coords, 60).filter((s) => s.name !== from.name).slice(0, 3);
  if (!ends.length) return { problem: `${name} is not near the highway. Please type a place on the highway.` };
  const spots = (await Promise.all(ends.map((s) => findRoad([from.coords, s.coords])))).map((road) => ({ ...placeOnRoad(road, coords), source: road.source }));
  // Without the real road nobody can say whether the place lies on it.
  if (!spots.some((s) => s.source === 'osrm')) return { problem: 'We cannot check the road right now. Please try again in a minute.' };
  const best = spots.filter((s) => s.source === 'osrm').sort((a, b) => a.offKm - b.offKm)[0];
  if (best.offKm > NEAR_ROAD_KM) return { problem: `${name} is ${best.offKm} km away from the main road. Please type a place on the highway.` };
  return { stop: { name, coords: best.coords, awayKm: awayKm(best.coords), way: best } };
}

// The cheapest way: the farmer brings the sacks to a stop on the highway, the kitchen collects them at another one.
// The kitchen may type where. Until then, or when that place does not work, the nearest stops are used.
async function highwayOption({ farmCoords, destCoords, kg, produceValue, mandiAvg, soloFee, runs, collectAt, collectPin }) {
  const stops = stopsFor(farmCoords, destCoords);
  if (!stops) return null;
  const typed = collectAt ? await typedStop(collectAt, collectPin, stops.from, destCoords) : {};
  const priced = (list) => Promise.all(list.map(async (to) => {
    const way = to.way || await findRoad([stops.from.coords, to.coords]);
    const fee = highwayFee(way.distanceKm, kg);
    const next = runs.map((r) => ({ r, fit: fitsRun(r, { highway: true, farmCoords: stops.from.coords, destCoords: to.coords, kg }) })).filter((x) => x.fit)
      .map(({ r, fit }) => ({ vehicleType: r.vehicleType || '', at: timeAt(r, fit.pickAt), dropAt: timeAt(r, fit.dropAt) })).filter((x) => x.at > Date.now()).sort((a, b) => a.at - b.at)[0] || null;
    return { name: to.name, coords: to.coords, awayKm: to.awayKm, km: way.distanceKm, minutes: way.durationMin, routeText: way.source === 'osrm' ? packRoute(way.geometry) : '', fee, parts: highwayFeeParts(way.distanceKm, kg), next, landed: landedCost({ kg, produceValue, deliveryFee: fee, mandiPerKg: mandiAvg }) };
  }));
  const below = async (list) => (await priced(list)).filter((d) => d.fee < soloFee);
  let cheaper = typed.stop ? await below([typed.stop]) : [];
  if (typed.stop && !cheaper.length) typed.problem = `${typed.stop.name} is so far that it costs more than delivery to your door.`;
  if (!cheaper.length) cheaper = await below(stops.drops);
  return cheaper.length ? { from: { name: stops.from.name, coords: stops.from.coords, awayKm: stops.from.awayKm }, drops: cheaper, ...(typed.problem ? { problem: typed.problem } : {}) } : null;
}

// Works out price, distance, delivery fee and Milk Run options for each farm in the cart.
export async function quote({ items, address, pin, collectAt, collectPin }) {
  const lines = readLines(items);
  const place = text(address, 200);
  if (place.length < 5) throw new UserError('Please enter the full delivery address.', 400, 'address');
  const snaps = await db().getAll(...lines.map((l) => db().collection('listings').doc(l.listingId)));
  const farms = {};
  snaps.forEach((snap, i) => {
    const l = checkStock(snap, lines[i].kg);
    const farm = (farms[l.farmerId] ||= { farmerId: l.farmerId, farmName: l.farmName || 'Farm', farmerName: l.farmerName || '', farmAddress: l.farmLocation || '', items: [], stockKg: 0, ...(l.simulated ? { simulated: true } : {}) });
    farm.items.push({ listingId: snap.id, name: l.name, grade: l.grade === 'C' ? 'C' : 'B', ...(l.heapPass ? { heapPass: l.heapPass } : {}), ...(l.sackKg ? { sackKg: Number(l.sackKg) } : {}), ...(l.mix ? { mix: l.mix } : {}), pricePerKg: Number(l.price), kg: lines[i].kg });
    farm.stockKg += Number(l.quantity);
  });
  const [destCoords, mandi, onTheRoad, farmers] = await Promise.all([
    locate(place, 'the delivery address', pin),
    getMandi(place),
    runsOnTheRoad(),
    db().getAll(...Object.keys(farms).map((id) => db().collection('farmers').doc(id)))
  ]);
  const farmPin = (farm) => pinCoords(farmers.find((d) => d.id === farm.farmerId)?.data()?.pin, farm.farmAddress);
  const runs = onTheRoad.filter((r) => r.status === 'open' && r.acceptsPooled && r.departAt?.toMillis() > Date.now() + 30 * 60_000);

  const result = await Promise.all(Object.values(farms).map(async (farm) => {
    const farmCoords = await locate(farm.farmAddress, `${farm.farmName}'s address`, farmPin(farm));
    if (haversineKm(farmCoords, destCoords) > FARTHEST_KM) throw new UserError(`This address looks too far from ${farm.farmName}. Please write the area and the city, for example "Lalmati, Guwahati".`, 400, 'address');
    const route = await findRoad([farmCoords, destCoords]);
    const kg = Math.round(farm.items.reduce((s, i) => s + i.kg, 0) * 10) / 10;
    const produceValue = Math.round(farm.items.reduce((s, i) => s + i.kg * i.pricePerKg, 0) * 100) / 100;
    const soloFee = calculateDeliveryFee(route.distanceKm, kg);
    const mandiKnown = farm.items.map((i) => ({ kg: i.kg, rate: mandiPerKg(mandi, i.name) }));
    const mandiAvg = mandiKnown.every((m) => m.rate) ? mandiKnown.reduce((s, m) => s + m.kg * m.rate, 0) / kg : null;
    const options = runs.map((r) => {
      const fit = fitsRun(r, { farmCoords, destCoords, kg });
      return fit && { runId: r.id, departAt: r.departAt.toMillis(), vehicleType: r.vehicleType || '', from: r.fromName, to: r.toName, fee: calculatePooledFee(route.distanceKm, fit.detourKm, kg), ...fit, times: { pickup: timeAt(r, fit.pickAt), drop: timeAt(r, fit.dropAt) } };
    }).filter((o) => o && o.fee < soloFee).sort((a, b) => a.fee - b.fee);
    // Sample lots never take space in a real truck.
    const pool = farm.simulated ? null : options[0] || null;
    const highway = await highwayOption({ farmCoords, destCoords, kg, produceValue, mandiAvg, soloFee, runs: onTheRoad, collectAt: text(collectAt, 120), collectPin: isValidCoords(collectPin) ? normalizeCoords(collectPin) : null });
    return {
      ...farm, kg, produceValue, farmCoords, destCoords, distanceKm: route.distanceKm, durationMin: route.durationMin, distanceIsEstimate: route.source !== 'osrm', routeText: route.source === 'osrm' ? packRoute(route.geometry) : '',
      soloFee,
      minimum: checkMinimumOrder({ kg, value: produceValue, farmStockKg: farm.stockKg }),
      landed: landedCost({ kg, produceValue, deliveryFee: soloFee, mandiPerKg: mandiAvg }),
      bigger: suggestBiggerOrder({ kg, pricePerKg: produceValue / kg, mandiPerKg: mandiAvg, stockKg: farm.stockKg, feeFor: (n) => calculateDeliveryFee(route.distanceKm, n) }),
      highway,
      pool: pool && { ...pool, landed: landedCost({ kg, produceValue, deliveryFee: pool.fee, mandiPerKg: mandiAvg }) }
    };
  }));
  return { farms: result, address: place, mandi: { source: mandi.source, syncedAt: mandi.syncedAt, state: mandi.state } };
}

// Creates one order per farm. Stock is checked and reserved in the same transaction, so it cannot be oversold.
export async function placeOrders(actor, body) {
  const method = body.paymentMethod === 'online' ? 'online' : 'cod';
  if (method === 'online' && !paymentsReady()) throw new UserError('Online payment is not available yet. Please choose pay on delivery.', 503, 'payments');
  const phone = String(body.phone || '').replace(/\D/g, '').slice(-10);
  if (!/^[6-9]\d{9}$/.test(phone)) throw new UserError('Please enter a valid 10-digit mobile number.', 400, 'phone');
  const requestId = text(body.requestId, 60);
  if (!/^[\w-]{8,60}$/.test(requestId)) throw new UserError('Please refresh and try again.');
  const pooled = new Set(Array.isArray(body.pooledFarmers) ? body.pooledFarmers.map(String) : []);
  const byHighway = body.highway && typeof body.highway === 'object' ? body.highway : {};

  const onceRef = db().collection('order_requests').doc(`${actor.uid}_${requestId}`);
  const earlier = await onceRef.get();
  if (earlier.exists) return earlier.data().result;

  const q = await quote(body);
  if (method === 'online' && q.farms.some((f) => f.simulated)) throw new UserError('Sample lots can only be tried with pay on delivery.', 409, 'payments');
  const small = q.farms.find((f) => !f.minimum.ok);
  if (small) throw new UserError(`${small.farmName}: ${small.minimum.message}`, 400, 'minimum', { farmerId: small.farmerId });

  return db().runTransaction(async (tx) => {
    const once = await tx.get(onceRef);
    if (once.exists) return once.data().result;
    const all = q.farms.flatMap((f) => f.items);
    const refs = all.map((i) => db().collection('listings').doc(i.listingId));
    const snaps = await tx.getAll(...refs);
    const useHighway = q.farms.map((f) => {
      const name = byHighway[f.farmerId];
      const to = name && f.highway?.drops.find((d) => d.name === name);
      // Sacks never go to a place that the kitchen did not choose.
      if (name && f.highway?.problem) throw new UserError(f.highway.problem, 409, 'pool');
      if (name && !to) throw new UserError('Highway delivery is not possible for this address. Please check your cart.', 409, 'pool');
      return to ? { from: f.highway.from, to } : null;
    });
    const usePool = q.farms.map((f, i) => (!useHighway[i] && pooled.has(f.farmerId) && f.pool ? f.pool : null));
    const runIds = [...new Set(usePool.filter(Boolean).map((p) => p.runId))];
    const runSnaps = runIds.length ? await tx.getAll(...runIds.map((id) => db().collection('runs').doc(id))) : [];
    const runState = Object.fromEntries(runSnaps.map((s) => [s.id, { ref: s.ref, ...s.data(), loads: [...(s.data()?.loads || [])], orderIds: [...(s.data()?.orderIds || [])] }]));

    snaps.forEach((snap, i) => {
      const l = checkStock(snap, all[i].kg);
      if (Number(l.price) !== all[i].pricePerKg) throw new UserError(`The price of ${l.name} just changed to ₹${l.price}/kg. Please check your cart.`, 409, 'price');
    });

    const by = { role: 'business', name: actor.name };
    const checkoutRef = method === 'online' ? db().collection('checkouts').doc() : null;
    const created = [];
    q.farms.forEach((farm, fi) => {
      const ref = orders().doc();
      const pool = usePool[fi];
      const way = useHighway[fi];
      let run = null;
      if (pool) {
        run = runState[pool.runId];
        const load = { orderId: ref.id, farmCoords: farm.farmCoords, destCoords: farm.destCoords, kg: farm.kg };
        const fit = run?.status === 'open' && fitsRun({ ...run, route: unpackRoute(run.routeText) }, load);
        if (!fit) throw new UserError('The Milk Run space was just taken. Please check the new delivery price.', 409, 'pool');
        const stop = { farmName: farm.farmName, farmAddress: farm.farmAddress, businessName: actor.name, deliveryAddress: q.address, crop: farm.items.map((i) => i.name).join(', '), pay: driverShare(pool.fee) };
        run.loads.push({ ...load, ...stop, pickAt: fit.pickAt, dropAt: fit.dropAt, detourKm: fit.detourKm });
        run.orderIds.push(ref.id);
      }
      const deliveryFee = way ? way.to.fee : pool ? pool.fee : farm.soloFee;
      // On the highway the two stops are the places of this order. The real addresses are kept beside them.
      const places = way ? {
        farmCoords: way.from.coords, destCoords: way.to.coords, farmAddress: stopText(way.from), deliveryAddress: stopText(way.to), distanceKm: way.to.km, estimatedMinutes: way.to.minutes, routeText: way.to.routeText,
        highway: { from: way.from.name, to: way.to.name, farmKm: way.from.awayKm, kitchenKm: way.to.awayKm }, farmPlace: farm.farmAddress, kitchenPlace: q.address
      } : { farmCoords: farm.farmCoords, destCoords: farm.destCoords, farmAddress: farm.farmAddress, deliveryAddress: q.address, distanceKm: farm.distanceKm, estimatedMinutes: farm.durationMin, routeText: farm.routeText };
      const online = method === 'online';
      tx.set(ref, {
        schema: SCHEMA_VERSION,
        status: online ? S.AWAITING_PAYMENT : S.PLACED,
        dispatch: 'closed',
        businessId: actor.uid, businessName: actor.name,
        farmerId: farm.farmerId, farmerName: farm.farmerName, farmName: farm.farmName,
        riderId: '', riderName: '',
        ...places,
        items: farm.items, totalKg: farm.kg, produceValue: farm.produceValue, deliveryFee, soloFee: farm.soloFee, riderPay: driverShare(deliveryFee),
        ...(pool ? { times: { pickup: Timestamp.fromMillis(pool.times.pickup), drop: Timestamp.fromMillis(pool.times.drop) } } : {}),
        totalAmount: Math.round((farm.produceValue + deliveryFee) * 100) / 100,
        landed: landedCost({ kg: farm.kg, produceValue: farm.produceValue, deliveryFee, mandiPerKg: farm.landed.mandiPerKg }),
        payment: { method, state: online ? PAYMENT_STATE.UNPAID : PAYMENT_STATE.POD_PENDING, testMode: online && paymentsTestMode() },
        checkoutId: checkoutRef?.id || '',
        ...(farm.simulated ? { simulated: true } : {}),
        runId: pool ? pool.runId : '', pooled: Boolean(pool), pooledRiderId: run?.riderId || '',
        respondBy: inMinutes(online ? PAYMENT_WINDOW_MINUTES : FARMER_RESPONSE_MINUTES),
        events: [event('order_placed', by)],
        createdAt: Timestamp.now(), updatedAt: Timestamp.now()
      });
      // Codes prove who was really there: the rider must hear them from the farmer and the kitchen.
      tx.set(ref.collection('codes').doc('farmer'), { code: code4(), uid: farm.farmerId });
      tx.set(ref.collection('codes').doc('business'), { code: code4(), uid: actor.uid });
      tx.set(ref.collection('codes').doc('contacts'), { businessPhone: phone, farmerId: farm.farmerId, businessId: actor.uid });
      created.push({ id: ref.id, amount: Math.round((farm.produceValue + deliveryFee) * 100) / 100 });
    });

    snaps.forEach((snap, i) => {
      const left = Math.round((Number(snap.data().quantity) - all[i].kg) * 10) / 10;
      tx.update(snap.ref, { quantity: left, status: left > 0 ? LISTING_STATUS.ACTIVE : LISTING_STATUS.SOLD_OUT, updatedAt: Timestamp.now() });
    });
    Object.values(runState).forEach((r) => tx.update(r.ref, { loads: r.loads, orderIds: r.orderIds, updatedAt: Timestamp.now() }));
    const result = { orderIds: created.map((c) => c.id), checkoutId: checkoutRef?.id || '', amount: Math.round(created.reduce((s, c) => s + c.amount, 0) * 100) / 100 };
    if (checkoutRef) tx.set(checkoutRef, { businessId: actor.uid, orderIds: result.orderIds, amount: result.amount, state: 'created', testMode: paymentsTestMode(), createdAt: Timestamp.now() });
    tx.set(onceRef, { result, createdAt: Timestamp.now() });
    return result;
  });
}

const dropFromRun = (run, orderId) => ({ ...withoutOrder(run, orderId), updatedAt: Timestamp.now() });

const PICKUP_CHECKS = ['freshness', 'packaging', 'quantity', 'noticeable_damage', 'temperature_check', 'color_check', 'no_pests', 'labeling_correct'];

const MAX_CODE_TRIES = 8;

// Orders made before codes existed have none, so they are not blocked.
function checkCode(saved, typed, message, who) {
  if (!saved) return;
  if ((saved.tries || 0) >= MAX_CODE_TRIES) throw new UserError('Too many wrong codes. Please contact KhetFlow support.', 429, 'locked');
  if (String(typed || '').trim() !== saved.code) throw new UserError(message, 400, 'code', { who });
}

// Moves one order forward. actor.role must match the person's real relation to the order.
export async function stepOrder(actor, orderId, action, data = {}) {
  if (!/^[\w-]{6,60}$/.test(String(orderId || ''))) throw new UserError('Order not found.', 404);
  const ref = orders().doc(orderId);
  const change = db().runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new UserError('Order not found.', 404);
    const order = normalizeOrder(snap.data());
    const mine = { farmer: order.farmerId, business: order.businessId, rider: order.riderId }[actor.role];
    const openJob = action === 'rider_accept' && order.status === S.READY;
    const relay = order.relay || null;
    const takesOver = action === 'handover' && relay?.state === 'planned' && relay.second.riderId === actor.uid;
    if (action === 'handover' && !takesOver) throw new UserError('These sacks are not waiting for you.', 403);
    if (!['admin', 'system'].includes(actor.role) && !openJob && !takesOver && mine !== actor.uid) {
      if (action === 'rider_accept') throw new UserError('Another rider already took this job.', 409, 'taken');
      throw new UserError('This order belongs to someone else.', 403);
    }
    const check = checkTransition(order, action, actor.role);
    if (!check.ok) throw new UserError(check.error, 409, 'state');
    if (action === 'expire' && order.respondBy?.toMillis() > Date.now()) throw new UserError('There is still time left.', 409, 'early');
    // Too late to accept: the stock goes back instead.
    if (action === 'farmer_accept' && order.respondBy?.toMillis() < Date.now()) return true;

    // ---- reads first (Firestore requires it) ----
    const selfDelivery = actor.role === 'farmer' && order.selfDelivery;
    const listingRefs = check.restock ? order.items.filter((i) => i.listingId).map((i) => db().collection('listings').doc(i.listingId)) : [];
    const listingSnaps = listingRefs.length ? await tx.getAll(...listingRefs) : [];
    const runRef = order.runId ? db().collection('runs').doc(order.runId) : null;
    const run = runRef ? (await tx.get(runRef)).data() : null;
    // The other vehicle of a shared trip has to know when the plan changes.
    const secondRef = relay?.state === 'planned' && (check.restock || ['rider_release', 'handover', 'carry_on'].includes(action)) ? db().collection('runs').doc(relay.second.runId) : null;
    const secondRun = secondRef ? (await tx.get(secondRef)).data() : null;
    const codeOf = async (who) => (await tx.get(ref.collection('codes').doc(who))).data();
    const updates = { schema: SCHEMA_VERSION, status: check.to, respondBy: null, updatedAt: Timestamp.now() };
    if (order.legacy) Object.assign(updates, { items: order.items, totalKg: order.totalKg, produceValue: order.produceValue, payment: order.payment, farmerId: order.farmerId, legacy: true });
    const extraWrites = [];
    const by = { role: actor.role, name: actor.name };
    let note = {};

    if (action === 'payment_verified') {
      updates.payment = { ...order.payment, state: PAYMENT_STATE.ESCROW_LOCKED, razorpayPaymentId: data.paymentId, paidAt: Timestamp.now() };
      updates.respondBy = inMinutes(FARMER_RESPONSE_MINUTES);
    }
    if (action === 'mark_ready') {
      const farmer = (await tx.get(db().collection('farmers').doc(order.farmerId))).data() || {};
      // Sacks of a sample order never ring for real drivers.
      const self = Boolean(order.simulated || (data.selfDelivery && farmer.hasTransport));
      const runOpen = run && ['open', 'active'].includes(run.status);
      if (self || runOpen) {
        // A pooled order already has its truck, and a farmer with a vehicle may deliver it personally.
        const riderId = self ? actor.uid : run.riderId;
        const rider = self ? farmer : (await tx.get(db().collection('riders').doc(riderId))).data() || {};
        const contacts = await codeOf('contacts');
        Object.assign(updates, { status: S.ASSIGNED, riderId, riderName: self ? farmer.farmerName || actor.name : run.riderName, vehicleType: (self ? farmer.vehicleType : run.vehicleType) || '', riderPhone: rider.phone || '', selfDelivery: self, dispatch: 'closed', farmerPhone: farmer.farmerPhone || farmer.phone || '', businessPhone: contacts?.businessPhone || '' });
        extraWrites.push(event('rider_accept', { role: self ? 'farmer' : 'rider', name: updates.riderName }));
      } else updates.dispatch = 'open';
    }
    if (action === 'rider_accept') {
      const farmer = (await tx.get(db().collection('farmers').doc(order.farmerId))).data() || {};
      const contacts = await codeOf('contacts');
      if (actor.profile.isOnline === false) throw new UserError('Go online first to take jobs.', 409, 'offline');
      checkVehicle(actor.profile);
      if (actor.profile.vehicleType === 'bus' && !order.highway) throw new UserError('A bus stays on the main road and only takes sacks from highway stops.', 409, 'bus');
      Object.assign(updates, { riderId: actor.uid, riderName: actor.name, vehicleType: actor.profile.vehicleType || '', riderPhone: actor.profile.phone || '', dispatch: 'closed', farmerPhone: farmer.farmerPhone || farmer.phone || '', businessPhone: contacts?.businessPhone || order.businessPhone || '' });
    }
    if (action === 'rider_release') {
      Object.assign(updates, { riderId: '', riderName: '', riderPhone: '', dispatch: 'open', runId: '', selfDelivery: false, times: null, relay: null, relayRiders: [] });
      note = { reason: text(data.reason, 200) };
      if (order.selfDelivery) updates.selfDelivery = false;
    }
    if (action === 'pickup') {
      const code = await codeOf('farmer');
      if (!selfDelivery) checkCode(code, data.code, 'Wrong pickup code. Ask the farmer for the 4-digit code.', 'farmer');
      if (!PICKUP_CHECKS.every((k) => data.checklist?.[k] === true)) throw new UserError('Please finish the quality checklist.');
      const photos = (data.photos || []).slice(0, 4);
      if (!photos.length) throw new UserError('Please add at least one photo of the goods.');
      extraWrites.push({ evidence: 'pickup', photos, notes: text(data.notes, 500) });
    }
    if (action === 'handover') {
      checkCode(await codeOf('relay'), data.code, `Wrong code. Ask ${relay.first.riderName} for the 4-digit code.`, 'relay');
      if (data.checklist?.quantity !== true) throw new UserError('Please count the sacks first.');
      const photos = (data.photos || []).slice(0, 2);
      if (!photos.length) throw new UserError('Please take a photo of the sacks.');
      Object.assign(updates, { riderId: actor.uid, riderName: actor.name, vehicleType: actor.profile.vehicleType || '', riderPhone: actor.profile.phone || '', runId: relay.second.runId, relay: { ...relay, state: 'handed', at: Timestamp.now() } });
      extraWrites.push({ evidence: 'handover', photos, notes: '' });
      note = { place: relay.stop.name };
    }
    if (action === 'carry_on') {
      if (relay?.state !== 'planned') throw new UserError('Nobody else is planned for these sacks.', 409);
      Object.assign(updates, { relay: null, relayRiders: [], times: null });
      note = { reason: text(data.reason, 200) };
    }
    if (action === 'deliver') {
      const code = await codeOf('business');
      checkCode(code, data.code, 'Wrong delivery code. Ask the kitchen for the 4-digit code.', 'business');
      if (order.payment.method === 'cod') {
        if (data.collected !== true) throw new UserError(`Please collect ₹${order.totalAmount} and confirm it.`, 400, 'cash');
        note = { collected: order.totalAmount, mode: data.mode === 'upi' ? 'upi' : 'cash' };
        // The rider now holds KhetFlow's share of the money until it is handed over.
        const payee = order.selfDelivery ? 'farmers' : 'riders';
        const keeps = payFor(order, order.riderId) + (order.selfDelivery ? farmerEarning(order) : 0);
        if (!order.simulated) extraWrites.push({ cashDue: payee, amount: Math.round((order.totalAmount - keeps) * 100) / 100 });
      }
      if (data.photo) extraWrites.push({ evidence: 'delivery', photos: [data.photo], notes: '' });
    }
    if (action === 'confirm_receipt') {
      const farmerRef = db().collection('farmers').doc(order.farmerId);
      const farmer = (await tx.get(farmerRef)).data();
      const earned = farmerEarning(order);
      const crops = [...new Set([...(farmer?.stats?.crops || []), ...order.items.map((i) => i.name)])].slice(0, 60);
      const stats = { deliveries: (farmer?.stats?.deliveries || 0) + 1, earned: Math.round(((farmer?.stats?.earned || 0) + earned) * 100) / 100, crops };
      if (farmer) extraWrites.push({ ref: farmerRef, data: { stats, totalEarnings: stats.earned, khetScore: calculateKhetScore({ deliveries: stats.deliveries, earned: stats.earned, crops: crops.length }) } });
      const pay = payFor(order, order.riderId);
      // The first driver was not there when the money was collected, so KhetFlow pays that part.
      const first = relay?.state === 'handed' ? relay.first : null;
      if (first) extraWrites.push({ ref: db().collection('riders').doc(first.riderId), data: { totalEarnings: FieldValue.increment(first.pay), totalDeliveries: FieldValue.increment(1) } });
      if (order.riderId && !order.selfDelivery) extraWrites.push({ ref: db().collection('riders').doc(order.riderId), data: { totalEarnings: FieldValue.increment(pay), totalDeliveries: FieldValue.increment(1) } });
      extraWrites.push({ ref: db().collection('payouts').doc(orderId), data: { orderId, farmerId: order.farmerId, farmerName: order.farmerName || '', farmerAmount: earned, riderId: order.riderId || '', riderName: order.riderName || '', riderAmount: pay, method: order.payment.method, testMode: Boolean(order.payment.testMode), farmerState: order.payment.method === 'cod' && order.selfDelivery ? 'kept_from_cash' : 'due', riderState: order.payment.method === 'cod' ? 'kept_from_cash' : 'due', ...(first ? { firstRiderId: first.riderId, firstRiderName: first.riderName, firstRiderAmount: first.pay, firstRiderState: 'due' } : {}), createdAt: Timestamp.now() } });
      const rating = Number(data.rating);
      if (rating >= 1 && rating <= 5) updates.rating = Math.round(rating);
    }
    if (['cancel', 'admin_cancel', 'farmer_reject'].includes(action)) note = { reason: text(data.reason, 200) };

    // ---- writes ----
    if (!updates.payment) {
      const state = nextPaymentState(order.payment.state, action);
      if (state !== order.payment.state) updates.payment = { ...order.payment, state };
    }
    listingSnaps.forEach((s) => {
      if (!s.exists) return;
      const kg = order.items.find((i) => i.listingId === s.id)?.kg || 0;
      const l = s.data();
      const status = [LISTING_STATUS.REMOVED, LISTING_STATUS.PAUSED].includes(l.status) ? l.status : LISTING_STATUS.ACTIVE;
      tx.update(s.ref, { quantity: Math.round(((Number(l.quantity) || 0) + kg) * 10) / 10, status, updatedAt: Timestamp.now() });
    });
    if (check.restock) Object.assign(updates, { dispatch: 'closed' });
    if (run && (check.restock || action === 'rider_release')) tx.update(runRef, dropFromRun(run, orderId));
    if (secondRun && action !== 'handover') tx.update(secondRef, dropFromRun(secondRun, orderId));
    const doneIn = (r, ...types) => { const doneStops = [...new Set([...(r.doneStops || []), ...types.map((t) => `${orderId}:${t}`)])]; return { doneStops, status: doneStops.length >= (r.orderIds || []).length * 2 ? 'completed' : 'active', updatedAt: Timestamp.now() }; };
    if (action === 'handover') {
      if (run) tx.update(runRef, doneIn(run, 'drop'));
      if (secondRun) tx.update(secondRef, { ...doneIn(secondRun, 'pickup'), status: 'active' });
    }
    // The first driver goes on to the last stop, and gets the whole pay.
    if (run && action === 'carry_on') tx.update(runRef, { pathFor: '', updatedAt: Timestamp.now(), loads: run.loads.map((l) => (l.orderId === orderId ? { ...l, leg: 0, destCoords: order.destCoords, businessName: order.businessName, deliveryAddress: order.deliveryAddress, dropAt: Math.max(l.dropAt, 99_999), pay: riderFee(order), collect: order.payment.method === 'cod' ? order.totalAmount : 0 } : l)) });
    if (run && ['pickup', 'deliver'].includes(action)) {
      tx.update(runRef, doneIn(run, action === 'pickup' ? 'pickup' : 'drop'));
    }
    const events = [...(order.events || []), event(action, by, Object.fromEntries(Object.entries(note).filter(([, v]) => v)))];
    extraWrites.forEach((w) => {
      if (w.type) events.push(w);
      else if (w.evidence) tx.set(ref.collection('evidence').doc(w.evidence), { photos: w.photos, notes: w.notes, by: actor.uid, at: Timestamp.now() });
      else if (w.cashDue) tx.set(db().collection(w.cashDue).doc(order.riderId), { cashDue: FieldValue.increment(w.amount) }, { merge: true });
      else tx.set(w.ref, w.data, { merge: true });
    });
    updates.events = events;
    tx.update(ref, updates);
    return false;
  });
  const late = await change.catch(async (err) => {
    if (err.code === 'code' && err.extra?.who) await ref.collection('codes').doc(err.extra.who).update({ tries: FieldValue.increment(1) });
    throw err;
  });
  if (late) {
    await stepOrder({ uid: 'system', role: 'system', name: 'KhetFlow' }, orderId, 'expire');
    throw new UserError('The time to accept this order is over. The stock is back in your listing.', 409, 'late');
  }
  return { orderId };
}

// Gives back stock from orders nobody paid for or accepted in time. Runs with normal traffic, so no paid scheduler is needed.
export async function sweepExpired(limit = 10) {
  const snap = await orders().where('respondBy', '<', Timestamp.now()).limit(limit).get();
  const results = await Promise.allSettled(snap.docs.map((d) => stepOrder({ uid: 'system', role: 'system', name: 'KhetFlow' }, d.id, 'expire')));
  return results.filter((r) => r.status === 'fulfilled').length;
}

export { riderFee };
