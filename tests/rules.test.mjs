import fs from 'node:fs';
import { after, before, test } from 'node:test';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, updateDoc, where } from 'firebase/firestore';

let env;
const as = (uid) => (uid ? env.authenticatedContext(uid) : env.unauthenticatedContext()).firestore();
const newListing = (over = {}) => ({ farmerId: 'f1', name: 'Onion', grade: 'B', price: 20, quantity: 50, initialQuantity: 50, status: 'active', sackKg: 10, ...over });

before(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-khetflow-rules', firestore: { rules: fs.readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8'), host: '127.0.0.1', port: 8085 } });
  // Data left by an earlier run would turn a new listing into a change.
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (c) => {
    const d = c.firestore();
    await Promise.all([
      setDoc(doc(d, 'farmers/f1'), { farmerName: 'F', khetScore: 300, totalEarnings: 0 }), setDoc(doc(d, 'farmers/f2'), { farmerName: 'S', suspended: true }),
      setDoc(doc(d, 'riders/r1'), { riderName: 'R', isOnline: true }), setDoc(doc(d, 'riders/r2'), { riderName: 'R2' }), setDoc(doc(d, 'businesses/b1'), { businessName: 'B' }), setDoc(doc(d, 'admins/a1'), { name: 'A' }),
      setDoc(doc(d, 'listings/l1'), newListing()), setDoc(doc(d, 'listings/hidden'), newListing({ status: 'paused', hiddenByAdmin: true })), setDoc(doc(d, 'listings/empty'), newListing({ status: 'sold_out', quantity: 0 })),
      setDoc(doc(d, 'orders/o1'), { farmerId: 'f1', businessId: 'b1', riderId: 'r1', dispatch: 'closed', status: 'assigned', payment: { state: 'POD_PENDING' } }),
      setDoc(doc(d, 'orders/open'), { farmerId: 'f1', businessId: 'b1', riderId: '', dispatch: 'open', status: 'ready' }),
      setDoc(doc(d, 'orders/o1/codes/farmer'), { code: '1234', uid: 'f1' }), setDoc(doc(d, 'orders/o1/codes/business'), { code: '5678', uid: 'b1' }), setDoc(doc(d, 'orders/o1/codes/contacts'), { businessPhone: '9', uid: 'b1' }),
      setDoc(doc(d, 'complaints/c1'), { uid: 'b1' }), setDoc(doc(d, 'payouts/o1'), { farmerId: 'f1', riderId: 'r1' }), setDoc(doc(d, 'audit_log/x'), { a: 1 })
    ]);
  });
});
after(() => env.cleanup());

