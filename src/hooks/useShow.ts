import { useEffect, useRef, useState } from 'react';
import { increment, onValue, ref, set } from 'firebase/database';
import { httpsCallable } from 'firebase/functions';
import { functions, rtdb } from '../lib/firebase';
import type { AskCard, ShowRecord } from '../../functions/src/show';

export interface ApprovedAsks {
  cards: AskCard[];
  /** Which slides they were made from (deckKey). */
  key: string;
}
export type ShowMove =
  | { kind: 'next'; step: number }
  | { kind: 'ask'; step: number; how: 'own' | 'read'; k: number }
  | { kind: 'stickers'; to: string; stickers: string[] };

/** Pair presentations: where each pair is, the approved questions, my feedback. */
export function useShow(code: string, uid: string | null, roomId: string | null, teacher: boolean) {
  const [talks, setTalks] = useState<Record<string, ShowRecord>>({});
  const [asks, setAsks] = useState<Record<string, ApprovedAsks>>({});
  const [report, setReport] = useState('');

  useEffect(() => {
    setTalks({});
    if (!teacher && !roomId) return;
    return onValue(
      ref(rtdb, `rooms/${code}/talks${teacher ? '' : `/${roomId}`}`),
      (s) => setTalks(!s.exists() ? {} : teacher ? s.val() : { [roomId!]: s.val() }),
      console.error,
    );
  }, [code, roomId, teacher]);

  useEffect(() => onValue(ref(rtdb, `rooms/${code}/cards`), (s) => setAsks(s.val() ?? {}), console.error), [code]);

  useEffect(() => {
    if (teacher || !uid) return;
    return onValue(ref(rtdb, `rooms/${code}/reports/${uid}/text`), (s) => setReport(typeof s.val() === 'string' ? s.val() : ''), console.error);
  }, [code, uid, teacher]);

  async function move(m: ShowMove) {
    try {
      await httpsCallable(functions, 'showTalk')({ code, ...m });
    } catch (err) {
      console.error(err);
    }
  }
  return { talks, asks, report, move };
}

/** Adds up how long I was heard. Only a number of seconds leaves the browser. */
export function useSaid(code: string, uid: string | null, talking: boolean) {
  const since = useRef(0); // 0 = silent now
  const total = useRef(0);
  const add = () => {
    if (since.current) total.current += (Date.now() - since.current) / 1000;
  };
  useEffect(() => {
    if (!talking) return;
    since.current = Date.now();
    return () => {
      add();
      since.current = 0;
    };
  }, [talking]);
  useEffect(() => {
    if (!uid) return;
    const save = () => {
      // Someone who talks on without a pause counts too.
      add();
      if (since.current) since.current = Date.now();
      const s = Math.floor(total.current);
      total.current -= s;
      if (s > 0) set(ref(rtdb, `rooms/${code}/said/${uid}`), increment(s)).catch(console.error);
    };
    const id = setInterval(save, 10_000);
    return () => {
      clearInterval(id);
      save();
    };
  }, [code, uid]);
}
