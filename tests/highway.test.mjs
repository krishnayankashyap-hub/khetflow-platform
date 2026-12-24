import assert from 'node:assert/strict';
import { before, test } from 'node:test';
import { busGoodsKg, highwayFee, highwayFeeParts, placeName, placeOnRoad, planHandover, splitPay, STOPS, stopNamed, stopsFor } from '../shared/highway.js';
import { payFor } from '../shared/orderRules.js';
import { call, CHECKLIST, codeFor, listing, ok, order, outside, people, PHOTO, requestId, store } from './helpers.mjs';

let p;
const BOKO = [25.9775, 91.234];
const JALUKBARI = [26.1555, 91.6625];
before(async () => {
  p = await people();
  outside.roads.highway = true;
  await (await store()).doc(`farmers/${p.farmer.uid}`).update({ location: 'Mirza, Assam' });
});

// 3 sacks from Mirza for a kitchen at Six Mile, collected at Khanapara.
async function highwayOrder(sacks = 3) {
  const l = await listing(p.farmer, { farmLocation: 'Mirza, Assam', sackKg: 50, quantity: 1000, initialQuantity: 1000 });
  const body = { items: [{ listingId: l.id, kg: sacks * 50 }], address: 'Six Mile, Guwahati' };
  const q = (await ok(p.kitchen, 'orders', { action: 'quote', ...body })).farms[0];
  const { orderIds } = await ok(p.kitchen, 'orders', { action: 'place', ...body, phone: '9000000002', paymentMethod: 'cod', requestId: requestId(), highway: { [p.farmer.uid]: 'Khanapara' } });
  await ok(p.farmer, 'orders', { action: 'farmer_accept', orderId: orderIds[0] });
  await ok(p.farmer, 'orders', { action: 'mark_ready', orderId: orderIds[0] });
  return { id: orderIds[0], q };
}
const trip = (over) => ({ from: 'Boko', to: 'Khanapara, Guwahati', fromCoords: BOKO, freeKg: 600, maxDetourKm: 6, departAt: Date.now() + 60_000, ...over });
const create = async (who, over) => (await ok(who, 'runs', { action: 'create', ...trip(over) })).runId;
const pickup = async (who, id) => ok(who, 'orders', { action: 'pickup', orderId: id, code: await codeFor(id, 'farmer'), checklist: CHECKLIST, photos: [PHOTO] });
const deliver = async (who, id) => ok(who, 'orders', { action: 'deliver', orderId: id, code: await codeFor(id, 'business'), collected: true, mode: 'cash' });
const rider = async (who) => (await (await store()).doc(`riders/${who.uid}`).get()).data();
const clear = async () => { const db = await store(); for (const c of ['runs', 'orders']) await Promise.all((await db.collection(c).get()).docs.map((d) => d.ref.delete())); };

test('handover: a short wait first, then the stop where both drivers get a fair part', () => {
  const along = (...names) => names.map((n) => stopNamed(n).coords);
  const now = Date.now();
  const first = { id: 'a', riderId: 'r1', status: 'open', loads: [], freeKg: 500, maxDetourKm: 6, route: along('Boko', 'Chaygaon', 'Mirza', 'Azara', 'Jalukbari', 'Khanapara'), durationMin: 90, leavesAt: now };
  const second = { id: 'b', riderId: 'r2', status: 'open', loads: [], freeKg: 500, maxDetourKm: 6, route: along('Jalukbari', 'Khanapara', 'Jorabat', 'Sonapur', 'Jagiroad', 'Raha', 'Nagaon'), durationMin: 150, leavesAt: now + 80 * 60_000 };
  const load = { orderId: 'o', highway: true, sacks: 4, kg: 100, farmCoords: stopNamed('Mirza').coords, destCoords: stopNamed('Nagaon').coords };
  // Jalukbari would also work, but the first driver would carry the sacks for only 15 km.
  const plan = planHandover(first, [second], load);
  assert.equal(plan.stop.name, 'Khanapara');
  assert.ok(plan.waitMin >= 0 && plan.waitMin <= 30 && plan.firstKm > 25);
  assert.equal(planHandover(first, [{ ...second, leavesAt: now + 180 * 60_000 }], load), null, 'nobody stands with the sacks for hours');
  assert.equal(planHandover(first, [{ ...second, leavesAt: now }], load), null, 'the second one has already passed');
  assert.equal(planHandover(first, [second], { ...load, sacks: 1 }), null, 'not for a single sack');
});

