// Turns graded sample pieces from a heap into kilograms per grade.
import { zoneShare } from './heapScan.js';

export const GRADES = ['B', 'C', 'R'];

export function countGrades(items) {
  const byCrop = {};
  items.forEach(({ crop_name: crop, grade }) => {
    byCrop[crop] ||= { B: 0, C: 0, R: 0 };
    byCrop[crop][grade] += 1;
  });
  return byCrop;
}

// Splits the heap weight by the graded sample. Each zone of the heap counts for the produce it holds.
// Rejected produce is counted but never listed.
export function splitHeap(items, totalKg) {
  const kg = Number(totalKg) > 0 ? Number(totalKg) : 0;
  return Object.entries(countGrades(items)).flatMap(([crop, counts]) => GRADES.filter((grade) => counts[grade]).map((grade) => {
    const { share, low, high } = zoneShare(items, (it) => it.crop_name === crop && it.grade === grade);
    return { crop, grade, count: counts[grade], percent: Math.round(share * 100), low: Math.round(low * 100), high: Math.round(high * 100), kg: Number((share * kg).toFixed(1)) };
  }));
}
