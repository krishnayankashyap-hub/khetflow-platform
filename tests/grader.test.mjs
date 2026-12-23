import assert from 'node:assert/strict';
import fs from 'node:fs';
import { before, test } from 'node:test';
import { call, ok, people, store } from './helpers.mjs';
import { chanceBad, exam, fit, groupLookalikes } from '../api/_lib/learner.js';
import { graderKey, joinGrades } from '../shared/gradeCheck.js';

const photo = (name) => `data:image/jpeg;base64,${fs.readFileSync(new URL(`fixtures/${name}.jpg`, import.meta.url)).toString('base64')}`;
let seed = 4;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 - 0.5; };
let p;
before(async () => { p = await people(); });

test('grader: the learner learns, and copies cannot cheat the exam', () => {
  const point = (bad) => Float32Array.from({ length: 40 }, (_, j) => rnd() + (j < 6 && bad ? 0.7 : 0));
  const rows = Array.from({ length: 120 }, (_, i) => point(i % 2));
  const labels = rows.map((_, i) => (i % 2 ? 'bad' : 'good'));
  const learn = (r, l) => { const w = fit(r, l); return (x) => chanceBad(w, x); };
  const marks = exam(rows, labels, groupLookalikes(rows), learn);
  assert.ok(marks.filter((m, i) => m > 0.5 === (labels[i] === 'bad')).length / 120 > 0.85);
  // Pure noise with 6 copies of each piece: a fair exam must stay near a coin toss.
  const noise = Array.from({ length: 30 }, () => Float32Array.from({ length: 60 }, rnd)).flatMap((r) => Array.from({ length: 6 }, () => r.map((v) => v + rnd() * 0.02)));
  const coin = noise.map((_, i) => (Math.floor(i / 6) % 2 ? 'bad' : 'good'));
  const groups = groupLookalikes(noise);
  assert.equal(new Set(groups).size, 30);
  const fair = exam(noise, coin, groups, learn).filter((m, i) => m > 0.5 === (coin[i] === 'bad')).length / noise.length;
  const cheat = exam(noise, coin, noise.map((_, i) => i), learn).filter((m, i) => m > 0.5 === (coin[i] === 'bad')).length / noise.length;
  assert.ok(cheat > 0.95 && fair < 0.75, `fair ${fair}, cheat ${cheat}`);
});
test('grader: two opinions never raise a grade', () => {
  const says = (leans, state = leans) => ({ state, leans });
  assert.deepEqual(joinGrades('B', says('good')), { grade: 'B', trust: 'double' });
  assert.deepEqual(joinGrades('B', says('bad')), { grade: 'C', trust: 'look' });
  assert.deepEqual(joinGrades('C', says('good')), { grade: 'C', trust: 'look' });
  assert.deepEqual(joinGrades('R', says('good')), { grade: 'R', trust: 'look' });
  assert.deepEqual(joinGrades('R', says('bad')), { grade: 'R', trust: 'double' });
  assert.deepEqual(joinGrades('B', says('bad', 'unsure')), { grade: 'C', trust: 'look' });
  assert.deepEqual(joinGrades('B', says('good', 'unsure')), { grade: 'B', trust: 'single' });
  assert.deepEqual(joinGrades('B', { state: 'untaught' }), { grade: 'B', trust: 'single' });
  assert.equal(graderKey('Kaji Nemu'), 'lime');
  assert.equal(graderKey('Red Onion'), 'onion');
});
test('grader: judges real photos of learned crops, and never guesses an unknown crop', async () => {
  const names = ['tomato', 'potato', 'apple'].flatMap((c) => ['good-1', 'good-2', 'bad-1', 'bad-2'].map((q) => `${c}-${q}`));
  const { checks } = await ok(p.farmer, 'inspect', { action: 'check', pieces: names.map((n) => ({ crop: n.split('-')[0], image: photo(n) })) });
  const right = checks.filter((c, i) => c.leans === names[i].split('-')[1]).length;
  assert.ok(right >= 11, `${right} of 12: ${checks.map((c, i) => `${names[i]} ${c.leans} ${c.sure}`).join(', ')}`);
  const other = await ok(p.farmer, 'inspect', { action: 'check', pieces: [{ crop: 'Onion', image: photo('apple-good-1') }, { crop: 'general', image: photo('apple-good-1') }] });
  assert.deepEqual(other.checks, [{ state: 'untaught' }, { state: 'untaught' }]);
});
test('grader: the self-test needs no login and shows no data', async () => {
  const r = await call(null, 'inspect', { action: 'selftest' });
  assert.equal(r.status, 200);
  assert.equal(r.body.working, true);
  assert.deepEqual(Object.keys(r.body).sort(), ['firstRunMs', 'mark', 'ok', 'working']);
});
test('grader: only farmers check, only admins teach, bad photos are refused', async () => {
  const pieces = [{ crop: 'tomato', image: photo('tomato-good-1') }];
  assert.equal((await call(null, 'inspect', { action: 'check', pieces })).status, 401);
  assert.equal((await call(p.kitchen, 'inspect', { action: 'check', pieces })).status, 403);
  assert.equal((await call(p.farmer, 'inspect', { action: 'teach', crop: 'onion' })).status, 403);
  assert.equal((await call(p.farmer, 'inspect', { action: 'add_lessons', crop: 'onion', label: 'good', images: [photo('apple-good-1')] })).status, 403);
  assert.equal((await call(p.farmer, 'inspect', { action: 'check', pieces: [{ crop: 'tomato', image: 'data:image/jpeg;base64,AAAA' }] })).status, 400);
  assert.equal((await call(p.farmer, 'inspect', { action: 'check', pieces: [] })).status, 400);
});
test('grader: a new crop needs enough photos, and must pass before it goes live', async () => {
  await ok(p.admin, 'inspect', { action: 'add_lessons', crop: 'Onion', label: 'good', images: [photo('potato-good-1')] });
  assert.equal((await call(p.admin, 'inspect', { action: 'teach', crop: 'onion' })).status, 400);
  // Fill in lessons directly: many copies of very few pieces must not pass, however often they are repeated.
  const db = await store();
  const one = (await db.collection('grader_lessons').limit(1).get()).docs[0].data();
  const other = Buffer.from(Int8Array.from(new Int8Array(one.features.buffer, one.features.byteOffset, one.features.length), (v) => -v).buffer);
  const batch = db.batch();
  for (let i = 0; i < 60; i++) batch.set(db.collection('grader_lessons').doc(), { ...one, label: i % 2 ? 'good' : 'bad', features: i % 2 ? one.features : other });
  await batch.commit();
  const { live, result } = await ok(p.admin, 'inspect', { action: 'teach', crop: 'onion' });
  assert.equal(result.different, 2);
  assert.equal(live, false);
  assert.ok(!(await ok(p.farmer, 'inspect', { action: 'crops' })).crops.includes('onion'));
});
