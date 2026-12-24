// Heap Pass: every sack of a heap is checked. First its produce lies on the ground and the farmer walks around it,
// then photos follow while it goes into the sack. The server grades every photo and writes one report for the buyer.

export const WALK_SECONDS = 8;
// Pictures kept from one walk.
export const WALK_PHOTOS = 3;
export const MAX_SACKS = 200;
// Three photos while filling. Five when the first look is uneven.
export const FILL_LEVELS = { 3: ['one third', 'two thirds', 'full'], 5: ['one fifth', 'two fifths', 'three fifths', 'four fifths', 'full'] };
const UNEVEN = 15;
// A gap this big between the ground and the sack is worth a warning.
const HIDDEN_GAP = 15;
// No photo grader is perfect, so the report never claims to be closer than this.
const LEAST_MARGIN = 5;
const MOST_MARGIN = 25;
const GRADES = ['B', 'C', 'R'];

// Counts of B, C and R in one photo. Every graded piece counts, also when the grader is not sure:
// bad pieces are harder to be sure about, so leaving them out would make every heap look better than it is.
export function countPhoto(pieces) {
  const n = (g) => pieces.filter((p) => p.grade === g).length;
  return { B: n('B'), C: n('C'), R: n('R') };
}

const total = (c) => c.B + c.C + c.R;
const mean = (list) => list.reduce((s, v) => s + v, 0) / list.length;
const shares = (counts) => Object.fromEntries(GRADES.map((g) => [g, mean(counts.map((c) => c[g] / total(c)))]));

// Whole percentages that always add up to 100.
export function toPercent(share) {
  const out = { B: Math.floor(share.B * 100 + 1e-9), C: Math.floor(share.C * 100 + 1e-9), R: Math.floor(share.R * 100 + 1e-9) };
  const order = ['R', 'C', 'B'].sort((a, b) => (share[b] * 100 - out[b]) - (share[a] * 100 - out[a]));
  for (let i = 0; out.B + out.C + out.R < 100; i++) out[order[i % 3]] += 1;
  return out;
}

// The first photo in the sack is compared with the ground. If they differ, or if there are rejects, five photos are asked for.
export function photosNeeded(walk, firstFill) {
  const [ground, inside] = [shares(walk), shares([firstFill])];
  return Math.abs(ground.B - inside.B) * 100 > UNEVEN || Math.max(ground.R, inside.R) * 100 > 5 ? 5 : 3;
}

// One sack: the ground and the filling count the same.
export function sackResult({ walk, fills }) {
  const [ground, inside] = [shares(walk), shares(fills)];
  const share = Object.fromEntries(GRADES.map((g) => [g, (ground[g] + inside[g]) / 2]));
  const looks = [...walk, ...fills].map((c) => c.B / total(c));
  const m = mean(looks);
  const spread = Math.sqrt(looks.reduce((s, v) => s + (v - m) ** 2, 0) / Math.max(1, looks.length - 1));
  return {
    share, percent: toPercent(share), pieces: [...walk, ...fills].reduce((s, c) => s + total(c), 0), photos: looks.length,
    error: spread / Math.sqrt(looks.length), worseInside: (ground.B - inside.B) * 100 >= HIDDEN_GAP
  };
}

// How far the Grade B share could be off, in points. Every sack is checked, so only what a photo cannot show is left.
export function marginOf(sacks) {
  const pieces = sacks.reduce((s, x) => s + x.pieces, 0);
  const p = (mean(sacks.map((x) => x.share.B)) * pieces + 1) / (pieces + 2);
  const few = 1.96 * Math.sqrt((p * (1 - p)) / pieces);
  const uneven = (2.4 * Math.sqrt(sacks.reduce((s, x) => s + x.error ** 2, 0))) / sacks.length;
  return Math.min(MOST_MARGIN, Math.max(LEAST_MARGIN, Math.ceil(Math.max(few, uneven) * 100)));
}

// sacks: the results from sackResult, in the order they were filled.
export function makeReport({ sacks, kgEach }) {
  const share = Object.fromEntries(GRADES.map((g) => [g, mean(sacks.map((x) => x.share[g]))]));
  const percent = toPercent(share);
  const all = sacks.length * kgEach;
  const kg = { C: Math.round((all * percent.C) / 10) / 10, R: Math.round((all * percent.R) / 10) / 10 };
  kg.B = Math.round((all - kg.C - kg.R) * 10) / 10;
  const each = sacks.map((x) => x.percent.B);
  return {
    percent, kg: { ...kg, total: all }, margin: marginOf(sacks), pieces: sacks.reduce((s, x) => s + x.pieces, 0), photos: sacks.reduce((s, x) => s + x.photos, 0),
    sacks: sacks.length, checked: sacks.length, kgEach, best: Math.max(...each), weakest: Math.min(...each), worseInside: sacks.some((x) => x.worseInside)
  };
}
