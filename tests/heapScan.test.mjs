// The heap maths, tried on simulated heaps with a simulated phone camera and shaky hands.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bucketDensity, heapVolume, heapWeight, nextSample, readView, zoneShare } from '../shared/heapScan.js';

let seed = 7;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const between = (a, b) => a + rnd() * (b - a);
const bell = () => Math.sqrt(-2 * Math.log(rnd())) * Math.cos(2 * Math.PI * rnd());

// A heap: a height for every spot on the ground. round 1 = dome, 0 = cone; long heaps have a ridge.
function makeHeap() {
  const [w, h] = [between(1.2, 5), 0];
  const heap = { w, l: w * (rnd() < 0.4 ? between(1.4, 2.6) : between(1, 1.25)), dome: between(0, 0.7), lump: between(0, 0.05), phase: between(0, 6), oval: rnd() < 0.5, h };
  heap.h = (w / 2) * Math.tan((between(24, 36) * Math.PI) / 180);
  return heap;
}
function heightAt(o, x, y) {
  const ridge = o.oval ? 0 : Math.max(0, o.l - o.w) / 2;
  const dx = o.oval ? (Math.abs(x) * o.w) / o.l : Math.max(0, Math.abs(x) - ridge);
  const r = Math.hypot(dx, y) / (o.w / 2) * (1 + o.lump * Math.sin(3 * Math.atan2(y, dx || 1e-9) + o.phase));
  return r >= 1 ? 0 : o.h * ((1 - o.dome) * (1 - r) + o.dome * (1 - r * r));
}
function trueVolume(o) {
  const n = 160; let v = 0; const [dx, dy] = [(o.l * 1.2) / n, (o.w * 1.2) / n];
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) v += heightAt(o, (i + 0.5) * dx - o.l * 0.6, (j + 0.5) * dy - o.w * 0.6) * dx * dy;
  return v;
}
// Photographs the heap from a person's height and returns the outline a farmer would tap.
function photograph(o, end, slip) {
  const [W, H] = [1600, 1200]; const f = 0.72 * W * between(0.94, 1.06);
  const wide = end ? o.w : o.l; const D = Math.max(2, o.l * between(1.6, 2.6)); const eye = between(0.35, 0.7);
  const see = (x, y, z) => { const depth = D - y; return [W / 2 + (f * x) / depth, H * 0.45 + (f * (eye - z)) / depth]; };
  const highest = new Map(); const n = 220;
  for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) {
    const [gx, gy] = [(i / n - 0.5) * o.l * 1.1, (j / n - 0.5) * o.w * 1.1];
    const z = heightAt(o, gx, gy); if (z <= 0) continue;
    const [px, py] = end ? see(gy, gx, z) : see(gx, gy, z);
    const col = Math.round(px / 6); if (!highest.has(col) || py < highest.get(col)) highest.set(col, py);
  }
  const cols = [...highest.keys()].sort((a, b) => a - b);
  const shake = 0.006 * W;
  const outline = [0, 0.12, 0.28, 0.42, 0.5, 0.58, 0.72, 0.88, 1].map((t) => {
    const c = cols[Math.round(t * (cols.length - 1))];
    return [(c * 6 + bell() * shake * 0.6) / W, (highest.get(c) + bell() * shake * 0.6) / H];
  });
  // The stick should stand beside the middle of the heap; people put it a bit nearer or further.
  const y = slip * bell(); const x = wide / 2 + 0.2;
  const stick = [see(x, y, 0), see(x, y, 1)].map(([a, b]) => [(a + bell() * 2) / W, (b + bell() * 2) / H]);
  return { outline, stick, stickM: 1, width: W, height: H };
}
const stats = (e) => { const s = e.map(Math.abs).sort((a, b) => a - b); return { typical: s[Math.floor(s.length / 2)], most: s[Math.floor(s.length * 0.9)], bias: e.reduce((a, b) => a + b, 0) / e.length }; };
const show = (s) => `typical ${(s.typical * 100).toFixed(1)}%, 9 of 10 within ${(s.most * 100).toFixed(1)}%, bias ${(s.bias * 100).toFixed(1)}%`;

