import fs from 'node:fs';
import { after, before, test } from 'node:test';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, updateDoc, where } from 'firebase/firestore';

let env;
const as = (uid) => (uid ? env.authenticatedContext(uid) : env.unauthenticatedContext()).firestore();
const newListing = (over = {}) => ({ farmerId: 'f1', name: 'Onion', grade: 'B', price: 20, quantity: 50, initialQuantity: 50, status: 'active', ...over });

before(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-khetflow-rules', firestore: { rules: fs.readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8'), host: '127.0.0.1', port: 8085 } });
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
  await assertSucceeds(setDoc(doc(as('f1'), 'listings/n1'), newListing()));
  for (const bad of [{ farmerId: 'x' }, { price: 0 }, { price: '20' }, { quantity: -1 }, { grade: 'R' }, { status: 'sold_out' }, { initialQuantity: 999 }]) await assertFails(setDoc(doc(as('f1'), 'listings/bad'), newListing(bad)));
  await assertFails(setDoc(doc(as('f2'), 'listings/bad'), newListing({ farmerId: 'f2' })));
  await assertFails(setDoc(doc(as('b1'), 'listings/bad'), newListing({ farmerId: 'b1' })));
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
