import { auth } from '../firebase/config';
import { padToSquare } from '../../../shared/imageTools.js';
import { cleanItems } from '../../../shared/boxMath.js';

const API_BASE = import.meta.env.VITE_API_BASE || 'https://khetflow.com';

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
  return { items: cleanItems(data.items, width, height, { heap: mode === 'heap' }), cutOff: Boolean(data.cutOff) };
}
