// Vercel serverless function: grades produce photos with Groq vision.
// The Groq key lives only in the GROQ_API_KEY environment variable and never reaches the browser.
import { Buffer } from 'node:buffer';
import process from 'node:process';
import { createVerify } from 'node:crypto';

const MODEL = 'qwen/qwen3.8-27b';
const FIREBASE_PROJECT_ID = process.env.FIREBASE_PROJECT_ID || 'khetflow-38a6e';
const CERTS_URL = 'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
const MAX_IMAGE_CHARS = 3_000_000;
const HEAP_SAMPLE_SIZE = 12;
// The free Groq plan allows 1,000 output tokens a minute, and this reserve counts against it.
const MAX_OUTPUT_TOKENS = 600;
const MAX_WAIT_SECONDS = 15;

const ALLOWED_ORIGINS = new Set([
  'https://khetflow.com',
  'https://www.khetflow.com',
  'https://farmer-portal-yourproject.web.app',
  'https://farmer-portal-yourproject.firebaseapp.com',
  'http://localhost:5173',
  'http://localhost:4173'
]);

const RUBRIC = `For each piece output one tight bounding box [x1, y1, x2, y2].
Rules for detection:
- One box per physical piece. Never box the same piece twice. Never box a gap, shadow, stem, loose skin, leaf, bag, tool, tube, table or any other object.
- A long, curved, forked or pinched piece is still one piece.
- Only box pieces that are at least half visible. Ignore any plain grey border.

Rules for grading. Look at the whole surface of each piece, then name the defect in 1 to 3 words ("none" if sound), then choose the grade:
- "B": sound and firm. Odd shape, odd size, dirt, roots, dull colour, light surface marks, or torn/loose dry papery skin with healthy flesh beneath.
- "C": still edible but needs trimming or quick use. Sprouting (green shoot), shrivelled or wrinkled flesh, deep crack or cut, bruise, large scar, dark patches, or spots over much of the surface.
- "R": unsafe, must not be sold. Mould, rot, black or wet decay, leaking, soft collapse, insect holes with decay, or strongly green potato.
If no serious defect is visible, the grade is "B". Use "R" only when decay is clearly visible.

Return JSON only: {"items":[{"label":"Onion","bbox":[x1,y1,x2,y2],"defect":"torn skin","grade":"B"}]}
If there is no fruit or vegetable, return {"items":[]}.`;

export const PROMPTS = {
  items: `Detect and grade every individual piece of fruit or vegetable in this photo.\n\n${RUBRIC}`,
  heap: `This is a photo of a pile of produce. Choose the ${HEAP_SAMPLE_SIZE} pieces that are easiest to see, from all parts of the pile, both good and bad ones, then detect and grade each of them. If fewer are visible, grade those. Never return more than ${HEAP_SAMPLE_SIZE}.\n\n${RUBRIC}\nWrite the JSON minified on one line, with no line breaks, no indentation and no code fence.`
};

let certCache = { certs: null, expires: 0 };

async function getCerts() {
  if (certCache.certs && Date.now() < certCache.expires) return certCache.certs;
  const res = await fetch(CERTS_URL);
  if (!res.ok) throw new Error('Could not load Firebase certificates');
  const maxAge = Number(/max-age=(\d+)/.exec(res.headers.get('cache-control') || '')?.[1] || 3600);
  certCache = { certs: await res.json(), expires: Date.now() + maxAge * 1000 };
  return certCache.certs;
}

const decodePart = (part) => JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));

