// A virtual Assam for demos and testing: real towns and real roads, made-up farms, kitchens and drivers.
// Three drivers run real Milk Runs through the real server code. Everything happens in the local test database.
//   node scripts/virtual-assam.mjs roads <photo folder> <accounts file>    asks for all real roads once and keeps them in a file
//   node scripts/virtual-assam.mjs seed  <photo folder> <accounts file>
//   node scripts/virtual-assam.mjs drive <photo folder> <accounts file> [speed]
import { createServer } from 'node:http';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import process from 'node:process';
import { locateOnRoute, matchLoad, runStops, unpackRoute } from '../shared/milkRun.js';
import { geocodeStrict } from '../shared/geoRouting.js';
import { minutesTo } from '../shared/live.js';

process.env.FIREBASE_PROJECT_ID = 'demo-khetflow';
process.env.FIRESTORE_EMULATOR_HOST ||= '127.0.0.1:8085';
process.env.FIREBASE_AUTH_EMULATOR_HOST ||= '127.0.0.1:9099';
if (process.env.FIREBASE_SERVICE_ACCOUNT) throw new Error('This only works with the local test database.');

const [mode, photos, accountsFile, speedText] = process.argv.slice(2);
const API = process.env.VIRTUAL_API || 'http://localhost:5190';
const AUTH = `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}`;
const SPEED = Number(speedText) || 30;
const { db, Timestamp } = await import('../api/_lib/server.js');
const { findRoad } = await import('../api/_lib/roads.js');
const ROADS_FILE = `${accountsFile}.roads.json`;
const accounts = JSON.parse(readFileSync(accountsFile, 'utf8'));
const secret = accounts.farmer[1];
const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });

// Real places. The farm and kitchen names are invented.
const FARMS = {
  chaygaon: ['Kulsi Riverside Farm', 'Bikash Das', 'Chaygaon, Kamrup, Assam'], mirza: ['Chandubi Growers', 'Rina Boro', 'Mirza, Kamrup, Assam'], azara: ['Deepor Fields', 'Hiren Kalita', 'Azara, Guwahati, Assam'],
  nalbari: ['Pagladia Farm', 'Nabin Barman', 'Nalbari, Assam'], rangia: ['Barnadi Fields', 'Mina Rabha', 'Rangia, Kamrup, Assam'], kharupetia: ['Dhansiri Growers', 'Abdul Rahim', 'Kharupetia, Darrang, Assam'],
  sipajhar: ['Noa Nadi Farm', 'Pranab Deka', 'Sipajhar, Darrang, Assam'], raha: ['Kolong Farm', 'Jyoti Hazarika', 'Raha, Nagaon, Assam'], jagiroad: ['Kopili Fields', 'Arup Konwar', 'Jagiroad, Morigaon, Assam'], tezpur: ['Agnigarh Farm', 'Dulal Saikia', 'Tezpur, Sonitpur, Assam']
};
const KITCHENS = { paltan: ['Paltan Bazar Kitchen', 'Paltan Bazar, Guwahati, Assam'], sixmile: ['Six Mile Caterers', 'Six Mile, Guwahati, Assam'], dispur: ['Capital Canteen', 'Dispur, Guwahati, Assam'], zoo: ['Zoo Road Foods', 'Zoo Road, Guwahati, Assam'], fancy: ['River Front Hotel', 'Fancy Bazar, Guwahati, Assam'] };
const LOTS = [
  ['chaygaon', 'Onion', 18, 50, 20, 'chaygaon-onion'], ['mirza', 'Carrot', 30, 25, 16, 'mirza-carrot'], ['azara', 'Tomato', 22, 20, 25, 'azara-tomato'], ['nalbari', 'Potato', 15, 50, 40, 'nalbari-potato'],
  ['rangia', 'Cauliflower', 20, 25, 12, 'rangia-cauliflower'], ['kharupetia', 'Potato', 14, 50, 60, 'kharupetia-potato'], ['sipajhar', 'Brinjal', 16, 20, 18, 'sipajhar-brinjal'], ['raha', 'Tomato', 21, 20, 30, 'raha-tomato'],
  ['jagiroad', 'Onion', 17, 40, 25, 'jagiroad-onion'], ['tezpur', 'Bottle Gourd', 16, 25, 14, 'tezpur-gourd']
];
// driver, vehicle, from, to, free kg, and the lots waiting for that road: [farm, kitchen, sacks]
const DRIVERS = [
  ['dipak', 'Dipak Nath', 'tempo', 'Nagaon, Assam', 'Fancy Bazar, Guwahati, Assam', 700, [['raha', 'dispur', 5], ['jagiroad', 'fancy', 4]]],
  ['imran', 'Imran Ali', 'van', 'Kharupetia, Darrang, Assam', 'Zoo Road, Guwahati, Assam', 900, [['kharupetia', 'zoo', 6], ['sipajhar', 'fancy', 4]]],
  ['ranjit', 'Ranjit Boro', 'tempo', 'Nalbari, Assam', 'Paltan Bazar, Guwahati, Assam', 700, [['nalbari', 'paltan', 5], ['rangia', 'zoo', 3]]]
];
// Lots left on the road Boko to Khanapara for the driver that a person plays, and one far away.
const WAITING = [['chaygaon', 'paltan', 3], ['mirza', 'sixmile', 4], ['azara', 'dispur', 3], ['tezpur', 'sixmile', 2]];

