// Permanent deletion for admins. Admin accounts and the activity log are never deleted here.
import { KHETSCORE_START } from '../../shared/khetScore.js';
import { isActiveOrder, normalizeOrder, PAYMENT_STATE } from '../../shared/orderRules.js';
import { authAdmin, db, FieldValue, PROFILE_COLLECTION, text, UserError } from './server.js';

export const CLEAN_WORD = 'DELETE';
const UNSETTLED = [PAYMENT_STATE.ESCROW_LOCKED, PAYMENT_STATE.RELEASE_DUE, PAYMENT_STATE.REFUND_DUE];
const holdsRealMoney = (o) => UNSETTLED.includes(o.payment?.state) && !o.payment.testMode;
const PEOPLE = ['farmer', 'business', 'rider'];

// Each choice on the clean-up page and the collections it empties.
const GROUPS = {
  orders: ['orders', 'payouts', 'checkouts', 'order_requests', 'runs', 'transport_pools', 'transfers', 'verifications'],
  listings: ['listings', 'heap_passes', 'heap_photos'],
  complaints: ['complaints', 'issues'],
  people: ['farmers', 'businesses', 'riders', 'usage']
};

const readOrders = async (query) => (await query.get()).docs.map((d) => ({ ref: d.ref, ...normalizeOrder({ id: d.id, ...d.data() }) }));

async function removeLogin(uid) {
  try {
    await authAdmin().deleteUser(uid);
  } catch (err) {
    if (err.code !== 'auth/user-not-found') throw err;
  }
}

async function deletePerson(role, uid) {
  if (!PEOPLE.includes(role)) throw new UserError('Unknown account type.');
  const ref = db().collection(PROFILE_COLLECTION[role]).doc(uid);
  const [person, admin] = await db().getAll(ref, db().collection('admins').doc(uid));
  if (!person.exists) throw new UserError('Account not found.', 404);
  const orders = await readOrders(db().collection('orders').where(`${role}Id`, '==', uid));
  if (orders.some(isActiveOrder)) throw new UserError('This person has an order in progress. Finish or cancel it first.', 409);
  if (orders.some(holdsRealMoney) || Number(person.data().cashDue) > 0) throw new UserError('There is money to settle with this person first. Check the Money page.', 409);
  if (role === 'rider') {
    const runs = await db().collection('runs').where('riderId', '==', uid).get();
    if (runs.docs.some((d) => ['open', 'active'].includes(d.data().status))) throw new UserError('This rider has an open Milk Run. It must be finished or cancelled first.', 409);
  }
  if (role === 'farmer') {
    const own = await Promise.all(GROUPS.listings.map((c) => db().collection(c).where('farmerId', '==', uid).get()));
    const writer = db().bulkWriter();
    own.forEach((list) => list.forEach((d) => writer.delete(d.ref)));
    await writer.close();
  }
  if (role === 'rider') await db().collection('bus_papers').doc(uid).delete();
  await ref.delete();
  // One login can be used in more than one app, so it is kept while another profile needs it.
  const others = await db().getAll(...PEOPLE.map((r) => db().collection(PROFILE_COLLECTION[r]).doc(uid)));
  if (!admin.exists && !others.some((s) => s.exists)) await removeLogin(uid);
}

export async function deleteItem(kind, rawId, role) {
  const id = text(rawId, 80);
  if (!/^[\w-]+$/.test(id)) throw new UserError('Item not found.', 404);
  if (kind === 'person') return deletePerson(role, id);
  const collection = { order: 'orders', listing: 'listings', complaint: 'complaints', run: 'runs' }[kind];
  if (!collection) throw new UserError('Unknown item.');
  const ref = db().collection(collection).doc(id);
  const snap = await ref.get();
  if (!snap.exists) throw new UserError('Item not found. It may already be deleted.', 404);
  const data = snap.data();

  if (kind === 'order') {
    const order = normalizeOrder(data);
    if (isActiveOrder(order)) throw new UserError('This order is still in progress. Cancel it first, then delete it.', 409);
    const payout = (await db().collection('payouts').doc(id).get()).data();
    const owed = payout && !payout.testMode && (payout.farmerState === 'due' || payout.riderState === 'due');
    if (holdsRealMoney(order) || owed) throw new UserError('Money is still due on this order. Settle it on the Money page first.', 409);
    await db().collection('payouts').doc(id).delete();
  }
  if (kind === 'listing') {
    const orders = await readOrders(db().collection('orders').where('farmerId', '==', data.farmerId || '-'));
    if (orders.some((o) => isActiveOrder(o) && o.items.some((i) => i.listingId === id))) throw new UserError('An order in progress uses this listing. Hide it for now, and delete it later.', 409);
  }
  if (kind === 'run' && ['open', 'active'].includes(data.status)) throw new UserError('This Milk Run is still open.', 409);
  // recursiveDelete also removes the codes and photos stored under an order.
  await db().recursiveDelete(ref);
  if (kind === 'complaint' && data.orderId) {
    const left = await db().collection('complaints').where('orderId', '==', data.orderId).get();
    const order = db().collection('orders').doc(data.orderId);
    if ((await order.get()).exists) await order.update({ complaintOpen: left.docs.some((d) => d.data().status !== 'resolved') });
  }
  return undefined;
}

async function resetTotals() {
  const writer = db().bulkWriter();
  (await db().collection('farmers').get()).forEach((d) => writer.update(d.ref, { totalEarnings: 0, pendingEarnings: 0, khetScore: KHETSCORE_START, cashDue: 0, stats: FieldValue.delete() }));
  (await db().collection('riders').get()).forEach((d) => writer.update(d.ref, { totalEarnings: 0, totalDeliveries: 0, cashDue: 0 }));
  await writer.close();
}

export async function cleanData(choices, word) {
  if (word !== CLEAN_WORD) throw new UserError(`Type ${CLEAN_WORD} to confirm.`);
  const wanted = Object.keys(GROUPS).filter((g) => choices?.[g] === true);
  if (!wanted.length) throw new UserError('Choose what to delete.');
  // Orders and listings point to people, so people cannot be deleted alone.
  if (wanted.includes('people') && !['orders', 'listings', 'complaints'].every((g) => wanted.includes(g))) throw new UserError('To delete people, also choose orders, listings and complaints.');
  if (wanted.includes('listings') && !wanted.includes('orders')) throw new UserError('To delete all listings, also choose orders.');
  if (wanted.includes('orders') && (await readOrders(db().collection('orders'))).some(holdsRealMoney)) {
    throw new UserError('KhetFlow is holding real customer money on some orders. Refund or pay it out first.', 409, 'money');
  }

  let logins = [];
  if (wanted.includes('people')) {
    const admins = new Set((await db().collection('admins').get()).docs.map((d) => d.id));
    const people = await Promise.all(PEOPLE.map((r) => db().collection(PROFILE_COLLECTION[r]).get()));
    logins = [...new Set(people.flatMap((s) => s.docs.map((d) => d.id)))].filter((id) => !admins.has(id));
  }
  const counts = {};
  for (const name of wanted.flatMap((g) => GROUPS[g])) {
    const ref = db().collection(name);
    counts[name] = (await ref.count().get()).data().count;
    if (counts[name]) await db().recursiveDelete(ref);
  }
  if (wanted.includes('orders') && !wanted.includes('people')) await resetTotals();
  for (let i = 0; i < logins.length; i += 500) {
    const result = await authAdmin().deleteUsers(logins.slice(i, i + 500));
    counts.logins = (counts.logins || 0) + result.successCount;
  }
  return Object.fromEntries(Object.entries(counts).filter(([, n]) => n > 0));
}