test('heap: two photos and a stick beat the length x width x height guess', (t) => {
  const [photo, guess] = [[], []]; let flagged = 0;
  for (let i = 0; i < 400; i++) {
    const o = makeHeap(); const v = trueVolume(o);
    const views = [readView(photograph(o, false, 0.12)), readView(photograph(o, true, 0.12))];
    const two = heapVolume(...views);
    if (two.steady) photo.push(two.m3 / v - 1); else flagged += 1;
    const hand = () => 1 + bell() * 0.07; // measured by eye or with a rope
    guess.push((o.l * hand() * o.w * hand() * o.h * (1 + bell() * 0.12) * 0.39) / v - 1);
  }
  const [a, c] = [photo, guess].map(stats);
  t.diagnostic(`simulated: two photos ${show(a)}, asked again ${flagged} of 400`);
  t.diagnostic(`simulated: old length x width x height ${show(c)}`);
  assert.ok(a.most < c.most, 'better than before');
  assert.ok(a.most <= 0.16, `9 of 10 within 16%, got ${a.most}`);
});
test('heap: a stick in the wrong place is noticed', () => {
  const o = { w: 3, l: 3, dome: 0.3, lump: 0, phase: 0, h: 1 };
  const right = readView(photograph(o, false, 0));
  const shot = photograph(o, true, 0);
  shot.stick = [shot.stick[0], [shot.stick[0][0], shot.stick[0][1] + (shot.stick[1][1] - shot.stick[0][1]) * 1.4]];
  assert.equal(heapVolume(right, readView(photograph(o, true, 0))).steady, true);
  assert.equal(heapVolume(right, readView(shot)).steady, false);
});
test('heap: weight uses the bucket test, and bad input gives nothing', () => {
  assert.equal(Math.round(bucketDensity(20, 12)), 600);
  assert.equal(bucketDensity(20, 90), null);
  assert.equal(bucketDensity(0, 5), null);
  const v = { m3: 2 };
  assert.equal(heapWeight(v, 'Onion').kg, 1200);
  assert.equal(heapWeight(v, 'Onion', { litres: 20, kg: 11 }).kg, 1100);
  assert.ok(heapWeight(v, 'Onion', { litres: 20, kg: 11 }).off < heapWeight(v, 'Onion').off);
  assert.equal(readView({ outline: [[0, 1], [1, 1]], stick: [[0, 0], [0, 0]], stickM: 1, width: 10, height: 10 }), null);
  assert.equal(heapVolume(null, null), null);
  assert.equal(heapVolume(readView(photograph({ w: 2, l: 2, dome: 0, lump: 0, phase: 0, h: 0.6 }, false, 0)), null), null, 'one photo is not enough');
});
test('heap: zone sampling finds rot hidden inside, and its range is honest', (t) => {
  const [zoned, plain] = [[], []]; let inside = 0; const runs = 2000;
  for (let i = 0; i < runs; i++) {
    const bad = { top: between(0, 0.1), side: between(0.02, 0.2), inside: between(0.05, 0.45) };
    const truth = 0.1 * bad.top + 0.4 * bad.side + 0.5 * bad.inside;
    const items = ['top', 'side', 'inside', 'side', 'inside'].flatMap((zone) => {
      const here = Math.min(0.95, Math.max(0, bad[zone] + bell() * 0.05)); // photos differ a little
      return Array.from({ length: 12 }, () => ({ zone, bad: rnd() < here }));
    });
    const r = zoneShare(items, (it) => it.bad);
    if (truth >= r.low && truth <= r.high) inside += 1;
    zoned.push(r.share - truth); plain.push(items.filter((it) => it.bad).length / items.length - truth);
  }
  t.diagnostic(`simulated: true share is inside the shown range ${((inside / runs) * 100).toFixed(1)}% of the time`);
  t.diagnostic(`simulated: average miss, zones ${(stats(zoned).bias * 100).toFixed(1)} points, plain count ${(stats(plain).bias * 100).toFixed(1)} points`);
  assert.ok(inside / runs >= 0.93);
  assert.ok(Math.abs(stats(zoned).bias) < Math.abs(stats(plain).bias));
});
test('heap: asks for the missing zone first, and for more photos when unsure', () => {
  const photo = (zone, good, n = 12) => ({ zone, items: Array.from({ length: n }, (_, i) => ({ grade: i < good ? 'B' : 'C' })) });
  assert.equal(nextSample([photo('top', 12)]).zone, 'side');
  assert.equal(nextSample([photo('top', 12), photo('side', 11)]).zone, 'inside');
  const mixed = nextSample([photo('top', 6), photo('side', 6), photo('inside', 6)]);
  assert.equal(mixed.enough, false); assert.equal(mixed.zone, 'inside');
  assert.equal(nextSample([photo('top', 12), photo('side', 12), photo('inside', 12), photo('side', 12), photo('inside', 12)]).enough, true);
});
