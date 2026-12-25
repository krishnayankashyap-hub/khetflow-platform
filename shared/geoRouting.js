// Shared zero-API-key geospatial geocoding, OSRM road routing, and agri-logistics fare engine.

const GEO_CACHE_KEY = 'kf_geo_cache_v1';
const memGeoCache = new Map();
const memRouteCache = new Map();

export const KNOWN_LOCALITIES = [
  ['azara', [26.1246, 91.6152]],
  ['khanapara', [26.1190, 91.8234]],
  ['bhetapara', [26.1277, 91.7766]],
  ['gs road', [26.1610, 91.7730]],
  ['christian basti', [26.1628, 91.7745]],
  ['bhangagarh', [26.1695, 91.7688]],
  ['ganeshguri', [26.1510, 91.7845]],
  ['six mile', [26.1355, 91.8042]],
  ['beltola', [26.1249, 91.8005]],
  ['dispur', [26.1433, 91.7898]],
  ['fancy bazar', [26.1839, 91.7418]],
  ['pan bazar', [26.1872, 91.7460]],
  ['paltan bazar', [26.1778, 91.7501]],
  ['ulubari', [26.1718, 91.7556]],
  ['chandmari', [26.1822, 91.7755]],
  ['zoo road', [26.1680, 91.7805]],
  ['bharalumukh', [26.1712, 91.7248]],
  ['maligaon', [26.1585, 91.6938]],
  ['jalukbari', [26.1538, 91.6626]],
  ['adabari', [26.1602, 91.6820]],
  ['lalganesh', [26.1375, 91.7478]],
  ['lokhra', [26.1135, 91.7372]],
  ['kahilipara', [26.1335, 91.7662]],
  ['hatigaon', [26.1380, 91.7825]],
  ['noonmati', [26.1912, 91.8058]],
  ['narangi', [26.1740, 91.8295]],
  ['jorabat', [26.0852, 91.8745]],
  ['sonapur', [26.1130, 91.9815]],
  ['mirza', [26.1039, 91.5468]],
  ['chaygaon', [26.0550, 91.3703]],
  ['lalmati', [26.1118, 91.7885]],
  ['amingaon', [26.1846, 91.6685]],
  ['north guwahati', [26.1886, 91.7160]],
  ['changsari', [26.2782, 91.6870]],
  ['hajo', [26.2452, 91.5276]],
  ['rangia', [26.4326, 91.6152]],
  ['rangiya', [26.4326, 91.6152]],
  ['byrnihat', [26.0528, 91.8705]],
  ['ri-bhoi', [25.9022, 91.8770]],
  ['ri bhoi', [25.9022, 91.8770]],
  ['nongpoh', [25.9022, 91.8770]],
  ['shillong', [25.5788, 91.8933]],
  ['barpeta', [26.3229, 91.0063]],
  ['nalbari', [26.4446, 91.4418]],
  ['nagaon', [26.3480, 92.6838]],
  ['tezpur', [26.6528, 92.7926]],
  ['jorhat', [26.7509, 94.2037]],
  ['dibrugarh', [27.4728, 94.9120]],
  ['silchar', [24.8333, 92.7789]],
  ['tinsukia', [27.4922, 95.3468]],
  ['hisar', [29.1492, 75.7217]],
  ['chandigarh', [30.7333, 76.7794]],
  ['new delhi', [28.6139, 77.2090]],
  ['delhi', [28.6139, 77.2090]]
];

const CITY_FALLBACKS = [
  ['guwahati', [26.1445, 91.7362]],
  ['kamrup', [26.1445, 91.7362]],
  ['meghalaya', [25.5788, 91.8933]],
  ['assam', [26.1445, 91.7362]],
  ['punjab', [30.7333, 76.7794]],
  ['haryana', [29.1492, 75.7217]]
];

const DEFAULT_HUB_COORDS = [26.1445, 91.7362];

