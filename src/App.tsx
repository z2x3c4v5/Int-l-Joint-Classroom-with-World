import { lazy, useEffect, useState } from 'react';
import NicknameEntry, { type JoinPayload } from './components/NicknameEntry';
import { normaliseSessionCode } from './lib/session';

// Loaded after the entry form, which stays small on slow lines.
const ClassMode = lazy(() => import('./pages/ClassMode'));

// A page that reloads in the middle of class: this tab remembers who was here,
// so the buddy does not wait for a name to be typed again. Leaving forgets it,
// and opening the link afresh always asks: that may be the next pupil's turn.
const HERE_KEY = 'gc.here';
const HERE_MS = 2 * 60 * 60_000;
interface Here {
  info: JoinPayload;
  at: number;
}

function whoWasHere(): JoinPayload | null {
  try {
    const [nav] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
    if (nav?.type !== 'reload') return null;
    const { info, at } = JSON.parse(sessionStorage.getItem(HERE_KEY) ?? 'null') as Here;
    const link = new URLSearchParams(location.search).get('code');
    if (Date.now() - at > HERE_MS || (link && normaliseSessionCode(link) !== info.sessionCode)) return null;
    return info;
  } catch {
    return null;
  }
}

function remember(info: JoinPayload | null) {
  try {
    if (info) sessionStorage.setItem(HERE_KEY, JSON.stringify({ info, at: Date.now() } satisfies Here));
    else sessionStorage.removeItem(HERE_KEY);
  } catch {
    /* storage blocked: the name is typed again */
  }
}

export default function App() {
  const [info, setInfo] = useState<JoinPayload | null>(null);
  const [back, setBack] = useState(whoWasHere);

  useEffect(() => {
    if (!back) return;
    let gone = false;
    // A bad line must not keep a pupil on an empty page.
    const id = setTimeout(() => setBack(null), 8000);
    (async () => {
      const { ensureSignedIn, fetchSession } = await import('./lib/door');
      await ensureSignedIn();
      const session = await fetchSession(back.sessionCode);
      if (gone) return;
      if (session?.active) setInfo({ ...back, sessionTitle: session.title });
      else remember(null);
    })()
      .catch(console.error)
      .finally(() => !gone && setBack(null));
    return () => {
      gone = true;
      clearTimeout(id);
    };
  }, [back]);

  const enter = (next: JoinPayload | null) => {
    remember(next);
    setInfo(next);
  };
  const leave = () => enter(null);

  if (!info) return back ? <div className="min-h-dvh gc-hall" /> : <NicknameEntry onJoined={enter} />;
  return <ClassMode sessionCode={info.sessionCode} title={info.sessionTitle} name={info.nickname} country={info.country} onLeave={leave} />;
}
