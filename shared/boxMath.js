// Cleans up AI boxes. The model reports positions on a 0-1000 scale of a SQUARE image, so photos are
// padded to a square before scanning and the boxes are converted back to the real photo here.

const area = (b) => Math.max(0, b[2] - b[0]) * Math.max(0, b[3] - b[1]);

function intersection(a, b) {
  return area([Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.min(a[3], b[3])]);
}

// width and height are the real photo size, placed in the top-left corner of the padded square.
export function toPhotoBox(box, width, height) {
  const side = Math.max(width, height);
  const limitX = (width / side) * 1000;
  const limitY = (height / side) * 1000;
  const inside = [Math.max(0, box[0]), Math.max(0, box[1]), Math.min(limitX, box[2]), Math.min(limitY, box[3])];
  // Mostly outside the real photo: the piece was imagined by the model.
  if (!area(box) || area(inside) / area(box) < 0.6) return null;
  return [(inside[0] / limitX) * 1000, (inside[1] / limitY) * 1000, (inside[2] / limitX) * 1000, (inside[3] / limitY) * 1000];
}

// When unsure, the model "tiles" a photo: rows of boxes with the same top and bottom edge, often over
// empty ground. Real heaps never line up like that, so such rows are dropped from heap samples.
function dropTiledRows(items) {
  const sameRow = (a, b) => Math.abs(a.box[1] - b.box[1]) <= 3 && Math.abs(a.box[3] - b.box[3]) <= 3;
  return items.filter((item) => items.filter((other) => sameRow(item, other)).length < 3);
}

export function cleanItems(items, width, height, { heap = false } = {}) {
  const candidates = heap ? dropTiledRows(items) : items;
  const real = candidates.flatMap((item) => {
    const box = toPhotoBox(item.box, width, height);
    return box && box[2] - box[0] >= 10 && box[3] - box[1] >= 10 ? [{ ...item, box }] : [];
  });

  // A box that wraps two or more other pieces is a group, not a piece.
  const single = real.filter((item, i) => {
    const wrapped = real.filter((other, j) => j !== i
      && area(other.box) < area(item.box) * 0.7
      && intersection(item.box, other.box) / area(other.box) > 0.8);
    return wrapped.length < 2;
  });

  // Two boxes over the same piece count once.
  const kept = [];
  single.forEach((item) => {
    const repeat = kept.some((k) => {
      const shared = intersection(k.box, item.box);
      const iou = shared / (area(k.box) + area(item.box) - shared);
      return iou > 0.55 || shared / Math.min(area(k.box), area(item.box)) > 0.85;
    });
    if (!repeat) kept.push(item);
  });
  return kept;
}
