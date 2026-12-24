import assert from 'node:assert/strict';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { before, test } from 'node:test';
import { call, CHECKLIST, codeFor, listing, ok, order, outside, people, PHOTO, place, store } from './helpers.mjs';
import { mandiBadge } from '../shared/mandiBadge.js';
import { peakLoadKg } from '../shared/milkRun.js';

process.env.SAMPLE_FILE = fileURLToPath(new URL('./fixtures/sample-trial.json', import.meta.url));
let p;
before(async () => { p = await people(); });

async function readyOrder(kg = 30, over = {}, listingOver = {}) {
  const l = await listing(p.farmer, listingOver);
  const r = await place(p.kitchen, l.id, kg, over);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const id = r.body.orderIds[0];
  await ok(p.farmer, 'orders', { action: 'farmer_accept', orderId: id });
  await ok(p.farmer, 'orders', { action: 'mark_ready', orderId: id });
  return id;
}
const trip = (over = {}) => ({ from: 'Mirza', to: 'Chandmari', freeKg: 100, departAt: Date.now() + 2 * 3600_000, maxDetourKm: 8, ...over });

test('milk run: matches loads on the way, respects space, offers plan B', async () => {
  const a = await readyOrder(60);
  const b = await readyOrder(60);
  const pre = await ok(p.rider, 'runs', { action: 'preview', ...trip() });
  const ids = pre.loads.map((l) => l.orderId);
  assert.equal(ids.filter((i) => [a, b].includes(i)).length, 1, 'only one 60 kg load fits in 100 kg');
  assert.ok(pre.tooHeavy.length >= 1);
  assert.ok(pre.usedKg <= 100);

  const back = await ok(p.rider, 'runs', { action: 'preview', ...trip({ from: 'Chandmari', to: 'Mirza' }) });
  assert.equal(back.loads.length, 0, 'loads going the other way are not offered');
  const away = await ok(p.rider, 'runs', { action: 'preview', ...trip({ from: 'Nagaon', to: 'Tezpur' }) });
  assert.equal(away.loads.length, 0);
  assert.ok(away.otherRoutes.length >= 1 && away.otherRoutes[0].pay > 0, 'plan B suggests another route');

  const { runId } = await ok(p.rider, 'runs', { action: 'create', ...trip() });
  assert.equal((await call(p.rider, 'runs', { action: 'create', ...trip() })).body.code, 'busy');
  await ok(p.rider, 'runs', { action: 'add', runId, orderId: a });
  assert.equal((await call(p.rider, 'runs', { action: 'add', runId, orderId: b })).body.code, 'space');
  assert.equal((await call(p.rider2, 'runs', { action: 'add', runId, orderId: b })).status, 404);
  assert.deepEqual([(await order(a)).status, (await order(a)).runId], ['assigned', runId]);
  await ok(p.rider, 'orders', { action: 'pickup', orderId: a, code: await codeFor(a, 'farmer'), checklist: CHECKLIST, photos: [PHOTO] });
  assert.equal((await call(p.rider, 'runs', { action: 'cancel', runId })).body.code, 'carrying');
  await ok(p.rider, 'orders', { action: 'deliver', orderId: a, code: await codeFor(a, 'business'), collected: true });
  const run = (await (await store()).doc(`runs/${runId}`).get()).data();
  assert.equal(run.status, 'completed');
});

