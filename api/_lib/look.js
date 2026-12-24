// Counts and grades the pieces in one opened photo.
import { findPieces } from './finder.js';
import { cut, squareAround } from './picture.js';
import { judgePieces } from './quality.js';
import { UserError } from './server.js';
import { askSheet, SHEET_MAX, SHEET_SIDE } from './sheet.js';
import { joinGrades } from '../../shared/gradeCheck.js';

// The pieces that are easiest to see are checked. In a pile, that is a fair sample of what the photo shows.
const MAX_CHECKED = 24;
// A sack has six photos or more, so fewer pieces from each one are enough, and the farmer waits only half as long.
const QUICK_CHECKED = 12;

// quick: for a heap, where the share of good pieces matters and not the count.
export async function lookAt(img, crop, { quick = false } = {}) {
  const { pieces, crop: name } = await findPieces(img, crop, { enough: quick ? QUICK_CHECKED : Infinity });
  if (!pieces.length) throw new UserError('No crop found in this photo. Go closer, in good light, and try again.', 422, 'empty');

  const size = ({ box }) => (box[2] - box[0]) * (box[3] - box[1]);
  const clear = pieces.map((_, i) => i).sort((a, b) => size(pieces[b]) * pieces[b].score - size(pieces[a]) * pieces[a].score).slice(0, quick ? QUICK_CHECKED : MAX_CHECKED);
  const squares = clear.map((i) => squareAround(img, pieces[i].box));
  const own = await judgePieces(name, img, squares);
  // The sheet is only asked about pieces that our grader does not know, is not sure about, or calls bad
  // (to tell damaged from rotten).
  const ask = clear.map((_, k) => k).filter((k) => !own || !own[k].good || !own[k].sure).slice(0, SHEET_MAX);
  const letters = await askSheet(name, ask.map((k) => cut(img, squares[k], SHEET_SIDE)));
  const sheet = new Map(ask.map((k, j) => [k, letters[j]]));

  const graded = pieces.map(({ box }) => ({ box, grade: null, look: false }));
  clear.forEach((i, k) => { Object.assign(graded[i], joinGrades(own?.[k], sheet.get(k))); });
  return { crop: name, count: pieces.length, checked: graded.filter((p) => p.grade).length, pieces: graded };
}