test('highway price: a fixed part and a part for each km, and split fairly', () => {
  assert.equal(highwayFee(55.5, 50), 93);
  assert.equal(highwayFee(55.5, 150), 180);
  assert.deepEqual(highwayFeeParts(55.5, 50), { fixed: 60, km: 55.5, perKm: 0.6 });
  assert.deepEqual(highwayFeeParts(72.6, 40), { fixed: 58, km: 72.6, perKm: 0.48 });
  for (const km of [9, 30, 80, 150]) assert.ok(highwayFee(km + 10, 50) > highwayFee(km, 50), 'more km always cost more');
  assert.ok(highwayFee(60, 300) < 2 * highwayFee(60, 150) + 1);
  const [a, b] = splitPay(122, 40.4, 21.2, 150);
  assert.equal(a + b, 109, '90% of what the kitchen paid');
  assert.ok(a > b && b > 30);
  assert.equal(new Set(STOPS.map((s) => s.name)).size, STOPS.length);
  assert.equal(stopsFor([26.0467, 91.386], [26.1355, 91.8042]).drops[0].name, 'Khanapara');
  assert.equal(stopsFor([27.5, 95], [26.1355, 91.8042]), null, 'no stop near this farm');
  assert.equal(busGoodsKg(16_200), 1620);
});

test('highway place: the stop is where the main road passes the typed place', () => {
  const way = { geometry: [[26, 91], [26, 91.5], [26, 92]], distanceKm: 100, durationMin: 100 };
  const spot = placeOnRoad(way, [26.01, 91.25]);
  assert.deepEqual(spot.coords, [26, 91.25]);
  assert.ok(Math.abs(spot.offKm - 1.1) < 0.1 && Math.abs(spot.distanceKm - 25) < 0.5 && Math.abs(spot.durationMin - 25) <= 1);
  assert.equal(spot.geometry.length, 2, 'the road ends at the stop');
  assert.ok(placeOnRoad(way, [26.3, 91.25]).offKm > 30);
  assert.deepEqual(['khanapara, Guwahati', 'Khanapara highway stop', 'lokhra  chowk, Guwahati'].map(placeName), ['Khanapara', 'Khanapara', 'Lokhra chowk']);
});

