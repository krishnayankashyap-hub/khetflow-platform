// Official Agmarknet prices from data.gov.in, saved in Firestore for 6 hours.
import process from 'node:process';
import { agmarknetCropKey, CROP_DATA, cropKey } from '../../shared/cropData.js';
import { db } from './server.js';

const RESOURCE = 'https://api.data.gov.in/resource/9ef84268-d588-465a-a308-a864a43d0070';
const CACHE_MS = 6 * 3600_000;
const RETRY_MS = 10 * 60_000;
export const STATES = ['Assam', 'Meghalaya', 'Punjab', 'Haryana', 'West Bengal', 'Uttar Pradesh', 'NCT of Delhi', 'Andhra Pradesh', 'Chandigarh'];

const STATE_WORDS = [['meghalaya', 'Meghalaya'], ['shillong', 'Meghalaya'], ['punjab', 'Punjab'], ['chandigarh', 'Chandigarh'], ['haryana', 'Haryana'], ['hisar', 'Haryana'], ['delhi', 'NCT of Delhi'], ['west bengal', 'West Bengal'], ['kolkata', 'West Bengal'], ['uttar pradesh', 'Uttar Pradesh'], ['andhra', 'Andhra Pradesh'], ['guntur', 'Andhra Pradesh']];
export const stateFor = (place = '') => STATE_WORDS.find(([w]) => place.toLowerCase().includes(w))?.[1] || 'Assam';

const median = (list) => {
  const s = [...list].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

const dateValue = (d = '') => d.split('/').reverse().join('');

// Rs per quintal (100 kg) becomes Rs per kg. Several markets are combined with the middle value.
export function readAgmarknet(records) {
  const byCrop = {};
  (records || []).forEach((r) => {
    const key = agmarknetCropKey(String(r.commodity || ''));
    const modal = Number(r.modal_price);
    if (!key || !(modal > 0)) return;
    (byCrop[key] ||= []).push({ perKg: modal / 100, min: Number(r.min_price) / 100, max: Number(r.max_price) / 100, market: String(r.market || ''), date: String(r.arrival_date || '') });
  });
  return Object.fromEntries(Object.entries(byCrop).map(([key, rows]) => {
    const latest = rows.map((r) => r.date).sort((a, b) => dateValue(b).localeCompare(dateValue(a)))[0];
    const today = rows.filter((r) => r.date === latest);
    return [key, {
      perKg: Math.round(median(today.map((r) => r.perKg)) * 10) / 10,
      min: Math.min(...today.map((r) => r.min || r.perKg)),
      max: Math.max(...today.map((r) => r.max || r.perKg)),
      market: today.length === 1 ? today[0].market : `${today.length} markets`,
      date: latest
    }];
  }));
}

async function fetchState(state) {
  const url = `${RESOURCE}?api-key=${encodeURIComponent(process.env.DATA_GOV_API_KEY)}&format=json&limit=1000&filters%5Bstate.keyword%5D=${encodeURIComponent(state)}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(12_000) });
  if (!res.ok) throw new Error(`data.gov.in answered ${res.status}`);
  const rates = readAgmarknet((await res.json()).records);
  if (!Object.keys(rates).length) throw new Error('data.gov.in returned no prices');
  return rates;
}

export async function getMandi(place = 'Assam') {
  const state = STATES.includes(place) ? place : stateFor(place);
  const ref = db().collection('mandi_cache').doc(state.replace(/\s+/g, '_'));
  const saved = (await ref.get()).data();
  const now = Date.now();
  let current = saved;
  const due = !saved?.syncedAt || now - saved.syncedAt > CACHE_MS;
  if (process.env.DATA_GOV_API_KEY && due && now - (saved?.triedAt || 0) > RETRY_MS) {
    try {
      current = { state, rates: await fetchState(state), syncedAt: now, triedAt: now, error: '' };
      await ref.set(current);
    } catch (err) {
      console.error('Mandi sync failed', err.message);
      await ref.set({ state, triedAt: now, error: err.name === 'TimeoutError' ? 'timeout' : err.message.slice(0, 120) }, { merge: true });
    }
  }
  const live = current?.rates || {};
  const rates = Object.entries(CROP_DATA).map(([key, c]) => {
    const official = live[key];
    const gradeA = official ? official.perKg : c.gradeA;
    const share = (g) => Math.max(1, Math.round((gradeA * c[g]) / c.gradeA));
    return { key, crop: c.crop, gradeA, gradeB: share('gradeB'), gradeC: share('gradeC'), official: Boolean(official), min: official?.min ?? null, market: official?.market || '', date: official?.date || '' };
  });
  return { state, source: current?.syncedAt ? 'agmarknet' : 'reference', syncedAt: current?.syncedAt || null, rates };
}

export const mandiPerKg = (mandi, name) => mandi.rates.find((r) => r.key === cropKey(name))?.gradeA ?? null;
