// Turns graded sample pieces from a heap into kilograms per grade.

export const GRADES = ['B', 'C', 'R'];

// Loose-heap bulk density in kg per cubic metre. Typical values, used only for a rough estimate.
const BULK_DENSITY = { onion: 600, potato: 650, tomato: 600, carrot: 550, cabbage: 400, cauliflower: 300, brinjal: 350, okra: 300, ginger: 550, garlic: 450 };
const DEFAULT_DENSITY = 550;
// A real heap sits between a cone (0.26) and a dome (0.52) of its length x width x height box.
const HEAP_SHAPE = 0.39;

export function estimateHeapKg(cropName, lengthM, widthM, heightM) {
  const dims = [lengthM, widthM, heightM].map(Number);
  if (dims.some((n) => !(n > 0))) return 0;
  const name = String(cropName || '').toLowerCase();
  const key = Object.keys(BULK_DENSITY).find((k) => name.includes(k));
  return Math.round(dims[0] * dims[1] * dims[2] * HEAP_SHAPE * (key ? BULK_DENSITY[key] : DEFAULT_DENSITY));
}

export function countGrades(items) {
  const byCrop = {};
  items.forEach(({ crop_name: crop, grade }) => {
    byCrop[crop] ||= { B: 0, C: 0, R: 0 };
    byCrop[crop][grade] += 1;
  });
  return byCrop;
}

// 95% Wilson interval, returned as whole percentages.
export function shareRange(count, total) {
  if (!total) return { low: 0, high: 100 };
  const z = 1.96;
  const p = count / total;
  const d = 1 + (z * z) / total;
  const mid = (p + (z * z) / (2 * total)) / d;
  const half = (z * Math.sqrt((p * (1 - p)) / total + (z * z) / (4 * total * total))) / d;
  return { low: Math.max(0, Math.round((mid - half) * 100)), high: Math.min(100, Math.round((mid + half) * 100)) };
}

// Splits the heap weight by the graded sample. Rejected produce is counted but never listed.
export function splitHeap(items, totalKg) {
  const total = items.length;
  const kg = Number(totalKg) > 0 ? Number(totalKg) : 0;
  const rows = [];
  Object.entries(countGrades(items)).forEach(([crop, counts]) => {
    GRADES.forEach((grade) => {
      if (!counts[grade]) return;
      rows.push({
        crop,
        grade,
        count: counts[grade],
        percent: Math.round((counts[grade] / total) * 100),
        ...shareRange(counts[grade], total),
        kg: Number(((counts[grade] / total) * kg).toFixed(1))
      });
    });
  });
  return rows;
}