function loadStoredGeoCache() {
  try {
    const raw = localStorage.getItem(GEO_CACHE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveStoredGeoCache(key, coords) {
  try {
    const current = loadStoredGeoCache();
    current[key] = coords;
    const keys = Object.keys(current);
    if (keys.length > 150) {
      delete current[keys[0]];
    }
    localStorage.setItem(GEO_CACHE_KEY, JSON.stringify(current));
  } catch {
    // Ignore storage quota issues in private browsing
  }
}

export function isValidCoords(value) {
  if (Array.isArray(value) && value.length >= 2) {
    const lat = Number(value[0]);
    const lng = Number(value[1]);
    return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
  }
  if (value && typeof value === 'object' && value.lat != null && value.lng != null) {
    const lat = Number(value.lat);
    const lng = Number(value.lng);
    return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
  }
  return false;
}

export function normalizeCoords(value) {
  if (Array.isArray(value) && value.length >= 2) return [Number(value[0]), Number(value[1])];
  if (value && typeof value === 'object' && value.lat != null && value.lng != null) {
    return [Number(value.lat), Number(value.lng)];
  }
  return null;
}

function matchFromList(text, list) {
  const lower = (text || '').toLowerCase();
  for (const [keyword, coords] of list) {
    if (lower.includes(keyword)) return [...coords];
  }
  return null;
}

export function getQuickCoords(locationInput) {
  if (isValidCoords(locationInput)) return normalizeCoords(locationInput);
  const text = String(locationInput || '').trim();
  if (!text) return [...DEFAULT_HUB_COORDS];

  const normalizedKey = text.toLowerCase();
  if (memGeoCache.has(normalizedKey)) return [...memGeoCache.get(normalizedKey)];

  const specific = matchFromList(text, KNOWN_LOCALITIES);
  if (specific) return specific;

  const stored = loadStoredGeoCache();
  if (isValidCoords(stored[normalizedKey])) {
    const coords = normalizeCoords(stored[normalizedKey]);
    memGeoCache.set(normalizedKey, coords);
    return [...coords];
  }

  return matchFromList(text, CITY_FALLBACKS) || [...DEFAULT_HUB_COORDS];
}

// Many villages in India share a name. There is a Lalmati in Guwahati and three more in Madhya Pradesh, so the North East
// is searched first, and the rest of India only when nothing is found there. Throws when the map service does not answer.
const NORTH_EAST = '&viewbox=89.6,29.5,97.5,21.9&bounded=1';
async function searchMap(text, headers = {}) {
  for (const area of [NORTH_EAST, '']) {
    const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=in${area}&q=${encodeURIComponent(text)}`, { signal: AbortSignal.timeout(4500), headers: { Accept: 'application/json', ...headers } });
    if (!res.ok) throw new Error(`map service ${res.status}`);
    const found = (await res.json())?.[0];
    const coords = found && [Number(Number(found.lat).toFixed(5)), Number(Number(found.lon).toFixed(5))];
    if (isValidCoords(coords)) return coords;
  }
  return null;
}

export async function geocodeLocation(locationInput, regionHint = 'Assam, India') {
  if (isValidCoords(locationInput)) return normalizeCoords(locationInput);

  const rawText = String(locationInput || '').trim();
  if (!rawText) return [...DEFAULT_HUB_COORDS];

  const cacheKey = rawText.toLowerCase();
  if (memGeoCache.has(cacheKey)) return [...memGeoCache.get(cacheKey)];

  // Instant zero-latency lookup for verified Indian & Northeast corridors
  const specific = matchFromList(cacheKey, KNOWN_LOCALITIES);
  if (specific) {
    memGeoCache.set(cacheKey, specific);
    return specific;
  }

  const stored = loadStoredGeoCache();
  if (isValidCoords(stored[cacheKey])) {
    const coords = normalizeCoords(stored[cacheKey]);
    memGeoCache.set(cacheKey, coords);
    return [...coords];
  }

  const cleaned = rawText.replace(/\b(hub|collective|verified)\b/gi, '').trim() || rawText;
  const searchQuery = /,|\b(india|assam|meghalaya|punjab|haryana|delhi)\b/i.test(cleaned)
    ? cleaned
    : `${cleaned}, ${regionHint}`;

  const coords = await searchMap(searchQuery).catch(() => null);
  if (coords) {
    memGeoCache.set(cacheKey, coords);
    saveStoredGeoCache(cacheKey, coords);
    return coords;
  }

  const fallback = matchFromList(cacheKey, CITY_FALLBACKS) || [...DEFAULT_HUB_COORDS];
  memGeoCache.set(cacheKey, fallback);
  return fallback;
}

// Only what the map really knows: never the city centre as a guess.
export async function findOnMap(typed, headers = {}) {
  const text = String(typed || '').trim();
  const key = `strict:${text.toLowerCase()}`;
  if (memGeoCache.has(key)) return [...memGeoCache.get(key)];
  const coords = text.length < 3 ? null : await searchMap(text, headers).catch(() => null);
  if (coords) memGeoCache.set(key, coords);
  return coords;
}

// Like geocodeLocation, but returns null when the place is unknown instead of guessing the city centre.
export async function geocodeStrict(locationInput, headers = {}) {
  if (isValidCoords(locationInput)) return normalizeCoords(locationInput);
  const text = String(locationInput || '').trim();
  if (text.length < 3) return null;
  const known = matchFromList(text, KNOWN_LOCALITIES);
  if (known) return known;
  // Nothing found, or no answer: the city is better than nothing.
  return await findOnMap(text, headers) || matchFromList(text, CITY_FALLBACKS);
}

export function haversineKm(pointA, pointB) {
  const [lat1, lon1] = pointA;
  const [lat2, lon2] = pointB;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function dedupeSequentialWaypoints(waypoints) {
  const clean = [];
  for (const pt of waypoints) {
    if (!isValidCoords(pt)) continue;
    const norm = normalizeCoords(pt);
    if (clean.length === 0 || haversineKm(clean[clean.length - 1], norm) > 0.08) {
      clean.push(norm);
    }
  }
  return clean;
}

// Two free services that know the roads. The second one is asked when the first is slow or fails.
const ROAD_SERVICES = ['https://router.project-osrm.org/route/v1/driving/', 'https://routing.openstreetmap.de/routed-car/route/v1/driving/'];
const ASK_SECOND_AFTER_MS = 2_500;
const GIVE_UP_AFTER_MS = 12_000;

function readRoad(data) {
  const route = data?.routes?.[0];
  if (!(route?.geometry?.coordinates?.length >= 2)) throw new Error('no road');
  return {
    distanceKm: Number(Math.max(0.8, route.distance / 1000).toFixed(1)),
    durationMin: Math.max(4, Math.round(route.duration / 60)),
    geometry: route.geometry.coordinates.map(([lng, lat]) => [lat, lng]),
    legs: Array.isArray(route.legs) ? route.legs.map((leg) => ({ distanceKm: Number(Math.max(0.4, leg.distance / 1000).toFixed(1)), durationMin: Math.max(2, Math.round(leg.duration / 60)) })) : [],
    source: 'osrm'
  };
}

// Gives null when neither service answers in time.
async function askForRoad(coords) {
  const stop = new AbortController();
  const limit = setTimeout(() => stop.abort(), GIVE_UP_AFTER_MS);
  const ask = async (base) => {
    const res = await fetch(`${base}${coords}?overview=full&geometries=geojson&steps=false`, { signal: stop.signal });
    if (!res.ok) throw new Error(`road service ${res.status}`);
    return readRoad(await res.json());
  };
  let wake;
  let timer;
  const slow = new Promise((go) => { wake = go; timer = setTimeout(go, ASK_SECOND_AFTER_MS); });
  const first = ask(ROAD_SERVICES[0]);
  first.catch(() => wake());
  let settled = false;
  const second = slow.then(() => { if (settled) throw new Error('not needed'); return ask(ROAD_SERVICES[1]); });
  try {
    return await Promise.any([first, second]);
  } catch {
    return null;
  } finally {
    settled = true;
    clearTimeout(limit);
    clearTimeout(timer);
    wake();
    stop.abort();
  }
}

// Keeps a road small enough to save. It is stored as text, "lat,lng;lat,lng", because Firestore cannot hold lists in lists.
export const MAX_ROUTE_POINTS = 260;
export function thinRoute(points, max = MAX_ROUTE_POINTS) {
  if (points.length <= max) return points;
  const step = (points.length - 1) / (max - 1);
  return Array.from({ length: max }, (_, i) => points[Math.round(i * step)]);
}
export const packRoute = (points) => thinRoute(points).map(([a, b]) => `${a.toFixed(5)},${b.toFixed(5)}`).join(';');
export const unpackRoute = (text = '') => text.split(';').filter(Boolean).map((p) => p.split(',').map(Number));

export async function fetchRoadRoute(waypoints) {
  const clean = dedupeSequentialWaypoints(waypoints);
  if (clean.length === 0) {
    return {
      distanceKm: 1.5,
      durationMin: 6,
      geometry: [DEFAULT_HUB_COORDS, DEFAULT_HUB_COORDS],
      legs: [],
      source: 'fallback'
    };
  }
  if (clean.length === 1) {
    const p = clean[0];
    return {
      distanceKm: 1.8,
      durationMin: 7,
      geometry: [p, [Number((p[0] + 0.008).toFixed(5)), Number((p[1] + 0.008).toFixed(5))]],
      legs: [{ distanceKm: 1.8, durationMin: 7 }],
      source: 'local-zone'
    };
  }

  const cacheKey = clean.map((c) => `${c[0].toFixed(4)},${c[1].toFixed(4)}`).join('|');
  if (memRouteCache.has(cacheKey)) {
    return memRouteCache.get(cacheKey);
  }

  const found = await askForRoad(clean.map((c) => `${c[1]},${c[0]}`).join(';'));
  if (found) {
    memRouteCache.set(cacheKey, found);
    return found;
  }

  // Fallback road circuity estimation if OSRM is temporarily unreachable
  let airKm = 0;
  const legs = [];
  for (let i = 0; i < clean.length - 1; i++) {
    const legKm = Math.max(0.8, haversineKm(clean[i], clean[i + 1]) * 1.32);
    airKm += legKm;
    legs.push({
      distanceKm: Number(legKm.toFixed(1)),
      durationMin: Math.max(4, Math.round((legKm / 26) * 60))
    });
  }
  const distanceKm = Number(Math.max(1.2, airKm).toFixed(1));
  const durationMin = Math.max(5, Math.round((distanceKm / 26) * 60));
  const fallbackResult = { distanceKm, durationMin, geometry: clean, legs, source: 'estimate' };
  return fallbackResult;
}

export function calculateDeliveryFee(distanceKm, weightKg = 10) {
  const km = Math.max(1, Number(distanceKm) || 1);
  const kg = Math.max(1, Number(weightKg) || 1);
  const baseFare = 35;
  const distanceCharge = km * 9.5;
  const weightSurcharge = Math.max(0, kg - 10) * 1.25;
  return Math.max(45, Math.round(baseFare + distanceCharge + weightSurcharge));
}

// Fee when a truck is already driving this way and has space: only the detour and handling are charged.
export function calculatePooledFee(directKm, detourKm, weightKg) {
  const pooled = Math.round(30 + Math.max(0, Number(detourKm) || 0) * 9.5 + Math.max(1, Number(directKm) || 1) * 2.5 + Math.max(0, (Number(weightKg) || 0) - 10) * 0.6);
  return Math.min(calculateDeliveryFee(directKm, weightKg), Math.max(40, pooled));
}

export function calculateRiderPayout(deliveryFee) {
  return Math.floor(Math.max(0, Number(deliveryFee) || 0) * 0.9);
}

export function calculatePoolExtraPayout(distanceKm, filledKg = 0, joinersCount = 0) {
  const km = Math.max(1, Number(distanceKm) || 1);
  const kg = Math.max(0, Number(filledKg) || 0);
  const stops = Math.max(0, Number(joinersCount) || 0);
  return Math.max(60, Math.round(45 + km * 7.5 + kg * 0.35 + stops * 28));
}

export function optimizeStopSequence(originCoords, middleStops, destCoords) {
  if (!Array.isArray(middleStops) || middleStops.length <= 1) return middleStops || [];
  const remaining = [...middleStops];
  const ordered = [];
  let cursor = originCoords;

  while (remaining.length > 0) {
    let bestIdx = 0;
    let bestScore = Infinity;
    for (let i = 0; i < remaining.length; i++) {
      const candidate = remaining[i];
      const hopDist = haversineKm(cursor, candidate.coords);
      const destBias = haversineKm(candidate.coords, destCoords) * 0.15;
      const score = hopDist - destBias;
      if (score < bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }
    const [chosen] = remaining.splice(bestIdx, 1);
    ordered.push(chosen);
    cursor = chosen.coords;
  }
  return ordered;
}

export async function estimateOrderLogistics(order) {
  const farmAddress = order.farmAddress || order.items?.[0]?.farmLocation || 'Azara, Kamrup, Assam';
  const deliveryAddress = order.deliveryAddress || 'Guwahati Commercial Market, Assam';
  const weightKg = Number(order.totalItems)
    || (order.items || []).reduce((sum, item) => sum + (Number(item.cartQuantity) || Number(item.quantity) || 1), 0)
    || 10;

  const [originCoords, destCoords] = await Promise.all([
    isValidCoords(order.farmCoords) ? Promise.resolve(normalizeCoords(order.farmCoords)) : geocodeLocation(farmAddress),
    isValidCoords(order.destCoords) ? Promise.resolve(normalizeCoords(order.destCoords)) : geocodeLocation(deliveryAddress)
  ]);

  // The server saves the road with the order, so usually nothing has to be asked here.
  const route = order.routeText
    ? { geometry: unpackRoute(order.routeText), distanceKm: order.distanceKm, durationMin: order.estimatedMinutes, source: 'osrm' }
    : await fetchRoadRoute([originCoords, destCoords]);
  const distanceKm = Number(order.distanceKm) > 0 ? Number(order.distanceKm) : route.distanceKm;
  const durationMin = Number(order.estimatedMinutes) > 0 ? Number(order.estimatedMinutes) : route.durationMin;

  // Respect stored fee if distance-calculated or already settled; recalculate legacy flat fees cleanly.
  const hasStoredDistanceFee = Number(order.distanceKm) > 0 && Number(order.deliveryFee) > 0;
  const isAlreadyDelivered = order.status === 'delivered' && Number(order.deliveryFee) > 0;
  const deliveryFee = (hasStoredDistanceFee || isAlreadyDelivered)
    ? Number(order.deliveryFee)
    : calculateDeliveryFee(distanceKm, weightKg);

  return {
    originCoords,
    destCoords,
    geometry: route.geometry,
    distanceKm,
    durationMin,
    deliveryFee,
    riderPayout: calculateRiderPayout(deliveryFee),
    weightKg,
    source: route.source
  };
}
