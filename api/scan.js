// One photo in, counted and graded pieces out. It is free: the counting and grading run on our own server.
// Heap Pass lives here too, because the free hosting plan allows only a few separate functions.
import { heapActions } from './_lib/heap.js';
import { lookAt } from './_lib/look.js';
import { openPhoto } from './_lib/picture.js';
import { endpoint, requireRole, spendDailyAllowance, text } from './_lib/server.js';
import { cropKey } from '../shared/cropData.js';

const DAILY_LIMIT = 200;
const MAX_CHARS = 2_600_000;

export default endpoint({
  ...heapActions,
  async look(user, { image, crop }) {
    await requireRole(user, 'farmer');
    const img = openPhoto(image, { maxChars: MAX_CHARS });
    await spendDailyAllowance(user.uid, 'scan', DAILY_LIMIT);
    return lookAt(img, cropKey(text(crop, 40)));
  }
});
