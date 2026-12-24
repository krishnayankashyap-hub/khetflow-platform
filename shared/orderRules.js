// The single source of truth for orders. The server uses it to allow or refuse every change, and the
// portals use it to show labels. A label may only come from a status or event the server has saved.

export const SCHEMA_VERSION = 2;

export const ORDER_STATUS = {
  AWAITING_PAYMENT: 'awaiting_payment',
  PLACED: 'placed',
  CONFIRMED: 'confirmed',
  READY: 'ready',
  ASSIGNED: 'assigned',
  PICKED_UP: 'picked_up',
  DELIVERED: 'delivered',
  COMPLETED: 'completed',
  CANCELLED: 'cancelled',
  EXPIRED: 'expired'
};

export const PAYMENT_STATE = {
  UNPAID: 'UNPAID',
  ESCROW_LOCKED: 'ESCROW_LOCKED',
  RELEASE_DUE: 'RELEASE_DUE',
  RELEASED: 'RELEASED',
  REFUND_DUE: 'REFUND_DUE',
  REFUNDED: 'REFUNDED',
  POD_PENDING: 'POD_PENDING',
  POD_COLLECTED: 'POD_COLLECTED',
  POD_CONFIRMED: 'POD_CONFIRMED',
  VOID: 'VOID'
};

export const LISTING_STATUS = { ACTIVE: 'active', PAUSED: 'paused', SOLD_OUT: 'sold_out', REMOVED: 'removed' };

export const FARMER_RESPONSE_MINUTES = 15;
export const PAYMENT_WINDOW_MINUTES = 15;
export const RIDER_RING_SECONDS = 60;
export const PLATFORM_FEE_RATE = 0.1;

export const MOQ_KG = 25;
export const MOQ_VALUE = 500;

const S = ORDER_STATUS;

// action -> who may do it, from which statuses, and where it leads.
export const TRANSITIONS = {
  payment_verified: { roles: ['system'], from: [S.AWAITING_PAYMENT], to: S.PLACED },
  farmer_accept: { roles: ['farmer'], from: [S.PLACED], to: S.CONFIRMED },
  farmer_reject: { roles: ['farmer'], from: [S.PLACED], to: S.CANCELLED, restock: true },
  mark_ready: { roles: ['farmer'], from: [S.CONFIRMED], to: S.READY },
  rider_accept: { roles: ['rider'], from: [S.READY], to: S.ASSIGNED },
  rider_release: { roles: ['rider', 'admin'], from: [S.ASSIGNED], to: S.READY },
  pickup: { roles: ['rider', 'farmer'], from: [S.ASSIGNED], to: S.PICKED_UP },
  deliver: { roles: ['rider', 'farmer'], from: [S.PICKED_UP], to: S.DELIVERED },
  // Two vehicles share a trip: the second driver takes the sacks over, or the first one carries on alone.
  handover: { roles: ['rider'], from: [S.PICKED_UP], to: S.PICKED_UP },
  carry_on: { roles: ['rider', 'admin'], from: [S.PICKED_UP], to: S.PICKED_UP },
  confirm_receipt: { roles: ['business', 'admin'], from: [S.DELIVERED], to: S.COMPLETED },
  cancel: {
    roles: ['business', 'admin'],
    from: [S.AWAITING_PAYMENT, S.PLACED, S.CONFIRMED, S.READY],
    to: S.CANCELLED,
    restock: true
  },
  // An admin can also stop an order that already has a rider or is on the road.
  admin_cancel: {
    roles: ['admin'],
    from: [S.AWAITING_PAYMENT, S.PLACED, S.CONFIRMED, S.READY, S.ASSIGNED, S.PICKED_UP],
    to: S.CANCELLED,
    restock: true
  },
  expire: { roles: ['system'], from: [S.AWAITING_PAYMENT, S.PLACED], to: S.EXPIRED, restock: true }
};

export function checkTransition(order, action, role) {
  const rule = TRANSITIONS[action];
  if (!rule) return { ok: false, error: 'Unknown action.' };
  if (!rule.roles.includes(role)) return { ok: false, error: 'You cannot do this step.' };
  if (!rule.from.includes(order.status)) {
    return { ok: false, error: `This order is "${statusLabel(order.status)}", so this step is not possible now.` };
  }
  return { ok: true, to: rule.to, restock: Boolean(rule.restock) };
}

