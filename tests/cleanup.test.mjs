import assert from 'node:assert/strict';
import { before, test } from 'node:test';
import { call, CHECKLIST, codeFor, listing, ok, people, PHOTO, place, store } from './helpers.mjs';

let p;
let db;
before(async () => { p = await people(); db = await store(); });
const del = (who, body) => call(who, 'admin', { action: 'delete_item', reason: 'Old test data', ...body });
const exists = async (path) => (await db.doc(path).get()).exists;
const hasLogin = async (uid) => { const { authAdmin } = await import('../api/_lib/server.js'); return authAdmin().getUser(uid).then(() => true, () => false); };

async function finished() {
  const l = await listing(p.farmer);
  const id = (await place(p.kitchen, l.id, 30)).body.orderIds[0];
  await ok(p.farmer, 'orders', { action: 'farmer_accept', orderId: id });
  await ok(p.farmer, 'orders', { action: 'mark_ready', orderId: id });
  await ok(p.rider, 'orders', { action: 'rider_accept', orderId: id });
  await ok(p.rider, 'orders', { action: 'pickup', orderId: id, code: await codeFor(id, 'farmer'), checklist: CHECKLIST, photos: [PHOTO] });
  await ok(p.rider, 'orders', { action: 'deliver', orderId: id, code: await codeFor(id, 'business'), collected: true });
  await ok(p.kitchen, 'orders', { action: 'confirm_receipt', orderId: id });
  return { id, l };
}

test('only admins can delete, and a reason is needed', async () => {
  const l = await listing(p.farmer);
  for (const who of [p.farmer, p.kitchen, p.rider]) {
    assert.equal((await del(who, { kind: 'listing', id: l.id })).status, 403);
    assert.equal((await call(who, 'admin', { action: 'clean_data', confirm: 'DELETE', choices: { orders: true } })).status, 403);
  }
  assert.equal((await call(p.admin, 'admin', { action: 'delete_item', kind: 'listing', id: l.id })).status, 400);
  assert.equal((await del(p.admin, { kind: 'admins', id: p.admin.uid })).status, 400);
  assert.equal((await del(p.admin, { kind: 'listing', id: l.id })).status, 200);
  assert.equal(await exists(`listings/${l.id}`), false);
});

test('orders: active or unpaid ones are protected, codes and photos go too', async () => {
  const l = await listing(p.farmer);
  const active = (await place(p.kitchen, l.id, 30)).body.orderIds[0];
  assert.equal((await del(p.admin, { kind: 'order', id: active })).status, 409);
  assert.equal((await del(p.admin, { kind: 'listing', id: l.id })).status, 409, 'used by an order in progress');
  const { id } = await finished();
  assert.equal((await del(p.admin, { kind: 'order', id })).status, 409, 'the farmer is not paid yet');
  await ok(p.admin, 'admin', { action: 'mark_paid', orderId: id, side: 'farmer', reference: 'UTR0001' });
  assert.equal((await del(p.admin, { kind: 'order', id })).status, 200);
  for (const path of [`orders/${id}`, `orders/${id}/codes/farmer`, `orders/${id}/evidence/pickup`, `payouts/${id}`]) assert.equal(await exists(path), false, path);
});

test('people: blocked while busy, then profile, listings and login go', async () => {
  assert.equal((await del(p.admin, { kind: 'person', role: 'farmer', id: p.farmer.uid })).status, 409);
  const l = await listing(p.rider2);
  await db.doc(`farmers/${p.rider2.uid}`).set({ farmerName: 'Also a farmer' });
  assert.equal((await del(p.admin, { kind: 'person', role: 'farmer', id: p.rider2.uid })).status, 200);
  assert.deepEqual([await exists(`listings/${l.id}`), await exists(`riders/${p.rider2.uid}`), await hasLogin(p.rider2.uid)], [false, true, true], 'login kept for the rider profile');
  assert.equal((await del(p.admin, { kind: 'person', role: 'rider', id: p.rider2.uid })).status, 200);
  assert.equal(await hasLogin(p.rider2.uid), false);
});

test('clean data: needs the word, linked choices and no real money held', async () => {
  const clean = (choices, confirm = 'DELETE') => call(p.admin, 'admin', { action: 'clean_data', choices, confirm });
  assert.equal((await clean({ orders: true }, 'delete')).status, 400);
  assert.equal((await clean({})).status, 400);
  assert.equal((await clean({ people: true })).status, 400);
  assert.equal((await clean({ listings: true })).status, 400);
  const held = db.collection('orders').doc();
  await held.set({ schema: 2, status: 'placed', items: [], payment: { state: 'ESCROW_LOCKED', testMode: false } });
  assert.equal((await clean({ orders: true })).body.code, 'money');
  await held.update({ 'payment.testMode': true });

  await finished();
  assert.equal((await clean({ orders: true })).status, 200);
  assert.equal((await db.collection('orders').get()).size, 0);
  assert.equal((await db.collectionGroup('codes').get()).size, 0);
  const farmer = (await db.doc(`farmers/${p.farmer.uid}`).get()).data();
  assert.deepEqual([farmer.totalEarnings, farmer.khetScore, farmer.stats], [0, 300, undefined]);
  assert.ok((await db.collection('listings').get()).size > 0, 'listings were not chosen');

  await db.doc(`farmers/${p.admin.uid}`).set({ farmerName: 'Admin who also farms' });
  await db.doc('mandi_cache/Assam').set({ syncedAt: 1 });
  assert.equal((await clean({ orders: true, listings: true, complaints: true, people: true })).status, 200);
  for (const c of ['farmers', 'businesses', 'riders', 'listings']) assert.equal((await db.collection(c).get()).size, 0, c);
  assert.deepEqual([await hasLogin(p.farmer.uid), await hasLogin(p.admin.uid), await exists(`admins/${p.admin.uid}`), await exists('mandi_cache/Assam')], [false, true, true, true]);
  const log = (await db.collection('audit_log').get()).docs.map((d) => d.data().action);
  assert.ok(log.includes('clean_data') && log.includes('delete_item'));
});
