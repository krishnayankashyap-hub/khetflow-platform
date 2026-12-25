// Makes shared/assamPlaces.js from two OpenStreetMap downloads (Overpass, JSON): places of Assam, and useful spots around Guwahati.
//   node scripts/assam-places.mjs <places.json> <spots.json>
import { readFileSync, writeFileSync } from 'node:fs';
import process from 'node:process';
import { haversineKm, KNOWN_LOCALITIES } from '../shared/geoRouting.js';
import { STOPS } from '../shared/highway.js';

const [places, spots] = process.argv.slice(2).map((f) => JSON.parse(readFileSync(f, 'utf8')).elements);
const CENTRE = [26.1545, 91.76];
const inCity = (at) => haversineKm(at, CENTRE) < 15.2;
const nameOf = (t) => (t['name:en'] || t.name).replace(/\s+/g, ' ').trim();
const read = (list) => list.map((e) => ({ name: nameOf(e.tags), at: [e.lat ?? e.center?.lat, e.lon ?? e.center?.lon].map((n) => Math.round(n * 1e4) / 1e4), tags: e.tags })).filter((p) => p.at.every(Number.isFinite) && p.name.length > 2 && p.name.length < 60 && /[a-z]/i.test(p.name) && !/^(hotel|market( place)?|bus stop|hospital|petrol pump|police station|school|college)$/i.test(p.name));
const title = (s) => s.replace(/\b[a-z]/g, (c) => c.toUpperCase());
const areas = read(places);
// Names that people really use for deliveries but that the map does not have as an area.
for (const [name, at] of [...STOPS.map((s) => [s.name, s.coords]), ...KNOWN_LOCALITIES.map(([n, at]) => [title(n), at])]) {
  if (at[0] < 28 && at[1] > 89.6 && !areas.some((a) => a.name.toLowerCase() === name.toLowerCase())) areas.push({ name, at, tags: { place: 'suburb' } });
}
const near = (at, list, km) => list.map((a) => [haversineKm(a.at, at), a.name]).filter(([d]) => d < km).sort((a, b) => a[0] - b[0])[0]?.[1] || '';
const towns = areas.filter((a) => /^(city|town)$/.test(a.tags.place));
const quarters = areas.filter((a) => /^(suburb|neighbourhood|quarter)$/.test(a.tags.place));
const KIND = [['b', (t) => t.amenity === 'bus_station' || t.highway === 'bus_stop'], ['t', (t) => t.railway], ['h', (t) => t.amenity === 'hospital'], ['s', (t) => t.tourism || t.shop || /marketplace|fuel/.test(t.amenity)]];
const rows = [
  ...areas.map((a) => [a.name, ...a.at, 'p', /^(city|town)$/.test(a.tags.place) || a.name === 'Guwahati' ? '' : inCity(a.at) ? 'Guwahati' : near(a.at, towns.filter((t) => t.name !== a.name), 30)]),
  ...read(spots).map((s) => [s.name, ...s.at, KIND.find(([, is]) => is(s.tags))?.[0] || 'o', [near(s.at, inCity(s.at) ? quarters : areas, 4), inCity(s.at) ? 'Guwahati' : ''].filter((x, i, l) => x && x !== s.name && l.indexOf(x) === i).join(', ')])
];
const kept = [];
for (const r of rows) if (!kept.some((k) => k[0].toLowerCase() === r[0].toLowerCase() && k[3] === r[3] && haversineKm([k[1], k[2]], [r[1], r[2]]) < 3)) kept.push(r);
writeFileSync(new URL('../shared/assamPlaces.js', import.meta.url), `// Made by scripts/assam-places.mjs. Data © OpenStreetMap contributors, ODbL.\n// name, latitude, longitude, kind (p area, b bus, t train, h hospital, s shop or hotel, o other), where it lies\nexport default [\n${kept.map((r) => JSON.stringify(r)).join(',\n')}\n];\n`);
console.log(kept.length, 'places');
