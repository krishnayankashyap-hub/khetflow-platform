// Heap Pass on the server. The phone only sends photos and says "one more sack is full".
// The server decides which sacks need a photo, grades them, and writes the report, so a farmer cannot change it.
import { randomInt } from 'node:crypto';
import { lookAt } from './look.js';
import { alike, fingerprint, openPhoto, smallCopy } from './picture.js';
import { db, number, requireRole, spendDailyAllowance, text, Timestamp, UserError } from './server.js';
import { CROP_DATA, cropKey } from '../../shared/cropData.js';
import { checksFor, countPhoto, makeReport, MAX_SACKS, pickSacks, WALK_PHOTOS } from '../../shared/heapPass.js';

const MAX_CHARS = 2_600_000;
const PHOTOS_PER_DAY = 200;
const MAX_KG = 50_000;
const FEWEST_PIECES = 5;
const DAY_MS = 86_400_000;
const KEEP_REPORT_MS = 2 * DAY_MS;
const passes = () => db().collection('heap_passes');
const photoRef = (id, n) => db().collection('heap_photos').doc(`${id}_${n}`);
const pick = (a, b) => randomInt(a, b + 1);
const pieces = (c) => c.B + c.C + c.R;

const waiting = (p) => p.picks[p.checks.length] === p.filled && p.filled > 0;

// What the farmer's phone may know. The sacks that will be picked stay secret.
const view = (id, p) => ({
  pass: {
    id, crop: p.crop, cropName: p.cropName, sacks: p.sacks, kgEach: p.kgEach, filled: p.filled, planned: Math.max(checksFor(p.sacks), p.checks.length + (waiting(p) ? 1 : 0)),
    photoNow: waiting(p), checks: p.checks, outside: p.outside, status: p.status, ...(p.report ? { report: p.report, photos: p.photos } : {})
  }
});