// Only signed-in KhetFlow users may spend the shared AI quota.
export async function verifyFirebaseToken(token, loadCerts = getCerts) {
  try {
    const [head, body, signature] = String(token || '').split('.');
    if (!signature) return null;
    const header = decodePart(head);
    const claims = decodePart(body);
    const now = Math.floor(Date.now() / 1000);
    if (header.alg !== 'RS256' || !header.kid) return null;
    if (claims.aud !== FIREBASE_PROJECT_ID) return null;
    if (claims.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`) return null;
    if (!claims.sub || !(claims.exp > now) || !(claims.iat <= now + 60)) return null;
    const certs = await loadCerts();
    if (!Object.hasOwn(certs, header.kid)) return null;
    const valid = createVerify('RSA-SHA256').update(`${head}.${body}`).verify(certs[header.kid], signature, 'base64url');
    return valid ? claims : null;
  } catch {
    return null;
  }
}

const titleCase = (s) => s.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase());

// Reads each piece on its own, so an unusual wrapper or a cut-off reply still gives usable results.
// Boxes stay on the model's 0-1000 scale; the app maps them to the photo.
export function readReply(text, limit) {
  const reply = String(text || '');
  const objects = reply.match(/\{[^{}]*\}/g) || [];
  const items = objects.flatMap((chunk) => {
    let piece;
    try {
      piece = JSON.parse(chunk);
    } catch {
      return [];
    }
    const box = Array.isArray(piece.bbox) ? piece.bbox.map(Number) : [];
    const grade = String(piece.grade || '').trim().toUpperCase().charAt(0);
    if (box.length !== 4 || box.some((n) => !Number.isFinite(n)) || !['B', 'C', 'R'].includes(grade)) return [];
    return [{
      crop_name: titleCase(String(piece.label || 'Produce').slice(0, 40)),
      box,
      grade,
      defect_tag: String(piece.defect || '').slice(0, 60)
    }];
  });
  if (items.length === 0 && !/\[\s*\]/.test(reply)) throw new Error('Unreadable model reply');
  return items.slice(0, limit);
}

export default async function handler(req, res) {
  const origin = req.headers.origin;
  res.setHeader('Vary', 'Origin');
  if (origin && (ALLOWED_ORIGINS.has(origin) || /^http:\/\/localhost:\d+$/.test(origin))) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
    res.setHeader('Access-Control-Max-Age', '86400');
  }
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ code: 'method', error: 'Use POST.' });

  const token = /^Bearer (.+)$/.exec(req.headers.authorization || '')?.[1];
  if (!(await verifyFirebaseToken(token))) {
    return res.status(401).json({ code: 'auth', error: 'Please log in again to use the AI scanner.' });
  }

  const { image, mode } = req.body || {};
  if (typeof image !== 'string' || !/^data:image\/(jpeg|png|webp);base64,/.test(image)) {
    return res.status(400).json({ code: 'image', error: 'A photo is required.' });
  }
  if (image.length > MAX_IMAGE_CHARS) {
    return res.status(413).json({ code: 'size', error: 'The photo is too large.' });
  }
  if (!process.env.GROQ_API_KEY) {
    return res.status(503).json({ code: 'setup', error: 'The AI scanner is not set up yet.' });
  }

  const scanMode = mode === 'heap' ? 'heap' : 'items';
  try {
    const askGroq = () => fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${process.env.GROQ_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: MODEL,
        messages: [{
          role: 'user',
          content: [
            { type: 'text', text: PROMPTS[scanMode] },
            { type: 'image_url', image_url: { url: image } }
          ]
        }],
        temperature: 0.1,
        reasoning_effort: 'none',
        max_tokens: MAX_OUTPUT_TOKENS
      }),
      signal: AbortSignal.timeout(20_000)
    });

    let groq = await askGroq();
    const wait = Number(groq.headers.get('retry-after'));
    if (groq.status === 429 && wait > 0 && wait <= MAX_WAIT_SECONDS) {
      await new Promise((resolve) => setTimeout(resolve, wait * 1000 + 300));
      groq = await askGroq();
    }
    if (groq.status === 429) {
      const retryAfter = Math.ceil(Number(groq.headers.get('retry-after')) || 30);
      return res.status(429).json({ code: 'busy', retryAfter, error: 'The AI scanner is busy.' });
    }
    const data = await groq.json();
    if (!groq.ok) {
      console.error('Groq error', groq.status, data?.error?.message);
      return res.status(502).json({ code: 'ai', error: 'The AI scanner is unavailable right now.' });
    }

    const choice = data.choices?.[0];
    const items = readReply(choice?.message?.content, scanMode === 'heap' ? HEAP_SAMPLE_SIZE : 60);
    return res.status(200).json({ mode: scanMode, model: MODEL, items, cutOff: choice?.finish_reason === 'length' });
  } catch (err) {
    console.error('Grade request failed', err?.message);
    return res.status(502).json({ code: 'ai', error: 'The AI scanner could not read this photo.' });
  }
}
