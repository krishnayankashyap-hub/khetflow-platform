import { cropKey } from './cropData.js';

// The grader's name for a crop. Limes are learned, although they are not in the price list.
export const graderKey = (name) => (/\b(limes?|lemons?|nimbu|nemu)\b/i.test(String(name)) ? 'lime' : cropKey(name));

// Joins two opinions on a piece into B (good), C (damaged), R (rotten) or null (not checked).
// own: the KhetFlow grader, { good, sure, rotten }, or nothing for a crop that it has not learned.
// other: B, C or R from the numbered sheet, or nothing when it was not asked or did not answer.
// Without a second opinion, a piece that our grader is not sure about gets its best guess, and the farmer looks at it.
// When a sure grader and the sheet disagree, the lower grade stands and the farmer looks too.
export function joinGrades(own, other) {
  if (!own) return { grade: other || null, look: false };
  if (!own.sure) return { grade: other || (own.good ? 'B' : own.rotten ? 'R' : 'C'), look: !other };
  if (own.good) return { grade: 'B', look: false };
  return { grade: other === 'R' || own.rotten ? 'R' : 'C', look: other === 'B' };
}

// What the farmer hears: "out of 10". Unchecked pieces do not count. Any damage shows as at least 1.
export function outOfTen(pieces) {
  const seen = pieces.filter((p) => p.grade);
  if (!seen.length) return { good: 10, damaged: 0, rotten: 0 };
  const part = (g) => { const n = seen.filter((p) => p.grade === g).length; return n ? Math.max(1, Math.round((n / seen.length) * 10)) : 0; };
  const rotten = Math.min(10, part('R'));
  const damaged = Math.min(10 - rotten, part('C'));
  return { good: 10 - rotten - damaged, damaged, rotten };
}
