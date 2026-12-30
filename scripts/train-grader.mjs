// Rebuilds the built-in KhetFlow grader from labelled photos. Needs ffmpeg. See docs/GRADING.md.
//   node scripts/train-grader.mjs photos.tsv            exam only
//   node scripts/train-grader.mjs photos.tsv --save     exam, then replace the learned weights
// Each line of photos.tsv: crop <tab> good or bad <tab> session <tab> photo path
// "session" is the day, farm or piece. Photos of one session are never in both learning and exam.
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import process from 'node:process';
import { Buffer } from 'node:buffer';
import { promisify } from 'node:util';
import jpeg from 'jpeg-js';
import { chanceBad, fit } from '../api/_lib/learner.js';
import { look, readPiece, shipped, SURE } from '../api/_lib/quality.js';

const run = promisify(execFile);
const [list, flag] = process.argv.slice(2);
if (!list) { console.log('Usage: node scripts/train-grader.mjs photos.tsv [--save]'); process.exit(1); }
const DISTANCES = [0.55, 0.72, 0.92]; // near, middle and far
const FOLDS = 6;
const { info, widths } = shipped();

async function cut(path, part) {
  const { stdout } = await run('ffmpeg', ['-v', 'error', '-i', path, '-frames:v', '1', '-vf', `crop=min(iw\\,ih)*${part}:min(iw\\,ih)*${part},scale=224:224:flags=bicubic`, '-pix_fmt', 'rgba', '-f', 'rawvideo', '-'], { encoding: 'buffer', maxBuffer: 1e6 });
  return readPiece(`data:image/jpeg;base64,${Buffer.from(jpeg.encode({ data: stdout, width: 224, height: 224 }, 95).data).toString('base64')}`);
}

const photos = fs.readFileSync(list, 'utf8').trim().split('\n').map((l) => l.split('\t')).map(([crop, label, session, path]) => ({ crop: crop.toLowerCase(), label, session: `${crop}:${session}`, path }));
const rows = [];
for (let i = 0; i < photos.length; i += 4) {
  const part = photos.slice(i, i + 4);
  const pieces = await Promise.all(part.flatMap((p) => DISTANCES.map((d) => cut(p.path, d))));
  (await look(pieces)).forEach((f, k) => rows.push({ ...part[Math.floor(k / DISTANCES.length)], x: [f.subarray(0, widths[0]), f.subarray(widths[0])] }));
  if (i % 200 === 0) console.log(`${i} of ${photos.length} photos`);
}
const crops = [...new Set(rows.map((r) => r.crop))];
const learn = (l) => [0, 1].map((i) => fit(l.map((r) => r.x[i]), l.map((r) => r.label)));
const ask = (h, r) => (chanceBad(h[0], r.x[0]) + chanceBad(h[1], r.x[1])) / 2;

const foldOf = new Map();
crops.forEach((c) => {
  const size = new Map();
  rows.filter((r) => r.crop === c).forEach((r) => size.set(r.session, (size.get(r.session) || 0) + 1));
  const load = Array(FOLDS).fill(0);
  [...size].sort((a, b) => b[1] - a[1]).forEach(([s, n]) => { const f = load.indexOf(Math.min(...load)); load[f] += n; foldOf.set(s, f); });
});
const done = [];
for (let k = 0; k < FOLDS; k++) {
  const known = rows.filter((r) => foldOf.get(r.session) !== k);
  if (known.length === rows.length || new Set(known.map((r) => r.label)).size < 2) continue;
  const general = learn(known);
  crops.forEach((c) => {
    const mine = known.filter((r) => r.crop === c);
    if (new Set(mine.map((r) => r.label)).size < 2) return;
    const expert = learn(mine);
    rows.filter((r) => r.crop === c && foldOf.get(r.session) === k).forEach((r) => done.push({ ...r, bad: (ask(expert, r) + ask(general, r)) / 2 }));
  });
}
const ok = (r) => r.bad > 0.5 === (r.label === 'bad');
const right = (l) => ['good', 'bad'].reduce((s, y) => { const q = l.filter((r) => r.label === y); return s + q.filter(ok).length / Math.max(1, q.length) / 2; }, 0);
const pct = (n) => `${(100 * n).toFixed(1)}%`;
for (const c of [...crops, 'all']) {
  const l = done.filter((r) => c === 'all' || r.crop === c);
  const sure = l.filter((r) => Math.max(r.bad, 1 - r.bad) >= SURE);
  console.log(`${c.padEnd(8)} right ${pct(right(l))} | sure on ${pct(sure.length / Math.max(1, l.length))}, right on those ${pct(right(sure))}`);
}

if (flag === '--save') {
  // The weights that tell rotten from damaged, a crop's second expert and the check for closed sacks are kept as they are.
  const kept = Object.entries(shipped().heads).filter(([name]) => name === 'sack' || (/^(rot|also|new):/.test(name) && crops.includes(name.split(':')[1])));
  const heads = [['general', learn(rows)], ...crops.map((c) => [c, learn(rows.filter((r) => r.crop === c))]), ...kept];
  const total = widths[0] + widths[1];
  const [mean, sd] = [new Float32Array(total), new Float32Array(total)];
  const at = (r, j) => (j < widths[0] ? r.x[0][j] : r.x[1][j - widths[0]]);
  rows.forEach((r) => { for (let j = 0; j < total; j++) mean[j] += at(r, j) / rows.length; });
  rows.forEach((r) => { for (let j = 0; j < total; j++) sd[j] += (at(r, j) - mean[j]) ** 2 / rows.length; });
  for (let j = 0; j < total; j++) sd[j] = Math.sqrt(sd[j]) + 1e-3;
  const folder = new URL('../api/_models/', import.meta.url);
  fs.writeFileSync(new URL('quality-heads.bin', folder), Buffer.concat([...heads.flatMap(([, h]) => h), mean, sd].map((a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength))));
  fs.writeFileSync(new URL('quality-heads.json', folder), `${JSON.stringify({ ...info, heads: heads.map(([n]) => n) }, null, 1)}\n`);
  console.log('Saved. Crops taught by an admin must be taught again, because their photos are measured against these weights.');
}
