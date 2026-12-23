// Made-up orders, used only when the admin switches on "Sample data". Nothing here is ever saved.
const FARMS = [['Hillside Organics', [26.104, 91.547]], ['Green Leaf Farm', [26.125, 91.615]], ['Hajo Growers', [26.245, 91.528]], ['Sonapur Fields', [26.113, 91.982]], ['Rangia Greens', [26.433, 91.615]], ['Nalbari Fresh', [26.445, 91.442]], ['Boro Family Farm', [26.278, 91.687]], ['Jorabat Produce', [26.085, 91.875]], ['Barpeta Harvest', [26.323, 91.006]]];
const SHOPS = [['Hotel Rajdhani', [26.178, 91.75]], ['Paradise Kitchen', [26.161, 91.773]], ['City Hospital Canteen', [26.17, 91.769]], ['Campus Hostel Mess', [26.154, 91.663]], ['Spice Route Caterers', [26.151, 91.785]], ['Momo Junction', [26.125, 91.801]], ['Shillong Bistro', [25.579, 91.893]]];
const RIDERS = ['Rahul K.', 'Anil D.', 'Imran A.', 'Jyoti D.', 'Manoj B.', 'Pallab S.'];
const CROPS = [['Onion', 17], ['Tomato', 13], ['Potato', 11], ['Carrot', 27], ['Ginger', 35], ['Cabbage', 7], ['Brinjal', 14]];

export function sampleOrders(now = Date.now()) {
  let seed = 11;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  // Early on some names are strong and later others catch up, so the race is worth watching.
  const pick = (list, late) => list[Math.floor((late > rnd() ? rnd() ** 0.6 : rnd() ** 2) * list.length)];
  return Array.from({ length: 240 }, (_, n) => {
    const late = (n + rnd()) / 240;
    const at = new Date(now - (1 - late ** 0.75) * 88 * 86_400_000);
    at.setHours([6, 7, 9, 10, 11, 15, 16, 18, 19, 21][Math.floor(rnd() * 10)], Math.floor(rnd() * 60));
    if (at.getTime() > now) at.setTime(now - 3_600_000);
    const [farm, farmCoords] = pick(FARMS, late);
    const [shop, destCoords] = pick(SHOPS, late * 0.6);
    const [crop, price] = pick(CROPS, late * 0.5);
    const kg = 25 + Math.floor(rnd() * 32) * 5;
    const fee = Math.round(120 + kg * 1.2 + rnd() * 130);
    return {
      id: `sample-${n}`, status: 'completed', createdAt: { seconds: at.getTime() / 1000 },
      farmerId: farm, farmName: farm, businessId: shop, businessName: shop, riderId: RIDERS[Math.floor(rnd() ** 1.5 * RIDERS.length)], riderName: '',
      farmCoords, destCoords, totalKg: kg, deliveryFee: fee, soloFee: fee, items: [{ name: crop, kg, pricePerKg: price }]
    };
  }).map((o) => ({ ...o, riderName: o.riderId }));
}
