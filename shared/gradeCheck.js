import { cropKey } from './cropData.js';

// The grader's name for a crop. Limes are learned, although they are not in the price list.
export const graderKey = (name) => (/\b(limes?|lemons?|nimbu|nemu)\b/i.test(String(name)) ? 'lime' : cropKey(name));

// Joins the two opinions on a piece: the AI scanner (grades B, C and R) and the KhetFlow grader (good or bad).
// trust: 'double' both agree, 'single' one opinion or not sure, 'look' the farmer should look closely.
export function joinGrades(grade, check) {
  if (!check || check.state === 'untaught') return { grade, trust: 'single' };
  const agree = (check.leans === 'good') === (grade === 'B');
  if (agree) return { grade, trust: check.state === 'unsure' ? 'single' : 'double' };
  // They disagree. The lower grade stands until the farmer decides, so bad produce is never sold as good.
  return { grade: grade === 'B' ? 'C' : grade, trust: 'look' };
}
