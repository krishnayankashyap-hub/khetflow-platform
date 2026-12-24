// Makes a Heap Pass for each sample lot: the real grader checks practice photos, sack by sack. The result is marked as a sample.
//   node scripts/sample-heaps.mjs <accounts file> <photo folder> <out file>
// The local test server must be running. Photos are turned and mirrored, because the server refuses a photo that it knows.
import { Buffer } from 'node:buffer';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import process from 'node:process';
import jpeg from 'jpeg-js';

process.env.FIREBASE_PROJECT_ID = 'demo-khetflow';
process.env.FIRESTORE_EMULATOR_HOST ||= '127.0.0.1:8085';
process.env.FIREBASE_AUTH_EMULATOR_HOST ||= '127.0.0.1:9099';
const [accountsFile, folder, outFile] = process.argv.slice(2);
const { db } = await import('../api/_lib/server.js');
const { openPhoto, smallCopy } = await import('../api/_lib/picture.js');
const [email, password] = JSON.parse(readFileSync(accountsFile, 'utf8')).farmer;
const login = await (await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-key', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password, returnSecureToken: true }) })).json();
// A crop that our grader has not learned needs the outside AI, which rests after a few questions. So those photos wait and try again.
const patient = async (crop, body) => {
  for (let t = 0; ; t++) try { return await call(body); } catch (e) { if (crop !== 'cabbage' || t > 5 || !/Too few/.test(e.message)) throw e; await new Promise((r) => { setTimeout(r, 65_000); }); }
};
const call = async (body) => {
  const d = await (await fetch('http://localhost:5190/api/scan', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${login.idToken}` }, body: JSON.stringify(body) })).json();
  if (!d.ok) throw new Error(d.error);
  return d;
};

function turned(name, quarter, mirror) {
  const img = openPhoto(`data:image/jpeg;base64,${readFileSync(`${folder}/${name}.jpg`).toString('base64')}`, { maxChars: 9e6 });
  const n = Math.min(img.width, img.height);
  const [left, top] = [(img.width - n) >> 1, (img.height - n) >> 1];
  const data = Buffer.alloc(n * n * 4, 255);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let [a, b] = [mirror ? n - 1 - x : x, y];
    for (let q = 0; q < quarter; q++) [a, b] = [b, n - 1 - a];
    const from = ((top + b) * img.width + left + a) * 4;
    data.set(img.data.subarray(from, from + 4), (y * n + x) * 4);
  }
  return `data:image/jpeg;base64,${Buffer.from(jpeg.encode({ data, width: n, height: n }, 86).data).toString('base64')}`;
}

// lot number, crop, kilos in a sack, sacks, photos on the ground, photos in the sack
const LOTS = JSON.parse(readFileSync(`${folder}/lots.json`, 'utf8'));
const out = existsSync(outFile) ? JSON.parse(readFileSync(outFile, 'utf8')) : {};
for (const [lot, crop, kgEach, sacks, ground, inside] of LOTS) {
  if (out[lot]) continue;
  const shots = (names) => [0, 1].flatMap((m) => [0, 1, 2, 3].flatMap((q) => names.map((n) => [n, q, Boolean(m)])));
  const [walk, fill] = [shots(ground), shots(inside)];
  let { pass } = await call({ action: 'heap_start', crop, kgEach });
  for (let s = 0; s < sacks; s++) {
    for (let k = 0, had = 0; had < 2 && k < 4 && walk.length; k++) await patient(crop, { action: 'heap_walk', id: pass.id, image: turned(...walk.shift()) }).then((r) => { pass = r.pass; had += 1; }, () => {});
    while (pass.done.length === s && fill.length) await patient(crop, { action: 'heap_fill', id: pass.id, image: turned(...fill.shift()) }).then((r) => { pass = r.pass; }, (e) => console.log(' ', e.message));
    if (pass.done.length === s) throw new Error(`${crop}: not enough practice photos for sack ${s + 1}`);
  }
  ({ pass } = await call({ action: 'heap_finish', id: pass.id }));
  const saved = (await db().doc(`heap_passes/${pass.id}`).get()).data();
  const photos = (await db().collection('heap_photos').where('passId', '==', pass.id).get()).docs.map((d) => ({ n: Number(d.id.split('_').at(-1)), ...d.data() }));
  const { startedAt, finishedAt, ...report } = saved.report;
  out[lot] = { crop, cropName: saved.cropName, kgEach, minutes: Math.max(4, Math.round((finishedAt.toMillis() - startedAt.toMillis()) / 60_000)), report, photos: photos.map(({ n, sack, step, side, level, marks, image }) => ({ n, sack, step, ...(side ? { side } : {}), ...(level ? { level } : {}), marks, image: smallCopy(openPhoto(image, { maxChars: 9e6 }), 380, 62) })) };
  writeFileSync(outFile, JSON.stringify(out));
  console.log(lot, crop, JSON.stringify(report.percent), photos.length, 'photos');
}
process.exit(0);
