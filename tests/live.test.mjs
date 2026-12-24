import assert from 'node:assert/strict';
import test from 'node:test';
import { LIVE_FRESH_MS, minutesTo, readLive, shouldSend } from '../shared/live.js';
import { understand } from '../shared/voiceIntent.js';

// A straight road of about 100 km that takes 120 minutes.
const road = Array.from({ length: 101 }, (_, i) => [26, 91 + i / 100]);

test('live: minutes follow the road, and never go below zero', () => {
  assert.ok(Math.abs(minutesTo([26, 91.25], [26, 91.75], road, 120) - 60) <= 1);
  assert.ok(minutesTo([26, 91.74], [26, 91.75], road, 120) <= 2);
  // The truck is not on this road yet: plain distance at town speed.
  const far = minutesTo([26.3, 91], [26, 91.1], road, 120);
  assert.ok(far > 60 && far < 140, String(far));
  assert.equal(minutesTo([26, 91], [26, 91], [], 0), 0);
});

test('live: sends when the truck moves, once a minute when it stands, and not more often', () => {
  const last = { at: 1_000_000, coords: [26, 91] };
  assert.equal(shouldSend(null, 1_000_000, [26, 91]), true);
  assert.equal(shouldSend(last, 1_005_000, [26.1, 91]), false, 'too soon');
  assert.equal(shouldSend(last, 1_013_000, [26.01, 91]), true);
  assert.equal(shouldSend(last, 1_013_000, [26.0001, 91]), false, 'hardly moved');
  assert.equal(shouldSend(last, 1_061_000, [26, 91]), true);
});

test('live: an old place is marked, and only the own order gets its minutes', () => {
  const data = { lat: 26.1, lon: 91.7, at: 5_000_000, vehicle: 'bus', eta: { a: 12 }, drop: { a: 40 } };
  assert.deepEqual(readLive(data, 'a', 5_010_000), { coords: [26.1, 91.7], minutes: 12, dropMinutes: 40, vehicle: 'bus', old: false, ageMs: 10_000 });
  assert.equal(readLive(data, 'b', 5_010_000).minutes, null);
  assert.equal(readLive(data, 'a', 5_000_000 + LIVE_FRESH_MS + 1).old, true);
  assert.equal(readLive(null, 'a'), null);
  assert.equal(readLive({ lat: 'x' }, 'a'), null);
});

test('voice: sacks in every language', () => {
  for (const said of ['sell 5 sacks of onion at 20 rupees', 'पाँच बोरी प्याज बीस रुपये में बेचो', 'পাঁচ বস্তা পিয়াজ বিশ টকাত বেচক', 'ਪੰਜ ਬੋਰੀ ਪਿਆਜ਼ ਵੀਹ ਰੁਪਏ ਵਿੱਚ ਵੇਚੋ', 'پانچ بوری پیاز بیس روپے میں بیچو']) {
    const r = understand(said);
    assert.deepEqual([r.intent, r.crop, r.sacks, r.price, r.kg], ['list', 'Onion', 5, 20, null], `${said}: ${JSON.stringify(r)}`);
  }
  const sized = understand('8 bags of 40 kilo potato');
  assert.deepEqual([sized.sacks, sized.sackKg, sized.kg], [8, 40, 320]);
  assert.equal(understand('12', 'sacks').sacks, 12);
  assert.equal(understand('200 kilo', 'sacks').kg, 200);
  assert.deepEqual([understand('6 sacks', 'sheet').sacks, understand('6 sacks', 'sheet').price], [6, null]);
});
