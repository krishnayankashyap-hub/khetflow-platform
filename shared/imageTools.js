// Shrinks camera photos in the browser before upload or saving.
// Firestore documents are limited to 1 MB, so photos stored inside an order must stay small.

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('This photo could not be opened. Please try another one.'));
    img.src = src;
  });
}

// With square: true, only the middle square of the picture is kept.
export function sourceToJpeg(source, fullWidth, fullHeight, { maxSide = 1024, quality = 0.82, maxChars = Infinity, square = false } = {}) {
  const width = square ? Math.min(fullWidth, fullHeight) : fullWidth;
  const height = square ? width : fullHeight;
  const left = (fullWidth - width) / 2;
  const top = (fullHeight - height) / 2;
  let side = maxSide;
  let q = quality;
  let result = '';
  for (let attempt = 0; attempt < 8; attempt++) {
    const scale = Math.min(1, side / Math.max(width, height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    canvas.getContext('2d').drawImage(source, left, top, width, height, 0, 0, canvas.width, canvas.height);
    result = canvas.toDataURL('image/jpeg', q);
    if (result.length <= maxChars) return result;
    if (q > 0.5) q -= 0.12;
    else side = Math.round(side * 0.8);
  }
  if (result.length > maxChars) throw new Error('This photo is too large. Please try another one.');
  return result;
}

export async function compressImageFile(file, options) {
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url);
    return sourceToJpeg(img, img.naturalWidth, img.naturalHeight, options);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function shrinkDataUrl(dataUrl, options) {
  const img = await loadImage(dataUrl);
  return sourceToJpeg(img, img.naturalWidth, img.naturalHeight, options);
}

// Captures only the part of the video the user can see in an object-fit: cover element.
export function captureVisibleFrame(video, options) {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (!vw || !vh) throw new Error('The camera is not ready yet. Please wait a moment.');
  const boxW = video.clientWidth || vw;
  const boxH = video.clientHeight || vh;
  const scale = Math.max(boxW / vw, boxH / vh);
  const sw = Math.min(vw, boxW / scale);
  const sh = Math.min(vh, boxH / scale);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(sw);
  canvas.height = Math.round(sh);
  canvas.getContext('2d').drawImage(video, (vw - sw) / 2, (vh - sh) / 2, sw, sh, 0, 0, canvas.width, canvas.height);
  return sourceToJpeg(canvas, canvas.width, canvas.height, options);
}

// The AI reads positions correctly only on square images, so the photo is padded to a square.
export async function padToSquare(dataUrl, maxSide = 1024) {
  const img = await loadImage(dataUrl);
  const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
  const width = Math.round(img.naturalWidth * scale);
  const height = Math.round(img.naturalHeight * scale);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = Math.max(width, height);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, width, height);
  return { image: canvas.toDataURL('image/jpeg', 0.88), width, height };
}

// Cuts each box (0 to 1000 across the photo) out as a small square picture for the KhetFlow grader.
export async function cutPieces(dataUrl, boxes, side = 224, room = 1.15) {
  const img = await loadImage(dataUrl);
  const [W, H] = [img.naturalWidth, img.naturalHeight];
  return boxes.map(([x1, y1, x2, y2]) => {
    const size = Math.min(W, H, Math.max(((x2 - x1) / 1000) * W, ((y2 - y1) / 1000) * H) * room);
    const left = Math.min(W - size, Math.max(0, ((x1 + x2) / 2000) * W - size / 2));
    const top = Math.min(H - size, Math.max(0, ((y1 + y2) / 2000) * H - size / 2));
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = side;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, left, top, size, size, 0, 0, side, side);
    return canvas.toDataURL('image/jpeg', 0.92);
  });
}
