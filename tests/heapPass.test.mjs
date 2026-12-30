import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import fs from 'node:fs';
import { before, test } from 'node:test';
import jpeg from 'jpeg-js';
import { call, ok, people, store } from './helpers.mjs';
import { countPhoto, makeReport, photosNeeded, sackResult, toPercent } from '../shared/heapPass.js';

const pile = jpeg.decode(fs.readFileSync(new URL('fixtures/potato-pile.jpg', import.meta.url)), { useTArray: true });
// The same pile mirrored gives different photos of "different sacks".
const photo = (flipX = false, flipY = false, quality = 88) => {
  const { width: w, height: h, data } = pile;
  const out = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const from = ((flipY ? h - 1 - y : y) * w + (flipX ? w - 1 - x : x)) * 4; out.set(data.subarray(from, from + 4), (y * w + x) * 4); }
  return `data:image/jpeg;base64,${Buffer.from(jpeg.encode({ data: out, width: w, height: h }, quality).data).toString('base64')}`;
};
let p;
before(async () => { p = await people(); });
const go = (action, body = {}, who = p.farmer) => call(who, 'scan', { action: `heap_${action}`, ...body });
const pass = async (action, body) => (await ok(p.farmer, 'scan', { action: `heap_${action}`, ...body })).pass;

const look = (B, C, R) => ({ B, C, R });
test('heap maths: three photos for an even sack, five when the ground and the sack differ', () => {
  assert.equal(photosNeeded([look(20, 1, 0), look(18, 2, 0)], look(19, 1, 0)), 3);
  assert.equal(photosNeeded([look(20, 1, 0)], look(12, 8, 0)), 5, 'worse inside');
  assert.equal(photosNeeded([look(20, 0, 2)], look(20, 0, 2)), 5, 'rejects');
});

test('heap maths: percentages, weights, the best and the weakest sack', () => {
  const good = sackResult({ walk: [look(20, 0, 0), look(19, 1, 0)], fills: [look(20, 0, 0), look(19, 1, 0), look(20, 0, 0)] });
  const weak = sackResult({ walk: [look(19, 1, 0)], fills: [look(10, 8, 2), look(12, 6, 2), look(11, 7, 2)] });
  assert.equal(good.worseInside, false);
  assert.equal(weak.worseInside, true, 'nice on the ground, bad in the sack');
  const r = makeReport({ sacks: [good, good, weak], kgEach: 50 });
  assert.equal(r.percent.B + r.percent.C + r.percent.R, 100);
  assert.deepEqual([r.sacks, r.checked, r.kg.total, r.worseInside], [3, 3, 150, true]);
  assert.equal(Math.round((r.kg.B + r.kg.C + r.kg.R) * 10) / 10, 150);
  assert.deepEqual([r.best, r.weakest], [good.percent.B, weak.percent.B]);
  assert.ok(r.margin >= 5 && r.margin <= 25, String(r.margin));
  for (let i = 0; i < 500; i++) { const [a, b, c] = [Math.random(), Math.random(), Math.random()]; const t = a + b + c; const q = toPercent({ B: a / t, C: b / t, R: c / t }); assert.equal(q.B + q.C + q.R, 100); assert.ok(Math.min(q.B, q.C, q.R) >= 0); }
  // A rotten piece that the grader is not sure about must never vanish from the report.
  assert.deepEqual(countPhoto([...Array(16).fill({ grade: 'B' }), { grade: 'R', look: true }, { grade: null }]), { B: 16, C: 0, R: 1 });
});

test('heap maths: the promised margin holds for simulated heaps with uneven sacks', () => {
  let held = 0;
  const runs = 1500;
  for (let i = 0; i < runs; i++) {
    const n = 1 + Math.floor(Math.random() * 20);
    const base = 0.6 + Math.random() * 0.38;
    const truths = [];
    const sacks = Array.from({ length: n }, () => {
      const good = Math.min(1, Math.max(0, base + (Math.random() - 0.5) * 0.2));
      // Layers of one sack differ a little too.
      const photoOf = () => { const here = Math.min(1, Math.max(0, good + (Math.random() - 0.5) * 0.12)); let B = 0; for (let k = 0; k < 20; k++) B += Math.random() < here ? 1 : 0; return look(B, 20 - B, 0); };
      truths.push(good);
      const walk = [photoOf(), photoOf(), photoOf()];
      const first = photoOf();
      return sackResult({ walk, fills: [first, ...Array.from({ length: photosNeeded(walk, first) - 1 }, photoOf)] });
    });
    const r = makeReport({ sacks, kgEach: 50 });
    if (Math.abs(r.percent.B - (truths.reduce((a, b) => a + b, 0) / n) * 100) <= r.margin) held += 1;
  }
  assert.ok(held / runs > 0.93, `held in ${((held / runs) * 100).toFixed(1)}%`);
});

