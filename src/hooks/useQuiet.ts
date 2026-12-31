import { useRef } from 'react';

/** Silence for this long means: help. Pupils who are talking never see any of it. */
export const LEAD_MS = 12_000;

/** How long nobody in the room has spoken; starts again whenever `key` changes. */
export function useQuiet(key: string, speaking: boolean, now: number): number {
  const last = useRef({ key: '', at: 0 });
  if (last.current.key !== key || speaking) last.current = { key, at: now };
  return now - last.current.at;
}
