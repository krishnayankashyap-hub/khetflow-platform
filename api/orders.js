import { mandiPerKg, getMandi } from './_lib/mandi.js';
import { placeOrders, quote, stepOrder, sweepExpired } from './_lib/orders.js';
import { db, endpoint, event, photo, requireRole, spendDailyAllowance, text, Timestamp, UserError } from './_lib/server.js';
import { answerSample, isSampleFarm, nextSampleStep } from './_lib/trial.js';
import { isWholeSacks, normalizeOrder, ORDER_STATUS } from '../shared/orderRules.js';
import crypto from 'node:crypto';

const sweepQuietly = () => sweepExpired().catch((err) => console.error('sweep failed', err.message));

const step = (role, action, prepare = () => ({})) => async (user, body) => {
  const actor = await requireRole(user, role);
  const result = await stepOrder(actor, body.orderId, action, prepare(body));
  await sweepQuietly();
  return result;
};

const pickupData = (b) => ({
  code: text(b.code, 8), checklist: b.checklist && typeof b.checklist === 'object' ? b.checklist : {}, notes: text(b.notes, 500),
  photos: (Array.isArray(b.photos) ? b.photos : []).slice(0, 4).map((p) => photo(p)).filter(Boolean)
});
const deliverData = (b) => ({ code: text(b.code, 8), collected: b.collected === true, mode: b.mode, photo: photo(b.photo) });
const reason = (b) => ({ reason: text(b.reason, 200) });

export default endpoint({
  quote: async (user, body) => {
    await requireRole(user, 'business');
    await sweepQuietly();
    return quote(body);
  },
  place: async (user, body) => {
    const actor = await requireRole(user, 'business');
    // Stops one account from locking up everyone's stock with fake orders.
    await spendDailyAllowance(user.uid, 'orders', 60);
    const made = await placeOrders(actor, body);
    // Sample farms answer at once. If that fails, the order simply runs out after 15 minutes.
    await Promise.all(made.orderIds.map(async (id) => {
      const order = (await db().collection('orders').doc(id).get()).data();
      if (order?.simulated && isSampleFarm(order.farmerId) && order.status === ORDER_STATUS.PLACED) await answerSample(id, order).catch((err) => console.error('sample order', err.message));
    }));
    return made;
  },
  cancel: step('business', 'cancel', reason),
  confirm_receipt: step('business', 'confirm_receipt', (b) => ({ rating: b.rating })),
  farmer_accept: step('farmer', 'farmer_accept'),
  farmer_reject: step('farmer', 'farmer_reject', reason),
  mark_ready: step('farmer', 'mark_ready', (b) => ({ selfDelivery: b.selfDelivery === true })),
  farmer_pickup: step('farmer', 'pickup', pickupData),
  farmer_deliver: step('farmer', 'deliver', deliverData),
  rider_accept: step('rider', 'rider_accept'),
  rider_release: step('rider', 'rider_release', reason),
  pickup: step('rider', 'pickup', pickupData),
  deliver: step('rider', 'deliver', deliverData),
  handover: step('rider', 'handover', pickupData),
  carry_on: step('rider', 'carry_on', reason),

  // Moves a sample order one step on, because nobody really drives it.
  sample_next: async (user, body) => {
    await nextSampleStep(await requireRole(user, 'business'), text(body.orderId, 60) || '-');
    return {};
  },

  // Called when a countdown reaches zero on someone's screen.
  sweep: async () => ({ expired: await sweepExpired() }),

  // Adds more stock to a listing the farmer already has.
  restock: async (user, body) => {
    const actor = await requireRole(user, 'farmer');
    const kg = Math.round(Number(body.kg) * 10) / 10;
    if (!(kg > 0) || kg > 50_000) throw new UserError('Please enter a valid weight in kg.');
    const ref = db().collection('listings').doc(text(body.listingId, 60) || '-');
    await db().runTransaction(async (tx) => {
      const l = (await tx.get(ref)).data();
      if (l?.farmerId !== actor.uid || l.status === 'removed') throw new UserError('Listing not found.', 404);
      if (l.hiddenByAdmin) throw new UserError('KhetFlow has hidden this listing. Please contact support.', 403);
      if (l.heapPass) throw new UserError('This lot was checked with a Heap Pass. Make a new Heap Pass for new produce.', 409);
      if (!isWholeSacks(kg, l.sackKg)) throw new UserError(`Please add whole sacks of ${l.sackKg} kg.`);
      const left = Math.max(0, Number(l.quantity) || 0) + kg;
      tx.update(ref, { quantity: left, initialQuantity: Math.max(left, Number(l.initialQuantity) || 0), status: 'active', updatedAt: Timestamp.now() });
    });
    return {};
  },

  // Handing goods from one rider to another: the first rider reads out a code, the second types it.
  offer_transfer: async (user, body) => {
    const actor = await requireRole(user, 'rider');
    const ref = db().collection('orders').doc(text(body.orderId, 60) || '-');
    const order = normalizeOrder((await ref.get()).data());
    if (order?.riderId !== actor.uid || order.status !== ORDER_STATUS.PICKED_UP) throw new UserError('Only goods you are carrying can be handed over.', 409);
    if (order.relay?.state === 'planned') throw new UserError(`${order.relay.second.riderName} already takes these sacks over at ${order.relay.stop.name}.`, 409);
    const code = String(crypto.randomInt(100000, 1000000));
    await ref.collection('codes').doc('transfer').set({ code, uid: actor.uid, until: Timestamp.fromMillis(Date.now() + 15 * 60_000), tries: 0 });
    return { code };
  },
  accept_transfer: async (user, body) => {
    const actor = await requireRole(user, 'rider');
    const shortCode = text(body.orderCode, 60).replace('#', '');
    const picked = await db().collection('orders').where('status', '==', ORDER_STATUS.PICKED_UP).limit(200).get();
    const found = picked.docs.find((d) => shortCode.length >= 6 && d.id.toLowerCase().startsWith(shortCode.toLowerCase()));
    if (!found) throw new UserError('No order on the road matches this number.', 404);
    const codeRef = found.ref.collection('codes').doc('transfer');
    const ok = await db().runTransaction(async (tx) => {
      const [order, saved] = [(await tx.get(found.ref)).data(), (await tx.get(codeRef)).data()];
      if (!saved || saved.until.toMillis() < Date.now() || saved.tries >= 5 || saved.uid !== order.riderId) return false;
      if (saved.code !== text(body.code, 8)) { tx.update(codeRef, { tries: saved.tries + 1 }); return false; }
      const run = order.runId ? await tx.get(db().collection('runs').doc(order.runId)) : null;
      if (run?.exists) tx.update(run.ref, { loads: run.data().loads.filter((l) => l.orderId !== found.id), orderIds: run.data().orderIds.filter((i) => i !== found.id) });
      tx.update(found.ref, { riderId: actor.uid, riderName: actor.name, riderPhone: actor.profile.phone || '', runId: '', updatedAt: Timestamp.now(), events: [...(order.events || []), event('transfer', { role: 'rider', name: actor.name })] });
      tx.delete(codeRef);
      return true;
    });
    if (!ok) throw new UserError('Wrong or expired handover code.', 400, 'code');
    return { orderId: found.id };
  },

  price_check: async (user, body) => {
    const mandi = await getMandi(text(body.place, 80));
    return { perKg: mandiPerKg(mandi, text(body.crop, 60)), source: mandi.source, syncedAt: mandi.syncedAt };
  }
});