const picture = (name) => { try { return `data:image/jpeg;base64,${readFileSync(`${photos}/va-${name}.jpg`).toString('base64')}`; } catch { return ''; } };
const mail = (id) => accounts[{ chaygaon: 'farmer', paltan: 'business', rahul: 'rider', admin: 'admin' }[id]]?.[0] || `${id}.virtual@example.com`;
const login = async (id, create) => {
  const res = await fetch(`${AUTH}/identitytoolkit.googleapis.com/v1/accounts:${create ? 'signUp' : 'signInWithPassword'}?key=demo-key`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: mail(id), password: accounts[{ chaygaon: 'farmer', paltan: 'business', rahul: 'rider', admin: 'admin' }[id]]?.[1] || secret, returnSecureToken: true }) });
  const d = await res.json();
  if (!d.idToken) throw new Error(`${id}: ${d.error?.message}`);
  return { uid: d.localId, token: d.idToken };
};
const call = async (who, path, body) => {
  const res = await fetch(`${API}/api/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${who.token}` }, body: JSON.stringify(body) });
  const d = await res.json();
  if (!d.ok) throw new Error(`${path} ${body.action}: ${d.error}`);
  return d;
};
let serial = 0;
async function order(people, farm, kitchen, sacks) {
  const l = (await db().collection('listings').doc(`va-${farm}`).get()).data();
  const { orderIds } = await call(people[kitchen], 'orders', { action: 'place', items: [{ listingId: `va-${farm}`, kg: sacks * l.sackKg }], address: KITCHENS[kitchen][1], phone: '9000000002', paymentMethod: 'cod', requestId: `virtual-${Date.now()}-${serial++}` });
  await call(people[farm], 'orders', { action: 'farmer_accept', orderId: orderIds[0] });
  await call(people[farm], 'orders', { action: 'mark_ready', orderId: orderIds[0] });
  return orderIds[0];
}

