import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hasDrivers, isSimulated, results } from '../admin-portal/src/results.js';
import { buildTimeline, gradeName, stockLeft } from '../shared/orderRules.js';

const order = (over) => ({ status: 'completed', farmerId: 'f1', businessId: 'b1', totalKg: 150, produceValue: 3000, deliveryFee: 600, riderPay: 540, totalAmount: 3600, landed: { mandiPerKg: 35 }, ...over });

test('results: every total is the sum of the completed orders, and the money adds up', () => {
  const r = results([order({ selfDelivery: true }), order({ farmerId: 'f2', riderId: 'r1' }), order({ status: 'placed' }), order({ status: 'cancelled' })]);
  assert.deepEqual([r.orders, r.sales, r.produce, r.delivery, r.kg, r.farms, r.kitchens], [2, 7200, 6000, 1200, 300, 2, 1]);
  // Only the farmer who brought the sacks personally earns the delivery.
  assert.deepEqual([r.farmers, r.forProduce, r.drivers, r.share], [5940, 5400, 540, 720]);
  assert.equal(r.farmers + r.drivers + r.share, r.sales);
  assert.equal(r.saving, Math.round(((35 * 300 - 7200) / (35 * 300)) * 100));
  assert.deepEqual([results([]).orders, results([]).saving], [0, null]);
});

test('results: simulated orders are recognised, and driver pages hide only while nobody drives', () => {
  assert.deepEqual([isSimulated([order()]), isSimulated([order({ simulated: true })]), isSimulated([order(), order({ simulated: true })])], [false, true, false]);
  const none = { riders: [], runs: [], orders: [order({ riderId: 'f1', selfDelivery: true })] };
  assert.deepEqual([hasDrivers(none), hasDrivers({ ...none, orders: [order({ riderId: 'r1' })] })], [false, true]);
  assert.ok(!buildTimeline(order({ selfDelivery: true })).some((s) => s.key === 'rider_accept'));
  assert.ok(buildTimeline(order({ status: 'ready', selfDelivery: true })).length > 0);
});

test('grades on the cards are written out', () => {
  assert.deepEqual([gradeName({ grade: 'B' }), gradeName({ mix: { B: 97, C: 3, R: 0 } }), gradeName({ mix: { B: 99, C: 0, R: 1 } }), gradeName({ mix: { B: 0, C: 100, R: 0 } })], ['Grade B', 'Grade B/C', 'Grade B', 'Grade C']);
});

test('stock left: whole sacks only, and a clear word when it is nearly gone', () => {
  assert.deepEqual(stockLeft({ quantity: 150, sackKg: 50 }), { text: '3 sacks left (150 kg)', low: false });
  assert.deepEqual(stockLeft({ quantity: 90, sackKg: 50 }), { text: 'Only 1 sack left (50 kg)', low: true });
  assert.equal(stockLeft({ quantity: 80 }).text, '80 kg left');
  assert.equal(stockLeft({ quantity: undefined, sackKg: 50 }).low, true);
});
