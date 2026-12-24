// Admin actions. Every one is checked against the admins list and written to the audit log.
import process from 'node:process';
import { normalizeOrder, PAYMENT_STATE, SCHEMA_VERSION } from '../shared/orderRules.js';
import { cleanData, deleteItem } from './_lib/cleanup.js';
import { getMandi } from './_lib/mandi.js';
import { paymentsReady, paymentsTestMode, stepOrder, sweepExpired } from './_lib/orders.js';
import { razorpay } from './_lib/payments.js';
import { db, endpoint, FieldValue, log, number, PROFILE_COLLECTION, requireRole, text, Timestamp, UserError } from './_lib/server.js';
import { giveSampleLot, showSamples, simulatedTrial } from './_lib/trial.js';


const admin = (action, fn) => async (user, body) => {
  const who = await requireRole(user, 'admin');
  const { target = '', details = {}, result = {} } = (await fn(who, body)) || {};
  await log(who, action, target, details);
  return result;
};

const docIn = async (collection, id, label) => {
  const ref = db().collection(collection).doc(text(id, 80) || '-');
  const snap = await ref.get();
  if (!snap.exists) throw new UserError(`${label} not found.`, 404);
  return { ref, data: snap.data() };
};
const needReason = (b) => {
  const r = text(b.reason, 300);
  if (r.length < 5) throw new UserError('Please write a short reason. It is saved in the log.');
  return r;
};

