import { getMandi } from './_lib/mandi.js';
import { applyCors, text, UserError } from './_lib/server.js';

// Public: GET /api/mandi?place=Guwahati
export default async function handler(req, res) {
  applyCors(req, res);
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'GET') return res.status(405).json({ error: 'Use GET.' });
  try {
    const data = await getMandi(text(req.query?.place || 'Assam', 80));
    res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
    return res.status(200).json(data);
  } catch (err) {
    if (!(err instanceof UserError)) console.error('mandi failed', err);
    return res.status(err.status || 500).json({ error: err instanceof UserError ? err.message : 'Prices are not available right now.' });
  }
}
