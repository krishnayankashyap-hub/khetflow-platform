import { cropInfo, cropKey } from '../../../shared/cropData.js';

export const suggestedPrice = (mandi, name, grade) => {
  const rate = mandi?.rates.find((r) => r.key === cropKey(name));
  const info = rate || cropInfo(name);
  return grade === 'C' ? info.gradeC : info.gradeB;
};
