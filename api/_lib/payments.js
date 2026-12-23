// Razorpay: the browser is never believed. A payment counts only after its signature and amount are checked here.
import { Buffer } from 'node:buffer';
import crypto from 'node:crypto';
import process from 'node:process';
import { ORDER_STATUS, PAYMENT_STATE } from '../../shared/orderRules.js';
import { stepOrder } from './orders.js';
import { db, Timestamp, UserError } from './server.js';

const API = process.env.RAZORPAY_API_BASE || 'https://api.razorpay.com/v1';

export async function razorpay(path, body) {
  const auth = Buffer.from(`${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`).toString('base64');
  const res = await fetch(`${API}${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(15_000)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error('Razorpay error', res.status, data?.error?.description);
    throw new UserError('The payment service did not answer. Please try again.', 502, 'payments');
  }
  return data;
}

export function signatureMatches(message, signature, secret) {
  const expected = Buffer.from(crypto.createHmac('sha256', secret).update(message).digest('hex'));
  const given = Buffer.from(String(signature || ''));
  return expected.length === given.length && crypto.timingSafeEqual(expected, given);
}

// Marks a checkout as paid once. Safe to call twice (browser and webhook may both report it).
export async function settleCheckout(checkoutId, paymentId) {
  const ref = db().collection('checkouts').doc(checkoutId);
  const checkout = (await ref.get()).data();
  if (!checkout?.razorpayOrderId) throw new UserError('Payment not found.', 404);
  if (checkout.state === 'paid') return checkout;
  const payment = await razorpay(`/payments/${encodeURIComponent(paymentId)}`);
  if (payment.order_id !== checkout.razorpayOrderId || payment.amount !== Math.round(checkout.amount * 100) || payment.currency !== 'INR') {
    throw new UserError('This payment does not match your order.', 400, 'mismatch');
  }
  if (payment.status !== 'captured') throw new UserError('The payment is still being processed. Please wait a moment.', 409, 'pending');

  const system = { uid: 'system', role: 'system', name: 'Razorpay' };
  for (const orderId of checkout.orderIds) {
    try {
      await stepOrder(system, orderId, 'payment_verified', { paymentId });
    } catch (err) {
      if (err.code !== 'state') throw err;
      // The order expired before the money arrived: the customer must get it back.
      const orderRef = db().collection('orders').doc(orderId);
      await db().runTransaction(async (tx) => {
        const o = (await tx.get(orderRef)).data();
        if ([ORDER_STATUS.EXPIRED, ORDER_STATUS.CANCELLED].includes(o.status) && [PAYMENT_STATE.VOID, PAYMENT_STATE.UNPAID].includes(o.payment.state)) {
          tx.update(orderRef, { payment: { ...o.payment, state: PAYMENT_STATE.REFUND_DUE, razorpayPaymentId: paymentId, paidAt: Timestamp.now() } });
        }
      });
    }
  }
  await ref.update({ state: 'paid', paymentId, paidAt: Timestamp.now() });
  return { ...checkout, state: 'paid' };
}
