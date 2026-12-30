import { useEffect, useRef, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { onDisconnect, onValue, ref, remove, set, update } from 'firebase/database';
import { auth, db, rtdb } from '../lib/firebase';
import { CLASS_EMOJIS, EMPTY_CLASS, type ClassCountry, type ClassState, type Member } from '../lib/classMode';
import { decodeLook } from '../game/sprites';

/** Other students' data is untrusted: whitelist every field. */
function sanitize(uid: string, raw: unknown): Member | null {
  if (!raw || typeof raw !== 'object') return null;
  const v = raw as Record<string, unknown>;
  const name = typeof v.name === 'string' ? v.name.slice(0, 16) : 'Student';
  return {
    uid,
    name,
    country: v.country === 'KR' ? 'KR' : 'INTL',
    look: decodeLook(v.look, name),
    hand: typeof v.hand === 'number' ? v.hand : 0,
    emo: typeof v.emo === 'string' && CLASS_EMOJIS.includes(v.emo) ? v.emo : undefined,
    emoTs: typeof v.emoTs === 'number' ? v.emoTs : undefined,
    page: typeof v.page === 'number' ? v.page : 0,
    talkAt: typeof v.talkAt === 'number' ? v.talkAt : undefined,
  };
}

interface Self {
  name: string;
  country: ClassCountry;
  look: string;
}

/**
 * Everything class mode shares in real time: one session doc plus a small
 * attendance list. There are no positions to stream, so traffic only happens
 * when someone joins, raises a hand or the teacher moves the lesson on.
 * Pass self = null for the teacher (watches without taking a seat).
 */
export function useClass(sessionCode: string, self: Self | null) {
  const [state, setState] = useState<ClassState>(EMPTY_CLASS);
  const [active, setActive] = useState(true);
  const [members, setMembers] = useState<Member[]>([]);
  const [seats, setSeats] = useState<Record<string, number>>({});
  const [online, setOnline] = useState(true);
  const [now, setNow] = useState(Date.now());
  const offsetRef = useRef(0);
  const extraRef = useRef<{ hand: number; emo?: string; emoTs?: number; talkAt?: number; page?: number }>({ hand: 0 });
  const seatedRef = useRef(false);
  const uid = auth.currentUser?.uid ?? null;

  useEffect(
    () =>
      onSnapshot(
        doc(db, 'sessions', sessionCode),
        (snap) => {
          setActive(snap.data()?.active === true);
          setState({ ...EMPTY_CLASS, ...(snap.data()?.class ?? {}) });
        },
        console.error,
      ),
    [sessionCode],
  );

  // School PCs often have a wrong clock; follow the server's.
  useEffect(() => {
    const stop = onValue(ref(rtdb, '.info/serverTimeOffset'), (s) => {
      offsetRef.current = Number(s.val()) || 0;
    });
    const id = setInterval(() => setNow(Date.now() + offsetRef.current), 500);
    return () => {
      stop();
      clearInterval(id);
    };
  }, []);

  useEffect(
    () =>
      onValue(
        ref(rtdb, `rooms/${sessionCode}/members`),
        (snap) => {
          const list = Object.entries((snap.val() ?? {}) as Record<string, unknown>)
            .map(([id, raw]) => sanitize(id, raw))
            .filter((m): m is Member => m !== null);
          list.sort((a, b) => a.name.localeCompare(b.name));
          setMembers(list);
        },
        console.error,
      ),
    [sessionCode],
  );

  // Picture tables: written by the server only (takeSeat, classControl).
  useEffect(
    () =>
      onValue(
        ref(rtdb, `rooms/${sessionCode}/seats`),
        (snap) => {
          const raw = (snap.val() ?? {}) as Record<string, unknown>;
          setSeats(Object.fromEntries(Object.entries(raw).filter((e): e is [string, number] => typeof e[1] === 'number')));
        },
        console.error,
      ),
    [sessionCode],
  );

  const { name, country, look } = self ?? {};
  useEffect(() => {
    const seat = uid && name && country ? ref(rtdb, `rooms/${sessionCode}/members/${uid}`) : null;
    // Take the seat again after every reconnect: the server cleared it on drop.
    const stop = onValue(ref(rtdb, '.info/connected'), (s) => {
      setOnline(s.val() === true);
      seatedRef.current = false;
      if (!seat || s.val() !== true) return;
      onDisconnect(seat).remove().catch(console.error);
      seatedRef.current = true;
      set(seat, { name, country, look: look ?? '', ...extraRef.current }).catch(console.error);
    });
    return () => {
      stop();
      if (seat) remove(seat).catch(console.error);
    };
  }, [sessionCode, uid, name, country, look]);

  function patch(p: { hand?: number; emo?: string; emoTs?: number; talkAt?: number; page?: number }) {
    if (!uid || !self) return;
    extraRef.current = { ...extraRef.current, ...p };
    // Not on the list yet: this goes along when the seat is taken.
    if (!seatedRef.current) return;
    update(ref(rtdb, `rooms/${sessionCode}/members/${uid}`), p).catch(console.error);
  }

  return {
    uid,
    state,
    active,
    members,
    seats,
    online,
    now,
    setHand: (up: boolean) => patch({ hand: up ? Date.now() + offsetRef.current : 0 }),
    setPage: (page: number) => patch({ page }),
    markTalk: () => patch({ talkAt: Date.now() + offsetRef.current }),
    sendEmo: (emo: string) => patch({ emo, emoTs: Date.now() + offsetRef.current }),
  };
}
