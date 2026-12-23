import process from 'node:process';
import { paymentsReady, paymentsTestMode } from './_lib/orders.js';
import { razorpay, settleCheckout, signatureMatches } from './_lib/payments.js';
import { db, endpoint, requireRole, text, UserError } from './_lib/server.js';
import { ORDER_STATUS } from '../shared/orderRules.js';

async function ownCheckout(actor, id) {
  const ref = db().collection('checkouts').doc(text(id, 60) || '-');
  const checkout = (await ref.get()).data();
  if (checkout?.businessId !== actor.uid) throw new UserError('Payment not found.', 404);
  return { ref, checkout };
}

export default endpoint({
  // What the portals may offer. Contains no secrets.
  config: async () => ({ online: paymentsReady(), testMode: paymentsTestMode() }),

  start: async (user, body) => {
    const actor = await requireRole(user, 'business');
    if (!paymentsReady()) throw new UserError('Online payment is not available yet.', 503, 'payments');
    const { ref, checkout } = await ownCheckout(actor, body.checkoutId);
    if (checkout.state === 'paid') throw new UserError('This order is already paid.', 409, 'paid');
    const snaps = await db().getAll(...checkout.orderIds.map((id) => db().collection('orders').doc(id)));
    if (!snaps.every((s) => s.data()?.status === ORDER_STATUS.AWAITING_PAYMENT && s.data().respondBy?.toMillis() > Date.now())) {
      throw new UserError('The time to pay is over. Please order again.', 409, 'late');
    }
    let razorpayOrderId = checkout.razorpayOrderId;
    if (!razorpayOrderId) {
      const created = await razorpay('/orders', { amount: Math.round(checkout.amount * 100), currency: 'INR', receipt: ref.id, notes: { checkoutId: ref.id }, payment_capture: 1 });
      razorpayOrderId = created.id;
      await ref.update({ razorpayOrderId });
    }
    return { key: process.env.RAZORPAY_KEY_ID, razorpayOrderId, amount: Math.round(checkout.amount * 100), currency: 'INR', testMode: paymentsTestMode(), name: actor.name, email: user.email };
  },

  verify: async (user, body) => {
    const actor = await requireRole(user, 'business');
    const { ref, checkout } = await ownCheckout(actor, body.checkoutId);
    const paymentId = text(body.razorpay_payment_id, 60);
    // The order id comes from our own record, not from the browser.
    if (!checkout.razorpayOrderId || !signatureMatches(`${checkout.razorpayOrderId}|${paymentId}`, body.razorpay_signature, process.env.RAZORPAY_KEY_SECRET || '')) {
      throw new UserError('This payment could not be verified.', 400, 'signature');
    }
    await settleCheckout(ref.id, paymentId);
    return { orderIds: checkout.orderIds };
  }
}, { open: ['config'] });
