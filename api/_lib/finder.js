// Finds and counts the pieces of produce in a photo, with an open model that runs on our own server.
// It looks at the whole photo, and for piles also at four overlapping quarters, then removes double counts.
import fs from 'node:fs';
import { CROP_DATA } from '../../shared/cropData.js';
import { cut, toInput } from './picture.js';

const SIDE = 640;
// The model's own numbers for crops. LEAF ones are never counted as pieces.
const FOOD = { 83: 'apple', 105: 'orange', 108: 'tomato', 113: 'banana', 118: 'pumpkin', 136: 'lime', 153: 'carrot', 156: 'strawberry', 159: 'capsicum', 180: 'grapes', 182: 'potato', 196: 'cucumber', 199: 'pear', 217: 'onion', 224: 'watermelon', 234: 'cabbage', 237: 'peach', 247: 'pineapple', 251: 'mango', 262: 'garlic', 272: 'plum', 275: 'kiwi', 283: 'cherry', 289: 'avocado', 290: 'muskmelon', 292: 'mushroom', 297: 'brinjal', 299: 'coconut', 310: 'pomegranate', 318: 'papaya', 334: 'grapefruit', 337: 'radish', 346: 'cabbage', 361: 'okra' };
const LEAF = [112, 142, 186, 218, 260, 261, 265, 348];
const foodIds = Object.keys(FOOD).map(Number);
const known = new Set([...foodIds, ...LEAF]);
// Tuned on photos that were counted by hand. See docs/GRADING.md.
const RULES = { score: 0.1, relative: 0.3, small: 0.1, big: 5, other: 1.2, overlap: 0.5, inside: 0.7, pile: 20 };
export const MAX_PIECES = 250;

let model = null;
function openModel() {
  model ||= import('onnxruntime-node').then(async ({ default: ort }) => ({ ort, net: await ort.InferenceSession.create(fs.readFileSync(new URL('../_models/finder.onnx', import.meta.url))) })).catch((err) => { model = null; throw err; });
  return model;
}

const area = (b) => Math.max(0, b[2] - b[0]) * Math.max(0, b[3] - b[1]);
const shared = (a, b) => area([Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.min(a[3], b[3])]);

function oncePerPiece(list) {
  const kept = [];
  [...list].sort((a, b) => b.score - a.score).forEach((d) => {
    const seen = kept.some((k) => { const s = shared(k.box, d.box); return s / (area(k.box) + area(d.box) - s) > RULES.overlap || s / Math.min(area(k.box), area(d.box)) > RULES.inside; });
    if (!seen) kept.push(d);
  });
  return kept;
}

async function lookAt(img, [X, Y, W, H]) {
  const { ort, net } = await openModel();
  const input = new ort.Tensor('float32', toInput(cut(img, [X, Y, W, H], SIDE)), [1, 3, SIDE, SIDE]);
  const { logits, pred_boxes: boxes } = await net.run({ [net.inputNames[0]]: input });
  const [, rows, classes] = logits.dims;
  const quarter = W < img.width;
  const out = [];
  for (let q = 0; q < rows; q++) {
    const chance = (c) => 1 / (1 + Math.exp(-logits.data[q * classes + c]));
    let [score, leaf, other] = [0, 0, 0];
    const names = {};
    for (let c = 0; c < classes; c++) {
      const p = chance(c);
      if (!known.has(c)) { if (p > other) other = p; } else if (p >= 0.04) { if (FOOD[c]) names[FOOD[c]] = (names[FOOD[c]] || 0) + p; else leaf += p; }
    }
    // One piece often gets two or three crop names with a middling chance each. Together they show that it is a crop.
    score = Object.values(names).sort((a, b) => b - a).slice(0, 3).reduce((sum, p) => sum + p, 0);
    const [cx, cy, w, h] = boxes.data.slice(q * 4, q * 4 + 4);
    if (score < RULES.score || leaf > score || other > RULES.other * score || w * h > 0.75) continue;
    // A piece cut off by the edge of a quarter is left to the view that shows all of it.
    if (quarter && ((cx - w / 2 < 0.006 && X > 0) || (cy - h / 2 < 0.006 && Y > 0) || (cx + w / 2 > 0.994 && X + W < img.width) || (cy + h / 2 > 0.994 && Y + H < img.height))) continue;
    const fix = (v) => Math.min(1, Math.max(0, v));
    out.push({ score: Math.min(1, score), names, box: [fix((X + (cx - w / 2) * W) / img.width), fix((Y + (cy - h / 2) * H) / img.height), fix((X + (cx + w / 2) * W) / img.width), fix((Y + (cy + h / 2) * H) / img.height)] });
  }
  return out;
}