// One heap is really checked: the practice photos go through the real grader.
async function heapPass(farmer) {
  const shot = (n) => `data:image/jpeg;base64,${readFileSync(`${photos}/hp-sack${n}.jpg`).toString('base64')}`;
  const [, , , kgEach, sacks] = LOTS[0];
  let { pass } = await call(farmer, 'scan', { action: 'heap_start', crop: 'onion', sacks, kgEach });
  for (let i = 1; i <= sacks; i++) {
    ({ pass } = await call(farmer, 'scan', { action: 'heap_fill', id: pass.id, filled: i }));
    if (pass.photoNow) ({ pass } = await call(farmer, 'scan', { action: 'heap_sack', id: pass.id, image: shot(pass.checks.length + 1) }));
  }
  ({ pass } = await call(farmer, 'scan', { action: 'heap_finish', id: pass.id }));
  return { heapPass: pass.id, mix: pass.report.percent };
}

// Towns that the app's own list does not have, with their real place on the map.
const AT = { chaygaon: [26.0467, 91.386], kharupetia: [26.516, 92.147], sipajhar: [26.392, 91.887], raha: [26.237, 92.52], jagiroad: [26.123, 92.208], boko: [25.9783, 91.2336] };
const at = async (address) => AT[address.split(',')[0].toLowerCase()] || geocodeStrict(address);

async function roads() {
  const saved = existsSync(ROADS_FILE) ? JSON.parse(readFileSync(ROADS_FILE, 'utf8')) : {};
  for (const [id, d] of Object.entries(saved)) await db().doc(`road_cache/${id}`).set({ ...d, at: Timestamp.now() });
  const get = async (points, name) => { for (let i = 0; i < 6; i++) { const r = await findRoad(points); if (r.source === 'osrm') return r; } console.log('no road yet:', name); return null; };
  const places = {};
  for (const [id, [, , a]] of Object.entries(FARMS)) places[id] = await at(a);
  for (const [id, [, a]] of Object.entries(KITCHENS)) places[id] = await at(a);
  const trips = [...DRIVERS.map(([, name, , from, to, , lots]) => ({ name, from, to, sets: [lots] })), { name: 'Rahul', from: 'Boko, Kamrup, Assam', to: 'Khanapara, Guwahati, Assam', sets: [[0], [1], [2], [0, 1], [0, 2], [1, 2], [0, 1, 2]].map((s) => s.map((i) => WAITING[i])) }];
  const jobs = [...WAITING, ...DRIVERS.flatMap((d) => d[6])].map(([f, k]) => async () => get([places[f], places[k]], `${f} to ${k}`));
  jobs.push(...trips.map((t) => async () => {
    const ends = [await at(t.from), await at(t.to)];
    const main = await get(ends, t.name);
    if (!main) return;
    const run = { route: unpackRoute(main.geometry.map((p) => p.map((n) => n.toFixed(5)).join()).join(';')), maxDetourKm: 60 };
    for (const set of t.sets) {
      const loads = set.map(([f, k]) => ({ orderId: `${f}${k}`, farmCoords: places[f], destCoords: places[k], kg: 1 })).map((l) => ({ ...l, ...matchLoad(run, l) })).filter((l) => l.pickAt !== undefined);
      if (loads.length < set.length) console.log(t.name, 'cannot take', set.filter(([f, k]) => !loads.some((l) => l.orderId === `${f}${k}`)).join(' '));
      await get([ends[0], ...runStops(loads).map((s) => s.coords), ends[1]], `${t.name} with ${set.length}`);
    }
  }));
  await Promise.all([0, 1, 2].map(async (n) => { for (let i = n; i < jobs.length; i += 3) await jobs[i](); }));
  const all = Object.fromEntries((await db().collection('road_cache').get()).docs.map((d) => { const { routeText, distanceKm, durationMin } = d.data(); return [d.id, { routeText, distanceKm, durationMin }]; }));
  writeFileSync(ROADS_FILE, JSON.stringify(all));
  console.log(`${Object.keys(all).length} real roads are kept.`);
}

