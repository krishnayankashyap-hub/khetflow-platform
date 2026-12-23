// KhetFlow heap measuring: the volume of a heap from two side photos and a stick of known length.
// Points are fractions of the photo (0 to 1), so any photo size works.

// Loose-heap bulk density in kg per cubic metre. Typical values; a bucket test replaces them.
const BULK_DENSITY = { onion: 600, potato: 650, tomato: 600, carrot: 550, cabbage: 400, cauliflower: 300, brinjal: 350, okra: 300, ginger: 550, garlic: 450 };
const DEFAULT_DENSITY = 550;
// Main phone cameras are close to a 26 mm lens, so the focal length is about 0.72 of the photo's long side.
const FOCAL = 0.72;
// The farmer crouches and holds the phone level with the middle of the stick. From higher up, low heaps look too big.
const EYE = 0.5;
const SLICES = 60;

export const typicalDensity = (cropName) => {
  const name = String(cropName || '').toLowerCase();
  const key = Object.keys(BULK_DENSITY).find((k) => name.includes(k));
  return key ? BULK_DENSITY[key] : DEFAULT_DENSITY;
};

// Turns the taps on one photo into metres, seen from the middle of the heap.
// outline runs from the left foot over the top to the right foot. stick is its foot, then its tip.
// The stick stands beside the middle of the heap, so it gives the scale and the true ground level.
export function readView({ outline, stick, stickM, width, height }) {
  const px = ([x, y]) => [x * width, y * height];
  const pts = outline.map(px);
  const [foot, tip] = stick.map(px);
  const perM = Math.hypot(tip[0] - foot[0], tip[1] - foot[1]) / stickM;
  if (!(perM > 0) || pts.length < 3) return null;
  const [a, b] = [pts[0], pts.at(-1)];
  const base = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (!(base > 0) || b[0] <= a[0]) return null;
  // The line between the two feet is level, even if the phone was tilted.
  const [ux, uy] = [(b[0] - a[0]) / base, (b[1] - a[1]) / base];
  const flat = ([x, y]) => [((x - a[0]) * ux + (y - a[1]) * uy) / perM, ((x - a[0]) * uy - (y - a[1]) * ux) / perM];
  const ground = flat(foot)[1];
  const line = pts.map(flat).map(([x, z]) => [x, z - ground]);
  const [low, high] = [Math.max(line[0][1], line.at(-1)[1]), Math.max(...line.map((p) => p[1]))];
  if (!(high > 0) || high <= low) return null;
  const halves = Array.from({ length: SLICES }, (_, i) => {
    const z = low + ((i + 0.5) / SLICES) * (high - low);
    const cuts = [];
    for (let j = 1; j < line.length; j++) {
      const [p, q] = [line[j - 1], line[j]];
      if ((p[1] - z) * (q[1] - z) < 0) cuts.push(p[0] + ((z - p[1]) / (q[1] - p[1])) * (q[0] - p[0]));
    }
    return { z, half: cuts.length < 2 ? 0 : (Math.max(...cuts) - Math.min(...cuts)) / 2 };
  });
  return { halves, high, half: base / perM / 2, distance: (FOCAL * Math.max(width, height)) / perM };
}

// Removes what the camera does to a near or far point. ridge is half the length of the straight middle part
// of a long heap; end is true for the photo taken along the ridge.
function trueShape({ halves, high, distance: D }, ridge, end) {
  const near = Math.max(0.5, D - ridge);
  const list = halves.map(({ z, half }) => {
    const sin = half / Math.hypot(half, D);
    const round = end ? near * sin : Math.max(0, half - ridge) * (D / Math.hypot(half, D));
    const depth = end ? near - round * sin : D - round * sin;
    return { z: EYE - ((EYE - z) * depth) / D, half: end ? round : ridge + round };
  });
  // Along a ridge, the highest line belongs to the far end when looking down on it, and to the near end otherwise.
  const top = end ? EYE - ((EYE - high) * (high < EYE ? D + ridge : near)) / D : high;
  const at = (z) => {
    const i = list.findIndex((p) => p.z >= z);
    if (i === 0) return list[0].half;
    const [p, q] = i < 0 ? [list.at(-1), { z: top, half: end ? 0 : ridge }] : [list[i - 1], list[i]];
    return Math.max(0, p.half + (Math.min(1, (z - p.z) / Math.max(1e-6, q.z - p.z))) * (q.half - p.half));
  };
  return { top, at };
}

// Area of one level slice. Round heaps are ellipses; long ones are closer to a rounded bar.
const sliceArea = (w1, w2) => {
  const [long, short] = w1 > w2 ? [w1, w2] : [w2, w1];
  const ellipse = (Math.PI / 4) * long * short;
  return (ellipse + (Math.PI / 4) * short * short + (long - short) * short) / 2;
};

