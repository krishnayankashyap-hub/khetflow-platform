// The KhetFlow grader. It looks at one piece at a time with two open vision models and decides good or bad
// with KhetFlow's own learned weights. It answers only for crops that it has learned.
import { Buffer } from 'node:buffer';
import fs from 'node:fs';
import { graderKey } from '../../shared/gradeCheck.js';
import { chanceBad, exam, fit, groupLookalikes } from './learner.js';
import { openPhoto, cut, toInput } from './picture.js';
import { db, FieldValue, Timestamp, UserError } from './server.js';

const SIDE = 224;
const MEAN = [0.485, 0.456, 0.406];
const SPREAD = [0.229, 0.224, 0.225];
// Below this, the grader says that it is not sure. On photos it had never seen, it was right about 98% of
// the time above this line, for about 7 of every 10 pieces. See docs/GRADING.md.
export const SURE = 0.75;
// From here on, a piece that it is not sure about is shown as damaged, for the farmer to look at.
const LIKELY = 0.6;
export const MIN_EACH = 25;
export const PASS_MARK = 0.9;
const MAX_SAMPLES = 600;
// From here on, a piece counts as a closed sack.
const SACK = 0.6;
// The newest experts learned from pieces that are at least about this many pixels wide in the photo. On the small pieces
// of a heap that is far away, they took healthy tomatoes and onions for bad ones. So there the older experts decide alone.
export const CLEAR = 120;

const file = (name) => new URL(`../_models/${name}`, import.meta.url);
let eyes = null;
let base = null;
let taught = { at: 0, crops: new Map() };

function openEyes() {
  eyes ||= import('onnxruntime-node').then(async ({ default: ort }) => ({
    ort,
    small: await ort.InferenceSession.create(fs.readFileSync(file('quality-small.onnx'))),
    large: await ort.InferenceSession.create(fs.readFileSync(file('quality-large.onnx')))
  })).catch((err) => { eyes = null; throw err; });
  return eyes;
}

// Learned weights that ship with the app: one general grader and one expert for each crop.
export function shipped() {
  if (base) return base;
  const info = JSON.parse(fs.readFileSync(file('quality-heads.json'), 'utf8'));
  const raw = fs.readFileSync(file('quality-heads.bin'));
  const all = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength));
  const [a, b] = info.widths;
  const take = (start, n) => all.subarray(start, start + n);
  const size = 2 * (a + 1) + 2 * (b + 1);
  const heads = Object.fromEntries(info.heads.map((name, i) => { const at = i * size; return [name, [take(at, 2 * (a + 1)), take(at + 2 * (a + 1), 2 * (b + 1))]]; }));
  const scale = info.heads.length * size;
  base = { info, heads, mean: take(scale, a + b), sd: take(scale + a + b, a + b), widths: [a, b] };
  return base;
}

const asInput = (rgb) => toInput(rgb, MEAN, SPREAD);
// One piece as a 224 x 224 photo.
export const readPiece = (dataUrl) => asInput(cut(openPhoto(dataUrl, { maxChars: 90_000, side: SIDE }), [0, 0, SIDE, SIDE], SIDE));

// What the two models see in each piece: surface texture, colour and shape, as 4,160 numbers.
export async function look(pieces) {
  const { ort, small, large } = await openEyes();
  const n = pieces.length;
  const x = new Float32Array(n * pieces[0].length);
  pieces.forEach((p, i) => x.set(p, i * p.length));
  const tensor = new ort.Tensor('float32', x, [n, 3, SIDE, SIDE]);
  const one = await small.run({ [small.inputNames[0]]: tensor });
  const two = await large.run({ [large.inputNames[0]]: tensor });
  const { widths, info } = shipped();
  return pieces.map((_, k) => {
    const f = new Float32Array(widths[0] + widths[1]);
    let q = 0;
    for (const name of info.layers) {
      const { data, dims } = one[name];
      if (dims.length === 2) { for (let c = 0; c < dims[1]; c++) f[q++] = data[k * dims[1] + c]; continue; }
      const [, C, H, V] = dims;
      const cells = H * V;
      for (let c = 0; c < C; c++) {
        let [sum, top] = [0, -Infinity];
        for (let j = 0; j < cells; j++) { const v = data[(k * C + c) * cells + j]; sum += v; if (v > top) top = v; }
        f[q + c] = sum / cells;
        f[q + C + c] = top;
      }
      q += 2 * C;
    }
    const { data, dims } = two.last_hidden_state;
    const [, T, W] = dims;
    for (let c = 0; c < W; c++) {
      let sum = 0;
      for (let t = 1; t < T; t++) sum += data[(k * T + t) * W + c];
      f[q + c] = data[k * T * W + c];
      f[q + W + c] = sum / (T - 1);
    }
    return f;
  });
}

