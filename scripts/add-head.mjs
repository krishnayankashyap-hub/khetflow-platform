// Adds one learned head to the built-in grader, next to the old ones. The old heads and the shared numbers stay as they are,
// byte for byte. (train-grader.mjs rebuilds everything, and for that all the old lesson photos are needed.)
//   node scripts/add-head.mjs sack lessons.tsv            exam only
//   node scripts/add-head.mjs sack lessons.tsv --save     exam, then add the head, or replace it when it is there
// Each line of lessons.tsv: good or bad <tab> session <tab> photo path <tab> left,top,size of the piece in the photo
// For the head "sack", bad means a closed sack and good means produce that can be seen.
import { Buffer } from 'node:buffer';
import fs from 'node:fs';
import process from 'node:process';
import { chanceBad, exam, fit } from '../api/_lib/learner.js';
import { cut, openPhoto, toInput } from '../api/_lib/picture.js';
import { look, shipped } from '../api/_lib/quality.js';

const [name, list, flag] = process.argv.slice(2);
if (!name || !list) { console.log('Usage: node scripts/add-head.mjs <name> lessons.tsv [--save]'); process.exit(1); }
const { info, widths, heads } = shipped();
const lessons = fs.readFileSync(list, 'utf8').trim().split('\n').map((l) => l.split('\t')).map(([label, session, path, square]) => ({ label, session, path, square: square.split(',').map(Number) }));
const rows = [];
let [path, img] = ['', null];
for (let i = 0; i < lessons.length; i += 8) {
  const part = lessons.slice(i, i + 8).map((l) => {
    if (l.path !== path) { path = l.path; img = openPhoto(`data:image/jpeg;base64,${fs.readFileSync(path).toString('base64')}`, { maxChars: 9e6 }); }
    return toInput(cut(img, [l.square[0], l.square[1], l.square[2], l.square[2]], 224), [0.485, 0.456, 0.406], [0.229, 0.224, 0.225]);
  });
  rows.push(...await look(part));
}
const halves = (f) => [f.subarray(0, widths[0]), f.subarray(widths[0])];
const learn = (r, l) => { const parts = r.map(halves); const h = [0, 1].map((k) => fit(parts.map((p) => p[k]), l, { epochs: 30 })); return h; };
const ask = (h, f) => { const p = halves(f); return (chanceBad(h[0], p[0]) + chanceBad(h[1], p[1])) / 2; };
const labels = lessons.map((l) => l.label);
// Photos of one session are never in both learning and exam.
const marks = exam(rows, labels, lessons.map((l) => l.session), (r, l) => { const h = learn(r, l); return (f) => ask(h, f); }, 6);
for (const y of ['good', 'bad']) { const mine = marks.filter((_, i) => labels[i] === y); console.log(`${y}: ${mine.filter((m) => m > 0.5 === (y === 'bad')).length} of ${mine.length} right`); }
fs.writeFileSync(`${list}.marks.json`, JSON.stringify(lessons.map((l, i) => ({ ...l, bad: marks[i] }))));

if (flag === '--save') {
  const folder = new URL('../api/_models/', import.meta.url);
  const old = fs.readFileSync(new URL('quality-heads.bin', folder));
  const scale = (widths[0] + widths[1]) * 2 * 4;
  const size = (old.length - scale) / info.heads.length;
  const at = info.heads.indexOf(name);
  const kept = info.heads.filter((h) => h !== name);
  const before = Buffer.concat(info.heads.flatMap((h, i) => (i === at ? [] : [old.subarray(i * size, (i + 1) * size)])));
  const head = Buffer.concat(learn(rows, labels).map((h) => Buffer.from(h.buffer, h.byteOffset, h.byteLength)));
  const out = Buffer.concat([before, head, old.subarray(old.length - scale)]);
  // Proof that nothing old has changed.
  if (head.length !== size || !out.subarray(0, before.length).equals(before) || !out.subarray(out.length - scale).equals(old.subarray(old.length - scale))) throw new Error('The old weights would change. Nothing was saved.');
  fs.writeFileSync(new URL('quality-heads.bin', folder), out);
  fs.writeFileSync(new URL('quality-heads.json', folder), `${JSON.stringify({ ...info, heads: [...kept, name] }, null, 1)}\n`);
  console.log(`Saved: ${name}. ${Object.keys(heads).length - (at >= 0 ? 1 : 0)} old heads are unchanged.`);
}
