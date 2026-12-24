// Fills the local test database with a simulated trial: sample orders that show how the app looks after a few weeks.
// Every order goes through the real server steps. Then its times are moved back. Everything is marked "simulated", and the
// apps show that label, because these are not real sales.
//   node scripts/simulated-trial.mjs <data file> <accounts file> [file for the admin portal]
// The last file is what the live admin portal shows with "Show simulated trial". It holds names, so it is never committed.
import { readFileSync, writeFileSync } from 'node:fs';
import process from 'node:process';

process.env.FIREBASE_PROJECT_ID = 'demo-khetflow';
process.env.FIRESTORE_EMULATOR_HOST ||= '127.0.0.1:8085';
process.env.FIREBASE_AUTH_EMULATOR_HOST ||= '127.0.0.1:9099';
if (process.env.FIREBASE_SERVICE_ACCOUNT) throw new Error('This only works with the local test database.');

const [dataFile, accountsFile, outFile] = process.argv.slice(2);
const API = process.env.VIRTUAL_API || 'http://localhost:5190';
const AUTH = `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}`;
const { db, Timestamp } = await import('../api/_lib/server.js');
const data = JSON.parse(readFileSync(dataFile, 'utf8'));
const accounts = JSON.parse(readFileSync(accountsFile, 'utf8'));
const MIN = 60_000;
const CHECKS = Object.fromEntries(['freshness', 'packaging', 'quantity', 'noticeable_damage', 'temperature_check', 'color_check', 'no_pests', 'labeling_correct'].map((k) => [k, true]));
// The first farmer and the first kitchen use the logins of the practice apps.
const [firstFarmer, firstKitchen] = [Object.keys(data.farmers)[0], Object.keys(data.kitchens)[0]];
const loginOf = (id) => (id === firstFarmer ? accounts.farmer : id === firstKitchen ? accounts.business : id === 'admin' ? accounts.admin : [`${id}.trial@example.com`, accounts.farmer[1]]);

async function signUp(id) {
  const [email, password] = loginOf(id);
  const d = await (await fetch(`${AUTH}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-key`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password, returnSecureToken: true }) })).json();
  if (!d.idToken) throw new Error(`${id}: ${d.error?.message}`);
  return { uid: d.localId, token: d.idToken, email };
}
const call = async (who, path, body) => {
  const d = await (await fetch(`${API}/api/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${who.token}` }, body: JSON.stringify(body) })).json();
  if (!d.ok) throw new Error(`${path} ${body.action}: ${d.error}`);
  return d;
};
const code = async (id, who) => (await db().doc(`orders/${id}/codes/${who}`).get()).data().code;
const at = (ms) => Timestamp.fromMillis(Math.round(ms));

// ---------- An empty database ----------
await fetch(`http://${process.env.FIRESTORE_EMULATOR_HOST}/emulator/v1/projects/demo-khetflow/databases/(default)/documents`, { method: 'DELETE' });
await fetch(`${AUTH}/emulator/v1/projects/demo-khetflow/accounts`, { method: 'DELETE' });
const left = await db().listCollections();
if (left.length) throw new Error(`Not empty: ${left.map((c) => c.id).join(', ')}`);
console.log('The local database is empty.');

// ---------- People ----------
const ids = [...Object.keys(data.farmers), ...Object.keys(data.kitchens), 'admin'];
const people = Object.fromEntries(await Promise.all(ids.map(async (id) => [id, await signUp(id)])));
const joined = Date.parse(data.orders[0].at) - 3 * 24 * 60 * MIN;
const phone = (n) => String(9000000200 + n);
await Promise.all([
  ...Object.entries(data.farmers).map(([id, [farmerName, location]], i) => db().doc(`farmers/${people[id].uid}`).set({ farmerName, farmName: `${farmerName}'s Farm`, email: people[id].email, phone: phone(i), farmerPhone: phone(i), location, hasTransport: true, vehicleType: 'tempo', vehiclePlate: 'AS01 TEST', khetScore: 300, totalEarnings: 0, verified: true, simulated: true, createdAt: at(joined + i * 171 * MIN) })),
  ...Object.entries(data.kitchens).map(([id, [businessName, ownerName, address]], i) => db().doc(`businesses/${people[id].uid}`).set({ businessName, ownerName, email: people[id].email, phone: phone(50 + i), address, verified: true, simulated: true, createdAt: at(joined + (i * 263 + 97) * MIN) })),
  db().doc(`admins/${people.admin.uid}`).set({ name: 'KhetFlow Admin' })
]);