test('highway place: the kitchen types where it collects, and a bad place is explained', async () => {
  await clear();
  const l = await listing(p.farmer, { farmLocation: 'Mirza, Assam', sackKg: 50, quantity: 1000, initialQuantity: 1000 });
  const body = { items: [{ listingId: l.id, kg: 50 }], address: 'Six Mile, Guwahati' };
  const ask = async (collectAt) => (await ok(p.kitchen, 'orders', { action: 'quote', ...body, collectAt })).farms[0].highway;
  // Between Jalukbari and Khanapara, about 1 km beside the road, and one far away from it.
  const spots = { lokhra: { lat: '26.1300', lon: '91.7350' }, hilltop: { lat: '25.9000', lon: '91.7000' }, next: { lat: '26.0940', lon: '91.5400' } };
  outside.places = (q) => [spots[q.get('q').split(/[ ,]/)[0].toLowerCase()]].filter(Boolean);
  const way = await ask('lokhra, Guwahati');
  assert.deepEqual([way.drops.length, way.drops[0].name, way.problem], [1, 'Lokhra', undefined]);
  const near = (await ask('')).drops[0];
  assert.ok(way.drops[0].km < near.km && way.drops[0].fee < near.fee, 'a shorter way costs less');
  assert.equal((await ask('khanapara')).drops[0].name, 'Khanapara');
  for (const [typed, why] of [['Hilltop', /away from the main road/], ['Next door', /farmer's own stop/], ['Zzz', /could not find/]]) {
    const bad = await ask(typed);
    assert.match(bad.problem, why);
    assert.equal(bad.drops[0].name, near.name, 'the nearest stop still has a price');
  }
  const order_ = { action: 'place', ...body, phone: '9000000002', paymentMethod: 'cod', highway: { [p.farmer.uid]: 'Lokhra' } };
  assert.equal((await call(p.kitchen, 'orders', { ...order_, requestId: requestId() })).status, 409, 'not without the typed place');
  assert.equal((await call(p.kitchen, 'orders', { ...order_, collectAt: 'Hilltop', highway: { [p.farmer.uid]: near.name }, requestId: requestId() })).status, 409, 'never to another place than the typed one');
  const { orderIds } = await ok(p.kitchen, 'orders', { ...order_, collectAt: 'lokhra, Guwahati', requestId: requestId() });
  const o = await order(orderIds[0]);
  assert.deepEqual([o.deliveryAddress, o.highway.to, o.deliveryFee], ['Lokhra highway stop', 'Lokhra', way.drops[0].fee]);
  await ok(p.farmer, 'orders', { action: 'farmer_accept', orderId: orderIds[0] });
  await ok(p.farmer, 'orders', { action: 'mark_ready', orderId: orderIds[0] });
  const runId = await create(p.rider);
  assert.equal((await ok(p.rider, 'runs', { action: 'matches', runId })).loads.length, 1, 'a tempo that drives past can take it');
  await ok(p.rider, 'runs', { action: 'add', runId, orderId: orderIds[0] });
  outside.places = null;
});

test('highway: one tempo goes the whole way, and everyone knows the times', async () => {
  await clear();
  const { id, q } = await highwayOrder();
  const drop = q.highway.drops.find((d) => d.name === 'Khanapara');
  assert.ok(drop.fee < q.soloFee / 3, `${drop.fee} against ${q.soloFee}`);
  let o = await order(id);
  assert.deepEqual([o.farmAddress, o.deliveryAddress, o.deliveryFee], ['Mirza highway stop', 'Khanapara highway stop', drop.fee]);
  assert.equal(o.riderPay, Math.floor(drop.fee * 0.9));
  const runId = await create(p.rider);
  const seen = await ok(p.rider, 'runs', { action: 'matches', runId });
  assert.deepEqual([seen.loads.length, seen.loads[0].detourKm, seen.handovers.length], [1, 0, 0]);
  await ok(p.rider, 'runs', { action: 'add', runId, orderId: id });
  o = await order(id);
  assert.ok(o.times.pickup.toMillis() > Date.now() && o.times.drop.toMillis() > o.times.pickup.toMillis() + 10 * 60_000);
  assert.equal(o.relay ?? null, null);
  await pickup(p.rider, id);
  await deliver(p.rider, id);
  await ok(p.kitchen, 'orders', { action: 'confirm_receipt', orderId: id, rating: 5 });
  // KhetFlow keeps its share of the produce and of the delivery. Nothing is lost.
  const pay = (await (await store()).doc(`payouts/${id}`).get()).data();
  assert.ok(o.totalAmount - pay.farmerAmount - pay.riderAmount >= o.produceValue * 0.1);
  assert.equal((await (await store()).doc(`runs/${runId}`).get()).data().status, 'completed');
});

test('highway: two vehicles share a trip, both are booked first, and the pay is split', async () => {
  await clear();
  const { id } = await highwayOrder();
  const first = await create(p.rider, { to: 'Jalukbari, Guwahati' });
  // Nobody goes on from Jalukbari yet, so nothing is offered: sacks never wait on the road without a second vehicle.
  assert.deepEqual([(await ok(p.rider, 'runs', { action: 'matches', runId: first })).handovers.length, (await call(p.rider, 'runs', { action: 'add', runId: first, orderId: id })).status], [0, 409]);
  assert.equal((await order(id)).runId, '');
  const second = await create(p.rider2, { from: 'Jalukbari', fromCoords: JALUKBARI, departAt: Date.now() + 90 * 60_000 });
  const offer = (await ok(p.rider, 'runs', { action: 'matches', runId: first })).handovers[0];
  assert.deepEqual([offer.relay.stop, offer.relay.name], ['Jalukbari', 'Anil']);
  await ok(p.rider, 'runs', { action: 'add', runId: first, orderId: id });
  let o = await order(id);
  assert.deepEqual([o.riderId, o.relay.state, o.relay.second.riderId, o.relayRiders.length], [p.rider.uid, 'planned', p.rider2.uid, 2]);
  assert.equal(o.relay.first.pay + o.relay.second.pay, o.riderPay);
  assert.equal(o.relay.first.pay, offer.pay);
  assert.ok(o.times.handover.toMillis() < o.times.drop.toMillis());
  const db = await store();
  assert.equal((await db.doc(`runs/${second}`).get()).data().loads[0].leg, 2, 'space is kept in the second vehicle');
  // The breakdown handover must not run around the plan, and nobody can take over before pickup or without the code.
  assert.equal((await call(p.rider2, 'orders', { action: 'handover', orderId: id, code: await codeFor(id, 'relay'), checklist: CHECKLIST, photos: [PHOTO] })).status, 409);
  await pickup(p.rider, id);
  assert.equal((await call(p.rider, 'orders', { action: 'offer_transfer', orderId: id })).status, 409);
  assert.equal((await call(p.rider2, 'orders', { action: 'handover', orderId: id, code: '0000', checklist: CHECKLIST, photos: [PHOTO] })).body.code, 'code');
  assert.equal((await call(p.rider, 'orders', { action: 'handover', orderId: id, code: await codeFor(id, 'relay'), checklist: CHECKLIST, photos: [PHOTO] })).status, 403);
  await ok(p.rider2, 'orders', { action: 'handover', orderId: id, code: await codeFor(id, 'relay'), checklist: CHECKLIST, photos: [PHOTO] });
  o = await order(id);
  assert.deepEqual([o.riderId, o.riderName, o.runId, o.relay.state], [p.rider2.uid, 'Anil', second, 'handed']);
  assert.equal((await db.doc(`runs/${first}`).get()).data().status, 'completed');
  assert.equal((await call(p.rider, 'orders', { action: 'deliver', orderId: id, code: await codeFor(id, 'business'), collected: true })).status, 403, 'the first driver is out');
  const before = [await rider(p.rider), await rider(p.rider2)];
  await deliver(p.rider2, id);
  assert.equal((await rider(p.rider2)).cashDue - (before[1].cashDue || 0), o.totalAmount - o.relay.second.pay, 'the second driver keeps only their own part');
  await ok(p.kitchen, 'orders', { action: 'confirm_receipt', orderId: id, rating: 5 });
  assert.equal((await rider(p.rider)).totalEarnings - (before[0].totalEarnings || 0), o.relay.first.pay);
  assert.equal((await rider(p.rider2)).totalEarnings - (before[1].totalEarnings || 0), o.relay.second.pay);
  // KhetFlow pays the first driver, and the admin desk records it.
  const pay = (await db.doc(`payouts/${id}`).get()).data();
  assert.deepEqual([pay.firstRiderId, pay.firstRiderAmount, pay.firstRiderState, pay.riderState], [p.rider.uid, o.relay.first.pay, 'due', 'kept_from_cash']);
  await ok(p.admin, 'admin', { action: 'mark_paid', orderId: id, side: 'firstRider', reference: 'UPI123' });
  assert.equal((await db.doc(`payouts/${id}`).get()).data().firstRiderState, 'paid');
  assert.equal(payFor(o, p.rider.uid), o.relay.first.pay);
});

test('highway: the second vehicle drops out, or the farmer does not come', async () => {
  await clear();
  const { id } = await highwayOrder();
  const first = await create(p.rider, { to: 'Jalukbari, Guwahati' });
  const second = await create(p.rider2, { from: 'Jalukbari', fromCoords: JALUKBARI, departAt: Date.now() + 90 * 60_000 });
  await ok(p.rider, 'runs', { action: 'add', runId: first, orderId: id });
  // The farmer did not come: the sacks wait for the next vehicle, and both trips are free again.
  await ok(p.rider, 'orders', { action: 'rider_release', orderId: id, reason: 'The farmer did not come' });
  const db = await store();
  let o = await order(id);
  assert.deepEqual([o.status, o.dispatch, o.relay, o.runId], ['ready', 'open', null, '']);
  for (const r of [first, second]) assert.equal((await db.doc(`runs/${r}`).get()).data().loads.length, 0);
  await ok(p.rider, 'runs', { action: 'add', runId: first, orderId: id });
  await pickup(p.rider, id);
  // The second driver cancels while the sacks are on the road: the first one goes on and gets everything.
  await ok(p.rider2, 'runs', { action: 'cancel', runId: second });
  o = await order(id);
  assert.deepEqual([o.relay, o.riderId, o.status], [null, p.rider.uid, 'picked_up']);
  const load = (await db.doc(`runs/${first}`).get()).data().loads[0];
  assert.deepEqual([load.deliveryAddress, load.pay], ['Khanapara highway stop', o.riderPay]);
  const was = (await rider(p.rider)).totalEarnings || 0;
  await deliver(p.rider, id);
  await ok(p.kitchen, 'orders', { action: 'confirm_receipt', orderId: id });
  assert.equal((await rider(p.rider)).totalEarnings - was, o.riderPay);
});

test('bus: registers with licence and photo, waits for the admin, keeps to the main road', async () => {
  await clear();
  const db = await store();
  const { id } = await highwayOrder(2);
  await db.doc(`riders/${p.rider.uid}`).update({ vehicleType: 'bus', vehicleNumber: 'AS01AB1234' });
  assert.equal((await call(p.rider, 'runs', { action: 'create', ...trip() })).body.code, 'bus');
  const papers = { action: 'register_bus', licence: 'STA/2026/114', vehicleNumber: 'AS01AB1234', ladenKg: 16_200, photo: PHOTO, noRoof: true };
  for (const bad of [{ licence: '' }, { photo: '' }, { noRoof: false }, { ladenKg: 500 }]) assert.equal((await call(p.rider, 'runs', { ...papers, ...bad })).status, 400, JSON.stringify(bad));
  assert.equal((await ok(p.rider, 'runs', papers)).goodsKg, 1620);
  assert.equal((await call(p.rider, 'runs', { action: 'create', ...trip() })).body.code, 'bus', 'not checked yet');
  assert.equal((await call(p.rider, 'admin', { action: 'check_bus', uid: p.rider.uid, good: true })).status, 403);
  assert.equal((await call(p.admin, 'admin', { action: 'check_bus', uid: p.rider.uid, good: false })).status, 400, 'a refusal needs a reason');
  await ok(p.admin, 'admin', { action: 'check_bus', uid: p.rider.uid, good: true });
  assert.equal((await call(p.rider, 'runs', { action: 'create', ...trip({ freeKg: 1700 }) })).status, 400, 'more than a tenth of its weight');
  // A door delivery on the same road is not for a bus.
  const l = await listing(p.farmer, { farmLocation: 'Mirza, Assam', sackKg: 50, quantity: 500 });
  const door = (await ok(p.kitchen, 'orders', { action: 'place', items: [{ listingId: l.id, kg: 50 }], address: 'Six Mile, Guwahati', phone: '9000000002', paymentMethod: 'cod', requestId: requestId() })).orderIds[0];
  await ok(p.farmer, 'orders', { action: 'farmer_accept', orderId: door });
  await ok(p.farmer, 'orders', { action: 'mark_ready', orderId: door });
  assert.equal((await call(p.rider, 'orders', { action: 'rider_accept', orderId: door })).body.code, 'bus', 'not even as a single job');
  const runId = await create(p.rider, { freeKg: 400 });
  const seen = await ok(p.rider, 'runs', { action: 'matches', runId });
  assert.deepEqual([seen.loads.map((x) => x.orderId), seen.near.length], [[id], 0]);
  assert.equal((await call(p.rider, 'runs', { action: 'add', runId, orderId: door })).status, 409);
  await ok(p.rider, 'runs', { action: 'add', runId, orderId: id });
  const near = await ok(p.farmer, 'runs', { action: 'near_farm' });
  assert.deepEqual([near.stop.name, near.trucks[0].vehicleType, near.trucks[0].passAt > Date.now()], ['Mirza', 'bus', true]);
});
