// Calls the KhetFlow server functions as the signed-in person.
export const API_BASE = import.meta.env.VITE_API_BASE || (import.meta.env.DEV ? 'http://localhost:5190' : 'https://khetflow.com');

export class ApiError extends Error {
  constructor(message, code, data) {
    super(message);
    Object.assign(this, { code, data });
  }
}

export async function callApi(auth, path, body) {
  const token = await auth?.currentUser?.getIdToken();
  let res;
  try {
    res = await fetch(`${API_BASE}/api/${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(45_000)
    });
  } catch {
    throw new ApiError('No connection. Check your internet and try again.', 'network');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error || 'Something went wrong. Please try again.', data.code || 'server', data);
  return data;
}

export async function fetchMandi(place) {
  const res = await fetch(`${API_BASE}/api/mandi?place=${encodeURIComponent(place || 'Assam')}`, { signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error('Prices are not available right now.');
  return res.json();
}

export const toMs = (t) => (t?.toMillis ? t.toMillis() : t?.seconds ? t.seconds * 1000 : Number(t) || 0);
export const newRequestId = () => `web-${crypto.randomUUID()}`;
export const rupees = (n) => `₹${(Number(n) || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
export const whenText = (t) => (toMs(t) ? new Date(toMs(t)).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '');
