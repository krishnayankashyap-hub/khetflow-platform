import { callApi } from '../../../shared/api.js';
import { cropInfo } from '../../../shared/cropData.js';
import { auth } from '../firebase/config';

// Counts and grades the pieces in a photo on KhetFlow's own server. It is free and has no outside limit.
// crop may be empty: then the server says which crop it sees, or nothing when it is not sure.
export async function scanPhoto(image, crop = '') {
  const r = await callApi(auth, 'scan', { action: 'look', image, crop });
  const name = r.crop ? cropInfo(r.crop).crop : '';
  return {
    crop: r.crop,
    checked: r.checked,
    // Pieces without a clear answer start as Grade B, and the farmer is asked to look at them.
    items: r.pieces.map((p) => ({ crop_name: name || 'Produce', box: p.box.map((v) => v * 1000), grade: p.grade || 'B', look: p.look, checked: Boolean(p.grade), defect_tag: { C: 'damage seen', R: 'rot seen' }[p.grade] || (p.grade ? 'no defect seen' : 'not checked, please look') }))
  };
}
