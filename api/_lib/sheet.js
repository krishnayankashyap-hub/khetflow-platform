// A second pair of eyes for crops that the KhetFlow grader has not learned: one small question about a
// numbered sheet of cut-out pieces. It is a bonus. If it is busy or slow, the farmer marks the pieces instead.
import process from 'node:process';
import { numberedSheet } from './picture.js';

const MODEL = 'qwen/qwen3.8-27b';
export const SHEET_SIDE = 168;
export const SHEET_MAX = 16;
let restUntil = 0;

const question = (crop, n) => `This sheet shows ${n} numbered close-up photos. Each shows one ${crop || 'piece of produce'} in the middle. Judge only the piece in the middle of each photo.
G = sound and firm. Dirt, loose dry papery skin, odd shape, odd colour or small surface marks are still G.
D = damaged but edible: green or white sprouts, wrinkled or shrivelled, deep cut or crack, bruise, large scars or many spots.
R = rotten: mould, black or wet decay, leaking, or collapsed.
Reply with one letter for every number from 1 to ${n}, like: 1G 2D 3G`;

export function readLetters(reply, n) {
  const out = Array(n).fill(null);
  for (const [, k, letter] of String(reply || '').matchAll(/(\d+)\s*[:=.)-]?\s*([GDR])\b/gi)) if (k >= 1 && k <= n) out[k - 1] ??= { G: 'B', D: 'C', R: 'R' }[letter.toUpperCase()];
  return out;
}

// pieces: small square pictures. Returns B, C, R or null for each, or null for all when there is no answer.
export async function askSheet(crop, pieces) {
  const none = pieces.map(() => null);
  if (!process.env.GROQ_API_KEY || !pieces.length || Date.now() < restUntil) return none;
  try {
    const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST', headers: { Authorization: `Bearer ${process.env.GROQ_API_KEY}`, 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(4_000),
      body: JSON.stringify({ model: MODEL, temperature: 0, reasoning_effort: 'none', max_tokens: 12 + pieces.length * 5, messages: [{ role: 'user', content: [{ type: 'text', text: question(crop, pieces.length) }, { type: 'image_url', image_url: { url: numberedSheet(pieces, SHEET_SIDE) } }] }] })
    });
    if (res.status === 429) { restUntil = Date.now() + Math.min(600, Number(res.headers.get('retry-after')) || 60) * 1000; return none; }
    if (!res.ok) return none;
    return readLetters((await res.json()).choices?.[0]?.message?.content, pieces.length);
  } catch {
    // It is only a bonus, so a slow answer must not keep the farmer waiting again and again.
    restUntil = Date.now() + 120_000;
    return none;
  }
}
