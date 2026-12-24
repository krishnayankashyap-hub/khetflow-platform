import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import process from 'node:process';
import { before, test } from 'node:test';
import { call, CHECKLIST, codeFor, listing, ok, order, outside, people, PHOTO, place, requestId, store } from './helpers.mjs';
import { amountText, buildTimeline, gradeText, splitSacks, toSacks } from '../shared/orderRules.js';

let p;
before(async () => { p = await people(); });
const qty = async (ref) => { const d = (await ref.get()).data(); return [d.quantity, d.status]; };

async function toReady(id, farmer = p.farmer) {
  await ok(farmer, 'orders', { action: 'farmer_accept', orderId: id });
  await ok(farmer, 'orders', { action: 'mark_ready', orderId: id });
}
async function carry(id, rider = p.rider) {
  await ok(rider, 'orders', { action: 'pickup', orderId: id, code: await codeFor(id, 'farmer'), checklist: CHECKLIST, photos: [PHOTO] });
  await ok(rider, 'orders', { action: 'deliver', orderId: id, code: await codeFor(id, 'business'), collected: true });
}

test('pay on delivery: full journey, stock, codes, earnings and score', async () => {
  const l = await listing(p.farmer);
  const r = await place(p.kitchen, l.id, 60);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const id = r.body.orderIds[0];
  assert.deepEqual(await qty(l), [40, 'active']);
  let o = await order(id);
  assert.equal(o.status, 'placed');
  assert.equal(o.payment.state, 'POD_PENDING');
  assert.equal(JSON.stringify(o).includes('9000000002'), false, 'phone numbers stay hidden before a rider accepts');

  assert.equal((await call(p.kitchen, 'orders', { action: 'farmer_accept', orderId: id })).status, 403);
  assert.equal((await call(p.kitchen, 'orders', { action: 'confirm_receipt', orderId: id })).status, 409, 'cannot confirm before delivery');
  await toReady(id);
  await ok(p.rider, 'orders', { action: 'rider_accept', orderId: id });
  assert.equal((await call(p.rider2, 'orders', { action: 'rider_accept', orderId: id })).status, 409, 'second rider is refused');
  o = await order(id);
  assert.equal(o.businessPhone, '9000000002');

  const wrong = String((Number(await codeFor(id, 'farmer')) % 9000) + 1000 === Number(await codeFor(id, 'farmer')) ? 1001 : 1000);
  assert.equal((await call(p.rider, 'orders', { action: 'pickup', orderId: id, code: wrong === await codeFor(id, 'farmer') ? '9999' : wrong, checklist: CHECKLIST, photos: [PHOTO] })).body.code, 'code');
  assert.equal((await call(p.rider, 'orders', { action: 'pickup', orderId: id, code: await codeFor(id, 'farmer'), checklist: { ...CHECKLIST, no_pests: false }, photos: [PHOTO] })).status, 400);
  await ok(p.rider, 'orders', { action: 'pickup', orderId: id, code: await codeFor(id, 'farmer'), checklist: CHECKLIST, photos: [PHOTO] });
  assert.equal((await call(p.rider, 'orders', { action: 'deliver', orderId: id, code: await codeFor(id, 'business') })).body.code, 'cash', 'cash must be confirmed');
  await ok(p.rider, 'orders', { action: 'deliver', orderId: id, code: await codeFor(id, 'business'), collected: true });

  o = await order(id);
  assert.equal(o.payment.state, 'POD_COLLECTED');
  let steps = buildTimeline(o);
  assert.equal(steps.find((s) => s.key === 'confirm_receipt').done, false, '"Kitchen confirmed" stays off until the kitchen confirms');
  assert.equal(steps.some((s) => s.key === 'payment_verified'), false, 'no payment-held step on pay on delivery');

  await ok(p.kitchen, 'orders', { action: 'confirm_receipt', orderId: id, rating: 5 });
  o = await order(id);
  assert.equal(o.status, 'completed');
  assert.equal(o.payment.state, 'POD_CONFIRMED');
  assert.equal(buildTimeline(o).every((s) => s.done), true);
  const db = await store();
  const farmer = (await db.doc(`farmers/${p.farmer.uid}`).get()).data();
  assert.equal(farmer.totalEarnings, 60 * 18 * 0.9);
  assert.equal(farmer.khetScore, 335, '300 + 25 for one delivery + 10 for one crop');
  const rider = (await db.doc(`riders/${p.rider.uid}`).get()).data();
  assert.equal(rider.totalDeliveries, 1);
  assert.equal(rider.cashDue, Math.round((o.totalAmount - rider.totalEarnings) * 100) / 100);
  const payout = (await db.doc(`payouts/${id}`).get()).data();
  assert.equal(payout.farmerState, 'due');
  assert.equal((await call(p.kitchen, 'orders', { action: 'confirm_receipt', orderId: id })).status, 409, 'cannot confirm twice');
});