// The usual colour in the middle of a piece, without brightness, so shade does not matter much.
function colourOf(img, [x1, y1, x2, y2]) {
  const rgb = cut(img, [(x1 + (x2 - x1) * 0.25) * img.width, (y1 + (y2 - y1) * 0.25) * img.height, Math.max(1, (x2 - x1) * 0.5 * img.width), Math.max(1, (y2 - y1) * 0.5 * img.height)], 6);
  const mean = [0, 1, 2].map((c) => { let sum = 0; for (let i = c; i < rgb.length; i += 3) sum += rgb[i]; return sum / 36 + 8; });
  return [Math.log(mean[0] / mean[1]), Math.log(mean[1] / mean[2])];
}

// Other crops in the same photo are not counted: they look different and the model gives them another name.
// If most pieces would go, the name is not trusted and all of them stay.
function onlyCrop(img, list, crop) {
  const own = (d) => d.names[crop] || 0;
  const rival = (d) => Math.max(0, ...Object.entries(d.names).filter(([n]) => n !== crop).map(([, p]) => p));
  if (list.length < 12) {
    // A few pieces: a green sprout or another vegetable has almost no trace of the crop's own name.
    const rest = list.filter((d) => own(d) >= rival(d) * 0.35);
    return rest.some((d) => own(d) >= rival(d)) ? rest : list;
  }
  const typical = list.filter((d) => own(d) >= rival(d));
  if (typical.length < Math.max(3, list.length * 0.25)) return list;
  const colours = new Map(list.map((d) => [d, colourOf(img, d.box)]));
  const middle = [0, 1].map((k) => typical.map((d) => colours.get(d)[k]).sort((a, b) => a - b)[typical.length >> 1]);
  const away = (d) => Math.hypot(colours.get(d)[0] - middle[0], colours.get(d)[1] - middle[1]);
  const usual = typical.map(away).sort((a, b) => a - b)[Math.floor(typical.length * 0.75)];
  const limit = Math.max(0.16, usual * 1.6);
  const same = list.filter((d) => (own(d) >= rival(d) ? away(d) <= limit * 2 : own(d) >= rival(d) * 0.12 && away(d) <= limit));
  return same.length >= list.length * 0.4 ? same : list;
}

// chosen: the farmer's crop, as named in shared/cropData.js. Without it, the crop is guessed, or left empty.
// enough: with this many clear pieces the closer look at a pile is left out. Used when only a sample is graded.
export async function findPieces(img, chosen = '', { enough = Infinity } = {}) {
  let found = await lookAt(img, [0, 0, img.width, img.height]);
  let list = oncePerPiece(found);
  // A pile is looked at closer. So is a photo in which nothing was clear at first.
  const clear = list.filter((d) => d.score >= 0.3).length;
  if ((clear >= RULES.pile && clear < enough) || !clear) {
    const [w, h] = [Math.round(img.width * 0.58), Math.round(img.height * 0.58)];
    for (const [x, y] of [[0, 0], [img.width - w, 0], [0, img.height - h], [img.width - w, img.height - h]]) found = found.concat(await lookAt(img, [x, y, w, h]));
    list = oncePerPiece(found);
  }
  if (!list.length) return { pieces: [], crop: chosen };
  const strong = list[Math.floor(list.length * 0.15)].score;
  list = list.filter((d) => d.score >= strong * RULES.relative);
  // The usual size. Bigger pieces count more, because people photograph what is in front, not the background.
  const sizes = list.filter((d) => d.score >= strong * 0.6).map((d) => area(d.box)).sort((a, b) => a - b);
  const half = sizes.reduce((sum, a) => sum + a, 0) / 2;
  let covered = 0;
  const middle = sizes.find((a) => { covered += a; return covered >= half; });
  list = list.filter((d) => area(d.box) > middle * RULES.small && area(d.box) < middle * RULES.big).slice(0, MAX_PIECES);
  // The guess is the name that all pieces together support most, among crops sold on KhetFlow. It counts only
  // if it is the best name for enough of the pieces. If not, the farmer is asked.
  const votes = {};
  list.forEach((d) => Object.entries(d.names).forEach(([name, p]) => { if (CROP_DATA[name]) votes[name] = (votes[name] || 0) + p; }));
  const guess = Object.entries(votes).sort((a, b) => b[1] - a[1])[0]?.[0] || '';
  const agree = list.filter((d) => d.names[guess] >= Math.max(...Object.values(d.names))).length;
  const crop = chosen || (agree >= list.length * 0.4 ? guess : '');
  const pieces = crop ? onlyCrop(img, list, crop) : list;
  return { crop, pieces: pieces.map(({ box, score }) => ({ box: box.map((v) => Number(v.toFixed(4))), score })) };
}
