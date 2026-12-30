// Heap Pass on the server. Every sack is checked: a walk around the produce on the ground, then photos while it is filled.
// The phone only sends photos. The server grades them, counts the sacks and writes the report, so nobody can change it.
import { closedSack, FEWEST_PIECES, lookAt } from './look.js';
import { alike, fingerprint, openPhoto, smallCopy } from './picture.js';
import { db, number, requireRole, spendDailyAllowance, text, Timestamp, UserError } from './server.js';
import { CROP_DATA, cropKey } from '../../shared/cropData.js';
import { countPhoto, FILL_LEVELS, makeReport, MAX_SACKS, photosNeeded, sackResult, WALK_PHOTOS } from '../../shared/heapPass.js';

const VERSION = 2;
const MAX_CHARS = 2_600_000;
const PHOTOS_PER_DAY = 400;
const DAY_MS = 86_400_000;
const KEEP_REPORT_MS = 2 * DAY_MS;
const passes = () => db().collection('heap_passes');
const photoRef = (id, n) => db().collection('heap_photos').doc(`${id}_${n}`);
const pieces = (c) => c.B + c.C + c.R;
const EMPTY = { walk: [], fills: [], plan: 0 };

const view = (id, p) => {
  const { walk, fills, plan } = p.now;
  return {
    pass: {
      id, crop: p.crop, cropName: p.cropName, kgEach: p.kgEach, status: p.status, sack: p.done.length + 1, done: p.done.map((d) => ({ sack: d.sack, percent: d.percent, photos: d.photos, worseInside: d.worseInside })),
      walked: walk.length, filled: fills.length, plan: plan || 3, planned: plan > 0, levels: FILL_LEVELS[plan || 3],
      ...(p.report ? { report: p.report, photos: p.photos } : {})
    }
  };
};

async function mine(user, id, tx) {
  const ref = passes().doc(text(id, 60) || '-');
  const snap = await (tx ? tx.get(ref) : ref.get());
  if (!snap.exists || snap.data().farmerId !== user.uid || snap.data().v !== VERSION) throw new UserError('This heap check was not found. Please start again.', 404, 'gone');
  if (snap.data().status !== 'open') throw new UserError('This heap check is already finished.', 409, 'closed');
  return { ref, p: snap.data() };
}

// Runs change(p) safely, even when two requests arrive together.
const update = (user, id, change) => db().runTransaction(async (tx) => {
  const { ref, p } = await mine(user, id, tx);
  const next = change(p);
  tx.update(ref, { ...next, updatedAt: Timestamp.now() });
  return view(ref.id, { ...p, ...next });
});

const roughPlace = (place) => {
  const [lat, lon] = [Number(place?.lat), Number(place?.lon)];
  return place && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat: Math.round(lat * 100) / 100, lon: Math.round(lon * 100) / 100 } : null;
};
// true when every photo was taken within about 3 km, null when the phone did not share its place.
const samePlace = (list) => {
  const known = list.filter(Boolean);
  return known.length < 2 ? null : known.every((a) => Math.hypot(a.lat - known[0].lat, a.lon - known[0].lon) < 0.03);
};

// Grades one photo of the sack that is checked now, and adds it. add(now, counts) gives the new state of that sack.
async function addPhoto(user, body, allowed, add, label) {
  const { ref, p } = await mine(user, body.id);
  const problem = allowed(p);
  if (problem) throw new UserError(problem, 409, 'step');
  const img = openPhoto(body.image, { maxChars: MAX_CHARS });
  const print = fingerprint(img);
  if (p.prints.some((old) => alike(old, print))) throw new UserError('This looks like a photo you already sent. Take a new photo.', 422, 'same');
  await spendDailyAllowance(user.uid, 'scan', PHOTOS_PER_DAY);
  const seen = await lookAt(img, p.crop, { quick: true });
  const counts = countPhoto(seen.pieces);
  if (pieces(counts) < FEWEST_PIECES && seen.sacks > 0) throw closedSack();
  if (pieces(counts) < FEWEST_PIECES) throw new UserError('Too few pieces are clear in this photo. Go closer, in good light, and try again.', 422, 'unclear');
  const n = p.photos.length;
  const sack = p.done.length + 1;
  const about = { sack, ...label(p) };
  const result = await update(user, ref.id, (now) => {
    if (now.photos.length !== n || allowed(now)) throw new UserError('Please wait for the last photo to finish.', 409, 'busy');
    return { ...add(now, counts), photos: [...now.photos, { n, ...about }], prints: [...now.prints, print], places: [...now.places, roughPlace(body.place)] };
  });
  // Small copies are kept for the buyer, with a dot on each graded piece.
  await photoRef(ref.id, n).set({
    passId: ref.id, farmerId: user.uid, ...about, at: Timestamp.now(), image: smallCopy(img, 480),
    marks: seen.pieces.filter((x) => x.grade).map(({ box, grade: g }) => ({ x: Math.round((box[0] + box[2]) * 500) / 10, y: Math.round((box[1] + box[3]) * 500) / 10, g }))
  });
  return { ...result, counts, pieces: seen.pieces };
}

