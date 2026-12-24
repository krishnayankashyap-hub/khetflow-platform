// Heap Pass: checks a big heap fairly while it is filled into sacks.
// The server picks the sacks at random, so nobody knows which one is next, and every part of the heap gets a turn.

export const WALK_SECONDS = 15;
// One picture for each side of the heap.
export const WALK_PHOTOS = 4;
export const MAX_SACKS = 500;
// A gap this big between the outside and the sacks is worth a warning.
const HIDDEN_GAP = 15;
// No photo grader is perfect, so the report never claims to be closer than this.
const LEAST_MARGIN = 5;
const MOST_MARGIN = 25;

export const checksFor = (sacks) => (sacks <= 3 ? sacks : sacks <= 10 ? 3 : sacks <= 25 ? 5 : sacks <= 60 ? 6 : sacks <= 120 ? 8 : 10);

// One random sack from each equal part of the heap. pick(a, b) gives a whole number from a to b.
export function pickSacks(sacks, pick) {
  const parts = checksFor(sacks);
  return Array.from({ length: parts }, (_, i) => pick(Math.floor((i * sacks) / parts) + 1, Math.floor(((i + 1) * sacks) / parts)));
}

// Counts of B, C and R in one photo. Every graded piece counts, also when the grader is not sure:
// bad pieces are harder to be sure about, so leaving them out would make every heap look better than it is.
export function countPhoto(pieces) {
  const n = (g) => pieces.filter((p) => p.grade === g).length;
  return { B: n('B'), C: n('C'), R: n('R') };
}

const total = (c) => c.B + c.C + c.R;
const mean = (list) => list.reduce((s, v) => s + v, 0) / list.length;

// Every sack holds the same weight, so every sack counts the same, however many pieces its photo shows.
const shares = (counts) => Object.fromEntries(['B', 'C', 'R'].map((g) => [g, mean(counts.map((c) => c[g] / total(c)))]));

// Whole percentages that always add up to 100.
export function toPercent(share) {
  const out = { B: Math.floor(share.B * 100 + 1e-9), C: Math.floor(share.C * 100 + 1e-9), R: Math.floor(share.R * 100 + 1e-9) };
  const order = ['R', 'C', 'B'].sort((a, b) => (share[b] * 100 - out[b]) - (share[a] * 100 - out[a]));
  for (let i = 0; out.B + out.C + out.R < 100; i++) out[order[i % 3]] += 1;
  return out;
}

const T95 = [0, 12.7, 4.3, 3.18, 2.78, 2.57, 2.45, 2.36, 2.31, 2.26];

// How far the Grade B share could be off, in points: from few pieces, and from sacks that differ from each other.
export function marginOf(counts, sacks) {
  const k = counts.length;
  const pieces = counts.reduce((s, c) => s + total(c), 0);
  const p = (counts.reduce((s, c) => s + c.B, 0) + 1) / (pieces + 2);
  const few = 1.96 * Math.sqrt((p * (1 - p)) / pieces);
  const each = counts.map((c) => c.B / total(c));
  const m = mean(each);
  const spread = k > 1 ? Math.sqrt(each.reduce((s, v) => s + (v - m) ** 2, 0) / (k - 1)) : 0;
  const uneven = k > 1 ? T95[Math.min(k - 1, T95.length - 1)] * (spread / Math.sqrt(k)) * Math.sqrt(Math.max(0, 1 - k / sacks)) : k < sacks ? 1 : 0;
  return Math.min(MOST_MARGIN, Math.max(LEAST_MARGIN, Math.ceil(Math.max(few, uneven) * 100)));
}

// sackCounts and outsideCounts: lists of { B, C, R }. The sacks decide the result; the outside is only compared with them.
export function makeReport({ sackCounts, outsideCounts = [], sacks, kgEach }) {
  const percent = toPercent(shares(sackCounts));
  const all = Math.round(sacks * kgEach * 10) / 10;
  const kg = { C: Math.round((all * percent.C) / 10) / 10, R: Math.round((all * percent.R) / 10) / 10 };
  kg.B = Math.round((all - kg.C - kg.R) * 10) / 10;
  const outside = outsideCounts.length ? toPercent(shares(outsideCounts)) : null;
  return {
    percent, kg: { ...kg, total: all }, margin: marginOf(sackCounts, sacks),
    pieces: sackCounts.reduce((s, c) => s + total(c), 0), sacks, kgEach, checked: sackCounts.length,
    outside, worseInside: Boolean(outside && outside.B - percent.B >= HIDDEN_GAP)
  };
}
