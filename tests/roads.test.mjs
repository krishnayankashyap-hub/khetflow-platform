import assert from 'node:assert/strict';
import { before, beforeEach, test } from 'node:test';
import { call, listing, ok, order, outside, people, place, store } from './helpers.mjs';
import { findRoad } from '../api/_lib/roads.js';
import { fetchRoadRoute, geocodeStrict, unpackRoute } from '../shared/geoRouting.js';
import { matchLoad, nearbyLoads, passedKm, planRun } from '../shared/milkRun.js';

let p;
before(async () => { p = await people(); });
beforeEach(() => { outside.roads = { first: 'ok', second: 'ok', asked: [] }; });
let n = 0;
const fresh = () => { n += 1; return [[26.1 + n / 100, 91.5], [26.2 + n / 100, 91.8]]; };

test('roads: the second free service takes over when the first is down or slow', async () => {
  outside.roads.first = 'down';
  assert.equal((await fetchRoadRoute(fresh())).source, 'osrm');
  assert.deepEqual(outside.roads.asked, ['first', 'second']);
  outside.roads = { first: 'slow', second: 'ok', asked: [] };
  const t = Date.now();
  assert.equal((await fetchRoadRoute(fresh())).source, 'osrm');
  assert.ok(Date.now() - t < 5000, 'does not wait for the slow one');
  outside.roads = { first: 'ok', second: 'ok', asked: [] };
  await fetchRoadRoute(fresh());
  assert.deepEqual(outside.roads.asked, ['first'], 'the second is left alone when it is not needed');
});

test('roads: without an answer it is marked as a guess and asked again next time', async () => {
  const way = fresh();
  outside.roads = { first: 'down', second: 'down', asked: [] };
  assert.equal((await fetchRoadRoute(way)).source, 'estimate');
  outside.roads.first = 'ok';
  assert.equal((await fetchRoadRoute(way)).source, 'osrm');
});

test('roads: a found road is remembered by the server, a guess is not', async () => {
  const db = await store();
  const way = fresh();
  outside.roads = { first: 'down', second: 'down', asked: [] };
  await findRoad(way);
  assert.equal((await db.collection('road_cache').get()).size, 0);
  outside.roads = { first: 'ok', second: 'ok', asked: [] };
  const road = await findRoad(way);
  const saved = await db.collection('road_cache').get();
  assert.equal(saved.size, 1);
  await saved.docs[0].ref.update({ distanceKm: 99 });
  assert.equal((await findRoad(way)).distanceKm, 99, 'comes from the saved copy');
  assert.equal((await findRoad(way)).geometry.length, road.geometry.length);
});

const run = { route: Array.from({ length: 41 }, (_, i) => [26, 91 + i / 40]), freeKg: 200, maxDetourKm: 6, loads: [], doneStops: [] };
const lot = (id, from, to, kg = 50, off = 0) => ({ orderId: id, farmCoords: [26 + off, 91 + from], destCoords: [26 + off, 91 + to], kg, pay: 300 });

test('trip: lots behind the truck are no longer offered', () => {
  const early = lot('early', 0.1, 0.9);
  const late = lot('late', 0.7, 0.9);
  assert.ok(matchLoad(run, early));
  const taken = { ...lot('a', 0.4, 0.95), ...matchLoad(run, lot('a', 0.4, 0.95)) };
  const moving = { ...run, loads: [taken], doneStops: ['a:pickup'] };
  assert.ok(Math.abs(passedKm(moving) - 40) < 2);
  assert.equal(matchLoad(moving, early), null);
  assert.ok(matchLoad(moving, late));
  assert.equal(passedKm(run), 0);
});

test('trip: lots a bit off the road are offered apart, but not wrong ones', () => {
  const lots = [lot('on', 0.2, 0.8), lot('near', 0.2, 0.8, 50, 0.04), lot('far', 0.2, 0.8, 50, 0.5), lot('back', 0.8, 0.2), lot('heavy', 0.2, 0.8, 900, 0.04)];
  assert.deepEqual(planRun(run, lots).chosen.map((l) => l.orderId), ['on']);
  const near = nearbyLoads(run, lots);
  assert.deepEqual(near.map((l) => l.orderId), ['near']);
  assert.ok(near[0].detourKm > 6 && near[0].detourKm < 30);
});