const busyWith = (p) => p.now.walk.length > 0 || p.now.fills.length > 0;

export const heapActions = {
  async heap_current(user) {
    await requireRole(user, 'farmer');
    const all = (await passes().where('farmerId', '==', user.uid).get()).docs.filter((d) => d.data().v === VERSION && !d.data().simulated);
    const open = all.find((d) => d.data().status === 'open');
    if (open) return view(open.id, open.data());
    // A finished report waits here until the heap is listed.
    const done = all.filter((d) => d.data().status === 'done' && Date.now() - d.data().report.finishedAt.toMillis() < KEEP_REPORT_MS)
      .sort((a, b) => b.data().report.finishedAt.toMillis() - a.data().report.finishedAt.toMillis())[0];
    if (!done || (await db().collection('listings').doc(`${done.id}-S`).get()).exists) return { pass: null };
    return view(done.id, done.data());
  },

  async heap_start(user, body) {
    await requireRole(user, 'farmer');
    const crop = cropKey(text(body.crop, 40));
    if (!crop || !CROP_DATA[crop]) throw new UserError('Choose the crop first.');
    const kgEach = Math.round(number(body.kgEach, { min: 1, max: 100, name: 'weight of one sack, up to 100 kg' }));
    const mineAll = (await passes().where('farmerId', '==', user.uid).get()).docs;
    await Promise.all(mineAll.filter((d) => d.data().status === 'open').map((d) => d.ref.update({ status: 'stopped', updatedAt: Timestamp.now() })));
    // Starting over again and again to get nicer photos is shown to the buyer.
    const tries = 1 + mineAll.map((d) => d.data()).filter((p) => p.v === VERSION && p.crop === crop && p.status !== 'done' && p.photos.length > 0 && Date.now() - p.startedAt.toMillis() < DAY_MS).length;
    const p = { v: VERSION, farmerId: user.uid, crop, cropName: CROP_DATA[crop].crop, kgEach, now: EMPTY, done: [], photos: [], prints: [], places: [], tries, redone: 0, status: 'open', startedAt: Timestamp.now(), updatedAt: Timestamp.now() };
    const ref = await passes().add(p);
    return view(ref.id, p);
  },

  // Step 1 of a sack: a picture from the walk around the produce on the ground.
  async heap_walk(user, body) {
    await requireRole(user, 'farmer');
    return addPhoto(user, body,
      (p) => (p.now.fills.length ? 'This sack is already being filled.' : p.now.walk.length >= WALK_PHOTOS ? 'The walk around this sack is finished.' : p.done.length >= MAX_SACKS ? `One heap check can hold ${MAX_SACKS} sacks.` : ''),
      (now, counts) => ({ now: { ...now.now, walk: [...now.now.walk, counts] } }),
      (p) => ({ step: 'ground', side: p.now.walk.length + 1 }));
  },

  // Step 2 of a sack: a photo at each level while it is filled. After the last one the sack is counted.
  async heap_fill(user, body) {
    await requireRole(user, 'farmer');
    return addPhoto(user, body,
      (p) => (p.now.walk.length ? '' : 'Walk around the produce on the ground first.'),
      (now, counts) => {
        const plan = now.now.plan || photosNeeded(now.now.walk, counts);
        const fills = [...now.now.fills, counts];
        if (fills.length < plan) return { now: { ...now.now, fills, plan } };
        return { now: EMPTY, done: [...now.done, { sack: now.done.length + 1, ...sackResult({ walk: now.now.walk, fills }) }] };
      },
      (p) => ({ step: 'sack', level: p.now.fills.length + 1 }));
  },

  // The farmer wants to do the sack in front of them again. Buyers see how often that happened.
  async heap_redo(user, body) {
    await requireRole(user, 'farmer');
    return update(user, body.id, (p) => (busyWith(p) ? { now: EMPTY, redone: p.redone + 1, photos: p.photos.map((x) => (x.sack === p.done.length + 1 ? { ...x, sack: 0 } : x)) } : {}));
  },

  async heap_finish(user, body) {
    await requireRole(user, 'farmer');
    return update(user, body.id, (p) => {
      if (busyWith(p)) throw new UserError(`Finish the photos of sack ${p.done.length + 1} first, or do this sack again.`, 409, 'step');
      if (!p.done.length) throw new UserError('Check at least one sack first.');
      const report = { ...makeReport({ sacks: p.done, kgEach: p.kgEach }), each: p.done.map((d) => ({ sack: d.sack, ...d.percent })), tries: p.tries, redone: p.redone, samePlace: samePlace(p.places), startedAt: p.startedAt, finishedAt: Timestamp.now() };
      // The farm's place is only needed for the check above, so it is not kept.
      return { status: 'done', report, places: [], prints: [], photos: p.photos.filter((x) => x.sack > 0) };
    });
  },

  async heap_stop(user, body) {
    await requireRole(user, 'farmer');
    return update(user, body.id, () => ({ status: 'stopped' }));
  }
};
