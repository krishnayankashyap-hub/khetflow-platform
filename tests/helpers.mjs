// Test helpers: real server functions against the local Firestore and Auth emulators.
import process from 'node:process';
process.env.FIREBASE_PROJECT_ID = 'demo-khetflow';
process.env.FIRESTORE_EMULATOR_HOST ||= '127.0.0.1:8085';
process.env.FIREBASE_AUTH_EMULATOR_HOST ||= '127.0.0.1:9099';

const realFetch = globalThis.fetch;
// The highway from Boko to Khanapara, for tests about stops on the main road.
const NH17 = [[25.9775, 91.234], [26.0477, 91.3857], [26.0935, 91.5339], [26.1149, 91.6142], [26.1555, 91.6625], [26.119, 91.8225]];
export const outside = { roads: { first: 'ok', second: 'ok', asked: [], highway: false }, payments: {}, refunds: [], mandi: null, kitchens: null, mapAsked: 0, places: null };

// Outside services are replaced, so tests never touch the internet, Razorpay or real money.
globalThis.fetch = async (url, init) => {
  const u = String(url);
  const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
  const road = u.includes('router.project-osrm.org') ? 'first' : u.includes('routing.openstreetmap.de') ? 'second' : '';
  if (road) {
    outside.roads.asked.push(road);
    if (outside.roads[road] === 'down') return json({}, 503);
    if (outside.roads[road] === 'slow') return new Promise((_, no) => { init?.signal?.addEventListener('abort', () => no(new Error('stopped'))); });
    const pts = u.split('/driving/')[1].split('?')[0].split(';').map((p) => p.split(',').map(Number));
    const km = pts.slice(1).reduce((s, p, i) => s + Math.hypot((p[0] - pts[i][0]) * 100, (p[1] - pts[i][1]) * 111), 0) * 1.25;
    if (outside.roads.highway) {
      const [a, b] = [pts[0], pts.at(-1)];
      const way = NH17.map(([lat, lon]) => [lon, lat]).filter(([lon]) => lon > Math.min(a[0], b[0]) + 0.001 && lon < Math.max(a[0], b[0]) - 0.001);
      const path = [a, ...(a[0] < b[0] ? way : way.reverse()), b];
      const long = path.slice(1).reduce((s, p, i) => s + Math.hypot((p[0] - path[i][0]) * 100, (p[1] - path[i][1]) * 111), 0);
      return json({ routes: [{ distance: long * 1000, duration: long * 90, geometry: { coordinates: [a, ...path.slice(1).flatMap((p, i) => Array.from({ length: 8 }, (_, k) => path[i].map((v, n) => v + ((p[n] - v) * (k + 1)) / 8)))] }, legs: [] }] });
    }
    const line = Array.from({ length: 41 }, (_, i) => pts[0].map((v, k) => v + ((pts.at(-1)[k] - v) * i) / 40));
    return json({ routes: [{ distance: km * 1000, duration: km * 120, geometry: { coordinates: line }, legs: [] }] });
  }
  if (u.includes('nominatim')) return json(outside.places?.(new URL(u).searchParams) || []);
  if (u.includes('overpass-api.de')) { outside.mapAsked += 1; return outside.kitchens ? json({ elements: outside.kitchens.map((total) => ({ tags: { total: String(total) } })) }) : json({}, 504); }
  if (u.includes('api.razorpay.com')) {
    if (u.endsWith('/orders')) { const b = JSON.parse(init.body); return json({ id: `order_${b.receipt}`, amount: b.amount }); }
    if (u.endsWith('/refund')) { outside.refunds.push(u); return json({ id: 'rfnd_1' }); }
    return json(outside.payments[u.split('/payments/')[1]] || {}, 200);
  }
  if (u.includes('api.data.gov.in')) return outside.mandi ? json({ records: outside.mandi }) : json({}, 500);
  return realFetch(url, init);
};

export async function signUp(name) {
  const res = await realFetch(`http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: `${name}-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`, password: 'test-password', returnSecureToken: true })
  });
  const d = await res.json();
  return { uid: d.localId, token: d.idToken };
}

const handlers = {};
export async function call(who, path, body) {
  handlers[path] ||= (await import(`../api/${path}.js`)).default;
  const out = { headers: {} };
  const res = { setHeader: (k, v) => { out.headers[k] = v; }, status(c) { out.status = c; return this; }, json(d) { out.body = d; return this; }, end() { return this; } };
  await handlers[path]({ method: 'POST', headers: who ? { authorization: `Bearer ${who.token}` } : {}, body, query: {} }, res);
  return out;
}
export async function ok(who, path, body) {
  const r = await call(who, path, body);
  if (r.status !== 200) throw new Error(`${path}:${body.action} gave ${r.status} ${JSON.stringify(r.body)}`);
  return r.body;
}

export const store = async () => (await import('../api/_lib/server.js')).db();
let n = 0;
export const requestId = () => `request-${Date.now()}-${n++}`;

export async function people() {
  // Each test file starts with an empty database.
  await realFetch(`http://${process.env.FIRESTORE_EMULATOR_HOST}/emulator/v1/projects/demo-khetflow/databases/(default)/documents`, { method: 'DELETE' });
  const db = await store();
  const [farmer, kitchen, kitchen2, rider, rider2, admin] = await Promise.all(['farmer', 'kitchen', 'kitchen2', 'rider', 'rider2', 'admin'].map(signUp));
  await Promise.all([
    db.doc(`farmers/${farmer.uid}`).set({ farmerName: 'Bikash', farmName: 'Green Leaf', phone: '9000000001', location: 'Azara, Guwahati', khetScore: 300, totalEarnings: 0 }),
    db.doc(`businesses/${kitchen.uid}`).set({ businessName: 'Test Kitchen', phone: '9000000002' }),
    db.doc(`businesses/${kitchen2.uid}`).set({ businessName: 'Other Kitchen', phone: '9000000004' }),
    db.doc(`riders/${rider.uid}`).set({ riderName: 'Rahul', phone: '9000000003', vehicleType: 'tempo', isOnline: true }),
    db.doc(`riders/${rider2.uid}`).set({ riderName: 'Anil', phone: '9000000005', vehicleType: 'tempo', isOnline: true }),
    db.doc(`admins/${admin.uid}`).set({ name: 'Admin' })
  ]);
  return { farmer, kitchen, kitchen2, rider, rider2, admin };
}

export async function listing(farmer, over = {}) {
  const db = await store();
  const ref = db.collection('listings').doc();
  await ref.set({ farmerId: farmer.uid, farmerName: 'Bikash', farmName: 'Green Leaf', farmLocation: 'Azara, Guwahati', name: 'Onion', grade: 'B', price: 18, quantity: 100, initialQuantity: 100, status: 'active', ...over });
  return ref;
}

export const place = (kitchen, listingId, kg, over = {}) => call(kitchen, 'orders', { action: 'place', items: [{ listingId, kg }], address: 'Paltan Bazar, Guwahati', phone: '9000000002', paymentMethod: 'cod', requestId: requestId(), ...over });
export const order = async (id) => (await (await store()).doc(`orders/${id}`).get()).data();
export const codeFor = async (id, who) => (await (await store()).doc(`orders/${id}/codes/${who}`).get()).data().code;
export const CHECKLIST = Object.fromEntries(['freshness', 'packaging', 'quantity', 'noticeable_damage', 'temperature_check', 'color_check', 'no_pests', 'labeling_correct'].map((k) => [k, true]));
export const PHOTO = 'data:image/jpeg;base64,/9j/4AAQ';
