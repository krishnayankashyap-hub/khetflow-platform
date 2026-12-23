// Says truthfully where a price came from and how old it is.
export function agoText(ms, now = Date.now()) {
  const min = Math.max(0, Math.round((now - ms) / 60000));
  if (min < 1) return 'just now';
  if (min < 60) return `${min}m ago`;
  if (min < 48 * 60) return `${Math.round(min / 60)}h ago`;
  return `${Math.round(min / 1440)} days ago`;
}

const FRESH_MS = 7 * 3600_000;

export function mandiBadge(mandi, now = Date.now()) {
  if (mandi?.source !== 'agmarknet' || !mandi.syncedAt) return { live: false, label: 'Reference rates', detail: 'KhetFlow reference rates, not live mandi prices' };
  const age = agoText(mandi.syncedAt, now);
  const live = now - mandi.syncedAt < FRESH_MS;
  return { live, label: live ? `Agmarknet • Synced ${age}` : `Agmarknet • Last synced ${age}`, detail: `Official mandi prices for ${mandi.state}` };
}