const STATUS_LABEL = {
  awaiting_payment: 'Waiting for payment',
  placed: 'Waiting for farmer',
  confirmed: 'Farmer is packing',
  ready: 'Ready, finding a rider',
  assigned: 'Rider going to farm',
  picked_up: 'On the way',
  delivered: 'Delivered, check the goods',
  completed: 'Completed',
  cancelled: 'Cancelled',
  expired: 'Expired'
};

export const statusLabel = (status) => STATUS_LABEL[status] || 'Unknown';

export const statusTone = (status) => ({
  completed: 'good', delivered: 'info', picked_up: 'info', assigned: 'info',
  cancelled: 'bad', expired: 'bad', awaiting_payment: 'warn'
}[status] || 'warn');

export const isActiveOrder = (order) => ![S.COMPLETED, S.CANCELLED, S.EXPIRED].includes(order?.status);

export function paymentLabel(payment = {}) {
  const test = payment.testMode ? ' (test mode)' : '';
  return {
    UNPAID: 'Not paid yet',
    ESCROW_LOCKED: `Payment held by KhetFlow${test}`,
    RELEASE_DUE: `Payment held, payout due${test}`,
    RELEASED: `Paid out to farmer and rider${test}`,
    REFUND_DUE: `Refund due${test}`,
    REFUNDED: `Refunded${test}`,
    POD_PENDING: 'Pay on delivery, not collected yet',
    POD_COLLECTED: 'Cash or UPI collected by rider',
    POD_CONFIRMED: 'Pay on delivery, confirmed by kitchen',
    VOID: 'No payment taken'
  }[payment.state] || 'Unknown';
}

// Money state after an order step. Online money is "held" only after a verified payment.
export function nextPaymentState(current, action) {
  const P = PAYMENT_STATE;
  if (action === 'deliver' && current === P.POD_PENDING) return P.POD_COLLECTED;
  if (action === 'confirm_receipt') {
    if (current === P.ESCROW_LOCKED) return P.RELEASE_DUE;
    if (current === P.POD_COLLECTED) return P.POD_CONFIRMED;
  }
  if (['cancel', 'admin_cancel', 'farmer_reject', 'expire'].includes(action)) {
    if (current === P.ESCROW_LOCKED) return P.REFUND_DUE;
    if (current === P.UNPAID || current === P.POD_PENDING) return P.VOID;
  }
  return current;
}

// Timeline steps for a customer. A step is done only when its saved event exists.
export function buildTimeline(order) {
  const events = order?.events || [];
  const find = (...types) => events.find((e) => types.includes(e.type));
  const online = order?.payment?.method === 'online';
  const steps = [
    { key: 'order_placed', label: 'Order placed', event: find('order_placed') },
    ...(online ? [{ key: 'payment_verified', label: 'Payment verified', event: find('payment_verified') }] : []),
    { key: 'farmer_accept', label: 'Accepted by farmer', event: find('farmer_accept') },
    { key: 'mark_ready', label: 'Packed and ready', event: find('mark_ready') },
    ...(order?.selfDelivery ? [] : [{ key: 'rider_accept', label: 'Rider assigned', event: [...events].reverse().find((e) => e.type === 'rider_accept') }]),
    { key: 'pickup', label: order?.highway ? `Picked up at the ${order.highway.from} stop` : 'Picked up from farm', event: find('pickup') },
    ...(order?.relay ? [{ key: 'handover', label: `Changed vehicle at ${order.relay.stop.name}`, event: find('handover') }] : []),
    { key: 'deliver', label: `${order?.highway ? `Handed over at the ${order.highway.to} stop` : 'Delivered'}${online ? '' : ' and payment collected'}`, event: find('deliver') },
    { key: 'confirm_receipt', label: 'Kitchen confirmed receipt', event: find('confirm_receipt') }
  ];
  if (order?.status === S.READY) {
    const rider = steps.find((s) => s.key === 'rider_accept');
    if (rider) rider.event = undefined;
  }
  const next = steps.findIndex((s) => !s.event);
  const closed = [S.CANCELLED, S.EXPIRED].includes(order?.status);
  return steps.map((s, i) => ({ key: s.key, label: s.label, done: Boolean(s.event), current: !closed && i === next, at: s.event?.at || null, by: s.event?.byName || '' }));
}

// ---------- Everything is sold in sacks ----------

export const SACK_SIZES = [5, 10, 20, 25, 40, 50];
export const USUAL_SACK_KG = 50;

