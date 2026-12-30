// A second pair of eyes for crops that the KhetFlow grader has not learned: one small question about a
// numbered sheet of cut-out pieces. It is a bonus. If it is busy or slow, the farmer marks the pieces instead.
import process from 'node:process';
import { numberedSheet } from './picture.js';

const MODEL = 'qwen/qwen3.8-27b';
export const SHEET_SIDE = 168;
export const SHEET_MAX = 16;
const LONGEST_WAIT = 7_000;
let restUntil = 0;

// The question has no example answer: with "1G 2D 3G" in it, the model sometimes copied that instead of looking.
// Without this order it often explains every piece in long sentences, and the answer is cut off before the first letter.
const SHORT = 'You sort produce. You answer with the numbers and letters only, never with words or explanations.';
const question = (crop, n) => `This sheet shows ${n} numbered close-up photos. Each shows one ${crop || 'piece of produce'} in the middle. Judge only the piece in the middle of each photo.
G = healthy and firm. Odd shape, odd size, odd colour, dirt, loose dry papery skin or small marks on the skin are still G.
D = damaged or a little spoiled, but still usable: green or white sprouts, wrinkled or shrivelled, bruise, deep cut or crack, large scars, many spots, or a small bad patch that can be cut away.
R = rotten: mould, black or wet decay, leaking, collapsed, or mostly spoiled.
Look at each photo on its own. For every number from 1 to ${n}, reply with the number and its letter, separated by spaces.`;

export function readLetters(reply, n) {
  const out = Array(n).fill(null);
  for (const [, k, letter] of String(reply || '').matchAll(/(\d+)\s*[:=.)-]?\s*([GDR])\b/gi)) if (k >= 1 && k <= n) out[k - 1] ??= { G: 'B', D: 'C', R: 'R' }[letter.toUpperCase()];
  return out;
}

// pieces: small square pictures. Returns B, C, R or null for each, or null for all when there is no answer.
// patient: a farmer looks at a few single pieces, so a busy moment is waited for, and it is asked once more.
export async function askSheet(crop, pieces, { patient = false } = {}) {
  const none = pieces.map(() => null);
  if (!process.env.GROQ_API_KEY || !pieces.length) return none;
  for (let left = patient ? 2 : 1; left > 0; left--) {
    const wait = restUntil - Date.now();
    if (wait > 0) {
      if (!patient || wait > LONGEST_WAIT) return none;
      await new Promise((r) => { setTimeout(r, wait); });
    }
    try {
      const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST', headers: { Authorization: `Bearer ${process.env.GROQ_API_KEY}`, 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(patient ? 8_000 : 4_000),
        body: JSON.stringify({ model: MODEL, temperature: 0, reasoning_effort: 'none', max_tokens: 12 + pieces.length * 6, messages: [{ role: 'system', content: SHORT }, { role: 'user', content: [{ type: 'text', text: question(crop, pieces.length) }, { type: 'image_url', image_url: { url: numberedSheet(pieces, SHEET_SIDE, Math.min(4, pieces.length)) } }] }] })
      });
      if (res.status === 429) { restUntil = Date.now() + Math.min(600, Number(res.headers.get('retry-after')) || 60) * 1000; continue; }
      if (!res.ok) return none;
      const letters = readLetters((await res.json()).choices?.[0]?.message?.content, pieces.length);
      if (letters.some(Boolean)) return letters;
    } catch {
      // It is only a bonus, so a slow answer must not keep the farmer waiting again and again.
      restUntil = Date.now() + 120_000;
      return none;
    }
  }
  return none;
}
