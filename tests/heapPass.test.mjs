import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import fs from 'node:fs';
import { before, test } from 'node:test';
import jpeg from 'jpeg-js';
import { call, ok, people, store } from './helpers.mjs';
import { checksFor, countPhoto, makeReport, marginOf, pickSacks, toPercent } from '../shared/heapPass.js';

const pile = jpeg.decode(fs.readFileSync(new URL('fixtures/potato-pile.jpg', import.meta.url)), { useTArray: true });
// The same pile mirrored gives different photos of "different sacks".
const photo = (flipX = false, flipY = false, quality = 88) => {
  const { width: w, height: h, data } = pile;
  const out = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const from = ((flipY ? h - 1 - y : y) * w + (flipX ? w - 1 - x : x)) * 4; out.set(data.subarray(from, from + 4), (y * w + x) * 4); }
  return `data:image/jpeg;base64,${Buffer.from(jpeg.encode({ data: out, width: w, height: h }, quality).data).toString('base64')}`;
};
const random = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
let p;
before(async () => { p = await people(); });
const go = (action, body = {}, who = p.farmer) => call(who, 'scan', { action: `heap_${action}`, ...body });
const pass = async (action, body) => (await ok(p.farmer, 'scan', { action: `heap_${action}`, ...body })).pass;

test('heap maths: one random sack from every part, and any sack can be picked', () => {
  const hit = new Set();
  for (let i = 0; i < 4000; i++) {
    const picks = pickSacks(40, random);
    assert.equal(picks.length, 6);
    picks.forEach((s, k) => { assert.ok(s >= Math.floor((k * 40) / 6) + 1 && s <= Math.floor(((k + 1) * 40) / 6), `part ${k}: ${s}`); hit.add(s); });
  }
  assert.equal(hit.size, 40);
  for (const n of [1, 2, 3, 4, 11, 26, 61, 121, 500]) { const s = pickSacks(n, random); assert.equal(s.length, checksFor(n)); assert.equal(new Set(s).size, s.length); assert.ok(s.at(-1) <= n); }
});

test('heap maths: percentages, weights, margin and the hidden-inside warning', () => {
  const sack = (B, C, R) => ({ B, C, R });
  const r = makeReport({ sackCounts: [sack(20, 3, 1), sack(19, 4, 1), sack(21, 2, 1), sack(19, 3, 2), sack(20, 3, 1), sack(19, 4, 1)], outsideCounts: [sack(23, 1, 0), sack(24, 0, 0)], sacks: 40, kgEach: 50 });
  assert.equal(r.percent.B + r.percent.C + r.percent.R, 100);
  assert.equal(r.percent.B, 82);
  assert.equal(Math.round((r.kg.B + r.kg.C + r.kg.R) * 10) / 10, 2000);
  assert.equal(r.worseInside, true, 'outside 98, inside 82');
  assert.ok(r.margin >= 5 && r.margin <= 10, `margin ${r.margin}`);
  assert.ok(marginOf([sack(24, 0, 0), sack(6, 12, 6), sack(20, 2, 2)], 40) === 25, 'very different sacks give a wide margin');
  assert.equal(marginOf([sack(20, 4, 0)], 40), 25, 'one sack says little about the other 39');
  for (let i = 0; i < 500; i++) { const [a, b, c] = [Math.random(), Math.random(), Math.random()]; const t = a + b + c; const q = toPercent({ B: a / t, C: b / t, R: c / t }); assert.equal(q.B + q.C + q.R, 100); assert.ok(Math.min(q.B, q.C, q.R) >= 0); }
  // A rotten piece that the grader is not sure about must never vanish from the report.
  assert.deepEqual(countPhoto([...Array(16).fill({ grade: 'B' }), { grade: 'R', look: true }, { grade: null }]), { B: 16, C: 0, R: 1 });
});

test('heap maths: the promised margin holds for simulated heaps with uneven sacks', () => {
  let held = 0;
  const runs = 1500;
  for (let i = 0; i < runs; i++) {
    const base = 0.6 + Math.random() * 0.35;
    // The heap gets worse towards the bottom, and sacks differ.
    const good = Array.from({ length: 40 }, (_, s) => Math.min(1, Math.max(0, base - (s / 40) * 0.2 + (Math.random() - 0.5) * 0.15)));
    const truth = (good.reduce((a, b) => a + b, 0) / 40) * 100;
    const counts = pickSacks(40, random).map((s) => { let B = 0; for (let k = 0; k < 24; k++) B += Math.random() < good[s - 1] ? 1 : 0; return { B, C: 24 - B, R: 0 }; });
    const r = makeReport({ sackCounts: counts, sacks: 40, kgEach: 50 });
    if (Math.abs(r.percent.B - truth) <= r.margin) held += 1;
  }
  assert.ok(held / runs > 0.95, `held in ${((held / runs) * 100).toFixed(1)}%`);
});