test('two buyers at the same moment can never oversell', async () => {
  const l = await listing(p.farmer);
  const all = await Promise.all(Array.from({ length: 6 }, (_, i) => place(i % 2 ? p.kitchen : p.kitchen2, l.id, 30)));
  assert.equal(all.filter((r) => r.status === 200).length, 3);
  assert.ok(all.filter((r) => r.status !== 200).every((r) => r.status === 409), JSON.stringify(all.map((r) => r.body)));
  assert.deepEqual(await qty(l), [10, 'active']);
});

test('buying the last kg marks the listing sold out, cancelling brings it back', async () => {
  const l = await listing(p.farmer, { quantity: 50 });
  const id = (await place(p.kitchen, l.id, 50)).body.orderIds[0];
  assert.deepEqual(await qty(l), [0, 'sold_out']);
  assert.equal((await place(p.kitchen2, l.id, 25)).body.code, 'stock');
  await ok(p.kitchen, 'orders', { action: 'cancel', orderId: id });
  assert.deepEqual(await qty(l), [50, 'active']);
  assert.equal((await order(id)).payment.state, 'VOID');
  assert.equal((await call(p.kitchen, 'orders', { action: 'cancel', orderId: id })).status, 409);
  assert.deepEqual(await qty(l), [50, 'active'], 'stock is returned only once');
});

test('pressing order twice makes one order', async () => {
  const l = await listing(p.farmer);
  const same = { requestId: requestId() };
  const [a, b] = await Promise.all([place(p.kitchen, l.id, 30, same), place(p.kitchen, l.id, 30, same)]);
  assert.deepEqual(a.body.orderIds, b.body.orderIds);
  assert.deepEqual(await qty(l), [70, 'active']);
});

test('minimum order, bad input and price from the server', async () => {
  const l = await listing(p.farmer);
  assert.equal((await place(p.kitchen, l.id, 5)).body.code, 'minimum');
  assert.equal((await place(p.kitchen, l.id, -5)).status, 400);
  assert.equal((await place(p.kitchen, l.id, 30, { phone: '12' })).body.code, 'phone');
  assert.equal((await place(p.kitchen, l.id, 30, { address: 'zzqqx nowhere' })).body.code, 'address');
  const small = await listing(p.farmer, { quantity: 8 });
  assert.equal((await place(p.kitchen, small.id, 8)).status, 200, 'all of a small lot may be bought');
  const r = await place(p.kitchen, l.id, 30, { items: [{ listingId: l.id, kg: 30, price: 1, pricePerKg: 1 }] });
  assert.equal((await order(r.body.orderIds[0])).produceValue, 540, 'the browser cannot set the price');
  assert.equal((await call(null, 'orders', { action: 'place' })).status, 401);
  assert.equal((await call(p.rider, 'orders', { action: 'place' })).status, 403);
  assert.equal((await call(p.kitchen, 'orders', { action: 'constructor' })).status, 400);
});