async function seed() {
  await fetch(`http://${process.env.FIRESTORE_EMULATOR_HOST}/emulator/v1/projects/demo-khetflow/databases/(default)/documents`, { method: 'DELETE' });
  await fetch(`${AUTH}/emulator/v1/projects/demo-khetflow/accounts`, { method: 'DELETE' });
  const ids = [...Object.keys(FARMS), ...Object.keys(KITCHENS), ...DRIVERS.map(([id]) => id), 'rahul', 'admin'];
  const people = Object.fromEntries(await Promise.all(ids.map(async (id) => [id, await login(id, true)])));
  const now = Timestamp.now();
  const phone = (n) => String(9000000100 + n);
  const batch = db().batch();
  const put = (path, data) => batch.set(db().doc(path), { createdAt: now, ...data });
  Object.entries(FARMS).forEach(([id, [farmName, farmerName, location]], i) => put(`farmers/${people[id].uid}`, { farmerName, farmName, email: mail(id), phone: phone(i), farmerPhone: phone(i), location, khetScore: 300, totalEarnings: 0 }));
  Object.entries(KITCHENS).forEach(([id, [businessName, address]], i) => put(`businesses/${people[id].uid}`, { businessName, ownerName: 'Test Buyer', email: mail(id), phone: phone(50 + i), address, verified: true }));
  [...DRIVERS.map(([id, name, vehicle]) => [id, name, vehicle]), ['rahul', 'Rahul Kalita', 'tempo']].forEach(([id, riderName, vehicleType], i) => put(`riders/${people[id].uid}`, { riderName, email: mail(id), phone: phone(80 + i), vehicleType, vehicleNumber: `AS01 TEST ${i + 1}`, isOnline: true, totalDeliveries: 0, totalEarnings: 0 }));
  put(`admins/${people.admin.uid}`, { name: 'Test Admin' });
  await batch.commit();
  const checked = await heapPass(people.chaygaon).catch((e) => { console.log('No Heap Pass:', e.message); return null; });
  for (const [farm, name, price, sackKg, sacks, photo] of LOTS) {
    const kg = sackKg * sacks;
    const heap = farm === 'chaygaon' ? checked : null;
    await db().doc(`listings/va-${farm}`).set({ farmerId: people[farm].uid, farmerName: FARMS[farm][1], farmName: FARMS[farm][0], farmLocation: FARMS[farm][2], name, grade: 'B', price, originalPrice: price, sackKg, quantity: kg, initialQuantity: kg, status: 'active', image: picture(photo), description: heap ? `Sold in sacks of ${sackKg} kg, not sorted. Checked with a Heap Pass.` : `Grade B, in sacks of ${sackKg} kg.`, ...(heap || {}), createdAt: now, updatedAt: now });
  }
  if (existsSync(ROADS_FILE)) for (const [id, d] of Object.entries(JSON.parse(readFileSync(ROADS_FILE, 'utf8')))) await db().doc(`road_cache/${id}`).set({ ...d, at: now });
  // One after another, because each new road is asked from a free map service.
  for (const [farm, kitchen, sacks] of WAITING) { await order(people, farm, kitchen, sacks); console.log('waiting:', farm, '->', kitchen); }
  console.log(`Virtual Assam is ready: ${Object.keys(FARMS).length} farms, ${Object.keys(KITCHENS).length} kitchens, ${DRIVERS.length + 1} drivers.`);
}

// ---------- Driving ----------
const CHECKS = Object.fromEntries(['freshness', 'packaging', 'quantity', 'noticeable_damage', 'temperature_check', 'color_check', 'no_pests', 'labeling_correct'].map((k) => [k, true]));
const TINY = 'data:image/jpeg;base64,/9j/4AAQ';
const code = async (orderId, who) => (await db().doc(`orders/${orderId}/codes/${who}`).get()).data().code;

function pointAt(road, km) {
  let along = 0;
  for (let i = 1; i < road.length; i++) {
    const seg = locateOnRoute([road[i - 1], road[i]], road[i]).alongKm;
    if (along + seg >= km) { const f = seg ? (km - along) / seg : 0; return road[i - 1].map((v, k) => v + (road[i][k] - v) * f); }
    along += seg;
  }
  return road.at(-1);
}