test('milk run: cheaper pooled delivery reserves the space and falls back if cancelled', async () => {
  const { runId } = await ok(p.rider, 'runs', { action: 'create', ...trip({ freeKg: 80 }) });
  const trucks = (await ok(p.farmer, 'runs', { action: 'near_farm' })).trucks;
  assert.ok(trucks.some((t) => t.id === runId && t.spaceLeftKg === 80));
  const l = await listing(p.farmer);
  const q = (await ok(p.kitchen, 'orders', { action: 'quote', items: [{ listingId: l.id, kg: 50 }], address: 'Paltan Bazar, Guwahati' })).farms[0];
  assert.ok(q.pool && q.pool.fee < q.soloFee);
  const id = (await place(p.kitchen, l.id, 50, { pooledFarmers: [p.farmer.uid] })).body.orderIds[0];
  let o = await order(id);
  assert.deepEqual([o.pooled, o.runId, o.deliveryFee], [true, runId, q.pool.fee]);
  const second = (await ok(p.kitchen, 'orders', { action: 'quote', items: [{ listingId: l.id, kg: 50 }], address: 'Paltan Bazar, Guwahati' })).farms[0];
  assert.equal(second.pool, null, 'no space left for another 50 kg');
  await ok(p.farmer, 'orders', { action: 'farmer_accept', orderId: id });
  await ok(p.farmer, 'orders', { action: 'mark_ready', orderId: id });
  assert.deepEqual([(await order(id)).status, (await order(id)).riderId], ['assigned', p.rider.uid]);
  await ok(p.rider, 'runs', { action: 'cancel', runId });
  o = await order(id);
  assert.deepEqual([o.status, o.dispatch, o.runId], ['ready', 'open', '']);
});

test('truck space opens again after a drop', () => {
  assert.equal(peakLoadKg([{ pickAt: 0, dropAt: 5, kg: 60 }, { pickAt: 5, dropAt: 9, kg: 60 }]), 60);
  assert.equal(peakLoadKg([{ pickAt: 0, dropAt: 6, kg: 60 }, { pickAt: 5, dropAt: 9, kg: 60 }]), 120);
});

test('mandi: official prices per kg, cached, with an honest badge', async () => {
  const db = await store();
  const { getMandi } = await import('../api/_lib/mandi.js');
  let m = await getMandi('Guwahati, Assam');
  assert.equal(m.source, 'reference');
  assert.equal(mandiBadge(m).label, 'Reference rates');
  process.env.DATA_GOV_API_KEY = 'x';
  const row = (commodity, modal_price, market = 'Fancy Bazar', arrival_date = '23/12/2026') => ({ commodity, market, arrival_date, min_price: String(modal_price - 100), max_price: String(modal_price + 100), modal_price: String(modal_price) });
  outside.mandi = [row('Onion', 3000), row('Onion', 3400, 'Pamohi'), row('Onion', 9000, 'Old', '20/12/2026'), row('Bhindi(Ladies Finger)', 4200), row('Unknown thing', 1)];
  m = await getMandi('Assam');
  assert.deepEqual([m.source, m.rates.find((r) => r.key === 'onion').gradeA, m.rates.find((r) => r.key === 'okra').official, m.rates.find((r) => r.key === 'tomato').official], ['agmarknet', 32, true, false]);
  assert.equal(mandiBadge(m).live, true);
  outside.mandi = [row('Onion', 9900)];
  assert.equal((await getMandi('Assam')).rates.find((r) => r.key === 'onion').gradeA, 32, 'cached for 6 hours');
  outside.mandi = null;
  await db.doc('mandi_cache/Assam').update({ syncedAt: Date.now() - 9 * 3600_000, triedAt: 0 });
  m = await getMandi('Assam');
  assert.equal(m.rates.find((r) => r.key === 'onion').gradeA, 32, 'old official price is kept when the service is down');
  assert.deepEqual([mandiBadge(m).live, mandiBadge(m).label], [false, 'Agmarknet • Last synced 9h ago']);
  delete process.env.DATA_GOV_API_KEY;
});

test('complaints reach the admin, block payout, and are logged', async () => {
  const id = await readyOrder(30);
  assert.equal((await call(p.kitchen2, 'support', { action: 'create', category: 'quality', description: 'Half of the onions are rotten', orderId: id })).status, 404);
  const { complaintId } = await ok(p.kitchen, 'support', { action: 'create', category: 'quality', description: 'Half of the onions are rotten', orderId: id });
  assert.equal((await order(id)).complaintOpen, true);
  assert.equal((await call(p.kitchen, 'admin', { action: 'update_complaint', complaintId, status: 'resolved' })).status, 403);
  assert.equal((await call(p.admin, 'admin', { action: 'update_complaint', complaintId, status: 'resolved' })).status, 400, 'needs a written answer');
  await ok(p.admin, 'admin', { action: 'update_complaint', complaintId, status: 'resolved', message: 'Refund agreed with the farmer' });
  assert.equal((await order(id)).complaintOpen, false);
  const log = await (await store()).collection('audit_log').where('adminId', '==', p.admin.uid).get();
  assert.ok(log.size >= 1);
});