test('landed cost warns on small orders and suggests a better size', async () => {
  const l = await listing(p.farmer, { quantity: 200, price: 27 });
  const q = (await ok(p.kitchen, 'orders', { action: 'quote', items: [{ listingId: l.id, kg: 25 }], address: 'Paltan Bazar, Guwahati' })).farms[0];
  assert.ok(['near', 'high'].includes(q.landed.level), JSON.stringify(q.landed));
  assert.equal(q.landed.perKg, Math.round((q.landed.producePerKg + q.landed.deliveryPerKg) * 10) / 10);
  assert.ok(q.bigger.kg > 25 && q.bigger.perKg < q.landed.perKg);
  const cheap = await listing(p.farmer, { quantity: 200, price: 15 });
  const good = (await ok(p.kitchen, 'orders', { action: 'quote', items: [{ listingId: cheap.id, kg: 100 }], address: 'Paltan Bazar, Guwahati' })).farms[0];
  assert.deepEqual([good.landed.level, good.bigger], ['good', null], 'no nagging when the price is already good');
});

test('an order the farmer does not answer expires and returns the stock', async () => {
  const l = await listing(p.farmer);
  const id = (await place(p.kitchen, l.id, 40)).body.orderIds[0];
  const db = await store();
  await db.doc(`orders/${id}`).update({ respondBy: new Date(Date.now() - 1000) });
  const late = await call(p.farmer, 'orders', { action: 'farmer_accept', orderId: id });
  assert.equal(late.body.code, 'late');
  assert.equal((await order(id)).status, 'expired');
  assert.deepEqual(await qty(l), [100, 'active']);
  const id2 = (await place(p.kitchen, l.id, 40)).body.orderIds[0];
  await db.doc(`orders/${id2}`).update({ respondBy: new Date(Date.now() - 1000) });
  await ok(p.rider, 'orders', { action: 'sweep' });
  assert.equal((await order(id2)).status, 'expired');
  assert.deepEqual(await qty(l), [100, 'active']);
});

test('a farmer with a vehicle can deliver without a rider', async () => {
  const db = await store();
  await db.doc(`farmers/${p.farmer.uid}`).update({ hasTransport: true });
  const l = await listing(p.farmer);
  const id = (await place(p.kitchen, l.id, 30)).body.orderIds[0];
  await ok(p.farmer, 'orders', { action: 'farmer_accept', orderId: id });
  await ok(p.farmer, 'orders', { action: 'mark_ready', orderId: id, selfDelivery: true });
  await ok(p.farmer, 'orders', { action: 'farmer_pickup', orderId: id, checklist: CHECKLIST, photos: [PHOTO] });
  await ok(p.farmer, 'orders', { action: 'farmer_deliver', orderId: id, code: await codeFor(id, 'business'), collected: true });
  await ok(p.kitchen, 'orders', { action: 'confirm_receipt', orderId: id });
  assert.equal((await db.doc(`payouts/${id}`).get()).data().farmerState, 'kept_from_cash');
  await db.doc(`farmers/${p.farmer.uid}`).update({ hasTransport: false });
});

test('goods can be handed to another rider only with the code', async () => {
  const l = await listing(p.farmer);
  const id = (await place(p.kitchen, l.id, 30)).body.orderIds[0];
  await toReady(id);
  await ok(p.rider, 'orders', { action: 'rider_accept', orderId: id });
  await ok(p.rider, 'orders', { action: 'pickup', orderId: id, code: await codeFor(id, 'farmer'), checklist: CHECKLIST, photos: [PHOTO] });
  assert.equal((await call(p.rider2, 'orders', { action: 'accept_transfer', orderCode: id.slice(0, 8), code: '000000' })).status, 400);
  const { code } = await ok(p.rider, 'orders', { action: 'offer_transfer', orderId: id });
  await ok(p.rider2, 'orders', { action: 'accept_transfer', orderCode: id.slice(0, 8), code });
  assert.equal((await order(id)).riderId, p.rider2.uid);
  assert.equal((await call(p.rider, 'orders', { action: 'deliver', orderId: id })).status, 403);
});

