// KhetScore runs from 300 to 900. A new farmer starts at the bottom and earns points only from completed sales.
export const KHETSCORE_START = 300;
export const LOAN_SCORE = 650;
export const INSURANCE_SCORE = 750;

export function calculateKhetScore({ deliveries, earned, crops }) {
  const reliability = Math.min(deliveries * 25, 300);
  const volume = Math.min(Math.floor(earned / 1000) * 5, 200);
  const diversity = Math.min(crops * 10, 100);
  return KHETSCORE_START + reliability + volume + diversity;
}
