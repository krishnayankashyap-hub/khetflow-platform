// Shared plumbing for the server functions: sign-in checks, safe errors and database access.
import process from 'node:process';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, getFirestore, Timestamp } from 'firebase-admin/firestore';

export { FieldValue, Timestamp };

export const PROJECT_ID = process.env.FIREBASE_PROJECT_ID || 'khetflow-38a6e';
const SITES = ['farmer-portal-yourproject', 'business-portal-yourproject', 'rider-portal-yourproject', 'khetflow-admin'];
const ALLOWED_ORIGINS = new Set([
  'https://khetflow.com', 'https://www.khetflow.com',
  ...SITES.flatMap((s) => [`https://${s}.web.app`, `https://${s}.firebaseapp.com`]),
  ...(process.env.EXTRA_ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean)
]);
const isLocal = (origin) => /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin);

// An error that is safe to show to the person using the app.
export class UserError extends Error {
  constructor(message, status = 400, code = 'invalid', extra = {}) {
    super(message);
    Object.assign(this, { status, code, extra });
  }
}

function app() {
  if (getApps().length) return getApps()[0];
  if (process.env.FIRESTORE_EMULATOR_HOST) return initializeApp({ projectId: PROJECT_ID });
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw) throw new UserError('KhetFlow is being set up. Please try again later.', 503, 'setup');
  return initializeApp({ credential: cert(JSON.parse(raw)), projectId: PROJECT_ID });
}

export const db = () => getFirestore(app());
export const authAdmin = () => getAuth(app());

export function applyCors(req, res) {
  const origin = req.headers.origin;
  res.setHeader('Vary', 'Origin');
  res.setHeader('Cache-Control', 'no-store');
  if (origin && (ALLOWED_ORIGINS.has(origin) || isLocal(origin))) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
    res.setHeader('Access-Control-Max-Age', '86400');
  }
}

async function signedInUser(req) {
  const token = /^Bearer (.+)$/.exec(req.headers.authorization || '')?.[1];
  if (!token) throw new UserError('Please log in again.', 401, 'auth');
  const auth = getAuth(app());
  try {
    const user = await auth.verifyIdToken(token);
    return { uid: user.uid, email: user.email || '' };
  } catch {
    throw new UserError('Please log in again.', 401, 'auth');
  }
}

export const PROFILE_COLLECTION = { farmer: 'farmers', business: 'businesses', rider: 'riders', admin: 'admins' };

// The role comes from the account's saved profile, never from what the browser says.
export async function requireRole(user, role) {
  const snap = await db().collection(PROFILE_COLLECTION[role]).doc(user.uid).get();
  if (!snap.exists) throw new UserError(role === 'admin' ? 'This account is not an admin.' : `Please use a ${role} account for this.`, 403, 'role');
  const profile = snap.data();
  if (profile.suspended) throw new UserError('This account is paused. Please contact KhetFlow support.', 403, 'suspended');
  return { uid: user.uid, role, profile, name: profile.farmerName || profile.businessName || profile.riderName || profile.name || user.email || role };
}

export async function anyRole(user) {
  const roles = Object.keys(PROFILE_COLLECTION);
  const snaps = await db().getAll(...roles.map((r) => db().collection(PROFILE_COLLECTION[r]).doc(user.uid)));
  const i = snaps.findIndex((s) => s.exists);
  if (i < 0) throw new UserError('Your profile was not found. Please log in again.', 403, 'role');
  return requireRole(user, roles[i]);
}

// Wraps { actionName: async (user, body) => result } into one endpoint.
export function endpoint(actions, { open = [] } = {}) {
  return async (req, res) => {
    applyCors(req, res);
    if (req.method === 'OPTIONS') return res.status(204).end();
    if (req.method !== 'POST') return res.status(405).json({ code: 'method', error: 'Use POST.' });
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const run = Object.hasOwn(actions, body.action) ? actions[body.action] : null;
    try {
      if (!run) throw new UserError('Unknown request.', 400);
      const user = open.includes(body.action) ? null : await signedInUser(req);
      return res.status(200).json({ ok: true, ...(await run(user, body)) });
    } catch (err) {
      if (err instanceof UserError) return res.status(err.status).json({ code: err.code, error: err.message, ...err.extra });
      console.error(`${body.action} failed`, err);
      return res.status(500).json({ code: 'server', error: 'Something went wrong. Please try again.' });
    }
  };
}

export const text = (value, max = 200) => String(value ?? '').replace(/\p{Cc}+/gu, ' ').trim().slice(0, max);

export function number(value, { min = 0, max = 1e7, name = 'number' } = {}) {
  const n = Number(value);
  if (!Number.isFinite(n) || n < min || n > max) throw new UserError(`Please enter a valid ${name}.`);
  return n;
}

export function photo(value, max = 160_000) {
  if (value == null || value === '') return null;
  if (typeof value !== 'string' || !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(value)) throw new UserError('This photo could not be read.');
  if (value.length > max) throw new UserError('This photo is too large.', 413);
  return value;
}

export const event = (type, by, extra = {}) => ({ type, at: Timestamp.now(), role: by.role, byName: by.name || '', ...extra });

// Every admin action is written to the activity log.
export const log = (admin, action, target, details = {}) => db().collection('audit_log').add({ adminId: admin.uid, adminName: admin.name, action, target, details, at: Timestamp.now() });

// Limits heavy use of shared free services per person per day.
export async function spendDailyAllowance(uid, kind, limit) {
  const ref = db().collection('usage').doc(`${uid}_${kind}_${new Date().toISOString().slice(0, 10)}`);
  await db().runTransaction(async (tx) => {
    const used = (await tx.get(ref)).data()?.count || 0;
    if (used >= limit) throw new UserError('You have reached today\'s limit for this. Please try again tomorrow or contact support.', 429, 'limit');
    tx.set(ref, { count: used + 1, uid, kind, at: Timestamp.now() });
  });
}
