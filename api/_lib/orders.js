// Orders: pricing, stock and every status change. All changes run inside a database transaction.
import crypto from 'node:crypto';
import process from 'node:process';
import { calculateDeliveryFee, calculatePooledFee, geocodeStrict } from '../../shared/geoRouting.js';
import { calculateKhetScore } from '../../shared/khetScore.js';
import { findRoad } from './roads.js';
import { fitsRun, packRoute, unpackRoute } from '../../shared/milkRun.js';
import {
  checkMinimumOrder, checkTransition, farmerEarning, FARMER_RESPONSE_MINUTES, isWholeSacks, landedCost, LISTING_STATUS, nextPaymentState,
  normalizeOrder, ORDER_STATUS, PAYMENT_STATE, PAYMENT_WINDOW_MINUTES, PLATFORM_FEE_RATE, SCHEMA_VERSION, suggestBiggerOrder
} from '../../shared/orderRules.js';
import { getMandi, mandiPerKg } from './mandi.js';
import { db, event, FieldValue, text, Timestamp, UserError } from './server.js';

const S = ORDER_STATUS;
const MAX_LINES = 20;
export const paymentsReady = () => Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);
export const paymentsTestMode = () => String(process.env.RAZORPAY_KEY_ID || '').startsWith('rzp_test_');

const orders = () => db().collection('orders');
const inMinutes = (m) => Timestamp.fromMillis(Date.now() + m * 60_000);
const code4 = () => String(crypto.randomInt(1000, 10000));
const riderFee = (order) => Math.floor((order.soloFee ?? order.deliveryFee) * (1 - PLATFORM_FEE_RATE));

const MAP_HEADERS = { 'User-Agent': 'KhetFlow/1.0 (+https://khetflow.com)' };

