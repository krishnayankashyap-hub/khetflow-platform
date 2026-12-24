// Turns completed orders into the numbers behind the Insights graphs.
import { farmerEarning, ORDER_STATUS, payFor, riderEarning } from '../../shared/orderRules.js';

// One fixed colour for each kind, checked for colour-blind viewers.
export const COLOR = { farmer: '#1a8f63', business: '#2b6ed1', rider: '#e8871e', crop: '#a3459f' };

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
      orderId: o.id, at: ms(o.createdAt), kg: i.kg, value, from: o.farmCoords || null, to: o.destCoords || null,
      farmer: o.farmerId, farmerName: o.farmName || o.farmerName || 'Unnamed farm',
      business: o.businessId, businessName: o.businessName || 'Unnamed kitchen',
      rider: o.selfDelivery ? '' : o.riderId || '', riderName: o.riderName || 'Unnamed rider',
      crop: i.name || 'Other', cropName: i.name || 'Other',
      sales: value + o.deliveryFee * share,
      // A farmer who delivers personally earns the delivery too.
      farmerPay: farmerEarning({ produceValue: value }) + (o.selfDelivery ? riderEarning(o) * share : 0),
      riderPay: o.selfDelivery ? 0 : riderEarning(o) * share,
      // When two drivers shared the trip, each gets their own part in the ranking.
      ownPay: payFor(o, o.riderId) * share,
      first: o.relay?.state === 'handed' ? { id: o.relay.first.riderId, name: o.relay.first.riderName || 'Unnamed rider', pay: o.relay.first.pay * share } : null
    };
  }));
}

