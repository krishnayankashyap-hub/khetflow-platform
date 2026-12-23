// Turns completed orders into the numbers behind the Insights graphs.
import { farmerEarning, ORDER_STATUS, riderEarning } from '../../shared/orderRules.js';

const DAY = 86_400_000;
export const PERIODS = [['7', 'Last 7 days'], ['30', 'Last 30 days'], ['90', 'Last 90 days'], ['all', 'All time']];
export const MEASURES = [['money', 'Money'], ['kg', 'Weight'], ['orders', 'Orders']];

const ms = (t) => (t?.toMillis ? t.toMillis() : (t?.seconds || 0) * 1000);
const startOfDay = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };

// One row per product in an order. Delivery is shared between products by weight, so sums always match.
export function toRows(orders) {
  return orders.filter((o) => o.status === ORDER_STATUS.COMPLETED).flatMap((o) => o.items.map((i) => {
    const share = o.totalKg > 0 ? i.kg / o.totalKg : 1 / o.items.length;
    const value = i.kg * i.pricePerKg;
    return {
      orderId: o.id, at: ms(o.createdAt), kg: i.kg, value,
      farmer: o.farmerId, farmerName: o.farmName || o.farmerName || 'Unnamed farm',
      business: o.businessId, businessName: o.businessName || 'Unnamed kitchen',
      rider: o.riderId || '', riderName: o.riderName || 'Unnamed rider',
      crop: i.name || 'Other', cropName: i.name || 'Other',
      sales: value + o.deliveryFee * share,
      farmerPay: farmerEarning({ produceValue: value }),
      riderPay: riderEarning({ deliveryFee: o.soloFee ?? o.deliveryFee }) * share
    };
  }));
}

// What "money" means for each kind of person.
export const MONEY_OF = { farmer: 'farmerPay', business: 'sales', rider: 'riderPay', crop: 'value' };

export function periodRange(period, now = Date.now()) {
  if (period === 'all') return { from: 0, before: null };
  const from = startOfDay(now) - (Number(period) - 1) * DAY;
  return { from, before: from - Number(period) * DAY };
}

export const inFocus = (rows, focus) => (focus ? rows.filter((r) => r[focus.kind] === focus.id) : rows);

export function totals(rows) {
  const sum = (k) => rows.reduce((s, r) => s + r[k], 0);
  const sales = sum('sales');
  return { sales, kg: sum('kg'), orders: new Set(rows.map((r) => r.orderId)).size, share: sales - sum('farmerPay') - sum('riderPay') };
}

export function rank(rows, kind, measure, max = 10) {
  const groups = new Map();
  rows.forEach((r) => {
    if (!r[kind]) return;
    const g = groups.get(r[kind]) || { id: r[kind], name: r[`${kind}Name`], money: 0, kg: 0, ids: new Set() };
    g.money += r[MONEY_OF[kind]];
    g.kg += r.kg;
    g.ids.add(r.orderId);
    groups.set(r[kind], g);
  });
  const list = [...groups.values()].map(({ ids, ...g }) => ({ ...g, orders: ids.size })).sort((a, b) => b[measure] - a[measure] || a.name.localeCompare(b.name));
  return { top: list.slice(0, max), count: list.length };
}

// Days for short periods, weeks for 90 days, months for all time. Empty days stay visible as gaps.
export function overTime(rows, period, measure, now = Date.now()) {
  const first = rows.length ? Math.min(...rows.map((r) => r.at)) : now;
  const buckets = [];
  if (period === 'all') {
    const d = new Date(first); d.setDate(1); d.setHours(0, 0, 0, 0);
    while (d.getTime() <= now) { buckets.push(d.getTime()); d.setMonth(d.getMonth() + 1); }
  } else {
    const step = period === '90' ? 7 : 1;
    for (let t = periodRange(period, now).from; t <= now; t += step * DAY) buckets.push(startOfDay(t));
  }
  const out = buckets.map((start, i) => ({ start, end: (buckets[i + 1] ?? now + 1) - 1, money: 0, kg: 0, ids: new Set() }));
  rows.forEach((r) => {
    const b = out.findLast((x) => r.at >= x.start);
    if (b) { b.money += r.sales; b.kg += r.kg; b.ids.add(r.orderId); }
  });
  return out.map(({ ids, ...b }) => ({ ...b, orders: ids.size })).map((b) => ({ ...b, value: b[measure] }));
}

export function niceMax(max) {
  if (max <= 0) return 4;
  const unit = 10 ** Math.floor(Math.log10(max / 4));
  const step = [1, 2, 2.5, 5, 10].map((n) => n * unit).find((n) => n * 4 >= max && (n >= 1 || max < 4)) || 10 * unit;
  return Math.max(4, step * 4);
}
