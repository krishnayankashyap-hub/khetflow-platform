import { auth } from '../firebase/config';
import { API_BASE, callApi } from '../../../shared/api.js';
import { cleanItems } from '../../../shared/boxMath.js';
import { graderKey, joinGrades } from '../../../shared/gradeCheck.js';
import { cutPieces, padToSquare } from '../../../shared/imageTools.js';

export async function gradePhoto(photo, mode) {
  const { image, width, height } = await padToSquare(photo);
  const token = await auth.currentUser?.getIdToken();
  let res;
  try {
    res = await fetch(`${API_BASE}/api/grade`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token || ''}` },
      body: JSON.stringify({ image, mode }),
      signal: AbortSignal.timeout(60000)
    });
  } catch {
    throw new Error('No connection to the AI scanner. Check your internet and try again.');
  }
  const data = await res.json().catch(() => ({}));
  if (res.status === 429) {
    throw new Error(data.retryAfter > 90
      ? "Today's free AI scans are used up. Please add this produce by hand."
      : `The AI scanner is busy. Try again in ${data.retryAfter || 30} seconds.`);
  }
  if (!res.ok || !Array.isArray(data.items)) throw new Error(data.error || 'The AI scanner could not read this photo.');
  const items = cleanItems(data.items, width, height, { heap: mode === 'heap' });
  return { items: await secondCheck(photo, items), cutOff: Boolean(data.cutOff) };
}

// ---------- The KhetFlow grader ----------
let known = null;
export function knownCrops() {
  known ||= callApi(auth, 'inspect', { action: 'crops' }).then((d) => d.crops).catch(() => { known = null; return []; });
  return known;
}

async function check(photo, list) {
  const images = await cutPieces(photo, list.map((it) => it.box));
  return (await callApi(auth, 'inspect', { action: 'check', pieces: list.map((it, i) => ({ crop: it.crop_name, image: images[i] })) })).checks;
}

// A second opinion on each piece. If it cannot be reached, the scanner's grades stand as they are.
async function secondCheck(photo, items) {
  try {
    const crops = await knownCrops();
    const mine = items.filter((it) => crops.includes(graderKey(it.crop_name))).slice(0, 24);
    if (!mine.length) return items.map((it) => ({ ...it, trust: 'single' }));
    const checks = new Map((await check(photo, mine)).map((c, i) => [mine[i], c]));
    return items.map((it) => ({ ...it, ...joinGrades(it.grade, checks.get(it)) }));
  } catch (err) {
    console.error('Second check failed', err);
    return items.map((it) => ({ ...it, trust: 'single' }));
  }
}

// One piece, with only the KhetFlow grader. Used when the AI scanner is busy.
export const PIECE_BOX = [140, 140, 860, 860];
export async function gradeOnePiece(photo, cropName) {
  const piece = { crop_name: cropName, box: PIECE_BOX };
  const [c] = await check(photo, [piece]);
  if (c.state === 'untaught') throw new Error('The KhetFlow grader has not learned this crop yet. Please add it by hand.');
  return { ...piece, grade: c.leans === 'good' ? 'B' : 'C', defect_tag: c.leans === 'good' ? 'none' : 'damage seen', trust: c.state === 'unsure' ? 'look' : 'single' };
}