async function mine(user, id, tx) {
  const ref = passes().doc(text(id, 60) || '-');
  const snap = await (tx ? tx.get(ref) : ref.get());
  if (!snap.exists || snap.data().farmerId !== user.uid) throw new UserError('This heap check was not found. Please start again.', 404, 'gone');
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

const openOf = (uid) => passes().where('farmerId', '==', uid).where('status', '==', 'open').get();

async function grade(user, p, image) {
  const img = openPhoto(image, { maxChars: MAX_CHARS });
  await spendDailyAllowance(user.uid, 'scan', PHOTOS_PER_DAY);
  const seen = await lookAt(img, p.crop);
  const counts = countPhoto(seen.pieces);
  if (pieces(counts) < FEWEST_PIECES) throw new UserError('Too few pieces are clear in this photo. Go closer, in good light, and try again.', 422, 'unclear');
  return { img, seen, counts };
}

// Small copies are kept for the buyer, with a dot on each graded piece.
const keepPhoto = (user, id, n, img, seen, label) => photoRef(id, n).set({
  passId: id, farmerId: user.uid, ...label, at: Timestamp.now(), image: smallCopy(img, 640),
  marks: seen.pieces.filter((x) => x.grade).map(({ box, grade: g }) => ({ x: Math.round((box[0] + box[2]) * 500) / 10, y: Math.round((box[1] + box[3]) * 500) / 10, g }))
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

export const heapActions = {
  async heap_current(user) {
    await requireRole(user, 'farmer');
    const open = await openOf(user.uid);
    if (!open.empty) return view(open.docs[0].id, open.docs[0].data());
    // A finished report waits here until the heap is listed.
    const done = (await passes().where('farmerId', '==', user.uid).where('status', '==', 'done').get()).docs
      .filter((d) => Date.now() - d.data().report.finishedAt.toMillis() < KEEP_REPORT_MS)
      .sort((a, b) => b.data().report.finishedAt.toMillis() - a.data().report.finishedAt.toMillis())[0];
    if (!done) return { pass: null };
    const p = done.data();
    const grades = ['B', 'C'].filter((g) => p.report.kg[g] > 0);
    const [inSacks, ...lots] = await db().getAll(...['S', ...grades].map((g) => db().collection('listings').doc(`${done.id}-${g}`)));
    const listed = grades.filter((_, i) => lots[i].exists);
    if (inSacks.exists || listed.length === grades.length) return { pass: null };
    const { pass } = view(done.id, p);
    return { pass: { ...pass, listed } };
  },

  async heap_start(user, body) {
    await requireRole(user, 'farmer');
    const crop = cropKey(text(body.crop, 40));
    if (!crop || !CROP_DATA[crop]) throw new UserError('Choose the crop first.');
    const sacks = Math.round(number(body.sacks, { min: 1, max: MAX_SACKS, name: `number of sacks, from 1 to ${MAX_SACKS}` }));
    const kgEach = Math.round(number(body.kgEach, { min: 1, max: 100, name: 'weight of one sack, up to 100 kg' }));
    if (sacks * kgEach > MAX_KG) throw new UserError('One heap check can cover up to 50,000 kg.');
    const old = await openOf(user.uid);
    await Promise.all(old.docs.map((d) => d.ref.update({ status: 'stopped', updatedAt: Timestamp.now() })));
    // Starting over again and again to get nicer sacks is shown to the buyer.
    const recent = await passes().where('farmerId', '==', user.uid).where('status', '==', 'stopped').get();
    const tries = 1 + recent.docs.map((d) => d.data()).filter((p) => p.crop === crop && p.checks.length > 0 && Date.now() - p.startedAt.toMillis() < DAY_MS).length;
    const p = { farmerId: user.uid, crop, cropName: CROP_DATA[crop].crop, sacks, kgEach, filled: 0, picks: pickSacks(sacks, pick), checks: [], outside: [], photos: [], prints: [], places: [], tries, status: 'open', startedAt: Timestamp.now(), updatedAt: Timestamp.now() };
    const ref = await passes().add(p);
    return view(ref.id, p);
  },

  // One picture from the walk around the heap.
  async heap_outside(user, body) {
    await requireRole(user, 'farmer');
    const { ref, p } = await mine(user, body.id);
    if (p.filled > 0) throw new UserError('Sack filling has already started.', 409, 'late');
    if (p.outside.length >= WALK_PHOTOS) throw new UserError('The outside is already checked.', 409, 'full');
    const { img, seen, counts } = await grade(user, p, body.image);
    const n = p.photos.length;
    const result = await update(user, ref.id, (now) => {
      if (now.photos.length !== n) throw new UserError('Please wait for the last photo to finish.', 409, 'busy');
      return { outside: [...now.outside, counts], photos: [...now.photos, { n, side: now.outside.length + 1 }], prints: [...now.prints, fingerprint(img)] };
    });
    await keepPhoto(user, ref.id, n, img, seen, { side: p.outside.length + 1 });
    return { ...result, counts };
  },

  // One more sack is full. filled is the new number, so a repeated request does not count a sack twice.
  async heap_fill(user, body) {
    await requireRole(user, 'farmer');
    const filled = Math.round(number(body.filled, { min: 1, max: MAX_SACKS, name: 'number of sacks' }));
    return update(user, body.id, (p) => {
      if (filled <= p.filled) return {};
      if (waiting(p)) throw new UserError(`Take the photo of sack ${p.filled} first.`, 409, 'photo');
      if (filled !== p.filled + 1) throw new UserError('Please count the sacks one by one.', 409, 'count');
      if (filled * p.kgEach > MAX_KG) throw new UserError('One heap check can cover up to 50,000 kg.');
      if (filled <= p.sacks) return { filled };
      // The heap was bigger than expected, so one more part is added, with its own random sack.
      const part = Math.max(1, Math.round(p.sacks / checksFor(p.sacks)));
      return { filled, sacks: p.sacks + part, picks: [...p.picks, pick(filled, p.sacks + part)] };
    });
  },

  async heap_sack(user, body) {
    await requireRole(user, 'farmer');
    const { ref, p } = await mine(user, body.id);
    if (!waiting(p)) throw new UserError('No photo is needed right now.', 409, 'wait');
    const { img, seen, counts } = await grade(user, p, body.image);
    const print = fingerprint(img);
    if (p.prints.some((old) => alike(old, print))) throw new UserError('This looks like a photo you already sent. Take a new photo of this sack.', 422, 'same');
    const n = p.photos.length;
    const result = await update(user, ref.id, (now) => {
      if (!waiting(now) || now.photos.length !== n) throw new UserError('This sack is already checked.', 409, 'wait');
      return { checks: [...now.checks, { sack: now.filled, ...counts }], photos: [...now.photos, { n, sack: now.filled }], prints: [...now.prints, print], places: [...now.places, roughPlace(body.place)] };
    });
    await keepPhoto(user, ref.id, n, img, seen, { sack: p.filled });
    return { ...result, counts, pieces: seen.pieces };
  },

  // The heap is in the sacks. When too few sacks were checked, the last full one is checked too.
  async heap_finish(user, body) {
    await requireRole(user, 'farmer');
    return update(user, body.id, (p) => {
      if (!p.filled) throw new UserError('Fill at least one sack first.');
      if (waiting(p)) throw new UserError(`Take the photo of sack ${p.filled} first.`, 409, 'photo');
      const last = p.checks.at(-1)?.sack || 0;
      // The sacks picked for later stay in the list, in case the farmer goes on filling.
      if (p.checks.length < checksFor(p.filled) && last < p.filled) return { picks: [...p.checks.map((c) => c.sack), p.filled, ...p.picks.filter((s) => s > p.filled)] };
      if (!p.checks.length) throw new UserError('Fill at least one sack first.');
      const report = {
        ...makeReport({ sackCounts: p.checks, outsideCounts: p.outside, sacks: p.filled, kgEach: p.kgEach }),
        tries: p.tries, samePlace: samePlace(p.places), startedAt: p.startedAt, finishedAt: Timestamp.now()
      };
      // The farm's place is only needed for the check above, so it is not kept.
      return { status: 'done', report, places: [], prints: [] };
    });
  },

  async heap_stop(user, body) {
    await requireRole(user, 'farmer');
    return update(user, body.id, () => ({ status: 'stopped' }));
  }
};
