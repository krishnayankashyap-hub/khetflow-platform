// Small picture tools in plain JavaScript: open a JPEG, cut out and resize parts, and make a numbered sheet.
import { Buffer } from 'node:buffer';
import jpeg from 'jpeg-js';
import { UserError } from './server.js';

export function openPhoto(dataUrl, { maxChars, side = null } = {}) {
  if (typeof dataUrl !== 'string' || dataUrl.length > maxChars || !/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(dataUrl)) throw new UserError('This photo could not be read.');
  let img;
  try {
    img = jpeg.decode(Buffer.from(dataUrl.slice(23), 'base64'), { useTArray: true, maxResolutionInMP: 4, maxMemoryUsageInMB: 128 });
  } catch {
    throw new UserError('This photo could not be read.');
  }
  if (side && (img.width !== side || img.height !== side)) throw new UserError('This photo has the wrong size.');
  if (Math.min(img.width, img.height) < 64) throw new UserError('This photo is too small.');
  return img;
}

// Cuts [left, top, width, height] out and resizes it, averaging the dots so that small marks stay visible.
export function cut(img, [left, top, width, height], outW, outH = outW) {
  const out = new Uint8ClampedArray(outW * outH * 3);
  const reach = (n, size, from, limit) => Array.from({ length: n }, (_, i) => {
    const a = from + (i / n) * size;
    const b = from + ((i + 1) / n) * size;
    if (b - a <= 1) { const c = Math.min(limit - 1, Math.max(0, (a + b) / 2 - 0.5)); const lo = Math.floor(c); const hi = Math.min(limit - 1, lo + 1); return [[lo, 1 - (c - lo)], [hi, c - lo]]; }
    const list = [];
    for (let p = Math.max(0, Math.floor(a)); p < Math.min(limit, Math.ceil(b)); p++) list.push([p, Math.min(b, p + 1) - Math.max(a, p)]);
    return list.length ? list : [[Math.min(limit - 1, Math.max(0, Math.floor(a))), 1]];
  });
  const xs = reach(outW, width, left, img.width);
  const ys = reach(outH, height, top, img.height);
  for (let y = 0; y < outH; y++) for (let x = 0; x < outW; x++) {
    let [r, g, b, sum] = [0, 0, 0, 0];
    for (const [py, wy] of ys[y]) for (const [px, wx] of xs[x]) {
      const at = (py * img.width + px) * 4;
      const w = wx * wy;
      r += img.data[at] * w; g += img.data[at + 1] * w; b += img.data[at + 2] * w; sum += w;
    }
    const to = (y * outW + x) * 3;
    out[to] = r / sum; out[to + 1] = g / sum; out[to + 2] = b / sum;
  }
  return out;
}

// Dots to model input: colour planes from 0 to 1, optionally shifted and scaled.
export function toInput(rgb, mean = [0, 0, 0], spread = [1, 1, 1]) {
  const n = rgb.length / 3;
  const x = new Float32Array(rgb.length);
  for (let c = 0; c < 3; c++) for (let i = 0; i < n; i++) x[c * n + i] = (rgb[i * 3 + c] / 255 - mean[c]) / spread[c];
  return x;
}

// A square around a box (0 to 1 across the photo), with a little room, kept inside the photo.
export function squareAround(img, [x1, y1, x2, y2], room = 1.15) {
  const size = Math.min(img.width, img.height, Math.max((x2 - x1) * img.width, (y2 - y1) * img.height) * room);
  const left = Math.min(img.width - size, Math.max(0, ((x1 + x2) / 2) * img.width - size / 2));
  const top = Math.min(img.height - size, Math.max(0, ((y1 + y2) / 2) * img.height - size / 2));
  return [left, top, size, size];
}

// A smaller JPEG copy.
export function smallCopy(img, maxSide, quality = 70) {
  const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
  const [w, h] = [Math.round(img.width * scale), Math.round(img.height * scale)];
  const rgb = cut(img, [0, 0, img.width, img.height], w, h);
  const data = Buffer.alloc(w * h * 4, 255);
  for (let i = 0; i < w * h; i++) { data[i * 4] = rgb[i * 3]; data[i * 4 + 1] = rgb[i * 3 + 1]; data[i * 4 + 2] = rgb[i * 3 + 2]; }
  return `data:image/jpeg;base64,${Buffer.from(jpeg.encode({ data, width: w, height: h }, quality).data).toString('base64')}`;
}

// 256 yes/no answers: is each spot brighter than the next one? The same photo, even resized, gives nearly the same answers.
export function fingerprint(img) {
  const rgb = cut(img, [0, 0, img.width, img.height], 17, 16);
  const light = (x, y) => { const i = (y * 17 + x) * 3; return rgb[i] * 0.3 + rgb[i + 1] * 0.6 + rgb[i + 2] * 0.1; };
  let out = '';
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) out += light(x, y) > light(x + 1, y) ? '1' : '0';
  return out;
}
export const alike = (a, b) => [...a].filter((v, i) => v !== b[i]).length <= 20;

const DIGITS = ['f999f', '26227', 'f1f8f', 'f1f1f', '99f11', 'f8f1f', 'f8f9f', 'f1244', 'f9f9f', 'f9f1f'];

// Puts pieces on one numbered sheet, so a single small question covers all of them.
export function numberedSheet(pieces, side = 168, across = 4) {
  const rows = Math.ceil(pieces.length / across);
  const [W, H] = [across * side, rows * side];
  const data = Buffer.alloc(W * H * 4, 255);
  const dot = (x, y, c) => { if (x < W && y < H) data.set([c, c, c, 255], (y * W + x) * 4); };
  pieces.forEach((rgb, k) => {
    const [ox, oy] = [(k % across) * side, Math.floor(k / across) * side];
    for (let y = 0; y < side - 4; y++) for (let x = 0; x < side - 4; x++) { const from = (y * side + x) * 3; data.set([rgb[from], rgb[from + 1], rgb[from + 2], 255], ((oy + y) * W + ox + x) * 4); }
    const label = String(k + 1);
    for (let y = 0; y < 26; y++) for (let x = 0; x < label.length * 18 + 6; x++) dot(ox + x, oy + y, 255);
    [...label].forEach((d, i) => [...DIGITS[d]].forEach((hex, row) => { for (let bit = 0; bit < 4; bit++) if (parseInt(hex, 16) & (8 >> bit)) for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) dot(ox + 5 + i * 18 + bit * 4 + a, oy + 3 + row * 4 + b, 0); }));
  });
  return `data:image/jpeg;base64,${Buffer.from(jpeg.encode({ data, width: W, height: H }, 82).data).toString('base64')}`;
}