test('a paused account cannot trade', async () => {
  await ok(p.admin, 'admin', { action: 'set_account', role: 'business', uid: p.kitchen2.uid, suspended: true, reason: 'Fake orders' });
  const l = await listing(p.farmer);
  assert.equal((await place(p.kitchen2, l.id, 30)).body.code, 'suspended');
});

test('orders from the old app are upgraded and can be finished', async () => {
  const db = await store();
  const ref = db.collection('orders').doc();
  await ref.set({ businessId: p.kitchen.uid, farmerId: p.farmer.uid, items: [{ id: 'gone', name: 'Onion', grade: 'B', price: 20, cartQuantity: 30, farmerId: p.farmer.uid }], totalItems: 30, subTotal: 600, deliveryFee: 100, totalAmount: 700, paymentMethod: 'online', paymentStatus: 'paid', status: 'pending', readyForPickup: true, farmCoords: [26.12, 91.61], destCoords: [26.17, 91.75] });
  const r = await ok(p.admin, 'admin', { action: 'upgrade_old_data' });
  assert.ok(r.orders >= 1);
  const o = (await ref.get()).data();
  assert.deepEqual([o.status, o.dispatch, o.payment.state], ['ready', 'open', 'UNPAID'], 'old fake "paid" is not shown as money held');
  await ok(p.rider, 'orders', { action: 'rider_accept', orderId: ref.id });
  assert.equal((await ok(p.admin, 'admin', { action: 'upgrade_old_data' })).orders, 0);
});
test('nearby: counts real kitchens once, keeps the answer, and never invents one', async () => {
  outside.kitchens = null;
  assert.equal((await ok(p.farmer, 'nearby', { action: 'kitchens' })).kitchens, null, 'no answer from the map means no number');
  outside.kitchens = [71, 21];
  const first = await ok(p.farmer, 'nearby', { action: 'kitchens' });
  assert.deepEqual([first.kitchens, first.institutions, first.radiusKm], [71, 21, 8]);
  const asked = outside.mapAsked;
  outside.kitchens = [5, 5];
  assert.equal((await ok(p.farmer, 'nearby', { action: 'kitchens' })).kitchens, 71);
  assert.equal(outside.mapAsked, asked, 'the map is not asked again');
  assert.equal((await call(p.kitchen, 'nearby', { action: 'kitchens' })).status, 403);
});

test('simulated trial: only admins get it, and nothing is written to the database', async () => {
  const count = async () => (await (await store()).collection('orders').count().get()).data().count;
  const was = await count();
  for (const who of [p.farmer, p.kitchen, p.rider]) assert.equal((await call(who, 'admin', { action: 'simulated_trial' })).status, 403);
  const { trial } = await ok(p.admin, 'admin', { action: 'simulated_trial' });
  assert.ok([...trial.orders, ...trial.listings].every((x) => x.simulated === true));
  assert.equal(await count(), was);
});