export async function locate(address, what) {
  const coords = await geocodeStrict(address, MAP_HEADERS);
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

// Works out price, distance, delivery fee and Milk Run options for each farm in the cart.
export async function quote({ items, address }) {
  const lines = readLines(items);
  const place = text(address, 200);
  if (place.length < 5) throw new UserError('Please enter the full delivery address.', 400, 'address');
  const snaps = await db().getAll(...lines.map((l) => db().collection('listings').doc(l.listingId)));
  const farms = {};
  snaps.forEach((snap, i) => {
    const l = checkStock(snap, lines[i].kg);
    const farm = (farms[l.farmerId] ||= { farmerId: l.farmerId, farmName: l.farmName || 'Farm', farmerName: l.farmerName || '', farmAddress: l.farmLocation || '', items: [], stockKg: 0 });
    farm.items.push({ listingId: snap.id, name: l.name, grade: l.grade === 'C' ? 'C' : 'B', ...(l.heapPass ? { heapPass: l.heapPass } : {}), ...(l.sackKg ? { sackKg: Number(l.sackKg) } : {}), ...(l.mix ? { mix: l.mix } : {}), pricePerKg: Number(l.price), kg: lines[i].kg });
    farm.stockKg += Number(l.quantity);
  });
  const [destCoords, mandi, runSnap] = await Promise.all([
    locate(place, 'the delivery address'),
    getMandi(place),
    db().collection('runs').where('status', '==', 'open').limit(50).get()
  ]);
  const runs = runSnap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((r) => r.acceptsPooled && r.departAt?.toMillis() > Date.now() + 30 * 60_000);

  const result = await Promise.all(Object.values(farms).map(async (farm) => {
    const farmCoords = await locate(farm.farmAddress, `${farm.farmName}'s address`);
    const route = await findRoad([farmCoords, destCoords]);
    const kg = Math.round(farm.items.reduce((s, i) => s + i.kg, 0) * 10) / 10;
    const produceValue = Math.round(farm.items.reduce((s, i) => s + i.kg * i.pricePerKg, 0) * 100) / 100;
    const soloFee = calculateDeliveryFee(route.distanceKm, kg);
    const mandiKnown = farm.items.map((i) => ({ kg: i.kg, rate: mandiPerKg(mandi, i.name) }));
    const mandiAvg = mandiKnown.every((m) => m.rate) ? mandiKnown.reduce((s, m) => s + m.kg * m.rate, 0) / kg : null;
    const options = runs.map((r) => {
      const fit = fitsRun({ route: unpackRoute(r.routeText), freeKg: r.freeKg, maxDetourKm: r.maxDetourKm, loads: r.loads || [] }, { farmCoords, destCoords, kg });
      return fit && { runId: r.id, departAt: r.departAt.toMillis(), vehicleType: r.vehicleType || '', from: r.fromName, to: r.toName, fee: calculatePooledFee(route.distanceKm, fit.detourKm, kg), ...fit };
    }).filter((o) => o && o.fee < soloFee).sort((a, b) => a.fee - b.fee);
    const pool = options[0] || null;
    return {
      ...farm, kg, produceValue, farmCoords, destCoords, distanceKm: route.distanceKm, durationMin: route.durationMin, distanceIsEstimate: route.source !== 'osrm', routeText: route.source === 'osrm' ? packRoute(route.geometry) : '',
      soloFee,
      minimum: checkMinimumOrder({ kg, value: produceValue, farmStockKg: farm.stockKg }),
      landed: landedCost({ kg, produceValue, deliveryFee: soloFee, mandiPerKg: mandiAvg }),
      bigger: suggestBiggerOrder({ kg, pricePerKg: produceValue / kg, mandiPerKg: mandiAvg, stockKg: farm.stockKg, feeFor: (n) => calculateDeliveryFee(route.distanceKm, n) }),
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

  const onceRef = db().collection('order_requests').doc(`${actor.uid}_${requestId}`);
  const earlier = await onceRef.get();
  if (earlier.exists) return earlier.data().result;

  const q = await quote(body);
  const small = q.farms.find((f) => !f.minimum.ok);
  if (small) throw new UserError(`${small.farmName}: ${small.minimum.message}`, 400, 'minimum', { farmerId: small.farmerId });

  return db().runTransaction(async (tx) => {
    const once = await tx.get(onceRef);
    if (once.exists) return once.data().result;
    const all = q.farms.flatMap((f) => f.items);
    const refs = all.map((i) => db().collection('listings').doc(i.listingId));
    const snaps = await tx.getAll(...refs);
    const usePool = q.farms.map((f) => (pooled.has(f.farmerId) && f.pool ? f.pool : null));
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
      let run = null;
      if (pool) {
        run = runState[pool.runId];
        const load = { orderId: ref.id, farmCoords: farm.farmCoords, destCoords: farm.destCoords, kg: farm.kg };
        const fit = run?.status === 'open' && fitsRun({ route: unpackRoute(run.routeText), freeKg: run.freeKg, maxDetourKm: run.maxDetourKm, loads: run.loads }, load);
        if (!fit) throw new UserError('The Milk Run space was just taken. Please check the new delivery price.', 409, 'pool');
        const stop = { farmName: farm.farmName, farmAddress: farm.farmAddress, businessName: actor.name, deliveryAddress: q.address, crop: farm.items.map((i) => i.name).join(', '), pay: Math.floor(farm.soloFee * (1 - PLATFORM_FEE_RATE)) };
        run.loads.push({ ...load, ...stop, pickAt: fit.pickAt, dropAt: fit.dropAt, detourKm: fit.detourKm });
        run.orderIds.push(ref.id);
      }
      const deliveryFee = pool ? pool.fee : farm.soloFee;
      const online = method === 'online';
      tx.set(ref, {
        schema: SCHEMA_VERSION,
        status: online ? S.AWAITING_PAYMENT : S.PLACED,
        dispatch: 'closed',
        businessId: actor.uid, businessName: actor.name, deliveryAddress: q.address,
        farmerId: farm.farmerId, farmerName: farm.farmerName, farmName: farm.farmName, farmAddress: farm.farmAddress,
        riderId: '', riderName: '',
        farmCoords: farm.farmCoords, destCoords: farm.destCoords, distanceKm: farm.distanceKm, estimatedMinutes: farm.durationMin, routeText: farm.routeText,
        items: farm.items, totalKg: farm.kg, produceValue: farm.produceValue, deliveryFee, soloFee: farm.soloFee,
        totalAmount: Math.round((farm.produceValue + deliveryFee) * 100) / 100,
        landed: landedCost({ kg: farm.kg, produceValue: farm.produceValue, deliveryFee, mandiPerKg: farm.landed.mandiPerKg }),
        payment: { method, state: online ? PAYMENT_STATE.UNPAID : PAYMENT_STATE.POD_PENDING, testMode: online && paymentsTestMode() },
        checkoutId: checkoutRef?.id || '',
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

function dropFromRun(run, orderId) {
  return { loads: (run.loads || []).filter((l) => l.orderId !== orderId), orderIds: (run.orderIds || []).filter((id) => id !== orderId), updatedAt: Timestamp.now() };
}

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
    if (!['admin', 'system'].includes(actor.role) && !openJob && mine !== actor.uid) {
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
      const self = Boolean(data.selfDelivery && farmer.hasTransport);
      const runOpen = run && ['open', 'active'].includes(run.status);
      if (self || runOpen) {
        // A pooled order already has its truck, and a farmer with a vehicle may deliver it personally.
        const riderId = self ? actor.uid : run.riderId;
        const rider = self ? farmer : (await tx.get(db().collection('riders').doc(riderId))).data() || {};
        const contacts = await codeOf('contacts');
        Object.assign(updates, { status: S.ASSIGNED, riderId, riderName: self ? farmer.farmerName || actor.name : run.riderName, riderPhone: rider.phone || '', selfDelivery: self, dispatch: 'closed', farmerPhone: farmer.farmerPhone || farmer.phone || '', businessPhone: contacts?.businessPhone || '' });
        extraWrites.push(event('rider_accept', { role: self ? 'farmer' : 'rider', name: updates.riderName }));
      } else updates.dispatch = 'open';
    }
    if (action === 'rider_accept') {
      const farmer = (await tx.get(db().collection('farmers').doc(order.farmerId))).data() || {};
      const contacts = await codeOf('contacts');
      if (actor.profile.isOnline === false) throw new UserError('Go online first to take jobs.', 409, 'offline');
      Object.assign(updates, { riderId: actor.uid, riderName: actor.name, riderPhone: actor.profile.phone || '', dispatch: 'closed', farmerPhone: farmer.farmerPhone || farmer.phone || '', businessPhone: contacts?.businessPhone || order.businessPhone || '' });
    }
    if (action === 'rider_release') {
      Object.assign(updates, { riderId: '', riderName: '', riderPhone: '', dispatch: 'open', runId: '', selfDelivery: false });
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
    if (action === 'deliver') {
      const code = await codeOf('business');
      checkCode(code, data.code, 'Wrong delivery code. Ask the kitchen for the 4-digit code.', 'business');
      if (order.payment.method === 'cod') {
        if (data.collected !== true) throw new UserError(`Please collect ₹${order.totalAmount} and confirm it.`, 400, 'cash');
        note = { collected: order.totalAmount, mode: data.mode === 'upi' ? 'upi' : 'cash' };
        // The rider now holds KhetFlow's share of the money until it is handed over.
        const payee = order.selfDelivery ? 'farmers' : 'riders';
        const keeps = riderFee(order) + (order.selfDelivery ? farmerEarning(order) : 0);
        extraWrites.push({ cashDue: payee, amount: Math.round((order.totalAmount - keeps) * 100) / 100 });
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
      const pay = riderFee(order);
      if (order.riderId && !order.selfDelivery) extraWrites.push({ ref: db().collection('riders').doc(order.riderId), data: { totalEarnings: FieldValue.increment(pay), totalDeliveries: FieldValue.increment(1) } });
      extraWrites.push({ ref: db().collection('payouts').doc(orderId), data: { orderId, farmerId: order.farmerId, farmerName: order.farmerName || '', farmerAmount: earned, riderId: order.riderId || '', riderName: order.riderName || '', riderAmount: pay, method: order.payment.method, testMode: Boolean(order.payment.testMode), farmerState: order.payment.method === 'cod' && order.selfDelivery ? 'kept_from_cash' : 'due', riderState: order.payment.method === 'cod' ? 'kept_from_cash' : 'due', createdAt: Timestamp.now() } });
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
    if (run && ['pickup', 'deliver'].includes(action)) {
      const doneStops = [...new Set([...(run.doneStops || []), `${orderId}:${action === 'pickup' ? 'pickup' : 'drop'}`])];
      tx.update(runRef, { doneStops, status: doneStops.length >= (run.orderIds || []).length * 2 ? 'completed' : 'active', updatedAt: Timestamp.now() });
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
