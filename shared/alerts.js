// Order ringing. Browsers block sound until the person taps something, so sound is turned on with a
// button. The whole ring is scheduled in advance, so it keeps going when the tab is in the background.
const PREF = 'kf_sound_alerts';
let ctx = null;
let state = 'off'; // off | on | blocked (wanted, but the browser needs one tap)
const rings = new Map();
const listeners = new Set();
const pageTitle = typeof document === 'undefined' ? '' : document.title;

const setState = (next) => { if (next !== state) { state = next; listeners.forEach((fn) => fn()); } };
const remember = (on) => { try { localStorage.setItem(PREF, on ? 'on' : 'off'); } catch { /* private mode */ } };

export const alertState = () => state;
export const subscribeAlerts = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };

function tone(at, freq, length, out) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(0.5, at + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  osc.connect(gain).connect(out);
  osc.start(at);
  osc.stop(at + length + 0.05);
}

const chime = (at, out) => [[0, 880], [0.16, 1175], [0.32, 1568], [0.62, 1175], [0.78, 1568]].forEach(([d, f]) => tone(at + d, f, 0.28, out));

// Must be called from a tap or click.
export async function enableAlerts() {
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) return false;
  ctx ||= new Audio();
  await ctx.resume();
  if (ctx.state !== 'running') { setState('blocked'); return false; }
  chime(ctx.currentTime + 0.05, ctx.destination);
  remember(true);
  setState('on');
  if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission().catch(() => {});
  return true;
}

export function disableAlerts() {
  [...rings.keys()].forEach(stopRing);
  remember(false);
  setState('off');
}

// After a reload the choice is remembered, but the browser still needs one tap before it allows sound.
export function restoreAlerts() {
  let wanted = false;
  try { wanted = localStorage.getItem(PREF) === 'on'; } catch { /* private mode */ }
  if (!wanted || state === 'on') return;
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) return;
  ctx ||= new Audio();
  const check = () => setState(ctx.state === 'running' ? 'on' : 'blocked');
  ctx.onstatechange = () => { if (state !== 'off') check(); };
  check();
  const wake = () => ctx.resume().then(() => {
    check();
    if (state !== 'on') return;
    ['pointerdown', 'keydown'].forEach((e) => window.removeEventListener(e, wake));
    [...rings.entries()].forEach(([key, r]) => { if (!r.out && r.until > Date.now()) startSound(key, r); });
  }).catch(() => {});
  ['pointerdown', 'keydown'].forEach((e) => window.addEventListener(e, wake));
}

function startSound(key, r) {
  if (state !== 'on' || !ctx) return;
  r.out = ctx.createGain();
  r.out.connect(ctx.destination);
  const seconds = Math.min(180, (r.until - Date.now()) / 1000);
  for (let t = 0; t < seconds; t += 2.4) chime(ctx.currentTime + 0.05 + t, r.out);
}

// Rings until stopRing(key) or the time is over. Calling it again with the same key does nothing.
export function ring(key, { seconds = 60, title = 'New order', body = '' } = {}) {
  if (rings.has(key)) return;
  const r = { until: Date.now() + seconds * 1000, out: null };
  rings.set(key, r);
  startSound(key, r);
  navigator.vibrate?.([400, 200, 400, 200, 400]);
  document.title = `(1) ${title}`;
  if (state === 'on' && document.hidden && 'Notification' in window && Notification.permission === 'granted') {
    try { r.note = new Notification(title, { body, tag: key, requireInteraction: true }); r.note.onclick = () => { window.focus(); r.note.close(); }; } catch { /* phones need a service worker */ }
  }
  r.timer = setTimeout(() => stopRing(key), seconds * 1000);
}

export function stopRing(key) {
  const r = rings.get(key);
  if (!r) return;
  clearTimeout(r.timer);
  r.out?.disconnect();
  r.note?.close();
  navigator.vibrate?.(0);
  rings.delete(key);
  if (!rings.size) document.title = pageTitle;
}

export const isRinging = () => rings.size > 0;
export const ringingWithSound = () => [...rings.values()].some((r) => r.out);