test('heap pass: from the walk to the report, and the tricks that must not work', async () => {
  assert.equal((await go('start', { crop: 'Potato', sacks: 0, kgEach: 50 })).status, 400);
  assert.equal((await go('start', { crop: 'Potato', sacks: 3, kgEach: 101 })).status, 400);
  assert.equal((await go('start', { crop: 'Unicorn', sacks: 3, kgEach: 50 })).status, 400);
  assert.equal((await go('start', { crop: 'Potato', sacks: 3, kgEach: 50 }, p.kitchen)).status, 403);
  let h = await pass('start', { crop: 'Potato', sacks: 3, kgEach: 50 });
  assert.deepEqual([h.filled, h.planned, h.photoNow, 'picks' in h], [0, 3, false, false], 'the picked sacks are secret');
  const { id } = h;
  h = await pass('outside', { id, image: photo() });
  assert.equal(h.outside.length, 1);
  assert.equal((await go('sack', { id, image: photo(true) })).status, 409, 'no photo was asked for');
  assert.equal((await go('finish', { id })).status, 400, 'no sacks yet');
  assert.equal((await go('fill', { id, filled: 2 })).status, 409, 'cannot skip a sack');
  assert.equal((await go('fill', { id, filled: 1 }, p.kitchen)).status, 403);
  h = await pass('fill', { id, filled: 1 });
  assert.equal(h.photoNow, true);
  assert.equal((await pass('fill', { id, filled: 1 })).filled, 1, 'a repeated tap counts once');
  assert.equal((await go('fill', { id, filled: 2 })).body.code, 'photo');
  assert.equal((await go('finish', { id })).body.code, 'photo');
  assert.equal((await go('outside', { id, image: photo(true, true) })).status, 409);
  assert.equal((await go('sack', { id, image: photo(false, false, 60) })).body.code, 'same', 'the same photo again, saved in another quality');
  h = await pass('sack', { id, image: photo(true), place: { lat: 26.1123, lon: 91.6 } });
  assert.equal(h.checks[0].sack, 1);
  // The phone was closed: the farmer continues where they stopped.
  assert.equal((await pass('current')).id, id);
  await pass('fill', { id, filled: 2 });
  await pass('sack', { id, image: photo(false, true), place: { lat: 26.1131, lon: 91.601 } });
  await pass('fill', { id, filled: 3 });
  h = await pass('sack', { id, image: photo(true, true) });
  h = await pass('finish', { id });
  assert.equal(h.status, 'done');
  assert.deepEqual([h.report.kg.total, h.report.checked, h.report.tries, h.report.samePlace], [150, 3, 1, true]);
  assert.ok(h.report.percent.B >= 60, JSON.stringify(h.report.percent));
  // The report waits until both grades are listed.
  assert.deepEqual([(await pass('current')).id, (await pass('current')).listed], [id, []]);
  const db0 = await store();
  await Promise.all(['B', 'C'].map((g) => db0.doc(`listings/${id}-${g}`).set({ farmerId: p.farmer.uid })));
  assert.equal(await pass('current'), null);
  assert.equal((await go('finish', { id })).status, 409);
  const db = await store();
  const saved = (await db.doc(`heap_passes/${id}`).get()).data();
  assert.deepEqual([saved.places, saved.photos.length], [[], 4], 'the place is not kept');
  const pic = (await db.doc(`heap_photos/${id}_1`).get()).data();
  assert.ok(pic.image.length < 200_000 && pic.marks.length >= 5 && pic.sack === 1);
});

test('heap pass: finishing early asks for the last sack, a bigger heap goes on, and new tries are counted', async () => {
  let h = await pass('start', { crop: 'Potato', sacks: 200, kgEach: 40 });
  const first = h.id;
  const db = await store();
  await db.doc(`heap_passes/${first}`).update({ picks: [15, 40] });
  await pass('fill', { id: first, filled: 1 });
  h = await pass('finish', { id: first });
  assert.deepEqual([h.status, h.photoNow], ['open', true]);
  h = await pass('sack', { id: first, image: photo() });
  assert.deepEqual((await db.doc(`heap_passes/${first}`).get()).data().picks, [1, 15, 40], 'later sacks are still checked if filling goes on');
  h = await pass('start', { crop: 'Potato', sacks: 2, kgEach: 40 });
  assert.equal((await db.doc(`heap_passes/${first}`).get()).data().status, 'stopped');
  assert.equal((await db.doc(`heap_passes/${h.id}`).get()).data().tries, 2);
  await db.doc(`heap_passes/${h.id}`).update({ filled: 2, checks: [{ sack: 1, B: 9, C: 1, R: 0 }, { sack: 2, B: 9, C: 1, R: 0 }], picks: [1, 2] });
  h = await pass('fill', { id: h.id, filled: 3 });
  assert.deepEqual([h.filled, h.sacks], [3, 3], 'more sacks than expected');
  assert.equal((await db.doc(`heap_passes/${h.id}`).get()).data().picks[2], 3);
  assert.equal(h.photoNow, true);
});