// "90 kg" becomes sacks of one size: the size the farmer uses if it fits, else the biggest that fits.
export function splitSacks(kg, prefer = USUAL_SACK_KG) {
  const total = Math.round(Number(kg) || 0);
  if (total < 5) return { sacks: 1, sackKg: Math.max(1, total) };
  const size = [prefer, ...[...SACK_SIZES].reverse()].find((s) => s <= total && total % s === 0) || 5;
  return { sackKg: size, sacks: Math.floor(total / size) };
}
export const sackPrice = (l) => Math.round(l.price * l.sackKg);

// What a kitchen can still buy of a lot. Only whole sacks count, because sacks are never opened.
export function stockLeft({ quantity, sackKg }) {
  const kg = Math.max(0, Number(quantity) || 0);
  if (!sackKg) return { text: `${kg} kg left`, low: kg < 2 * MOQ_KG };
  const n = Math.floor(kg / sackKg + 1e-6);
  return { text: `${n === 1 ? 'Only ' : ''}${n} ${n === 1 ? 'sack' : 'sacks'} left (${Math.round(n * sackKg * 10) / 10} kg)`, low: n <= 1 };
}

// How much of one product, in the words that people use: whole sacks, or kg.
export function amountText({ kg, sackKg }) {
  if (!sackKg) return `${kg} kg`;
  const n = Math.round(kg / sackKg);
  return `${n} ${n === 1 ? 'sack' : 'sacks'} (${Math.round(kg * 10) / 10} kg)`;
}
// A sack is not sorted, so it shows its shares instead of one grade.
export const gradeText = ({ grade, mix }) => (mix ? [['B', 'Grade B'], ['C', 'Grade C'], ['R', 'reject']].filter(([g]) => mix[g] > 0).map(([g, label]) => `${mix[g]}% ${label}`).join(', ') : `Grade ${grade}`);
// The short name on a card: sacks that hold both grades say so.
export const gradeName = ({ grade, mix }) => (mix ? `Grade ${['B', 'C'].filter((g) => mix[g] > 0).join('/') || 'C'}` : `Grade ${grade}`);
export const isWholeSacks = (kg, sackKg) => !sackKg || (kg > 0 && Math.abs(kg / sackKg - Math.round(kg / sackKg)) < 0.001);
// Up to the next whole sack, but never more than there is.
export const toSacks = (kg, { sackKg, quantity }) => (sackKg ? Math.min(Math.floor(quantity / sackKg + 1e-6), Math.max(1, Math.ceil(kg / sackKg - 1e-6))) * sackKg : kg);

// ---------- Minimum order and landed cost ----------

// An order from one farm needs 25 kg or Rs 500. If the farm has less left, buying all of it is allowed.
export function checkMinimumOrder({ kg, value, farmStockKg = Infinity }) {
  const ok = kg >= MOQ_KG || value >= MOQ_VALUE || (farmStockKg < MOQ_KG && kg >= farmStockKg);
  if (ok) return { ok: true, message: '' };
  const target = Math.min(MOQ_KG, farmStockKg);
  return { ok: false, needKg: target, message: `Minimum order is ${MOQ_KG} kg or ₹${MOQ_VALUE} from one farm. Increase to ${target} kg.` };
}

const round1 = (n) => Math.round(n * 10) / 10;

export function landedCost({ kg, produceValue, deliveryFee, mandiPerKg }) {
  const weight = Math.max(0.001, Number(kg) || 0);
  const producePerKg = round1(produceValue / weight);
  const deliveryPerKg = round1(deliveryFee / weight);
  const perKg = round1((produceValue + deliveryFee) / weight);
  const mandi = Number(mandiPerKg) > 0 ? round1(Number(mandiPerKg)) : null;
  const savingPercent = mandi ? Math.round(((mandi - perKg) / mandi) * 100) : null;
  return {
    producePerKg, deliveryPerKg, perKg, mandiPerKg: mandi, savingPercent,
    level: mandi === null ? 'unknown' : perKg >= mandi ? 'high' : savingPercent < 10 ? 'near' : 'good'
  };
}

