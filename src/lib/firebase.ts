import { initializeApp } from 'firebase/app';
import { getAuth, connectAuthEmulator, signInAnonymously, signOut, updateProfile, type User } from 'firebase/auth';
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore';
import { connectDatabaseEmulator, getDatabase } from 'firebase/database';
import { connectFunctionsEmulator, getFunctions } from 'firebase/functions';

// Singapore: near Korea and South-East Asia. Must match REGION in functions/src/index.ts.
const REGION = import.meta.env.VITE_FB_REGION ?? 'asia-southeast1';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FB_API_KEY,
  authDomain: import.meta.env.VITE_FB_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FB_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FB_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FB_MSG_SENDER_ID,
  appId: import.meta.env.VITE_FB_APP_ID,
  databaseURL: import.meta.env.VITE_FB_DATABASE_URL,
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
export const rtdb = getDatabase(app);
export const functions = getFunctions(app, REGION);

// Local testing against `firebase emulators:start` — never set in production.
if (import.meta.env.VITE_FB_EMULATOR === '1') {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
  connectDatabaseEmulator(rtdb, '127.0.0.1', 9000);
  connectFunctionsEmulator(functions, '127.0.0.1', 5001);
}

/**
 * A server function that has slept needs a few seconds to wake up. The teacher's
 * page wakes them before class and keeps them awake, so no pupil has to wait.
 */
export function keepAwake(names: string[]): () => void {
  if (import.meta.env.VITE_FB_EMULATOR === '1') return () => {};
  const wake = () => {
    for (const n of names) fetch(`https://${REGION}-${firebaseConfig.projectId}.cloudfunctions.net/${n}`, { method: 'OPTIONS' }).catch(() => {});
  };
  wake();
  const id = setInterval(wake, 8 * 60_000);
  return () => clearInterval(id);
}

/** Firestore rules require auth even to look up a class code. */
export async function ensureSignedIn(): Promise<User> {
  return auth.currentUser ?? (await signInAnonymously(auth)).user;
}

/** Forgets who used this browser before. */
export const newPerson = () => signOut(auth);

export async function signInWithNickname(nickname: string): Promise<User> {
  const user = await ensureSignedIn();
  await updateProfile(user, { displayName: nickname });
  return user;
}
