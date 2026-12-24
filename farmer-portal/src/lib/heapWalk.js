// Films the walk around a heap and keeps only the sharpest pictures. Nothing but those few pictures leaves the phone.
import { WALK_PHOTOS, WALK_SECONDS } from '../../../shared/heapPass.js';
import { sourceToJpeg } from '../../../shared/imageTools.js';

const LOOK_EVERY_MS = 200;
const SIDE = 96;
// Below this average change between pictures, the phone did not really move.
const LEAST_CHANGE = 7;
const PHOTO = { maxSide: 1280, quality: 0.85, maxChars: 2_400_000 };

function grey(canvas) {
  const small = document.createElement('canvas');
  small.width = small.height = SIDE;
  const ctx = small.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(canvas, 0, 0, SIDE, SIDE);
  const { data } = ctx.getImageData(0, 0, SIDE, SIDE);
  return Float32Array.from({ length: SIDE * SIDE }, (_, i) => data[i * 4] * 0.3 + data[i * 4 + 1] * 0.6 + data[i * 4 + 2] * 0.1);
}

// Blurred pictures have soft edges, so the difference between neighbouring dots is small.
export function sharpness(g) {
  let sum = 0;
  for (let y = 1; y < SIDE - 1; y++) for (let x = 1; x < SIDE - 1; x++) { const i = y * SIDE + x; sum += Math.abs(4 * g[i] - g[i - 1] - g[i + 1] - g[i - SIDE] - g[i + SIDE]); }
  return sum / (SIDE * SIDE);
}
const change = (a, b) => a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0) / a.length;

// onTick(secondsLeft). Resolves with the pictures in the order of the walk.
export async function filmWalk(video, { onTick, signal }) {
  if (!video?.videoWidth) throw new Error('The camera is not ready yet. Please wait a moment.');
  const best = Array(WALK_PHOTOS).fill(null);
  const begin = performance.now();
  const length = WALK_SECONDS * 1000;
  for (let t = 0; t < length && !signal.aborted; t = performance.now() - begin) {
    const part = Math.min(WALK_PHOTOS - 1, Math.floor((t / length) * WALK_PHOTOS));
    const frame = document.createElement('canvas');
    const side = Math.min(video.videoWidth, video.videoHeight);
    frame.width = frame.height = Math.min(PHOTO.maxSide, side);
    frame.getContext('2d').drawImage(video, (video.videoWidth - side) / 2, (video.videoHeight - side) / 2, side, side, 0, 0, frame.width, frame.height);
    const g = grey(frame);
    const score = sharpness(g);
    if (!best[part] || score > best[part].score) best[part] = { frame, g, score };
    onTick?.(Math.ceil((length - t) / 1000));
    await new Promise((r) => { setTimeout(r, LOOK_EVERY_MS); });
  }
  if (signal.aborted) return [];
  const kept = best.filter(Boolean);
  const moved = kept.slice(1).map((b, i) => change(b.g, kept[i].g));
  if (!moved.length || moved.filter((m) => m >= LEAST_CHANGE).length < moved.length / 2) throw new Error('The picture hardly moved. Walk slowly around the whole heap and try again.');
  return kept.map((b) => sourceToJpeg(b.frame, b.frame.width, b.frame.height, PHOTO));
}

// The phone's rough place, if the farmer allows it. It is only used to check that all photos were taken in one place.
export const placeNow = () => new Promise((resolve) => {
  if (!navigator.geolocation) return resolve(null);
  const late = setTimeout(() => resolve(null), 3000);
  return navigator.geolocation.getCurrentPosition((p) => { clearTimeout(late); resolve({ lat: p.coords.latitude, lon: p.coords.longitude }); }, () => { clearTimeout(late); resolve(null); }, { maximumAge: 600_000, timeout: 2800 });
});
