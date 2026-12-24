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
    return JSON.parse(fs.readFileSync(new URL('../_private/sample-heaps.json', import.meta.url), 'utf8'));
  } catch {
    return {};
  }
}
const isSample = (d) => d.id.startsWith('sample-');

async function removeSamples() {
  const passes = (await db().collection('heap_passes').where('simulated', '==', true).get()).docs.filter(isSample);
  for (const p of passes) {
    const batch = db().batch();
    (await db().collection('heap_photos').where('passId', '==', p.id).get()).docs.forEach((d) => batch.delete(d.ref));
    batch.delete(p.ref);
    await batch.commit();
  }
  const batch = db().batch();
  for (const name of ['listings', 'farmers']) (await db().collection(name).where('simulated', '==', true).get()).docs.filter(isSample).forEach((d) => batch.delete(d.ref));
  await batch.commit();
}

// Puts the sample lots on the market with full stock, or takes them away again.
export async function showSamples(on) {
  const trial = simulatedTrial();
  if (on && !trial) throw new UserError('The sample lots are not on this server.', 404);
  await removeSamples();
  if (!on) return 0;
  const now = Timestamp.now();
  const heaps = process.env.SAMPLE_FILE ? {} : sampleHeaps();
  const lots = trial.listings.filter((l) => l.status === 'active' && l.quantity > 0 && l.sackKg > 0);
  const farmers = new Map(trial.farmers.map((f, i) => [f.id, { ...f, id: `sample-${i + 1}` }]));
  await Promise.all(lots.map(async (l, i) => {
    const f = farmers.get(l.farmerId);
    const batch = db().batch();
    batch.set(db().collection('farmers').doc(f.id), { farmerName: f.farmerName, farmName: f.farmName, location: f.location, phone: '', farmerPhone: '', hasTransport: true, vehicleType: 'tempo', khetScore: 300, totalEarnings: 0, simulated: true, createdAt: now });
    const heap = heaps[i + 1];
    const passId = heap ? `sample-heap-${i + 1}` : '';
    if (heap) {
      const about = ({ sack, step, side, level }) => ({ sack, step, ...(side ? { side } : {}), ...(level ? { level } : {}) });
      batch.set(db().collection('heap_passes').doc(passId), {
        v: 2, farmerId: f.id, crop: heap.crop, cropName: heap.cropName, kgEach: heap.kgEach, status: 'done', simulated: true, photos: heap.photos.map((p) => ({ n: p.n, ...about(p) })),
        report: { ...heap.report, startedAt: Timestamp.fromMillis(now.toMillis() - heap.minutes * 60_000), finishedAt: now }, startedAt: now, updatedAt: now
      });
      heap.photos.forEach((p) => batch.set(db().collection('heap_photos').doc(`${passId}_${p.n}`), { passId, farmerId: f.id, ...about(p), at: now, image: p.image, marks: p.marks }));
    }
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
  if (order.status === ORDER_STATUS.ASSIGNED) {
    await stepOrder(farmerOf(order), orderId, 'pickup', { checklist: CHECKS, photos: ['sample'] });
    // There were no real goods, so no photo is kept.
    await ref.collection('evidence').doc('pickup').delete();
  } else if (order.status === ORDER_STATUS.PICKED_UP) {
    const code = (await ref.collection('codes').doc('business').get()).data()?.code;
    await stepOrder(farmerOf(order), orderId, 'deliver', { code, collected: true, mode: 'cash' });
  } else throw new UserError('There is no next step for this sample order.', 409);
}
