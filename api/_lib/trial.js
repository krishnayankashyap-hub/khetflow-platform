// Sample data that shows how KhetFlow looks in use. It is a private file on the server and not in the repository, so it can be missing.
// Sample lots can be put on the market. They are marked everywhere, their orders run by themselves, and they never reach a
// real driver, a real payment or the real totals.
import fs from 'node:fs';
import process from 'node:process';
import { pathToFileURL } from 'node:url';
import { stepOrder } from './orders.js';
import { db, Timestamp, UserError } from './server.js';
import { normalizeOrder, ORDER_STATUS } from '../../shared/orderRules.js';

export function simulatedTrial() {
  try {
    const file = process.env.SAMPLE_FILE ? pathToFileURL(process.env.SAMPLE_FILE) : new URL('../_private/simulated-trial.json', import.meta.url);
    const trial = JSON.parse(fs.readFileSync(file, 'utf8'));
    return [...trial.orders, ...trial.listings].every((x) => x.simulated === true) ? trial : null;
  } catch {
    return null;
  }
}

// A Heap Pass for some of the lots: the real grader checked practice photos. The report says that it is a sample.
function sampleHeaps() {
  try {
    if (process.env.SAMPLE_FILE) return JSON.parse(fs.readFileSync(process.env.SAMPLE_FILE, 'utf8')).heaps || {};
    return JSON.parse(fs.readFileSync(new URL('../_private/sample-heaps.json', import.meta.url), 'utf8'));
  } catch {
    return {};
  }
}
const isSample = (d) => d.id.startsWith('sample-');
// The lot that a real farmer account plays with.
const OWN_LOT = 'sample-own';
const OWN_HEAP = 'sample-heap-own';
// Nobody sits behind these farms.
export const isSampleFarm = (farmerId = '') => farmerId.startsWith('sample-');

async function removeSamples(wanted = () => true) {
  const passes = (await db().collection('heap_passes').where('simulated', '==', true).get()).docs.filter((d) => isSample(d) && wanted(d.id));
  for (const p of passes) {
    const batch = db().batch();
    (await db().collection('heap_photos').where('passId', '==', p.id).get()).docs.forEach((d) => batch.delete(d.ref));
    batch.delete(p.ref);
    await batch.commit();
  }
  const batch = db().batch();
  for (const name of ['listings', 'farmers']) (await db().collection(name).where('simulated', '==', true).get()).docs.filter((d) => isSample(d) && wanted(d.id)).forEach((d) => batch.delete(d.ref));
  await batch.commit();
}

function addHeap(batch, passId, farmerId, heap, now) {
  const about = ({ sack, step, side, level }) => ({ sack, step, ...(side ? { side } : {}), ...(level ? { level } : {}) });
  batch.set(db().collection('heap_passes').doc(passId), {
    v: 2, farmerId, crop: heap.crop, cropName: heap.cropName, kgEach: heap.kgEach, status: 'done', simulated: true, photos: heap.photos.map((p) => ({ n: p.n, ...about(p) })),
    report: { ...heap.report, startedAt: Timestamp.fromMillis(now.toMillis() - heap.minutes * 60_000), finishedAt: now }, startedAt: now, updatedAt: now
  });
  heap.photos.forEach((p) => batch.set(db().collection('heap_photos').doc(`${passId}_${p.n}`), { passId, farmerId, ...about(p), at: now, image: p.image, marks: p.marks }));
}

// Gives one real farmer account a sample heap lot. Its orders ring in that farmer's app, and the farmer answers them.
export async function giveSampleLot(uid, price = 19) {
  const farmer = (await db().collection('farmers').doc(uid).get()).data();
  if (!farmer || isSampleFarm(uid)) throw new UserError('This farmer account was not found.', 404);
  const heap = sampleHeaps().own;
  if (!heap) throw new UserError('The sample heap is not on this server.', 404);
  await removeSamples((id) => [OWN_LOT, OWN_HEAP].includes(id));
  const listings = simulatedTrial()?.listings || [];
  const used = new Set(listings.filter((l) => l.status === 'active').map((l) => l.image));
  const picture = listings.find((l) => l.name === heap.cropName && l.image && !used.has(l.image));
  const now = Timestamp.now();
  const quantity = heap.report.sacks * heap.kgEach;
  const batch = db().batch();
  addHeap(batch, OWN_HEAP, uid, heap, now);
  batch.set(db().collection('listings').doc(OWN_LOT), {
    farmerId: uid, farmerName: farmer.farmerName || '', farmName: farmer.farmName || 'Farm', farmLocation: farmer.location || '', name: heap.cropName, grade: heap.report.percent.B >= heap.report.percent.C ? 'B' : 'C',
    price, originalPrice: price, sackKg: heap.kgEach, quantity, initialQuantity: quantity, status: 'active', image: picture?.image || heap.photos.at(-1).image, description: picture?.description || '',
    heapPass: OWN_HEAP, mix: heap.report.percent, simulated: true, createdAt: now, updatedAt: now
  });
  await batch.commit();
  return heap.report.sacks;
}