// side: photo of the long side. end: photo of the short side, a quarter turn around the heap.
// Both are needed: from one side, a long heap and a round heap look the same.
export function heapVolume(side, end) {
  if (!side || !end) return null;
  const [long, short] = end.half > side.half ? [end, side] : [side, end];
  let [one, two, ridge] = [null, null, 0];
  for (let i = 0; i < 6; i++) {
    two = trueShape(short, ridge, true);
    one = trueShape(long, ridge, false);
    ridge = Math.max(0, (one.at(0) - two.at(0) + ridge) / 2);
  }
  const top = (one.top + two.top) / 2;
  if (!(top > 0)) return null;
  let m3 = 0;
  for (let i = 0; i < SLICES; i++) {
    const f = (i + 0.5) / SLICES;
    m3 += sliceArea(2 * one.at(f * one.top), 2 * two.at(f * two.top)) * (top / SLICES);
  }
  // The same heap must have the same height in both photos. If not, a stick stood in the wrong place.
  return { m3, top, length: 2 * one.at(0), width: 2 * two.at(0), steady: Math.abs(one.top - two.top) / top <= 0.15 };
}

// kg per cubic metre from a bucket the farmer filled loosely and weighed.
export function bucketDensity(litres, kg) {
  const d = (Number(kg) / Number(litres)) * 1000;
  return d >= 100 && d <= 1100 ? d : null;
}

// The shown range covers about 9 of 10 heaps: 16% for the volume (measured on simulated heaps in
// tests/heapScan.test.mjs), plus 8% for a bucket test or 20% for a typical density.
export function heapWeight(volume, cropName, bucket) {
  if (!volume) return null;
  const measured = bucket ? bucketDensity(bucket.litres, bucket.kg) : null;
  const kg = volume.m3 * (measured || typicalDensity(cropName));
  const off = Math.hypot(0.16, measured ? 0.08 : 0.2);
  return { kg: Math.round(kg), low: Math.round(kg * (1 - off)), high: Math.round(kg * (1 + off)), off: Math.round(off * 100), measured: Boolean(measured) };
}

// ---------- Grading a heap by zones ----------
// The outside is easy to see but holds only about half of a heap. Each zone counts for the produce it holds:
// a cone 0.8 times as big as the heap holds 0.8 x 0.8 x 0.8 = 51% of it, so the inside gets half.
export const ZONES = { top: { share: 0.1, label: 'Top' }, side: { share: 0.4, label: 'Sides' }, inside: { share: 0.5, label: 'Inside' } };
export const ZONE_PLAN = ['top', 'side', 'inside', 'side', 'inside', 'inside', 'side', 'inside'];
// Pieces in one photo lie together and resemble each other, so they count for less than separate ones.
const CLUMP = 1.6;
const Z95 = 1.96;

// Share of pieces for which test() is true, with a 95% range.
export function zoneShare(items, test) {
  const zones = Object.entries(ZONES).map(([id, { share }]) => {
    const list = items.filter((it) => (it.zone || 'side') === id);
    return { id, share, n: list.length, hits: list.filter(test).length };
  }).filter((z) => z.n);
  if (!zones.length) return { share: 0, low: 0, high: 1, n: 0 };
  const all = zones.reduce((s, z) => s + z.share, 0);
  const p = zones.reduce((s, z) => s + (z.share / all) * (z.hits / z.n), 0);
  const n = 1 / zones.reduce((s, z) => s + ((z.share / all) ** 2 * CLUMP) / z.n, 0);
  const d = 1 + Z95 ** 2 / n;
  const mid = (p + Z95 ** 2 / (2 * n)) / d;
  const half = (Z95 * Math.sqrt((p * (1 - p)) / n + Z95 ** 2 / (4 * n * n))) / d;
  return { share: p, low: Math.max(0, mid - half), high: Math.min(1, mid + half), n };
}

// Which part of the heap to photograph next, and whether the result is already good enough.
export function nextSample(photos, goal = 0.15) {
  const items = photos.flatMap((p) => p.items.map((it) => ({ ...it, zone: p.zone })));
  const good = zoneShare(items, (it) => it.grade === 'B');
  const missing = Object.keys(ZONES).filter((z) => !photos.some((p) => p.zone === z));
  const margin = (good.high - good.low) / 2;
  const enough = !missing.length && margin <= goal;
  // After every zone is seen, the zone that adds the most doubt comes next.
  const doubt = Object.entries(ZONES).map(([id, { share }]) => ({ id, v: share ** 2 / Math.max(1, items.filter((it) => it.zone === id).length) })).sort((a, b) => b.v - a.v)[0].id;
  return { enough, margin, zone: missing[0] || doubt };
}
