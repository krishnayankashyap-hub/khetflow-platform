// Picked places: the list is tidy, and the exact spot is used only for the address it belongs to.
import assert from 'node:assert/strict';
import { before, test } from 'node:test';
import { joinPlaces, ownPlaces, pinCoords, pinOf, stopPlaces, tidyPlaces } from '../shared/places.js';
import { call, listing, ok, outside, people, store } from './helpers.mjs';

let p;
before(async () => { p = await people(); outside.roads = { first: 'ok', second: 'ok', asked: [] }; });

const at = (name, lat, lon, more = {}) => ({ properties: { name, state: 'Assam', countrycode: 'IN', osm_value: 'suburb', ...more }, geometry: { coordinates: [lon, lat] } });

test('suggestions: twins are dropped, other countries too, and Dispur is called Guwahati', () => {
  const list = tidyPlaces([
    at('Khanapara', 26.125094, 91.810908, { city: 'Dispur' }), at('Khanapara', 26.12, 91.82, { county: 'Dispur' }), at('Khanapara bus station', 26.11959, 91.82232, { osm_value: 'bus_stop', district: 'Khanapara', city: 'Dispur' }),
    at('Khana', 27.5, 89.6, { countrycode: 'BT' }), { properties: {}, geometry: { coordinates: [91, 26] } }
  ]);
  assert.deepEqual(list.map((p) => p.title), ['Khanapara', 'Khanapara bus station']);
  assert.equal(list[1].text, 'Khanapara bus station, Khanapara, Guwahati, Assam');
  assert.equal(list[1].kind, 'bus');
  assert.deepEqual(stopPlaces('khana').map((p) => p.title), ['Khanapara']);
});

test('places in the app: they need no outside service and forgive spelling', async () => {
  const names = async (typed, near) => (await ownPlaces(typed, near)).map((p) => p.title);
  assert.equal((await names('khana'))[0], 'Khanapara');
  assert.match((await names('paltan bazaar'))[0], /^Paltan Ba/);
  for (const typed of ['azara', 'mirza', 'chaygaon', 'boko', 'beltola', 'jorhat', 'tezpur', 'nalbari', 'lokhra', 'six mile']) assert.equal((await names(typed))[0]?.toLowerCase().replace('chh', 'ch'), typed, typed);
  const [first] = await ownPlaces('khanapara');
  assert.equal(first.text, 'Khanapara, Guwahati, Assam');
  assert.deepEqual(await ownPlaces('zzqx'), []);
  assert.equal(joinPlaces([first], [{ ...first, sub: 'Dispur' }]).length, 1);
});

test('pin: it belongs to its own words only', () => {
  const pin = pinOf({ text: 'Azara, Guwahati', coords: [26.12, 91.61] });
  assert.deepEqual(pinCoords(pin, 'Azara, Guwahati'), [26.12, 91.61]);
  assert.equal(pinCoords(pin, 'Mirza'), null);
  assert.equal(pinCoords(null, 'Mirza'), null);
});

test('cart: the picked spot is used, but not one that lies far from the written address', async () => {
  const l = await listing(p.farmer, { farmLocation: 'Azara, Guwahati' });
  const ask = async (more) => (await call(p.kitchen, 'orders', { action: 'quote', items: [{ listingId: l.id, kg: 50 }], address: 'Paltan Bazar, Guwahati', ...more })).body.farms[0];
  const usual = (await ask({})).destCoords;
  const exact = [26.18123, 91.75456];
  assert.deepEqual((await ask({ pin: exact })).destCoords, exact);
  assert.deepEqual((await ask({ pin: [26.0, 91.2] })).destCoords, usual, 'a spot 50 km away is ignored');
  assert.deepEqual((await ask({ pin: 'nonsense' })).destCoords, usual);
  const db = await store();
  const farmer = db.doc(`farmers/${p.farmer.uid}`);
  await farmer.update({ pin: { text: 'Azara, Guwahati', lat: 26.11483, lon: 91.61446 } });
  assert.deepEqual((await ask({})).farmCoords, [26.11483, 91.61446], 'the farm has an exact spot too');
  await farmer.update({ pin: { text: 'An older address', lat: 26.11483, lon: 91.61446 } });
  assert.notDeepEqual((await ask({})).farmCoords, [26.11483, 91.61446]);
  await farmer.update({ pin: null });
});

test('trip: both ends can be picked spots', async () => {
  const [from, to] = [[26.1149, 91.6142], [26.11959, 91.82232]];
  const { trip } = await ok(p.rider, 'runs', { action: 'preview', from: 'Azara', to: 'Khanapara bus station', fromCoords: from, toCoords: to, freeKg: 100, departAt: Date.now() });
  assert.deepEqual([trip.fromCoords, trip.toCoords], [from, to]);
  const near = await ok(p.farmer, 'runs', { action: 'near_farm', place: 'Azara, Guwahati' });
  assert.equal(near.farm.length, 2);
  assert.equal(near.stop.name, 'Azara');
});