// Puts the sample lots on the market with full stock, or takes them away again.
export async function showSamples(on) {
  const trial = simulatedTrial();
  if (on && !trial) throw new UserError('The sample lots are not on this server.', 404);
  // Filling the shelves again leaves the lot of a real farmer account alone.
  await removeSamples((id) => !on || ![OWN_LOT, OWN_HEAP].includes(id));
  if (!on) return 0;
  const now = Timestamp.now();
  const heaps = sampleHeaps();
  const lots = trial.listings.filter((l) => l.status === 'active' && l.quantity > 0 && l.sackKg > 0);
  const farmers = new Map(trial.farmers.map((f, i) => [f.id, { ...f, id: `sample-${i + 1}` }]));
  await Promise.all(lots.map(async (l, i) => {
    const f = farmers.get(l.farmerId);
    const batch = db().batch();
    batch.set(db().collection('farmers').doc(f.id), { farmerName: f.farmerName, farmName: f.farmName, location: f.location, phone: '', farmerPhone: '', hasTransport: true, vehicleType: 'tempo', khetScore: 300, totalEarnings: 0, simulated: true, createdAt: now });
    const heap = heaps[i + 1];
    const passId = heap ? `sample-heap-${i + 1}` : '';
    if (heap) addHeap(batch, passId, f.id, heap, now);
    const mix = heap?.report.percent;
    const quantity = heap ? heap.report.sacks * heap.kgEach : l.quantity;
    batch.set(db().collection('listings').doc(`sample-${i + 1}`), {
      farmerId: f.id, farmerName: f.farmerName, farmName: l.farmName, farmLocation: l.farmLocation, name: l.name, grade: mix ? (mix.B >= mix.C ? 'B' : 'C') : l.grade, price: l.price, originalPrice: l.price, sackKg: l.sackKg,
      quantity, initialQuantity: quantity, status: 'active', image: l.image, description: l.description, ...(heap ? { heapPass: passId, mix } : {}), simulated: true, createdAt: now, updatedAt: now
    });
    await batch.commit();
  }));
  return lots.length;
}

const farmerOf = (order) => ({ uid: order.farmerId, role: 'farmer', name: order.farmerName, profile: {} });

// Nobody sits behind a sample farm, so it accepts and packs by itself, and brings the sacks itself. No driver is asked.
export async function answerSample(orderId, order) {
  await stepOrder(farmerOf(order), orderId, 'farmer_accept');
  await stepOrder(farmerOf(order), orderId, 'mark_ready', { selfDelivery: true });
}

const CHECKS = Object.fromEntries(['freshness', 'packaging', 'quantity', 'noticeable_damage', 'temperature_check', 'color_check', 'no_pests', 'labeling_correct'].map((k) => [k, true]));
// The kitchen plays the way of the sacks: first on the road, then at the door.
export async function nextSampleStep(actor, orderId) {
  const ref = db().collection('orders').doc(orderId);
  const order = normalizeOrder((await ref.get()).data());
  if (!order?.simulated || order.businessId !== actor.uid) throw new UserError('This is not a sample order of yours.', 403);
  if (!isSampleFarm(order.farmerId)) throw new UserError('The farmer does this step in the farmer app.', 409);
  if (order.status === ORDER_STATUS.ASSIGNED) {
    await stepOrder(farmerOf(order), orderId, 'pickup', { checklist: CHECKS, photos: ['sample'] });
    // There were no real goods, so no photo is kept.
    await ref.collection('evidence').doc('pickup').delete();
  } else if (order.status === ORDER_STATUS.PICKED_UP) {
    const code = (await ref.collection('codes').doc('business').get()).data()?.code;
    await stepOrder(farmerOf(order), orderId, 'deliver', { code, collected: true, mode: 'cash' });
  } else throw new UserError('There is no next step for this sample order.', 409);
}