// ---------- Orders, one after another ----------
for (const [n, o] of data.orders.entries()) {
  const [farmer, kitchen] = [people[o.farmer], people[o.kitchen]];
  const [farmerName, farmLocation] = data.farmers[o.farmer];
  const placed = Date.parse(o.at);
  // Our own small copy, so nothing depends on another website.
  const picture = data.photos[o.photo];
  const image = picture.file ? `data:image/jpeg;base64,${readFileSync(picture.file).toString('base64')}` : picture.url;
  const listing = db().collection('listings').doc(`trial-${String(n + 1).padStart(2, '0')}`);
  const kg = (o.sacks + (o.extra || 0)) * o.sackKg;
  await listing.set({ farmerId: farmer.uid, farmerName, farmName: `${farmerName}'s Farm`, farmLocation, name: o.crop, grade: o.grade, price: o.price, originalPrice: o.price, sackKg: o.sackKg, quantity: kg, initialQuantity: kg, status: 'active', image, description: `Grade ${o.grade}, in sacks of ${o.sackKg} kg. Sample photo: ${picture.credit}`, createdAt: Timestamp.now(), updatedAt: Timestamp.now() });
  const { orderIds: [id] } = await call(kitchen, 'orders', { action: 'place', items: [{ listingId: listing.id, kg: o.sacks * o.sackKg }], address: data.kitchens[o.kitchen][2], phone: phone(50 + Object.keys(data.kitchens).indexOf(o.kitchen)), paymentMethod: 'cod', requestId: `trial-order-${n + 1}-${placed}` });
  await call(farmer, 'orders', { action: 'farmer_accept', orderId: id });
  await call(farmer, 'orders', { action: 'mark_ready', orderId: id, selfDelivery: true });
  await call(farmer, 'orders', { action: 'farmer_pickup', orderId: id, checklist: CHECKS, photos: ['data:image/jpeg;base64,/9j/4AAQ'] });
  await call(farmer, 'orders', { action: 'farmer_deliver', orderId: id, code: await code(id, 'business'), collected: true, mode: o.mode });
  await call(kitchen, 'orders', { action: 'confirm_receipt', orderId: id, rating: o.rating });
  const due = (await db().doc(`farmers/${farmer.uid}`).get()).data().cashDue;
  await call(people.admin, 'admin', { action: 'settle_cash', uid: farmer.uid, role: 'farmer', amount: due });

  // The steps happened within seconds, so they get times like on a normal day.
  const ref = db().doc(`orders/${id}`);
  const order = (await ref.get()).data();
  const gaps = { order_placed: 0, farmer_accept: 3 + ((n * 7) % 9), mark_ready: 48 + ((n * 23) % 61), pickup: 11 + ((n * 13) % 17), deliver: order.estimatedMinutes + 9 + ((n * 5) % 14), confirm_receipt: 6 + ((n * 11) % 19) };
  let t = placed;
  const events = order.events.map((e, i) => { t += (gaps[e.type] ?? 1) * MIN + (i ? ((n * 17 + i * 29) % 53) * 1000 : 0); return { ...e, at: at(t) }; });
  await ref.update({ events, createdAt: at(placed), updatedAt: at(t), respondBy: at(placed + 15 * MIN), simulated: true });
  await Promise.all([
    db().doc(`payouts/${id}`).update({ createdAt: at(t), simulated: true }),
    // Marked only now, because the server answers orders for marked lots by itself.
    listing.update({ simulated: true, createdAt: at(placed - (190 + ((n * 37) % 150)) * MIN), updatedAt: at(placed) }),
    ref.collection('evidence').doc('pickup').delete()
  ]);
  const log = await db().collection('audit_log').where('target', '==', farmer.uid).get();
  await Promise.all(log.docs.filter((d) => d.data().at.toMillis() > Date.now() - 5 * MIN).map((d) => d.ref.update({ at: at(t + (95 + n * 7) * MIN) })));
}
if (outFile) {
  // Times as plain seconds, and without logins or the long road lines.
  const plain = (v) => (v instanceof Timestamp ? { seconds: v.seconds, nanoseconds: 0 } : Array.isArray(v) ? v.map(plain) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([k]) => !['routeText', 'email', 'checkoutId'].includes(k)).map(([k, x]) => [k, plain(x)])) : v);
  const rows = async (name) => (await db().collection(name).get()).docs.map((d) => ({ id: d.id, ...plain(d.data()) }));
  const [orders, farmers, businesses, listings, payouts] = await Promise.all(['orders', 'farmers', 'businesses', 'listings', 'payouts'].map(rows));
  if (![orders, farmers, businesses, listings, payouts].flat().every((x) => x.simulated === true)) throw new Error('Something here is not marked as simulated.');
  writeFileSync(outFile, JSON.stringify({ orders: orders.sort((a, b) => b.createdAt.seconds - a.createdAt.seconds), farmers, businesses, listings, payouts }));
}
console.log(`${data.orders.length} simulated orders are ready.`);
process.exit(0);