// Finds a bigger quantity that makes the order clearly cheaper per kg. feeFor(kg) returns the delivery fee.
export function suggestBiggerOrder({ kg, pricePerKg, mandiPerKg, stockKg, feeFor }) {
  const now = landedCost({ kg, produceValue: kg * pricePerKg, deliveryFee: feeFor(kg), mandiPerKg });
  if (now.level === 'good' || now.level === 'unknown') return null;
  const options = [25, 50, 75, 100, 150, 200, 300, 500].filter((n) => n > kg && n <= stockKg);
  if (stockKg > kg && !options.includes(stockKg)) options.push(stockKg);
  let best = null;
  for (const n of options) {
    const cost = landedCost({ kg: n, produceValue: n * pricePerKg, deliveryFee: feeFor(n), mandiPerKg });
    best = { kg: n, perKg: cost.perKg, savePercent: Math.round(((now.perKg - cost.perKg) / now.perKg) * 100), level: cost.level };
    if (cost.level === 'good') break;
  }
  return best && best.savePercent >= 5 ? best : null;
}

// ---------- Listings ----------

export const isListingLive = (l) => l?.status === LISTING_STATUS.ACTIVE && Number(l.quantity) > 0;

export function listingBadge(listing) {
  if (listing?.status === LISTING_STATUS.REMOVED) return { label: 'Removed', tone: 'bad' };
  if (listing?.status === LISTING_STATUS.PAUSED) return { label: 'Paused', tone: 'warn' };
  if (['sold', LISTING_STATUS.SOLD_OUT].includes(listing?.status) || !(Number(listing?.quantity) > 0)) return { label: 'Sold out', tone: 'muted' };
  return { label: 'Active', tone: 'good' };
}

// ---------- Orders saved before this version ----------

const LEGACY_STATUS = { accepted: S.ASSIGNED, picked: S.PICKED_UP, delivered: S.COMPLETED };

export function normalizeOrder(order) {
  if (!order || order.schema >= SCHEMA_VERSION) return order;
  const status = order.status === 'pending'
    ? (order.readyForPickup ? S.READY : S.CONFIRMED)
    : LEGACY_STATUS[order.status] || order.status;
  const totalKg = Number(order.totalItems)
    || (order.items || []).reduce((sum, i) => sum + (Number(i.cartQuantity) || 0), 0);
  // The old app marked online orders "paid" without taking money, so they are never shown as held or paid.
  const cod = order.paymentMethod !== 'online';
  const state = status === S.COMPLETED && cod ? PAYMENT_STATE.POD_COLLECTED : cod ? PAYMENT_STATE.POD_PENDING : PAYMENT_STATE.UNPAID;
  return {
    ...order,
    status,
    farmerId: order.farmerId || order.items?.[0]?.farmerId || '',
    items: (order.items || []).map((i) => ({ listingId: i.id || '', name: i.name, grade: i.grade, pricePerKg: Number(i.price) || 0, kg: Number(i.cartQuantity) || 0 })),
    totalKg,
    produceValue: Number(order.subTotal) || (order.items || []).reduce((sum, i) => sum + (Number(i.price) || 0) * (Number(i.cartQuantity) || 0), 0),
    deliveryFee: Number(order.deliveryFee) || 0,
    totalAmount: Number(order.totalAmount) || 0,
    payment: { method: cod ? 'cod' : 'online', state },
    events: order.events || [],
    legacy: true
  };
}

export const farmerEarning = (order) => Math.round((Number(order.produceValue) || 0) * (1 - PLATFORM_FEE_RATE) * 100) / 100;
// Drivers get 90% of what the kitchen paid. Older orders promised 90% of the full price, so that stays.
export const riderEarning = (order) => order.riderPay ?? Math.floor((Number(order.soloFee ?? order.deliveryFee) || 0) * (1 - PLATFORM_FEE_RATE));
// What one of the drivers gets, when two of them share the trip.
export const payFor = (order, uid) => (order.relay ? (order.relay.first.riderId === uid ? order.relay.first.pay : order.relay.second.pay) : riderEarning(order));
export const sackCount = (items = []) => items.reduce((n, i) => n + (i.sackKg ? Math.round(i.kg / i.sackKg) : 1), 0);
export const orderCode = (id = '') => id.slice(0, 8).toUpperCase();

// Orders that have waited too long in one step, so an admin should look.
const LATE_HOURS = { [S.READY]: 1, [S.ASSIGNED]: 3, [S.PICKED_UP]: 4, [S.DELIVERED]: 24 };
export function isStuck(order, now = Date.now()) {
  const t = order.updatedAt;
  const since = t?.toMillis ? t.toMillis() : (t?.seconds || 0) * 1000;
  return Boolean(LATE_HOURS[order.status] && since && now - since > LATE_HOURS[order.status] * 3600_000);
}
