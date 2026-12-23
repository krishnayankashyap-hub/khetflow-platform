// Razorpay calls this even if the buyer closes the page after paying.
import process from 'node:process';
import { settleCheckout, signatureMatches } from './_lib/payments.js';

export async function POST(request) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  const raw = await request.text();
  if (!secret || !signatureMatches(raw, request.headers.get('x-razorpay-signature'), secret)) return new Response('Bad signature', { status: 400 });
  try {
    const body = JSON.parse(raw);
    const payment = body.payload?.payment?.entity;
    if (body.event === 'payment.captured' && payment?.notes?.checkoutId) await settleCheckout(String(payment.notes.checkoutId), payment.id);
    return new Response('ok');
  } catch (err) {
    console.error('Webhook failed', err.message);
    return new Response('retry', { status: err.status === 404 || err.status === 400 ? 200 : 500 });
  }
}