test('sample lots: a whole order can be played, without a driver, a payment or real totals', async () => {
  const db = await store();
  assert.equal((await call(p.kitchen, 'admin', { action: 'set_samples', on: true })).status, 403);
  assert.equal((await ok(p.admin, 'admin', { action: 'set_samples', on: true })).lots, 1, 'sold out lots stay away');
  const lot = (await db.doc('listings/sample-1').get()).data();
  assert.deepEqual([lot.simulated, lot.sackKg, lot.quantity], [true, 50, 200]);
  const r = await place(p.kitchen, 'sample-1', 100);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const id = r.body.orderIds[0];
  let o = await order(id);
  assert.deepEqual([o.simulated, o.status, o.selfDelivery, o.dispatch, o.runId], [true, 'assigned', true, 'closed', ''], 'the farm answers by itself and no driver is asked');
  assert.equal((await db.doc('listings/sample-1').get()).data().quantity, 100);
  assert.notEqual((await place(p.kitchen, 'sample-1', 50, { paymentMethod: 'online' })).status, 200, 'no real money');
  assert.equal((await call(p.rider, 'orders', { action: 'sample_next', orderId: id })).status, 403);
  await ok(p.kitchen, 'orders', { action: 'sample_next', orderId: id });
  assert.equal((await order(id)).status, 'picked_up');
  await ok(p.kitchen, 'orders', { action: 'sample_next', orderId: id });
  await ok(p.kitchen, 'orders', { action: 'confirm_receipt', orderId: id, rating: 5 });
  o = await order(id);
  assert.equal(o.status, 'completed');
  assert.ok(!(await db.doc(`orders/${id}/evidence/pickup`).get()).exists);
  const pay = (await db.doc(`payouts/${id}`).get()).data();
  assert.ok(![pay.farmerState, pay.riderState].includes('due'), 'nobody has to be paid');
  // A real order cannot be pushed on this way.
  const real = await readyOrder();
  assert.equal((await call(p.kitchen, 'orders', { action: 'sample_next', orderId: real })).status, 403);
  await ok(p.admin, 'admin', { action: 'set_samples', on: false });
  assert.ok(!(await db.doc('listings/sample-1').get()).exists);
});

test('sample heap lot of a real farmer: the farmer answers and delivers, and no driver, cash or scan is touched', async () => {
  const db = await store();
  assert.equal((await call(p.farmer, 'admin', { action: 'give_sample', uid: p.farmer.uid })).status, 403);
  assert.equal((await ok(p.admin, 'admin', { action: 'give_sample', uid: p.farmer.uid })).sacks, 3);
  const lot = (await db.doc('listings/sample-own').get()).data();
  assert.deepEqual([lot.farmerId, lot.simulated, lot.heapPass, lot.mix.B, lot.quantity], [p.farmer.uid, true, 'sample-heap-own', 97, 150]);
  assert.equal((await ok(p.farmer, 'scan', { action: 'heap_current' })).pass, null, 'it is not a scan of this farmer');
  const id = (await place(p.kitchen, 'sample-own', 50)).body.orderIds[0];
  assert.equal((await order(id)).status, 'placed', 'it waits for the farmer');
  assert.equal((await call(p.kitchen, 'orders', { action: 'sample_next', orderId: id })).status, 409);
  const cash = (await db.doc(`farmers/${p.farmer.uid}`).get()).data().cashDue || 0;
  await ok(p.farmer, 'orders', { action: 'farmer_accept', orderId: id });
  await ok(p.farmer, 'orders', { action: 'mark_ready', orderId: id });
  const o = await order(id);
  assert.deepEqual([o.status, o.selfDelivery, o.dispatch, o.riderId], ['assigned', true, 'closed', p.farmer.uid], 'no driver is asked');
  await ok(p.farmer, 'orders', { action: 'farmer_pickup', orderId: id, checklist: CHECKLIST, photos: [PHOTO] });
  await ok(p.farmer, 'orders', { action: 'farmer_deliver', orderId: id, code: await codeFor(id, 'business'), collected: true, mode: 'cash' });
  await ok(p.kitchen, 'orders', { action: 'confirm_receipt', orderId: id, rating: 5 });
  assert.equal((await order(id)).status, 'completed');
  assert.equal((await db.doc(`farmers/${p.farmer.uid}`).get()).data().cashDue || 0, cash, 'nobody owes KhetFlow money for a sample');
  await ok(p.admin, 'admin', { action: 'set_samples', on: true });
  assert.ok((await db.doc('listings/sample-own').get()).exists, 'filling the shelves leaves it alone');
  await ok(p.admin, 'admin', { action: 'set_samples', on: false });
  assert.ok(!(await db.doc('listings/sample-own').get()).exists);
});
