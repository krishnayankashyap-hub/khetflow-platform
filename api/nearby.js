// How many kitchens are near the farmer's farm, counted on OpenStreetMap. Saved for 30 days for each area.
import { geocodeStrict } from '../shared/geoRouting.js';
import { pinCoords } from '../shared/places.js';
import { db, endpoint, requireRole } from './_lib/server.js';

const RADIUS_KM = 8;
const KEEP_MS = 30 * 24 * 3600_000;
const HEADERS = { 'User-Agent': 'KhetFlow/1.0 (+https://khetflow.com)' };
const none = { kitchens: null, institutions: null, radiusKm: RADIUS_KM };

async function countAround([lat, lon]) {
  const near = `(around:${RADIUS_KM * 1000},${lat},${lon})`;
  const query = `[out:json][timeout:20];(nwr["amenity"~"^(restaurant|fast_food|cafe|food_court)$"]${near};nwr["tourism"~"^(hotel|guest_house|hostel)$"]${near};);out count;(nwr["amenity"~"^(hospital|college|university|school)$"]${near};);out count;`;
  const res = await fetch('https://overpass-api.de/api/interpreter', { method: 'POST', headers: { ...HEADERS, 'Content-Type': 'application/x-www-form-urlencoded' }, body: `data=${encodeURIComponent(query)}`, signal: AbortSignal.timeout(22_000) });
  if (!res.ok) throw new Error(`map service answered ${res.status}`);
  const counts = ((await res.json()).elements || []).map((e) => Number(e.tags?.total));
  if (counts.length !== 2 || !counts.every(Number.isFinite)) throw new Error('map service gave no counts');
  return { kitchens: counts[0], institutions: counts[1] };
}

export default endpoint({
  async kitchens(user) {
    const { profile } = await requireRole(user, 'farmer');
    const coords = pinCoords(profile.pin, profile.location) || await geocodeStrict(profile.location, HEADERS);
    if (!coords) return none;
    // About 1 km squares, so neighbours share one answer.
    const [lat, lon] = coords.map((n) => Number(n).toFixed(2));
    const ref = db().collection('nearby_cache').doc(`${lat}_${lon}`);
    const saved = (await ref.get()).data();
    if (saved && Date.now() - saved.at < KEEP_MS) return { ...none, kitchens: saved.kitchens, institutions: saved.institutions };
    try {
      const found = await countAround([lat, lon]);
      await ref.set({ ...found, at: Date.now() });
      return { ...none, ...found };
    } catch (err) {
      console.error('Nearby kitchens failed', err.message);
      return saved ? { ...none, kitchens: saved.kitchens, institutions: saved.institutions } : none;
    }
  }
});