// Features are saved as one byte each, so a lesson photo takes about 4 KB.
export function pack(f) {
  const { mean, sd } = shipped();
  return Buffer.from(Int8Array.from(f, (v, i) => Math.max(-127, Math.min(127, Math.round(((v - mean[i]) / sd[i]) * 20)))).buffer);
}
const unpack = (bytes) => Float32Array.from(new Int8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength), (v) => v / 20);
const split = (f) => { const [a] = shipped().widths; return [f.subarray(0, a), f.subarray(a)]; };
const judge = (heads, f) => { const parts = split(f); return (chanceBad(heads[0], parts[0]) + chanceBad(heads[1], parts[1])) / 2; };
const learn = (rows, labels) => { const parts = rows.map(split); return [0, 1].map((i) => fit(parts.map((p) => p[i]), labels, { epochs: 30 })); };

async function taughtCrops() {
  if (Date.now() - taught.at < 5 * 60_000) return taught.crops;
  let snap;
  try {
    snap = await db().collection('grader').get();
  } catch (err) {
    // The built-in crops must keep working when the database does not answer.
    console.error('Taught crops could not be loaded', err.message);
    return taught.crops;
  }
  const crops = new Map();
  snap.forEach((d) => {
    const g = d.data();
    if (!g.live || !g.weights) return;
    const all = new Float32Array(Uint8Array.from(g.weights).buffer);
    const [a] = shipped().widths;
    crops.set(d.id, [all.subarray(0, 2 * (a + 1)), all.subarray(2 * (a + 1))]);
  });
  taught = { at: Date.now(), crops };
  return crops;
}
export const forgetTaught = () => { taught = { at: 0, crops: new Map() }; };

// Some crops have more experts, trained on other kinds of damage. Their names begin with "also:". For onions the first one
// knows sprouts, the second one rot and black mould, the third one real old heaps. The most worried one decides. So one
// alarm is enough, and a piece is surely good only when all are sure: an expert must not calm the other one down about damage that it has never learned.
export const together = (...marks) => Math.max(...marks.filter((m) => m !== undefined));

// The newest expert of a crop learned the old and many new photos together, from other cameras, tables and places. It
// knows what the older ones know, so here an average is safe. It counts double.
export const withNewest = (older, newest) => (newest === undefined ? older : (older + 2 * newest) / 3);

export const verdict = (bad) => ({ good: bad <= LIKELY, sure: Math.max(bad, 1 - bad) >= SURE });

// A closed sack is not a piece of produce, but the finder often takes it for one big onion or potato. The head "sack"
// has learned the difference. It is the same for every crop.
const isSack = (f) => Boolean(shipped().heads.sack) && judge(shipped().heads.sack, f) > SACK;
export async function sackPieces(img, squares) {
  const out = [];
  for (let i = 0; i < squares.length; i += 8) (await look(squares.slice(i, i + 8).map((square) => asInput(cut(img, square, SIDE))))).forEach((f) => out.push(isSack(f)));
  return out;
}

