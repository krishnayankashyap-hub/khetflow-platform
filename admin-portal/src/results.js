// The results of all completed orders. Every number comes from the orders themselves, so it always matches the list.
import { farmerEarning, ORDER_STATUS, riderEarning } from '../../shared/orderRules.js';

const cents = (n) => Math.round(n * 100) / 100;

export function results(orders) {
  const done = orders.filter((o) => o.status === ORDER_STATUS.COMPLETED);
  const sum = (list, f) => cents(list.reduce((s, o) => s + (Number(f(o)) || 0), 0));
  const sales = sum(done, (o) => o.totalAmount);
  // A farmer who delivers personally earns the delivery too.
  const farmers = sum(done, (o) => farmerEarning(o) + (o.selfDelivery ? riderEarning(o) : 0));
  const drivers = sum(done, (o) => (o.selfDelivery ? 0 : riderEarning(o)));
  const priced = done.filter((o) => o.landed?.mandiPerKg > 0);
  const atMandi = sum(priced, (o) => o.landed.mandiPerKg * o.totalKg);
  return {
    orders: done.length, sales, produce: sum(done, (o) => o.produceValue), delivery: sum(done, (o) => o.deliveryFee), kg: sum(done, (o) => o.totalKg),
    farmers, forProduce: sum(done, farmerEarning), drivers, share: cents(sales - farmers - drivers),
    // What kitchens paid with delivery, compared with Grade A at the mandi.
    saving: atMandi > 0 ? Math.round(((atMandi - sum(priced, (o) => o.totalAmount)) / atMandi) * 100) : null,
    farms: new Set(done.map((o) => o.farmerId)).size, kitchens: new Set(done.map((o) => o.businessId)).size
  };
}

// True when nothing but samples is there.
export const isSimulated = (list) => list.length > 0 && list.every((x) => x.simulated === true);
// Pages and columns about drivers stay away while nobody drives.
export const hasDrivers = ({ riders, runs, orders }) => riders.length > 0 || runs.length > 0 || orders.some((o) => o.riderId && !o.selfDelivery);