test('guessing codes is locked after 8 tries', async () => {
  const l = await listing(p.farmer);
  const id = (await place(p.kitchen, l.id, 30)).body.orderIds[0];
  await toReady(id);
  await ok(p.rider, 'orders', { action: 'rider_accept', orderId: id });
  const right = await codeFor(id, 'farmer');
  const bad = right === '1111' ? '2222' : '1111';
  for (let i = 0; i < 8; i++) await call(p.rider, 'orders', { action: 'pickup', orderId: id, code: bad, checklist: CHECKLIST, photos: [PHOTO] });
  assert.equal((await call(p.rider, 'orders', { action: 'pickup', orderId: id, code: right, checklist: CHECKLIST, photos: [PHOTO] })).body.code, 'locked');
  await ok(p.admin, 'admin', { action: 'unlock_codes', orderId: id });
  await carry(id);
});

test('online payment: held only after a verified payment', async (t) => {
  const l = await listing(p.farmer);
  assert.equal((await place(p.kitchen, l.id, 30, { paymentMethod: 'online' })).body.code, 'payments', 'refused while no payment keys are set');
  Object.assign(process.env, { RAZORPAY_KEY_ID: 'rzp_test_x', RAZORPAY_KEY_SECRET: 'secret', RAZORPAY_WEBHOOK_SECRET: 'hook' });
  t.after(() => { delete process.env.RAZORPAY_KEY_ID; delete process.env.RAZORPAY_KEY_SECRET; });
  const sign = (m, s) => crypto.createHmac('sha256', s).update(m).digest('hex');

  const r = (await place(p.kitchen, l.id, 30, { paymentMethod: 'online' })).body;
  const id = r.orderIds[0];
  assert.equal((await order(id)).payment.state, 'UNPAID');
  assert.equal((await call(p.farmer, 'orders', { action: 'farmer_accept', orderId: id })).status, 409, 'farmer cannot start before payment');
  const s = await ok(p.kitchen, 'payments', { action: 'start', checkoutId: r.checkoutId });
  assert.equal(s.amount, Math.round(r.amount * 100));
  assert.equal((await call(p.kitchen2, 'payments', { action: 'start', checkoutId: r.checkoutId })).status, 404);
  assert.equal((await call(p.kitchen, 'payments', { action: 'verify', checkoutId: r.checkoutId, razorpay_payment_id: 'pay_1', razorpay_signature: 'fake' })).body.code, 'signature');
  outside.payments.pay_1 = { order_id: s.razorpayOrderId, amount: 100, currency: 'INR', status: 'captured' };
  const good = { action: 'verify', checkoutId: r.checkoutId, razorpay_payment_id: 'pay_1', razorpay_signature: sign(`${s.razorpayOrderId}|pay_1`, 'secret') };
  assert.equal((await call(p.kitchen, 'payments', good)).body.code, 'mismatch', 'a smaller amount is refused');
  assert.equal((await order(id)).payment.state, 'UNPAID');
  outside.payments.pay_1.amount = s.amount;
  await ok(p.kitchen, 'payments', good);
  await ok(p.kitchen, 'payments', good);
  let o = await order(id);
  assert.deepEqual([o.status, o.payment.state, o.payment.testMode], ['placed', 'ESCROW_LOCKED', true]);
  await toReady(id);
  await ok(p.rider, 'orders', { action: 'rider_accept', orderId: id });
  await carry(id);
  await ok(p.kitchen, 'orders', { action: 'confirm_receipt', orderId: id });
  assert.equal((await order(id)).payment.state, 'RELEASE_DUE');
  await ok(p.admin, 'admin', { action: 'mark_paid', orderId: id, side: 'farmer', reference: 'UTR1234' });
  await ok(p.admin, 'admin', { action: 'mark_paid', orderId: id, side: 'rider', reference: 'UTR1235' });
  assert.equal((await order(id)).payment.state, 'RELEASED');

  // Money that arrives after the order expired must be refunded, through the webhook too.
  const r2 = (await place(p.kitchen, l.id, 30, { paymentMethod: 'online' })).body;
  const s2 = await ok(p.kitchen, 'payments', { action: 'start', checkoutId: r2.checkoutId });
  const db = await store();
  await db.doc(`orders/${r2.orderIds[0]}`).update({ respondBy: new Date(Date.now() - 1000) });
  await ok(p.rider, 'orders', { action: 'sweep' });
  outside.payments.pay_2 = { order_id: s2.razorpayOrderId, amount: s2.amount, currency: 'INR', status: 'captured' };
  const { POST } = await import('../api/razorpay-webhook.js');
  const raw = JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: { id: 'pay_2', notes: { checkoutId: r2.checkoutId } } } } });
  const hook = (sig) => POST(new Request('http://x/', { method: 'POST', body: raw, headers: { 'x-razorpay-signature': sig } }));
  assert.equal((await hook('bad')).status, 400);
  assert.equal((await hook(sign(raw, 'hook'))).status, 200);
  o = await order(r2.orderIds[0]);
  assert.deepEqual([o.status, o.payment.state], ['expired', 'REFUND_DUE']);
  const twice = await Promise.all([1, 2].map(() => call(p.admin, 'admin', { action: 'refund', orderId: r2.orderIds[0], reason: 'Paid after time was over' })));
  assert.equal(twice.filter((x) => x.status === 200).length, 1);
  assert.equal(outside.refunds.length, 1, 'refunded exactly once');
});