// Judges cut-out pieces of one crop. Gives null for a crop that was never learned, never a guess.
export async function judgePieces(crop, img, squares) {
  const key = graderKey(crop);
  const extra = await taughtCrops();
  const { heads } = shipped();
  if (!squares.length || !(extra.has(key) || (key && key !== 'general' && heads[key]))) return null;
  const inputs = squares.map((square) => asInput(cut(img, square, SIDE)));
  const out = [];
  // For some crops it has also learned to tell rotten from damaged but edible.
  const rot = heads[`rot:${key}`];
  const newer = Object.keys(heads).filter((name) => name.startsWith(`also:${key}:`));
  for (let i = 0; i < inputs.length; i += 8) {
    (await look(inputs.slice(i, i + 8))).forEach((f, k) => {
      const by = (name) => heads[name] && judge(heads[name], f);
      const clear = squares[i + k][2] >= CLEAR;
      const v = verdict(extra.has(key) ? judge(extra.get(key), unpack(pack(f))) : withNewest(together((by(key) + by('general')) / 2, by(`also:${key}`), ...(clear ? newer.map(by) : [])), clear ? by(`new:${key}`) : undefined));
      out.push({ ...v, rotten: !v.good && Boolean(rot) && judge(rot, f) > 0.5, sack: isSack(f) });
    });
  }
  return out;
}

// Runs the models once on a fixed pattern, so it is easy to see that the grader works on this server.
let tested = null;
export function selfTest() {
  tested ||= (async () => {
    const start = Date.now();
    const pattern = Float32Array.from({ length: 3 * SIDE * SIDE }, (_, i) => Math.sin(i / 97) + Math.cos(i / 1009));
    const [f] = await look([pattern]);
    return { working: f.every(Number.isFinite), mark: Number(judge(shipped().heads.general, f).toFixed(3)), firstRunMs: Date.now() - start };
  })().catch((err) => { tested = null; throw err; });
  return tested;
}

// ---------- Teaching ----------
export async function addLessons(admin, crop, label, images) {
  const key = graderKey(crop);
  if (!key) throw new UserError('Choose a crop from the list.');
  if (!['good', 'bad'].includes(label)) throw new UserError('Choose good or bad.');
  if (!Array.isArray(images) || !images.length || images.length > 12) throw new UserError('Send 1 to 12 photos at a time.');
  const seen = await look(images.map(readPiece));
  const batch = db().batch();
  seen.forEach((f, i) => batch.set(db().collection('grader_lessons').doc(), { crop: key, label, image: images[i], features: pack(f), by: admin.uid, at: Timestamp.now() }));
  await batch.commit();
  return { added: images.length };
}

const right = (list) => (list.length ? list.filter((r) => r.bad > 0.5 === (r.label === 'bad')).length / list.length : 0);

export async function teach(admin, crop) {
  const key = graderKey(crop);
  const snap = await db().collection('grader_lessons').where('crop', '==', key || '-').limit(MAX_SAMPLES).get();
  const rows = snap.docs.map((d) => unpack(d.data().features));
  const labels = snap.docs.map((d) => d.data().label);
  const count = { good: labels.filter((l) => l === 'good').length, bad: labels.filter((l) => l === 'bad').length };
  if (count.good < MIN_EACH || count.bad < MIN_EACH) throw new UserError(`It needs at least ${MIN_EACH} good and ${MIN_EACH} bad photos. Now: ${count.good} good, ${count.bad} bad.`);
  const groups = groupLookalikes(rows);
  const marks = exam(rows, labels, groups, (r, l) => { const h = learn(r, l); return (f) => judge(h, f); });
  const done = marks.map((bad, i) => ({ bad, label: labels[i] })).filter((r) => r.bad !== null);
  const sure = done.filter((r) => Math.max(r.bad, 1 - r.bad) >= SURE);
  const each = ['good', 'bad'].map((l) => right(sure.filter((r) => r.label === l)));
  const result = { all: right(done), sure: (each[0] + each[1]) / 2, sureShare: done.length ? sure.length / done.length : 0, different: new Set(groups).size, ...count };
  // Both good and bad pieces must pass, so a grader that always says "good" can never go live.
  const live = Math.min(...each) >= PASS_MARK - 0.05 && result.sure >= PASS_MARK && result.sureShare >= 0.3 && result.different >= MIN_EACH;
  const heads = learn(rows, labels);
  const weights = Buffer.concat(heads.map((h) => Buffer.from(h.buffer, h.byteOffset, h.byteLength)));
  await db().collection('grader').doc(key).set({ crop: key, live, result, weights, taughtBy: admin.uid, taughtAt: FieldValue.serverTimestamp() });
  forgetTaught();
  return { crop: key, live, result };
}