export default endpoint({
  simulated_trial: async (user) => {
    await requireRole(user, 'admin');
    return { trial: simulatedTrial() };
  },

  health: async (user) => {
    await requireRole(user, 'admin');
    const expired = await sweepExpired(25);
    const mandi = await getMandi('Assam');
    return {
      expired,
      services: {
        payments: paymentsReady() ? (paymentsTestMode() ? 'test' : 'live') : 'off',
        webhook: Boolean(process.env.RAZORPAY_WEBHOOK_SECRET),
        ai: Boolean(process.env.GROQ_API_KEY),
        mandi: { key: Boolean(process.env.DATA_GOV_API_KEY), source: mandi.source, syncedAt: mandi.syncedAt, crops: mandi.rates.filter((r) => r.official).length }
      }
    };
  },

  cancel_order: admin('cancel_order', async (who, b) => {
    const reason = needReason(b);
    await stepOrder(who, b.orderId, 'admin_cancel', { reason });
    return { target: b.orderId, details: { reason } };
  }),
  confirm_receipt: admin('confirm_receipt', async (who, b) => {
    const reason = needReason(b);
    await stepOrder(who, b.orderId, 'confirm_receipt');
    return { target: b.orderId, details: { reason } };
  }),
  release_rider: admin('release_rider', async (who, b) => {
    const reason = needReason(b);
    await stepOrder(who, b.orderId, 'rider_release', { reason });
    return { target: b.orderId, details: { reason } };
  }),
  unlock_codes: admin('unlock_codes', async (who, b) => {
    const { ref } = await docIn('orders', b.orderId, 'Order');
    const codes = await ref.collection('codes').get();
    await Promise.all(codes.docs.map((d) => d.ref.update({ tries: 0 })));
    return { target: ref.id };
  }),

  refund: admin('refund', async (who, b) => {
    const reason = needReason(b);
    const { ref } = await docIn('orders', b.orderId, 'Order');
    // Claimed first, so two clicks cannot refund twice.
    const order = await db().runTransaction(async (tx) => {
      const o = (await tx.get(ref)).data();
      if (o.payment?.state !== PAYMENT_STATE.REFUND_DUE) throw new UserError('No refund is due on this order.', 409);
      if (o.payment.refundStartedAt && Date.now() - o.payment.refundStartedAt.toMillis() < 120_000) throw new UserError('This refund is already being processed.', 409);
      tx.update(ref, { 'payment.refundStartedAt': Timestamp.now() });
      return o;
    });
    const done = await razorpay(`/payments/${encodeURIComponent(order.payment.razorpayPaymentId)}/refund`, { amount: Math.round(order.totalAmount * 100), notes: { orderId: ref.id }, receipt: `refund_${ref.id}`.slice(0, 40) });
    await ref.update({ 'payment.state': PAYMENT_STATE.REFUNDED, 'payment.refundId': done.id, updatedAt: Timestamp.now() });
    return { target: ref.id, details: { reason, amount: order.totalAmount, refundId: done.id } };
  }),

  // Records that KhetFlow has sent the money by bank or UPI. This does not move money itself.
  mark_paid: admin('mark_paid', async (who, b) => {
    const side = ['rider', 'firstRider'].includes(b.side) ? b.side : 'farmer';
    const reference = text(b.reference, 80);
    if (reference.length < 4) throw new UserError('Please enter the bank or UPI reference number.');
    const { ref } = await docIn('payouts', b.orderId, 'Payout');
    const amount = await db().runTransaction(async (tx) => {
      const orderRef = db().collection('orders').doc(ref.id);
      const [p, o] = [(await tx.get(ref)).data(), (await tx.get(orderRef)).data()];
      if (o?.complaintOpen) throw new UserError('This order has an open complaint. Resolve it before paying out.', 409);
      if (p[`${side}State`] !== 'due') throw new UserError('This payout is not due.', 409);
      tx.update(ref, { [`${side}State`]: 'paid', [`${side}Reference`]: reference, [`${side}PaidAt`]: Timestamp.now() });
      const others = ['farmer', 'rider', 'firstRider'].filter((x) => x !== side);
      if (others.every((x) => p[`${x}State`] !== 'due') && o?.payment?.state === PAYMENT_STATE.RELEASE_DUE) tx.update(orderRef, { 'payment.state': PAYMENT_STATE.RELEASED });
      return p[`${side}Amount`];
    });
    return { target: ref.id, details: { side, reference, amount } };
  }),

  // A rider or farmer handed over cash they collected.
  settle_cash: admin('settle_cash', async (who, b) => {
    const role = b.role === 'farmer' ? 'farmer' : 'rider';
    const amount = number(b.amount, { min: 1, max: 1e6, name: 'amount' });
    const { ref } = await docIn(PROFILE_COLLECTION[role], b.uid, 'Account');
    await db().runTransaction(async (tx) => {
      const due = Number((await tx.get(ref)).data().cashDue) || 0;
      if (amount > due + 0.01) throw new UserError(`Only ₹${due} is due.`);
      tx.update(ref, { cashDue: Math.round((due - amount) * 100) / 100 });
    });
    return { target: ref.id, details: { role, amount } };
  }),

  set_account: admin('set_account', async (who, b) => {
    if (!['farmer', 'business', 'rider'].includes(b.role)) throw new UserError('Unknown account type.');
    const { ref } = await docIn(PROFILE_COLLECTION[b.role], b.uid, 'Account');
    const change = {};
    if (typeof b.verified === 'boolean') change.verified = b.verified;
    if (typeof b.suspended === 'boolean') change.suspended = b.suspended;
    if (!Object.keys(change).length) throw new UserError('Nothing to change.');
    const reason = b.suspended === true ? needReason(b) : text(b.reason, 300);
    await ref.update(change);
    if (b.role === 'farmer' && b.suspended === true) {
      const live = await db().collection('listings').where('farmerId', '==', ref.id).get();
      await Promise.all(live.docs.filter((d) => d.data().status === 'active').map((d) => d.ref.update({ status: 'paused' })));
    }
    return { target: ref.id, details: { role: b.role, ...change, reason } };
  }),

  // A bus may carry sacks only after someone at KhetFlow has seen its licence number and photo.
  check_bus: admin('check_bus', async (who, b) => {
    const { ref } = await docIn('riders', b.uid, 'Driver');
    const { ref: papers, data } = await docIn('bus_papers', b.uid, 'Bus papers');
    const good = b.good === true;
    const reason = good ? '' : needReason(b);
    await Promise.all([ref.update({ busCheck: good ? 'ok' : 'refused', busNote: reason }), papers.update({ state: good ? 'ok' : 'refused', reason, updatedAt: Timestamp.now() })]);
    return { target: ref.id, details: { good, reason, licence: data.licence, vehicleNumber: data.vehicleNumber } };
  }),

  // The photo of single pieces is only for showing how the grading works. Real selling goes through the Heap Pass.
  set_demo: admin('set_demo', async (who, b) => {
    await db().collection('settings').doc('app').set({ singlePhoto: b.on === true, updatedAt: Timestamp.now() }, { merge: true });
    return { target: 'settings/app', details: { singlePhoto: b.on === true } };
  }),

  // Puts the sample lots of the simulated trial on the market. They are marked, and their orders are only played.
  set_samples: admin('set_samples', async (who, b) => {
    const lots = await showSamples(b.on === true);
    await db().collection('settings').doc('app').set({ sampleLots: b.on === true, updatedAt: Timestamp.now() }, { merge: true });
    return { target: 'settings/app', details: { sampleLots: b.on === true, lots }, result: { lots } };
  }),

  // For a demo with two phones: this farmer gets a sample heap lot and answers its orders personally.
  give_sample: admin('give_sample', async (who, b) => {
    const sacks = await giveSampleLot(text(b.uid, 80) || '-');
    return { target: b.uid, details: { sacks }, result: { sacks } };
  }),

  set_listing: admin('set_listing', async (who, b) => {
    const status = b.status === 'active' ? 'active' : 'paused';
    const reason = needReason(b);
    const { ref, data } = await docIn('listings', b.listingId, 'Listing');
    if (status === 'active' && !(Number(data.quantity) > 0)) throw new UserError('This listing is sold out.');
    await ref.update({ status, hiddenByAdmin: status === 'paused', updatedAt: Timestamp.now() });
    return { target: ref.id, details: { status, reason } };
  }),

  update_complaint: admin('update_complaint', async (who, b) => {
    const { ref, data } = await docIn('complaints', b.complaintId, 'Complaint');
    const status = ['open', 'in_progress', 'resolved'].includes(b.status) ? b.status : data.status;
    const message = text(b.message, 1000);
    if (status === 'resolved' && !message && data.status !== 'resolved') throw new UserError('Please write what was done before closing this complaint.');
    const messages = message ? [...data.messages, { from: 'admin', name: who.name, text: message, at: Timestamp.now() }] : data.messages;
    await ref.update({ status, messages, priority: ['normal', 'urgent'].includes(b.priority) ? b.priority : data.priority, updatedAt: Timestamp.now(), ...(status === 'resolved' ? { resolvedAt: Timestamp.now() } : {}) });
    if (data.orderId) {
      const others = await db().collection('complaints').where('orderId', '==', data.orderId).get();
      await db().collection('orders').doc(data.orderId).update({ complaintOpen: others.docs.some((d) => d.data().status !== 'resolved') });
    }
    return { target: ref.id, details: { status, message: message.slice(0, 120) } };
  }),

  // Permanent. The log keeps who deleted what, when and why.
  delete_item: admin('delete_item', async (who, b) => {
    const reason = needReason(b);
    await deleteItem(b.kind, b.id, b.role);
    return { target: String(b.id), details: { kind: String(b.kind), reason, name: text(b.name, 80) } };
  }),
  clean_data: admin('clean_data', async (who, b) => {
    const counts = await cleanData(b.choices, b.confirm);
    return { details: counts, result: { counts } };
  }),

  // One-time upgrade of orders and listings saved by the old app. Safe to run again.
  upgrade_old_data: admin('upgrade_old_data', async () => {
    let orders = 0;
    let listings = 0;
    const writer = db().bulkWriter();
    (await db().collection('orders').get()).forEach((d) => {
      if (d.data().schema >= SCHEMA_VERSION) return;
      const n = normalizeOrder(d.data());
      writer.update(d.ref, { schema: SCHEMA_VERSION, legacy: true, status: n.status, farmerId: n.farmerId, items: n.items, totalKg: n.totalKg, produceValue: n.produceValue, deliveryFee: n.deliveryFee, totalAmount: n.totalAmount, payment: n.payment, events: n.events, dispatch: n.status === 'ready' ? 'open' : 'closed', respondBy: null, oldStatus: String(d.data().status || '') });
      orders += 1;
    });
    (await db().collection('listings').get()).forEach((d) => {
      const l = d.data();
      const status = Number(l.quantity) > 0 ? (['paused', 'removed'].includes(l.status) ? l.status : 'active') : 'sold_out';
      if (l.status === status && !l.farmerPhone) return;
      // The old app stored phone numbers where every signed-in person could read them.
      writer.update(d.ref, { status, quantity: Math.max(0, Number(l.quantity) || 0), farmerPhone: FieldValue.delete() });
      listings += 1;
    });
    await writer.close();
    return { details: { orders, listings }, result: { orders, listings } };
  })
});