test('a heap in sacks: whole sacks only, the shares follow the order to the end, and no topping up', async () => {
  const mix = { B: 90, C: 6, R: 4 };
  const l = await listing(p.farmer, { quantity: 500, initialQuantity: 500, price: 17, sackKg: 50, mix, heapPass: 'pass1' });
  for (const kg of [25, 60, 125]) assert.equal((await place(p.kitchen, l.id, kg)).body.code, 'sacks', `${kg} kg`);
  const r = await place(p.kitchen, l.id, 150);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const id = r.body.orderIds[0];
  assert.deepEqual(await qty(l), [350, 'active']);
  const [item] = (await order(id)).items;
  assert.deepEqual([item.sackKg, item.mix, item.heapPass, amountText(item), gradeText(item)], [50, mix, 'pass1', '3 sacks (150 kg)', '90% Grade B, 6% Grade C, 4% reject']);
  const top = await call(p.farmer, 'orders', { action: 'restock', listingId: l.id, kg: 50 });
  assert.equal(top.status, 409, 'unchecked produce cannot be added to a checked heap');
  await toReady(id);
  await ok(p.rider, 'orders', { action: 'rider_accept', orderId: id });
  await carry(id);
  await ok(p.kitchen, 'orders', { action: 'confirm_receipt', orderId: id, rating: 5 });
  assert.equal((await order(id)).status, 'completed');
});

test('sorted sacks have no shares, and can be bought and topped up in whole sacks', async () => {
  const l = await listing(p.farmer, { quantity: 100, initialQuantity: 100, sackKg: 20 });
  const r = await place(p.kitchen, l.id, 40);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const [item] = (await order(r.body.orderIds[0])).items;
  assert.deepEqual([item.sackKg, 'mix' in item, gradeText(item)], [20, false, 'Grade B']);
  assert.equal((await call(p.farmer, 'orders', { action: 'restock', listingId: l.id, kg: 30 })).status, 400);
  await ok(p.farmer, 'orders', { action: 'restock', listingId: l.id, kg: 40 });
  assert.deepEqual(await qty(l), [100, 'active']);
});

test('sack helpers round to whole sacks and never pass the stock', () => {
  assert.deepEqual([[200, 50], [90, 50], [40, 50], [35, 50], [3, 50], [60, 20], [0, 50]].map(([kg, size]) => { const s = splitSacks(kg, size); return [s.sacks, s.sackKg]; }), [[4, 50], [9, 10], [1, 40], [7, 5], [1, 3], [3, 20], [1, 1]]);
  const l = { sackKg: 50, quantity: 200 };
  assert.deepEqual([1, 50, 51, 130, 999].map((kg) => toSacks(kg, l)), [50, 50, 100, 150, 200]);
  assert.equal(toSacks(37, { quantity: 100 }), 37);
  assert.deepEqual([amountText({ kg: 50, sackKg: 50 }), amountText({ kg: 25 }), gradeText({ grade: 'C' })], ['1 sack (50 kg)', '25 kg', 'Grade C']);
});