test('heap pass: every sack gets a walk and photos, and the tricks that must not work', async () => {
  assert.equal((await go('start', { crop: 'Potato', kgEach: 101 })).status, 400);
  assert.equal((await go('start', { crop: 'Unicorn', kgEach: 50 })).status, 400);
  assert.equal((await go('start', { crop: 'Potato', kgEach: 50 }, p.kitchen)).status, 403);
  let h = await pass('start', { crop: 'Potato', kgEach: 50 });
  assert.deepEqual([h.sack, h.walked, h.filled, h.plan, h.done.length], [1, 0, 0, 3, 0]);
  const { id } = h;
  assert.equal((await go('fill', { id, image: photo() })).body.code, 'step', 'the walk comes first');
  assert.equal((await go('finish', { id })).status, 400, 'nothing is checked yet');
  assert.equal((await go('walk', { id, image: photo() }, p.kitchen)).status, 403);
  h = await pass('walk', { id, image: photo(), place: { lat: 26.1123, lon: 91.6 } });
  assert.equal(h.walked, 1);
  assert.equal((await go('walk', { id, image: photo(false, false, 60) })).body.code, 'same', 'the same photo again, saved in another quality');
  assert.equal((await go('finish', { id })).body.code, 'step', 'sack 1 is not finished');
  h = await pass('fill', { id, image: photo(true), place: { lat: 26.1131, lon: 91.601 } });
  assert.deepEqual([h.filled, h.sack], [1, 1]);
  assert.equal((await go('walk', { id, image: photo(true, true) })).body.code, 'step', 'filling has started');
  // The phone was closed: the farmer continues where they stopped.
  assert.deepEqual([(await pass('current')).id, (await pass('current')).filled], [id, 1]);
  h = await pass('fill', { id, image: photo(false, true) });
  const db = await store();
  // A sack that needs five photos would need more test pictures, so the plan is set here.
  await db.doc(`heap_passes/${id}`).update({ 'now.plan': 3 });
  h = await pass('fill', { id, image: photo(true, true) });
  assert.deepEqual([h.sack, h.walked, h.filled, h.done.length], [2, 0, 0, 1], 'sack 1 counts, sack 2 is next');
  assert.ok(h.done[0].percent.B >= 60, JSON.stringify(h.done));
  // The next sack is started and then done again.
  await db.doc(`heap_passes/${id}`).update({ prints: [] });
  await pass('walk', { id, image: photo() });
  h = await pass('redo', { id });
  assert.deepEqual([h.sack, h.walked], [2, 0]);
  h = await pass('finish', { id });
  assert.equal(h.status, 'done');
  assert.deepEqual([h.report.kg.total, h.report.sacks, h.report.checked, h.report.tries, h.report.redone, h.report.samePlace, h.report.each.length], [50, 1, 1, 1, 1, true, 1]);
  assert.equal(h.photos.length, 4, 'photos of the sack that was done again are left out');
  assert.equal((await go('finish', { id })).status, 409);
  const saved = (await db.doc(`heap_passes/${id}`).get()).data();
  assert.deepEqual(saved.places, [], 'the place is not kept');
  const pic = (await db.doc(`heap_photos/${id}_1`).get()).data();
  assert.ok(pic.image.length < 160_000 && pic.marks.length >= 5 && pic.sack === 1 && pic.step === 'sack' && pic.level === 1);
  // The report waits until it is listed.
  assert.equal((await pass('current')).id, id);
  await db.doc(`listings/${id}-S`).set({ farmerId: p.farmer.uid });
  assert.equal(await pass('current'), null);
});

test('heap pass: starting over is counted and shown', async () => {
  const first = await pass('start', { crop: 'Potato', kgEach: 40 });
  await pass('walk', { id: first.id, image: photo() });
  const second = await pass('start', { crop: 'Potato', kgEach: 40 });
  const db = await store();
  assert.equal((await db.doc(`heap_passes/${first.id}`).get()).data().status, 'stopped');
  assert.equal((await db.doc(`heap_passes/${second.id}`).get()).data().tries, 2);
  assert.equal((await go('walk', { id: first.id, image: photo(true) })).status, 409);
});
test('heap pass: a closed sack adds nothing to the report', async () => {
  const sack = `data:image/jpeg;base64,${fs.readFileSync(new URL('fixtures/sack-closed.jpg', import.meta.url)).toString('base64')}`;
  const { id } = await pass('start', { crop: 'potato', kgEach: 50 });
  const r = await go('walk', { id, image: sack });
  assert.deepEqual([r.status, r.body.code], [422, 'sack']);
  const now = await pass('current');
  assert.deepEqual([now.id, now.walked, now.done.length], [id, 0, 0], 'the farmer can open the sack and go on');
  await go('stop', { id });
});
