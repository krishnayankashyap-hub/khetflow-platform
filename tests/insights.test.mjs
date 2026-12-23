import assert from 'node:assert/strict';
import { test } from 'node:test';
import { busyTimes, flowGraph, inFocus, niceMax, overTime, periodRange, raceFrames, rank, toRows, totals, tradeMap } from '../admin-portal/src/insights.js';
import { sampleOrders } from '../admin-portal/src/sample.js';

const DAY = 86_400_000;
const now = new Date(2026, 11, 24, 15).getTime();
const order = (id, daysAgo, over = {}) => ({ id, status: 'completed', createdAt: { seconds: (now - daysAgo * DAY) / 1000 }, farmerId: 'f1', farmName: 'Green', businessId: 'b1', businessName: 'Hotel', riderId: 'r1', riderName: 'Rahul', totalKg: 100, deliveryFee: 300, soloFee: 300, items: [{ name: 'Onion', kg: 100, pricePerKg: 20 }], ...over });
const orders = [
  order('a', 1),
  order('b', 2, { farmerId: 'f2', farmName: 'Hill', items: [{ name: 'Onion', kg: 50, pricePerKg: 20 }, { name: 'Ginger', kg: 50, pricePerKg: 40 }] }),
  order('c', 40),
  order('x', 1, { status: 'cancelled' })
];
const rows = toRows(orders);

test('insights: totals match the orders, only completed ones count', () => {
  const t = totals(rows);
  assert.deepEqual([t.orders, t.kg, t.sales], [3, 300, 2000 + 3000 + 2000 + 900]);
  assert.equal(Math.round(t.share), Math.round(7900 - 7000 * 0.9 - 3 * 270));
});
test('insights: ranking, periods and focus', () => {
  const month = rows.filter((r) => r.at >= periodRange('30', now).from);
  assert.deepEqual(rank(month, 'farmer', 'money').top.map((p) => [p.name, p.money]), [['Hill', 2700], ['Green', 1800]]);
  assert.deepEqual(rank(rows, 'farmer', 'orders').top.map((p) => [p.name, p.orders]), [['Green', 2], ['Hill', 1]]);
  assert.deepEqual(rank(rows, 'crop', 'kg').top.map((p) => [p.name, p.kg, p.orders]), [['Onion', 250, 3], ['Ginger', 50, 1]]);
  assert.equal(totals(inFocus(rows, { kind: 'crop', id: 'Ginger' })).orders, 1);
});
test('insights: every sale lands in exactly one bar', () => {
  for (const [period, bars] of [['7', 7], ['30', 30], ['90', 13], ['all', 2]]) {
    const inside = rows.filter((r) => r.at >= periodRange(period, now).from);
    const series = overTime(inside, period, 'money', now);
    assert.equal(series.length, bars, period);
    assert.equal(Math.round(series.reduce((s, b) => s + b.value, 0)), Math.round(totals(inside).sales), period);
  }
  for (const n of [0, 1, 3, 7, 12, 99, 1234, 98765]) { const m = niceMax(n); assert.ok(m >= n && Number.isInteger(m / 4 * 4) && m > 0, `${n} -> ${m}`); }
});

test('insights: the race ends with the same ranking as the totals', () => {
  const data = toRows(sampleOrders(now));
  for (const kind of ['farmer', 'business', 'rider', 'crop']) for (const measure of ['money', 'kg', 'orders']) {
    const frames = raceFrames(data, kind, measure, overTime(data, 'all', measure, now));
    const end = rank(data, kind, measure, 8).top;
    assert.deepEqual(frames.at(-1).list.map((p) => [p.name, Math.round(p.value)]), end.map((p) => [p.name, Math.round(p[measure])]), `${kind} ${measure}`);
  }
});
test('insights: flows, map and busy times keep every order', () => {
  const data = toRows(sampleOrders(now));
  const { nodes, links } = flowGraph(data, 'kg');
  const all = data.reduce((s, r) => s + r.kg, 0);
  for (const col of [0, 1, 2]) assert.equal(Math.round(nodes.filter((n) => n.col === col).reduce((s, n) => s + n.value, 0)), all);
  for (const col of [0, 1]) assert.equal(Math.round(links.filter((l) => l.col === col).reduce((s, l) => s + l.value, 0)), all);
  assert.ok(nodes.every((n) => n.y >= -0.01 && n.y + n.h <= 380.01), 'fits in the picture');
  assert.equal(busyTimes(data).flat().reduce((s, n) => s + n, 0), 240);
  assert.equal(Math.round(tradeMap(data, 'kg').places.filter((p) => p.kind === 'farmer').reduce((s, p) => s + p.value, 0)), all);
  assert.deepEqual(tradeMap(rows, 'kg').places, [], 'orders without a location are skipped');
});