test('strangers see nothing', async () => {
  for (const path of ['listings/l1', 'orders/o1', 'farmers/f1', 'complaints/c1']) await assertFails(getDoc(doc(as(null), path)));
});
test('heap pass: hidden while open, and a listing cannot claim more than was checked', async () => {
  await env.withSecurityRulesDisabled(async (c) => {
    const pass = (over) => ({ farmerId: 'f1', cropName: 'Onion', status: 'done', report: { kgEach: 50, percent: { B: 80, C: 15, R: 5 }, kg: { B: 80, C: 15, R: 5, total: 100 } }, ...over });
    await Promise.all([['h1', {}], ['h4', {}], ['h2', { status: 'open' }], ['h3', { farmerId: 'f9' }]].map(([id, over]) => setDoc(doc(c.firestore(), `heap_passes/${id}`), pass(over))));
    await Promise.all(['h1', 'h2'].map((id) => setDoc(doc(c.firestore(), `heap_photos/${id}_0`), { passId: id, farmerId: 'f1' })));
  });
  await assertSucceeds(getDoc(doc(as('b1'), 'heap_passes/h1')));
  await assertSucceeds(getDoc(doc(as('b1'), 'heap_photos/h1_0')));
  for (const path of ['heap_passes/h2', 'heap_photos/h2_0']) await assertFails(getDoc(doc(as('f1'), path)));
  await assertFails(getDoc(doc(as(null), 'heap_passes/h1')));
  await assertFails(updateDoc(doc(as('f1'), 'heap_passes/h1'), { report: { kg: { B: 100 } } }));
  await assertFails(setDoc(doc(as('f1'), 'heap_passes/mine'), { farmerId: 'f1', status: 'done' }));
  // Only a scanned heap can be sold: whole sacks, with the shares that were checked, once.
  const mix = { B: 80, C: 15, R: 5 };
  const sacks = (id, pass, over) => setDoc(doc(as('f1'), `listings/${id}`), newListing({ heapPass: pass, sackKg: 50, mix, quantity: 100, initialQuantity: 100, ...over }));
  await assertFails(sacks('h1-S', 'h1', { mix: { B: 100, C: 0, R: 0 } }));
  await assertFails(sacks('h1-S', 'h1', { sackKg: 10 }));
  await assertFails(sacks('h1-S', 'h1', { quantity: 150, initialQuantity: 150 }));
  await assertFails(sacks('h1-S', 'h1', { name: 'Potato' }));
  await assertFails(sacks('other', 'h1', {}));
  await assertFails(sacks('h1-B', 'h1', {}));
  await assertFails(sacks('h2-S', 'h2', {}));
  await assertFails(sacks('h3-S', 'h3', {}));
  await assertSucceeds(sacks('h1-S', 'h1', {}));
  await assertFails(sacks('h1-S', 'h1', { createdAt: 2 }));
  await assertFails(updateDoc(doc(as('f1'), 'listings/h1-S'), { mix: { B: 100, C: 0, R: 0 } }));
  await assertFails(updateDoc(doc(as('f1'), 'listings/l1'), { heapPass: 'h4' }));
  await assertFails(setDoc(doc(as('f1'), 'listings/fake'), newListing({ mix })));
});
test('only scans can be sold: no listing by hand, and single photos only while the demo switch is on', async () => {
  const add = (id, over) => setDoc(doc(as('f1'), `listings/${id}`), newListing(over));
  const demo = (on) => env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), 'settings/app'), { singlePhoto: on }));
  await assertFails(add('by-hand', {}));
  await assertFails(add('demo-1', { demo: true }));
  await assertFails(setDoc(doc(as('f1'), 'settings/app'), { singlePhoto: true }));
  await demo(true);
  await assertFails(add('by-hand', {}));
  await assertSucceeds(add('demo-1', { demo: true }));
  for (const over of [{ sackKg: 0 }, { sackKg: 120 }, { sackKg: 12.5 }, { sackKg: 20 }]) await assertFails(add('bad', { demo: true, ...over }));
  const { sackKg: _, ...loose } = newListing({ demo: true });
  await assertFails(setDoc(doc(as('f1'), 'listings/loose'), loose));
  await demo(false);
  await assertFails(add('demo-2', { demo: true }));
});
test('buses and shared trips: papers are private, a driver cannot approve a bus, both drivers see the order', async () => {
  await env.withSecurityRulesDisabled((c) => Promise.all([
    setDoc(doc(c.firestore(), 'bus_papers/r1'), { uid: 'r1', licence: 'STA-1' }), setDoc(doc(c.firestore(), 'orders/shared'), { farmerId: 'f1', businessId: 'b1', riderId: 'r1', relayRiders: ['r1', 'r2'], dispatch: 'closed', status: 'assigned' }),
    setDoc(doc(c.firestore(), 'orders/shared/codes/relay'), { code: '1111', uid: 'r1' })
  ]));
  await assertSucceeds(getDoc(doc(as('r1'), 'bus_papers/r1')));
  await assertSucceeds(getDoc(doc(as('a1'), 'bus_papers/r1')));
  await assertFails(getDoc(doc(as('r2'), 'bus_papers/r1')));
  for (const change of [{ busCheck: 'ok' }, { busGoodsKg: 5000 }, { busNumber: 'X' }]) await assertFails(updateDoc(doc(as('r1'), 'riders/r1'), change));
  await assertFails(setDoc(doc(as('r3'), 'riders/r3'), { riderName: 'New', busCheck: 'ok' }));
  await assertSucceeds(getDoc(doc(as('r2'), 'orders/shared')));
  await assertSucceeds(getDocs(query(collection(as('r2'), 'orders'), where('relayRiders', 'array-contains', 'r2'))));
  // The second driver has to hear the code from the first one.
  await assertSucceeds(getDoc(doc(as('r1'), 'orders/shared/codes/relay')));
  await assertFails(getDoc(doc(as('r2'), 'orders/shared/codes/relay')));
});
test('live truck: only its driver writes it, only the people waiting and admins see it', async () => {
  const { serverTimestamp } = await import('firebase/firestore');
  const spot = (over = {}) => ({ lat: 26.1, lon: 91.7, at: serverTimestamp(), eta: { o1: 12 }, name: 'R', vehicle: 'tempo', viewers: ['f1', 'b1'], ...over });
  await assertSucceeds(setDoc(doc(as('r1'), 'live/r1'), spot()));
  await assertFails(setDoc(doc(as('r2'), 'live/r1'), spot()));
  await assertFails(setDoc(doc(as('f1'), 'live/f1'), spot()));
  for (const over of [{ lat: 200 }, { lon: 'x' }, { extra: 1 }, { at: new Date(0) }, { viewers: Array(41).fill('x') }]) await assertFails(setDoc(doc(as('r1'), 'live/r1'), spot(over)));
  for (const who of ['f1', 'b1', 'r1']) await assertSucceeds(getDoc(doc(as(who), 'live/r1')));
  await assertFails(getDoc(doc(as('r2'), 'live/r1')));
  await assertFails(getDocs(collection(as('b1'), 'live')));
  await assertSucceeds(getDoc(doc(as('b1'), 'live/nobody')));
  await assertFails(deleteDoc(doc(as('f1'), 'live/r1')));
  await assertSucceeds(deleteDoc(doc(as('r1'), 'live/r1')));
});
test('nobody can change an order, payment or payout from the browser', async () => {
  for (const uid of ['f1', 'b1', 'r1', 'a1']) {
    await assertFails(updateDoc(doc(as(uid), 'orders/o1'), { status: 'completed' }));
    await assertFails(updateDoc(doc(as(uid), 'orders/o1'), { payment: { state: 'ESCROW_LOCKED' } }));
    await assertFails(setDoc(doc(as(uid), 'orders/new'), { businessId: uid }));
    await assertFails(setDoc(doc(as(uid), 'payouts/new'), { farmerId: uid }));
  }
});
test('orders are private to the people in them', async () => {
  for (const uid of ['f1', 'b1', 'r1', 'a1']) await assertSucceeds(getDoc(doc(as(uid), 'orders/o1')));
  await assertFails(getDoc(doc(as('r2'), 'orders/o1')));
  await assertSucceeds(getDocs(query(collection(as('f1'), 'orders'), where('farmerId', '==', 'f1'))));
  await assertSucceeds(getDocs(query(collection(as('b1'), 'orders'), where('businessId', '==', 'b1'))));
  await assertSucceeds(getDocs(query(collection(as('r1'), 'orders'), where('riderId', '==', 'r1'))));
  await assertSucceeds(getDocs(query(collection(as('r2'), 'orders'), where('dispatch', '==', 'open'))));
  await assertFails(getDocs(query(collection(as('b1'), 'orders'), where('dispatch', '==', 'open'))));
  await assertFails(getDocs(collection(as('b1'), 'orders')));
  await assertSucceeds(getDocs(collection(as('a1'), 'orders')));
});
test('codes are visible only to their owner, never to the rider', async () => {
  await assertSucceeds(getDoc(doc(as('f1'), 'orders/o1/codes/farmer')));
  await assertSucceeds(getDoc(doc(as('b1'), 'orders/o1/codes/business')));
  for (const [uid, who] of [['r1', 'farmer'], ['r1', 'business'], ['f1', 'business'], ['b1', 'contacts'], ['r1', 'contacts']]) await assertFails(getDoc(doc(as(uid), `orders/o1/codes/${who}`)));
});
test('listings: only honest changes by the owner', async () => {
  // Without a scan nothing can be put on sale. The photo of single pieces works only while an admin has the demo on.
  await assertFails(setDoc(doc(as('f1'), 'listings/n1'), newListing()));
  await assertFails(setDoc(doc(as('f1'), 'listings/n1'), newListing({ demo: true })));
  await assertFails(setDoc(doc(as('f1'), 'settings/app'), { singlePhoto: true }));
  await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), 'settings/app'), { singlePhoto: true }));
  await assertFails(setDoc(doc(as('f1'), 'listings/n1'), newListing()));
  await assertSucceeds(setDoc(doc(as('f1'), 'listings/n1'), newListing({ demo: true })));
  for (const bad of [{ farmerId: 'x' }, { price: 0 }, { price: '20' }, { quantity: -1 }, { grade: 'R' }, { status: 'sold_out' }, { initialQuantity: 999 }]) await assertFails(setDoc(doc(as('f1'), 'listings/bad'), newListing({ demo: true, ...bad })));
  await assertFails(setDoc(doc(as('f2'), 'listings/bad'), newListing({ demo: true, farmerId: 'f2' })));
  await assertFails(setDoc(doc(as('b1'), 'listings/bad'), newListing({ demo: true, farmerId: 'b1' })));
  await assertSucceeds(updateDoc(doc(as('f1'), 'listings/l1'), { price: 22 }));
  await assertFails(updateDoc(doc(as('f1'), 'listings/l1'), { quantity: 500 }));
  await assertFails(updateDoc(doc(as('b1'), 'listings/l1'), { price: 1 }));
  await assertFails(updateDoc(doc(as('b1'), 'listings/l1'), { quantity: 0 }));
  await assertFails(updateDoc(doc(as('f1'), 'listings/hidden'), { status: 'active' }));
  await assertFails(updateDoc(doc(as('f1'), 'listings/empty'), { status: 'active' }));
  await assertSucceeds(updateDoc(doc(as('f1'), 'listings/l1'), { status: 'removed' }));
  await assertFails(deleteDoc(doc(as('f1'), 'listings/l1')));
});
test('people cannot raise their own score, earnings or badge', async () => {
  await assertSucceeds(updateDoc(doc(as('f1'), 'farmers/f1'), { location: 'Azara' }));
  // The exact spot of a picked address.
  for (const [who, path] of [['f1', 'farmers/f1'], ['b1', 'businesses/b1']]) {
    await assertSucceeds(updateDoc(doc(as(who), path), { pin: { text: 'Azara', lat: 26.12, lon: 91.61 } }));
    await assertSucceeds(updateDoc(doc(as(who), path), { pin: null }));
    for (const pin of ['here', { text: 'Azara', lat: 200, lon: 91 }, { text: 'Azara', lat: 26, lon: 91, more: 1 }, { lat: 26, lon: 91 }]) await assertFails(updateDoc(doc(as(who), path), { pin }));
  }
  for (const bad of [{ khetScore: 900 }, { totalEarnings: 1e6 }, { verified: true }, { cashDue: 0 }]) await assertFails(updateDoc(doc(as('f1'), 'farmers/f1'), bad));
  await assertFails(updateDoc(doc(as('b1'), 'businesses/b1'), { verified: true }));
  await assertFails(setDoc(doc(as('f9'), 'farmers/f9'), { farmerName: 'New', khetScore: 900 }));
  await assertFails(setDoc(doc(as('f9'), 'admins/f9'), { name: 'Me' }));
  await assertSucceeds(setDoc(doc(as('f9'), 'farmers/f9'), { farmerName: 'New', khetScore: 300, totalEarnings: 0, pendingEarnings: 0 }));
  await assertSucceeds(updateDoc(doc(as('r1'), 'riders/r1'), { isOnline: false }));
  await assertFails(getDoc(doc(as('b1'), 'farmers/f1')));
});
test('admin pages are for admins', async () => {
  await assertSucceeds(getDocs(collection(as('a1'), 'complaints')));
  await assertSucceeds(getDocs(collection(as('a1'), 'audit_log')));
  await assertFails(getDocs(collection(as('b1'), 'audit_log')));
  await assertFails(getDoc(doc(as('f1'), 'complaints/c1')));
});