test('trip: the order carries its road, and the trip gets the road through its stops', async () => {
  const l = await listing(p.farmer);
  const id = (await place(p.kitchen, l.id, 50)).body.orderIds[0];
  const o = await order(id);
  assert.ok(unpackRoute(o.routeText).length > 5, 'the phone can draw it without asking anyone');
  await ok(p.farmer, 'orders', { action: 'farmer_accept', orderId: id });
  await ok(p.farmer, 'orders', { action: 'mark_ready', orderId: id });
  const trip = { from: 'Azara, Guwahati', to: 'Paltan Bazar, Guwahati', fromCoords: o.farmCoords, freeKg: 200, maxDetourKm: 25 };
  const seen = await ok(p.rider, 'runs', { action: 'preview', ...trip });
  assert.deepEqual(seen.trip.fromCoords, o.farmCoords, 'the exact place from the phone is used');
  assert.ok([...seen.loads, ...seen.near].some((x) => x.orderId === id && x.amount === '50 kg'));
  const road = await ok(p.rider, 'runs', { action: 'road', points: [seen.trip.fromCoords, o.farmCoords, o.destCoords, seen.trip.toCoords] });
  assert.equal(road.sure, true);
  const { runId } = await ok(p.rider, 'runs', { action: 'create', ...trip, departAt: Date.now() });
  await ok(p.rider, 'runs', { action: 'add', runId, orderId: id });
  outside.roads = { first: 'down', second: 'down', asked: [] };
  const db = await store();
  const saved = async () => (await db.doc(`runs/${runId}`).get()).data();
  (await db.collection('road_cache').get()).docs.forEach((d) => d.ref.delete());
  assert.ok([true, false].includes((await ok(p.rider, 'runs', { action: 'path', runId })).sure));
  outside.roads = { first: 'ok', second: 'ok', asked: [] };
  assert.equal((await ok(p.rider, 'runs', { action: 'path', runId })).sure, true);
  assert.equal((await saved()).pathFor, id);
  assert.ok(unpackRoute((await saved()).pathText).length > 5);
  await assert.rejects(ok(p.rider2, 'runs', { action: 'path', runId }), /404/);
  await assert.rejects(ok(p.rider, 'runs', { action: 'road', points: [[26, 91], ['x', 1]] }), /400/);
});

// The map service knows a Rampur in Assam and a more famous one in the west of India.
const ASSAM = { lat: '26.1000', lon: '91.4000' };
const WEST = { lat: '22.2179', lon: '77.0537' };
const twoRampurs = (q) => (q.get('bounded') ? (/rampur/i.test(q.get('q')) ? [ASSAM] : []) : [WEST, ASSAM]);

test('places: a name that many villages share is looked for in the North East first', async () => {
  outside.places = twoRampurs;
  assert.deepEqual(await geocodeStrict('Rampur'), [26.1, 91.4]);
  assert.deepEqual(await geocodeStrict('Harda, Madhya Pradesh'), [22.2179, 77.0537], 'the rest of India is still found');
  outside.places = null;
  assert.equal(await geocodeStrict('Nowhere at all'), null);
});

test('cart: Chaygaon to Lalmati has a sensible road and price, and a wrong place never gets a price', async () => {
  const l = await listing(p.farmer, { farmLocation: 'Chaygaon, Kamrup, Assam', price: 19, sackKg: 50, quantity: 150, initialQuantity: 150 });
  const ask = (address) => call(p.kitchen, 'orders', { action: 'quote', items: [{ listingId: l.id, kg: 50 }], address });
  const [farm] = (await ask('Lalmati')).body.farms;
  assert.ok(farm.distanceKm > 35 && farm.distanceKm < 70, `${farm.distanceKm} km`);
  assert.ok(farm.soloFee < 800, `₹${farm.soloFee}`);
  assert.ok(farm.highway.drops[0].fee >= 80 && farm.highway.drops[0].fee <= 110);
  assert.ok(farm.highway.drops[0].landed.perKg < 22);
  outside.places = () => [WEST];
  const far = await ask('Some other Lal place');
  assert.equal(far.status, 400);
  assert.match(JSON.stringify(far.body), /too far/);
  outside.places = null;
});
