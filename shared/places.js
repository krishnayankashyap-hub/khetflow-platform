// Suggestions while someone types a place, like in a taxi app: areas, bus stops, hospitals, shops and roads from
// OpenStreetMap. The places of Assam come with the app, so they are there at once and always. Photon, a free search service,
// adds more of them and the rest of India. It is sometimes down, and then nothing waits for it.
import { haversineKm, isValidCoords } from './geoRouting.js';
import { STOPS } from './highway.js';

const SERVICE = 'https://photon.komoot.io/api/';
const NORTH_EAST = '89.6,21.9,97.5,29.5';
const GUWAHATI = [26.1445, 91.7362];
const SHOWN = 6;
const KINDS = [
  ['bus', /^(bus_stop|bus_station|platform)$/], ['train', /^(station|halt|train_station|railway)$/], ['health', /^(hospital|clinic|doctors|dentist|pharmacy)$/],
  ['road', /^(motorway|trunk|primary|secondary|tertiary|residential|unclassified|service|living_street|track|path)$/],
  ['shop', /^(marketplace|restaurant|cafe|fast_food|food_court|hotel|guest_house|supermarket|mall|bank|fuel|convenience)$/]
];
const kindOf = (value) => KINDS.find(([, words]) => words.test(value || ''))?.[0] || 'place';
const round = (n) => Math.round(n * 1e5) / 1e5;

// The map calls most of Guwahati "Dispur". People do not.
const cityName = (name) => (name === 'Dispur' ? 'Guwahati' : name);

function toPlace({ properties: p = {}, geometry }) {
  const title = p.name || [p.housenumber, p.street].filter(Boolean).join(' ');
  const coords = [round(Number(geometry?.coordinates?.[1])), round(Number(geometry?.coordinates?.[0]))];
  if (!title || !isValidCoords(coords) || (p.countrycode && p.countrycode !== 'IN')) return null;
  const parts = [...new Set([p.name && p.street, p.district, cityName(p.city || p.county), p.state].filter((x) => x && x !== title))];
  const sub = parts.join(', ');
  return { title, sub, text: [title, ...parts].join(', ').slice(0, 118), coords, kind: kindOf(p.osm_value) };
}

// The same place is often on the map several times: as an area, a village and a station.
export function tidyPlaces(features = []) {
  const kept = [];
  for (const place of features.map(toPlace)) {
    if (!place) continue;
    const twin = kept.some((k) => k.title.toLowerCase() === place.title.toLowerCase() && (k.sub === place.sub || (k.kind === place.kind && haversineKm(k.coords, place.coords) < 15)));
    if (!twin) kept.push(place);
  }
  return kept.slice(0, SHOWN);
}

export const stopPlaces = (typed) => {
  const word = typed.trim().toLowerCase();
  return STOPS.filter((s) => s.name.toLowerCase().startsWith(word)).slice(0, 3).map((s) => ({ title: s.name, sub: '', text: s.name, coords: s.coords, kind: 'stop' }));
};

// "Paltan Baazar", "Paltan Bazaar" and "paltan bazar" are the same words.
const plain = (s) => s.toLowerCase().normalize('NFD').replace(/[^a-z0-9 ]+/g, ' ').replace(/([a-z])\1+/g, '$1').replace(/\s+/g, ' ').trim();
const LETTERS = { p: 'place', o: 'place', b: 'bus', t: 'train', h: 'health', s: 'shop' };
let book = null;
const openBook = () => (book ||= import('./assamPlaces.js').then((m) => m.default.map(([title, lat, lon, kind, area]) => {
  const sub = [area, 'Assam'].filter(Boolean).join(', ');
  return { words: ` ${plain(title)}`, area: kind === 'p', place: { title, sub, text: `${title}, ${sub}`.slice(0, 118), coords: [lat, lon], kind: LETTERS[kind] } };
})).catch((err) => { book = null; throw err; }));

export async function ownPlaces(typed, near = GUWAHATI) {
  const words = plain(typed);
  if (words.length < 2) return [];
  const found = [];
  for (const row of await openBook()) {
    const i = row.words.indexOf(` ${words}`);
    if (i < 0) continue;
    // The name starts like that, then areas before single spots, then what is close.
    found.push({ place: row.place, points: (i ? 60 : 0) + (row.words.length === words.length + 1 ? 0 : 25) + (row.area ? 0 : 20) + Math.min(90, haversineKm(near, row.place.coords) / 3) });
  }
  return joinPlaces(found.sort((a, b) => a.points - b.points).slice(0, 30).map((f) => f.place));
}

// One list out of several. The same name close by is the same place.
export function joinPlaces(...lists) {
  const all = [];
  for (const p of lists.flat()) if (!all.some((k) => plain(k.title) === plain(p.title) && (k.sub === p.sub || haversineKm(k.coords, p.coords) < 3))) all.push(p);
  return all.slice(0, SHOWN);
}

const known = new Map();
// After a failed answer the service is left alone for a while.
const REST_MS = 120_000;
let restUntil = 0;
export async function searchPlaces(typed, { near, signal } = {}) {
  const text = typed.trim().replace(/\s+/g, ' ');
  if (text.length < 2) return [];
  const [lat, lon] = (near || GUWAHATI).map((n) => Math.round(n * 20) / 20);
  const key = `${text.toLowerCase()}|${lat}|${lon}`;
  if (known.has(key)) return known.get(key);
  if (Date.now() < restUntil) return [];
  let places = [];
  for (const area of [`&bbox=${NORTH_EAST}`, '']) {
    let res;
    try { res = await fetch(`${SERVICE}?q=${encodeURIComponent(text)}&lang=en&limit=12&lat=${lat}&lon=${lon}${area}`, { signal }); } catch (err) { if (!signal?.aborted) restUntil = Date.now() + REST_MS; throw err; }
    if (!res.ok) { restUntil = Date.now() + REST_MS; throw new Error(`place search ${res.status}`); }
    places = tidyPlaces((await res.json()).features);
    if (places.length) break;
  }
  if (known.size > 200) known.clear();
  known.set(key, places);
  return places;
}

// The exact spot of a picked place. It is saved together with the words it belongs to, so that it never outlives them.
export const pinOf = (place) => (place ? { text: place.text, lat: place.coords[0], lon: place.coords[1] } : null);
export const pinCoords = (pin, text) => (pin && pin.text === text && isValidCoords([pin.lat, pin.lon]) ? [Number(pin.lat), Number(pin.lon)] : null);

const KEEP = 'kf_places';
export function lastPlaces() {
  try { return JSON.parse(localStorage.getItem(KEEP) || '[]').filter((p) => p?.text && isValidCoords(p.coords)).slice(0, 4); } catch { return []; }
}
export function rememberPlace(place) {
  try { localStorage.setItem(KEEP, JSON.stringify([place, ...lastPlaces().filter((p) => p.text !== place.text)].slice(0, 4))); } catch { /* private mode */ }
}