const share = (uid, name, vehicle, coords, orders, road, minutes) => db().doc(`live/${uid}`).set({
  lat: coords[0], lon: coords[1], at: Timestamp.now(), name, vehicle, viewers: [...new Set(orders.flatMap((o) => [o.farmerId, o.businessId]))],
  eta: Object.fromEntries(orders.map((o) => [o.id, minutesTo(coords, o.status === 'picked_up' ? o.destCoords : o.farmCoords, road, minutes)]))
});
const readOrders = async (ids) => (await db().getAll(...ids.map((id) => db().doc(`orders/${id}`)))).map((d) => ({ id: d.id, ...d.data() }));

async function driveOne(people, [id, name, vehicle, from, to, freeKg, lots]) {
  const me = people[id];
  for (let round = 1; ; round++) {
    const wanted = [];
    for (const [farm, kitchen, sacks] of lots) wanted.push(await order(people, farm, kitchen, sacks));
    const { runId } = await call(me, 'runs', { action: 'create', from, to, freeKg, maxDetourKm: 40, departAt: Date.now() });
    for (const orderId of wanted) await call(me, 'runs', { action: 'add', runId, orderId }).catch((e) => console.log(name, e.message));
    await call(me, 'runs', { action: 'start', runId });
    for (let i = 0; i < 20 && !(await call(me, 'runs', { action: 'path', runId })).sure; i++) await wait(5000);
    const run = (await db().doc(`runs/${runId}`).get()).data();
    const road = unpackRoute(run.pathText || run.routeText);
    const minutes = run.pathMin || run.durationMin;
    const total = locateOnRoute(road, road.at(-1)).alongKm;
    const stops = runStops(run.loads);
    let last = 0;
    // Where each stop lies on the road, always forward.
    stops.forEach((s) => { const part = road.map((p, i) => [p, i]).filter(([, i]) => i >= last); const near = locateOnRoute(part.map(([p]) => p), s.coords).alongKm; const before = last ? locateOnRoute(road.slice(0, last + 1), road[last]).alongKm : 0; s.km = before + near; while (last < road.length - 1 && locateOnRoute(road.slice(0, last + 1), road[last]).alongKm < s.km) last += 1; });
    console.log(`${name}: round ${round}, ${from.split(',')[0]} to ${to.split(',')[0]}, ${Math.round(total)} km, ${stops.length} stops`);
    let km = 0;
    let next = 0;
    let orders = await readOrders(run.orderIds);
    while (km < total) {
      const goal = Math.min(total, km + (42 / 3600) * SPEED);
      if (next < stops.length && stops[next].km <= goal) {
        const s = stops[next++];
        km = s.km;
        await share(me.uid, name, vehicle, s.coords, orders, road, minutes);
        await wait(2500);
        try {
          if (s.type === 'pickup') await call(me, 'orders', { action: 'pickup', orderId: s.orderId, code: await code(s.orderId, 'farmer'), checklist: CHECKS, photos: [TINY] });
          else {
            await call(me, 'orders', { action: 'deliver', orderId: s.orderId, code: await code(s.orderId, 'business'), collected: true, mode: 'cash' });
            const o = orders.find((x) => x.id === s.orderId);
            const kitchen = Object.keys(KITCHENS).find((k) => people[k].uid === o.businessId);
            await call(people[kitchen], 'orders', { action: 'confirm_receipt', orderId: s.orderId, rating: 5 });
          }
          console.log(`${name}: ${s.type} at ${s.place}`);
        } catch (e) { console.log(name, e.message); }
        orders = await readOrders(run.orderIds);
      } else km = goal;
      await share(me.uid, name, vehicle, pointAt(road, km), orders.filter((o) => ['assigned', 'picked_up'].includes(o.status)), road, minutes);
      await wait(1000);
    }
    await db().doc(`live/${me.uid}`).delete();
    await wait(8000);
    for (const farm of lots.map(([f]) => f)) await db().doc(`listings/va-${farm}`).update({ quantity: LOTS.find(([f]) => f === farm)[3] * LOTS.find(([f]) => f === farm)[4], status: 'active' });
  }
}

