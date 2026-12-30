import assert from 'node:assert/strict';
import fs from 'node:fs';
import process from 'node:process';
import { before, test } from 'node:test';
import { call, ok, people, store } from './helpers.mjs';
import { chanceBad, exam, fit, groupLookalikes } from '../api/_lib/learner.js';
import { cut, openPhoto } from '../api/_lib/picture.js';
import { CLEAR, judgePieces, together, verdict, withNewest } from '../api/_lib/quality.js';
import { askSheet, readLetters } from '../api/_lib/sheet.js';
import { graderKey, joinGrades, outOfTen } from '../shared/gradeCheck.js';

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
  const [good, bad] = [{ good: true, sure: true }, { good: false, sure: true }];
  assert.deepEqual(joinGrades(good, null), { grade: 'B', look: false });
  for (const good of [true, false]) {
    assert.deepEqual(joinGrades({ good, sure: false }, null), { grade: good ? 'B' : 'C', look: true });
    assert.deepEqual(joinGrades({ good, sure: false }, 'C'), { grade: 'C', look: false });
  }
  assert.deepEqual(joinGrades(bad, null), { grade: 'C', look: false });
  assert.deepEqual(joinGrades(bad, 'R'), { grade: 'R', look: false });
  assert.deepEqual(joinGrades({ ...bad, rotten: true }, null), { grade: 'R', look: false });
  assert.deepEqual(joinGrades({ ...bad, rotten: true }, 'C'), { grade: 'R', look: false }, 'the lower grade wins');
  assert.deepEqual(joinGrades(bad, 'B'), { grade: 'C', look: true });
  assert.deepEqual(joinGrades(null, 'C'), { grade: 'C', look: false });
  assert.deepEqual(joinGrades(undefined, null), { grade: null, look: false });
  assert.equal(graderKey('Kaji Nemu'), 'lime');
  assert.equal(graderKey('Red Onion'), 'onion');
});
test('scan: "out of 10" hides no damage and always adds up to 10', () => {
  const list = (b, c, r, none = 0) => [...Array(b).fill('B'), ...Array(c).fill('C'), ...Array(r).fill('R'), ...Array(none).fill(null)].map((grade) => ({ grade }));
  assert.deepEqual(outOfTen(list(8, 2, 0, 90)), { good: 8, damaged: 2, rotten: 0 });
  assert.deepEqual(outOfTen(list(23, 0, 1)), { good: 9, damaged: 0, rotten: 1 });
  assert.deepEqual(outOfTen(list(0, 12, 12)), { good: 0, damaged: 5, rotten: 5 });
  assert.deepEqual(outOfTen([]), { good: 10, damaged: 0, rotten: 0 });
  for (let i = 0; i < 300; i++) { const [b, c, r] = [0, 0, 0].map(() => Math.floor((rnd() + 0.5) * 20)); const o = outOfTen(list(b, c, r)); assert.equal(o.good + o.damaged + o.rotten, 10); assert.ok(o.good >= 0); }
});
test('scan: reads letters from the sheet and ignores nonsense', () => {
  assert.deepEqual(readLetters('1G 2D 3:R 4 - g', 5), ['B', 'C', 'R', 'B', null]);
  assert.deepEqual(readLetters('Sorry, I cannot help. 99G', 2), [null, null]);
  assert.deepEqual(readLetters(undefined, 1), [null]);
});
test('scan: one photo gives counted and graded pieces', async () => {
  const one = await ok(p.farmer, 'scan', { action: 'look', image: photo('potato-sprouted'), crop: 'Potato' });
  assert.equal(one.count, 1);
  assert.equal(one.pieces[0].grade, 'C', 'a sprouted potato is damaged');
  assert.equal((await ok(p.farmer, 'scan', { action: 'look', image: photo('potato-sprouted') })).crop, 'potato', 'the crop is recognised');
  const pile = await ok(p.farmer, 'scan', { action: 'look', image: photo('potato-pile'), crop: 'potato' });
  assert.ok(pile.count >= 35 && pile.count <= 70, `${pile.count} potatoes`);
  assert.ok(pile.checked > 0 && pile.checked <= 24);
  assert.equal(pile.pieces.filter((x) => ['C', 'R'].includes(x.grade) && !x.look).length, 0, 'healthy potatoes are never surely damaged');
  assert.ok(pile.pieces.every(({ box: [a, b, c, d] }) => a >= 0 && b >= 0 && c <= 1 && d <= 1 && c > a && d > b));
});
test('scan: a crop that was never learned is counted, but never guessed', async () => {
  const r = await ok(p.farmer, 'scan', { action: 'look', image: photo('potato-pile'), crop: 'Cauliflower' });
  assert.equal(r.crop, 'cauliflower');
  assert.ok(r.count > 20);
  assert.equal(r.checked, 0);
  assert.ok(r.pieces.every((x) => x.grade === null));
});
test('scan: grades real photos of learned crops', async () => {
  const names = ['tomato', 'potato', 'apple'].flatMap((c) => ['good-1', 'good-2', 'bad-1', 'bad-2'].map((q) => `${c}-${q}`));
  let right = 0;
  for (const c of ['tomato', 'potato', 'apple']) {
    const mine = names.filter((n) => n.startsWith(c));
    for (const n of mine) { const [v] = await judgePieces(c, openPhoto(photo(n), { maxChars: 90_000 }), [[0, 0, 224, 224]]); right += v.good === n.includes('good'); }
  }
  assert.ok(right >= 11, `${right} of 12`);
});
test('grader: the self-test needs no login and shows no data', async () => {
  const r = await call(null, 'inspect', { action: 'selftest' });
  assert.equal(r.status, 200);
  assert.equal(r.body.working, true);
  assert.deepEqual(Object.keys(r.body).sort(), ['firstRunMs', 'mark', 'ok', 'working']);
});
test('scan: only farmers scan, only admins teach, bad photos are refused', async () => {
  const image = photo('potato-sprouted');
  assert.equal((await call(null, 'scan', { action: 'look', image })).status, 401);
  assert.equal((await call(p.kitchen, 'scan', { action: 'look', image })).status, 403);
  assert.equal((await call(p.farmer, 'scan', { action: 'look', crop: 'potato', image: 'data:image/jpeg;base64,AAAA' })).status, 400);
  assert.equal((await call(p.farmer, 'scan', { action: 'look', crop: 'potato', image: 'https://example.com/a.jpg' })).status, 400);
  assert.equal((await call(p.farmer, 'inspect', { action: 'teach', crop: 'onion' })).status, 403);
  assert.equal((await call(p.farmer, 'inspect', { action: 'add_lessons', crop: 'onion', label: 'good', images: [photo('apple-good-1')] })).status, 403);
});
test('grader: a new crop needs enough photos, and must pass before it goes live', async () => {
  await ok(p.admin, 'inspect', { action: 'add_lessons', crop: 'Brinjal', label: 'good', images: [photo('potato-good-1')] });
  assert.equal((await call(p.admin, 'inspect', { action: 'teach', crop: 'brinjal' })).status, 400);
  // Fill in lessons directly: many copies of very few pieces must not pass, however often they are repeated.
  const db = await store();
  const one = (await db.collection('grader_lessons').limit(1).get()).docs[0].data();
  const other = Buffer.from(Int8Array.from(new Int8Array(one.features.buffer, one.features.byteOffset, one.features.length), (v) => -v).buffer);
  const batch = db.batch();
  for (let i = 0; i < 60; i++) batch.set(db.collection('grader_lessons').doc(), { ...one, label: i % 2 ? 'good' : 'bad', features: i % 2 ? one.features : other });
  await batch.commit();
  const { live, result } = await ok(p.admin, 'inspect', { action: 'teach', crop: 'brinjal' });
  assert.equal(result.different, 2);
  assert.equal(live, false);
  assert.equal(await judgePieces('brinjal', openPhoto(photo('potato-good-1'), { maxChars: 90_000 }), [[0, 0, 224, 224]]), null, 'still not used');
});
test('scan: onions are graded by our own grader, with no outside help', async () => {
  const good = await ok(p.farmer, 'scan', { action: 'look', image: photo('onion-good'), crop: 'Onion' });
  assert.deepEqual(good.pieces.map((x) => x.grade), ['B']);
  const sprouted = await ok(p.farmer, 'scan', { action: 'look', image: photo('onion-sprouted'), crop: 'Onion' });
  assert.deepEqual(sprouted.pieces.map((x) => x.grade), ['C']);
  // The first onion expert was fooled by black mould. The second one knows it.
  const mould = await ok(p.farmer, 'scan', { action: 'look', image: photo('onion-mould'), crop: 'Onion' });
  assert.ok(mould.pieces.length && mould.pieces.every((x) => x.grade !== 'B'), JSON.stringify(mould.pieces.map((x) => x.grade)));
  const rotten = await ok(p.farmer, 'scan', { action: 'look', image: photo('onion-rotten'), crop: 'Onion' });
  assert.ok(rotten.pieces.some((x) => x.grade === 'R'), JSON.stringify(rotten.pieces.map((x) => x.grade)));
});
test('scan: a closed sack is refused, an open one is graded', async () => {
  // Nobody can see what is inside. Before, every sack was taken for one big onion or potato, and got a grade.
  for (const crop of ['Potato', 'Onion', 'Cauliflower']) {
    const closed = await call(p.farmer, 'scan', { action: 'look', image: photo('sack-closed'), crop });
    assert.deepEqual([closed.status, closed.body.code], [422, 'sack'], crop);
    assert.match(closed.body.error, /closed sack/);
  }
  const open = await ok(p.farmer, 'scan', { action: 'look', image: photo('sack-open'), crop: 'Potato' });
  assert.ok(open.checked >= 5, `${open.checked} checked`);
});
test('grader: an expert that knows only rot cannot make a sprouted onion sure', () => {
  // A real case: the first expert had doubts about a sprout (0.38), the second one saw no rot (0.03).
  assert.deepEqual(verdict(together(0.38, 0.03)), { good: true, sure: false }, 'so a second opinion is asked for');
  assert.deepEqual(verdict(together(0.1, 0.9)), { good: false, sure: true }, 'one alarm is enough');
  assert.deepEqual(verdict(together(0.1, 0.2)), { good: true, sure: true });
  assert.deepEqual(verdict(together(0.38, undefined)), { good: true, sure: false }, 'crops with one expert stay as they were');
});
test('grader: healthy brown and red potatoes are not called damaged', async () => {
  // The first lessons had only clean yellow potatoes, so the skin itself looked like damage.
  for (const [name, good] of [['potato-red', true], ['potato-brown', true], ['potato-red-sprouted', false]]) {
    const [v] = await judgePieces('Potato', openPhoto(photo(name), { maxChars: 9e6 }), [[0, 0, 224, 224]]);
    assert.equal(v.good, good, name);
  }
  assert.ok(Math.abs(withNewest(0.9, 0) - 0.3) < 1e-9, 'the newest expert counts double');
  assert.equal(withNewest(0.4, undefined), 0.4, 'other crops stay as they were');
});
test('grader: a tomato with a hole, a shrivelled one and a sprouted onion are found', async () => {
  for (const [crop, name] of [['Tomato', 'tomato-hole'], ['Tomato', 'tomato-shrivelled'], ['Onion', 'onion-heap-sprouted']]) {
    const [v] = await judgePieces(crop, openPhoto(photo(name), { maxChars: 9e6 }), [[0, 0, 224, 224]]);
    assert.deepEqual([v.good, v.sure], [false, true], name);
  }
});
test('grader: the newest experts leave small pieces of a far heap to the older ones', async () => {
  // They never learned from such small pieces, and took healthy market tomatoes for bad ones.
  const img = openPhoto(photo('tomato-hole'), { maxChars: 9e6 });
  const side = CLEAR - 1;
  const rgb = cut(img, [0, 0, 224, 224], side);
  const data = new Uint8Array(side * side * 4).fill(255);
  for (let i = 0; i < side * side; i++) for (let c = 0; c < 3; c++) data[i * 4 + c] = rgb[i * 3 + c];
  const [far] = await judgePieces('Tomato', { width: side, height: side, data }, [[0, 0, side, side]]);
  assert.ok(far.good || !far.sure, 'the older experts were not sure about this one');
});
test('second opinion: a short answer, no example to copy, and patience for single pieces', async () => {
  const [real, key] = [globalThis.fetch, process.env.GROQ_API_KEY];
  const piece = new Uint8ClampedArray(168 * 168 * 3);
  const asked = [];
  const answers = [];
  globalThis.fetch = async (url, init) => { asked.push(JSON.parse(init.body)); const [status, content] = answers.shift(); return new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status, headers: { 'retry-after': '1' } }); };
  process.env.GROQ_API_KEY = 'test';
  try {
    answers.push([429, ''], [200, '1 D\n2 G']);
    assert.deepEqual(await askSheet('onion', [piece, piece], { patient: true }), ['C', 'B'], 'it waits and asks again');
    const [order, question] = asked[1].messages;
    assert.match(order.content, /never with words/);
    assert.doesNotMatch(question.content[0].text, /1G|2D|3G/, 'an example would be copied');
    assert.match(question.content[0].text, /Odd shape/);
    answers.push([429, '']);
    assert.deepEqual(await askSheet('onion', [piece]), [null], 'a sack photo does not wait');
    assert.equal(asked.length, 3);
  } finally {
    globalThis.fetch = real;
    if (key === undefined) delete process.env.GROQ_API_KEY; else process.env.GROQ_API_KEY = key;
  }
});
