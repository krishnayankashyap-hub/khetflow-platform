import { callApi } from '../../shared/api.js';

function loadRazorpay() {
  if (window.Razorpay) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://checkout.razorpay.com/v1/checkout.js';
    s.onload = resolve;
    s.onerror = () => { s.remove(); reject(new Error('The payment page could not open. Check your internet and try again.')); };
    document.head.appendChild(s);
  });
}

// Opens Razorpay, then lets our server check the payment. The order is not "paid" until the server says so.
export async function payCheckout(auth, checkoutId, profile) {
  const [start] = await Promise.all([callApi(auth, 'payments', { action: 'start', checkoutId }), loadRazorpay()]);
  const answer = await new Promise((resolve, reject) => {
    const box = new window.Razorpay({
      key: start.key, order_id: start.razorpayOrderId, amount: start.amount, currency: start.currency,
      name: 'KhetFlow', description: 'Farm produce order', notes: { checkoutId }, theme: { color: '#0f6b45' },
      prefill: { name: profile.ownerName || profile.businessName, contact: profile.phone || '', email: profile.email?.includes('khetflow-phone') ? '' : profile.email },
      handler: resolve,
      modal: { ondismiss: () => reject(new Error('Payment was not finished. You can pay from the order page for 15 minutes.')) }
    });
    box.open();
  });
  for (let i = 0; ; i++) {
    try {
      return await callApi(auth, 'payments', { action: 'verify', checkoutId, ...answer });
    } catch (err) {
      if (err.code !== 'pending' || i >= 5) throw err;
      await new Promise((r) => setTimeout(r, 2500));
    }
  }
}