// The driver that a person plays: this is only the GPS of the phone. It moves when a trip is on, and waits at every stop.
// Farms and kitchens that nobody plays hand over and receive by themselves after a short wait.
async function playedDriver(people) {
  const { uid } = people.rahul;
  const yours = [people.chaygaon.uid, people.paltan.uid];
  let since = 0;
  const start = [25.9783, 91.2336];
  let gps = start;
  createServer((req, res) => { res.setHeader('Access-Control-Allow-Origin', '*'); res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify({ lat: gps[0], lon: gps[1] })); }).listen(5191, '127.0.0.1');
  let known = '';
  let km = 0;
  for (;;) {
    await wait(1000);
    const snap = await db().collection('runs').where('riderId', '==', uid).where('status', '==', 'active').limit(1).get();
    if (snap.empty) { known = ''; km = 0; continue; }
    const run = snap.docs[0].data();
    const road = unpackRoute(run.pathText || run.routeText);
    const stops = runStops(run.loads);
    const isDone = (s) => (run.doneStops || []).includes(`${s.orderId}:${s.type}`);
    if (known !== snap.docs[0].id) { known = snap.docs[0].id; km = Math.max(0, ...stops.filter(isDone).map((s) => locateOnRoute(road, s.coords).alongKm)); }
    const todo = stops.find((s) => !isDone(s));
    const total = locateOnRoute(road, road.at(-1)).alongKm;
    const stopKm = todo ? locateOnRoute(road, todo.coords).alongKm : total;
    km = Math.min(km + (42 / 3600) * SPEED, Math.max(km, stopKm), total);
    const there = todo && Math.abs(km - stopKm) < 0.01;
    gps = there ? todo.coords : pointAt(road, km);
    if (!there) { since = 0; continue; }
    since ||= Date.now();
    if (Date.now() - since < 9_000) continue;
    const o = (await db().doc(`orders/${todo.orderId}`).get()).data();
    if (yours.includes(todo.type === 'pickup' ? o.farmerId : o.businessId)) continue;
    since = 0;
    try {
      if (todo.type === 'pickup') await call(people.rahul, 'orders', { action: 'pickup', orderId: todo.orderId, code: await code(todo.orderId, 'farmer'), checklist: CHECKS, photos: [TINY] });
      else {
        await call(people.rahul, 'orders', { action: 'deliver', orderId: todo.orderId, code: await code(todo.orderId, 'business'), collected: true, mode: 'cash' });
        await call(people[Object.keys(KITCHENS).find((k) => people[k].uid === o.businessId)], 'orders', { action: 'confirm_receipt', orderId: todo.orderId, rating: 5 });
      }
      console.log(`Rahul: ${todo.type} at ${todo.place}, handed over by itself`);
    } catch (e) { console.log('Rahul:', e.message); }
  }
}

if (mode === 'roads') { await roads(); process.exit(0); }
if (mode === 'seed') { await seed(); process.exit(0); }
if (mode === 'drive') {
  const ids = [...Object.keys(FARMS), ...Object.keys(KITCHENS), ...DRIVERS.map(([id]) => id), 'rahul'];
  const people = Object.fromEntries(await Promise.all(ids.map(async (id) => [id, await login(id, false)])));
  // Logins last an hour, so they are renewed.
  setInterval(async () => { for (const id of ids) Object.assign(people[id], await login(id, false).catch(() => ({}))); }, 45 * 60_000);
  playedDriver(people);
  await Promise.all(DRIVERS.map((d) => driveOne(people, d).catch((e) => console.log(d[1], 'stopped:', e.message))));
}