// What "money" means for each kind of person.
export const MONEY_OF = { farmer: 'farmerPay', business: 'sales', rider: 'ownPay', crop: 'value' };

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
  const add = (r, id, name, money) => {
    if (!id) return;
    const g = groups.get(id) || { id, name, money: 0, kg: 0, ids: new Set() };
    g.money += money;
    g.kg += r.kg;
    g.ids.add(r.orderId);
    groups.set(id, g);
  };
  rows.forEach((r) => {
    add(r, r[kind], r[`${kind}Name`], r[MONEY_OF[kind]]);
    if (kind === 'rider' && r.first) add(r, r.first.id, r.first.name, r.first.pay);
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

const valueOf = (r, kind, measure) => (measure === 'money' ? r[MONEY_OF[kind]] : measure === 'kg' ? r.kg : 1);

// The ranking after each day, week or month, for the moving race. Totals keep adding up.
export function raceFrames(rows, kind, measure, series, max = 8) {
  const sorted = [...rows].filter((r) => r[kind]).sort((a, b) => a.at - b.at);
  const sums = new Map();
  const counted = new Set();
  let i = 0;
  return series.map((b) => {
    for (; i < sorted.length && sorted[i].at <= b.end; i++) {
      const r = sorted[i];
      const g = sums.get(r[kind]) || { id: r[kind], name: r[`${kind}Name`], value: 0 };
      const once = `${r[kind]}:${r.orderId}`;
      if (measure !== 'orders' || !counted.has(once)) g.value += valueOf(r, kind, measure);
      counted.add(once);
      sums.set(r[kind], g);
    }
    const list = [...sums.values()].sort((a, c) => c.value - a.value || a.name.localeCompare(c.name)).slice(0, max).map((g) => ({ ...g }));
    return { start: b.start, end: b.end, list };
  });
}

// Farm -> crop -> kitchen. Small ones are joined into "Others" so the picture stays readable.
export function flowGraph(rows, measure, { max = 6, height = 380, gap = 12 } = {}) {
  const cols = ['farmer', 'crop', 'business'];
  const keep = Object.fromEntries(cols.map((k) => {
    const { top, count } = rank(rows, k, measure, max);
    const list = count > max ? top.slice(0, max - 1) : top;
    return [k, new Set(list.map((p) => p.id))];
  }));
  const idOf = (r, k) => (keep[k].has(r[k]) ? r[k] : '__others');
  const nodes = new Map();
  const links = new Map();
  rows.forEach((r) => {
    const v = measure === 'money' ? r.value : measure === 'kg' ? r.kg : 1;
    const ids = Object.fromEntries(cols.map((k) => [k, idOf(r, k)]));
    cols.forEach((k, col) => {
      const key = `${k}:${ids[k]}`;
      const n = nodes.get(key) || { key, kind: k, id: ids[k], col, name: ids[k] === '__others' ? 'Others' : r[`${k}Name`], value: 0 };
      n.value += v;
      nodes.set(key, n);
    });
    [['farmer', 'crop'], ['crop', 'business']].forEach(([a, b]) => {
      const key = `${a}:${ids[a]}>${b}:${ids[b]}`;
      const l = links.get(key) || { key, from: `${a}:${ids[a]}`, to: `${b}:${ids[b]}`, value: 0, touches: new Set() };
      l.value += v;
      cols.forEach((k) => l.touches.add(`${k}:${ids[k]}`));
      links.set(key, l);
    });
  });
  const total = rows.reduce((s, r) => s + (measure === 'money' ? r.value : measure === 'kg' ? r.kg : 1), 0) || 1;
  const byCol = cols.map((_, c) => [...nodes.values()].filter((n) => n.col === c).sort((a, b) => (a.id === '__others') - (b.id === '__others') || b.value - a.value));
  const scale = (height - gap * (Math.max(1, ...byCol.map((c) => c.length)) - 1)) / total;
  byCol.forEach((col) => {
    let y = (height - (col.reduce((s, n) => s + n.value * scale, 0) + gap * (col.length - 1))) / 2;
    col.forEach((n) => { n.h = n.value * scale; n.y = y; n.out = y; n.in = y; y += n.h + gap; });
  });
  const order = (l) => nodes.get(l.from).y * 1000 + nodes.get(l.to).y;
  const drawn = [...links.values()].sort((a, b) => order(a) - order(b)).map((l) => {
    const [a, b] = [nodes.get(l.from), nodes.get(l.to)];
    const h = l.value * scale;
    const out = { ...l, h, col: a.col, y1: a.out + h / 2, y2: b.in + h / 2, fromName: a.name, toName: b.name };
    a.out += h;
    b.in += h;
    return out;
  });
  return { nodes: [...nodes.values()], links: drawn };
}

// Farms, kitchens and the trade between them, for the map.
export function tradeMap(rows, measure) {
  const places = new Map();
  const lines = new Map();
  const ok = (c) => Array.isArray(c) && c.length === 2 && c.every(Number.isFinite);
  rows.filter((r) => ok(r.from) && ok(r.to)).forEach((r) => {
    const v = measure === 'money' ? r.value : measure === 'kg' ? r.kg : 1;
    [['farmer', r.from], ['business', r.to]].forEach(([kind, at]) => {
      const key = `${kind}:${r[kind]}`;
      const p = places.get(key) || { key, kind, id: r[kind], name: r[`${kind}Name`], at, value: 0 };
      p.value += v;
      places.set(key, p);
    });
    const key = `${r.farmer}>${r.business}`;
    const l = lines.get(key) || { key, from: r.from, to: r.to, fromName: r.farmerName, toName: r.businessName, value: 0 };
    l.value += v;
    lines.set(key, l);
  });
  return { places: [...places.values()], lines: [...lines.values()].sort((a, b) => b.value - a.value).slice(0, 60) };
}

// When kitchens order: 7 weekdays (Monday first) by 8 blocks of 3 hours.
export function busyTimes(rows) {
  const grid = Array.from({ length: 7 }, () => Array.from({ length: 8 }, () => 0));
  new Map(rows.map((r) => [r.orderId, r.at])).forEach((at) => {
    const d = new Date(at);
    grid[(d.getDay() + 6) % 7][Math.floor(d.getHours() / 3)] += 1;
  });
  return grid;
}
