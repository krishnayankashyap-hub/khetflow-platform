import { initializeApp } from 'firebase/app';
import { browserLocalPersistence, browserSessionPersistence, connectAuthEmulator, indexedDBLocalPersistence, initializeAuth } from 'firebase/auth';
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || "AIzaSyDtGjU-sKguz0iFHunt_VpqUvDByygWCfk",
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || "khetflow-38a6e.firebaseapp.com",
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || "khetflow-38a6e",
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || "khetflow-38a6e.firebasestorage.app",
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || "338837231132",
  appId: import.meta.env.VITE_FIREBASE_APP_ID || "1:338837231132:web:070ca3b524789030bd31d9",
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || "G-DGP8CR6GWB"
};

const app = initializeApp(firebaseConfig);
// Only email and mobile-number logins are used. getAuth() would first load a Google pop-up helper on phones,
// and on a slow connection the app would wait for it before it opens.
export const auth = initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence] });
export const db = getFirestore(app);
export const storage = getStorage(app);

// Local testing only: npm run dev with VITE_USE_EMULATORS=1 uses a private database on this computer.
if (import.meta.env.DEV && import.meta.env.VITE_USE_EMULATORS) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  // A browser opens at most 6 connections to one address, so every app gets its own name for this computer.
  connectFirestoreEmulator(db, `app${window.location.port}.localhost`, 8085);
}
