import { doc, getDoc } from 'firebase/firestore';
import { db } from './firebase';
import type { SessionDoc } from './session';

// What the entry form needs from Firebase. Import this file lazily only: the
// form must be on screen before Firebase has been downloaded.
export { ensureSignedIn, newPerson, signInWithNickname } from './firebase';

export async function fetchSession(code: string): Promise<SessionDoc | null> {
  const snap = await getDoc(doc(db, 'sessions', code));
  if (!snap.exists()) return null;
  const data = snap.data();
  // Classes of a kind this app no longer has.
  if (data.mode !== 'class') return null;
  return {
    code,
    title: data.title ?? code,
    active: data.active === true,
    createdAt: data.createdAt?.toMillis?.() ?? null,
  };
}
