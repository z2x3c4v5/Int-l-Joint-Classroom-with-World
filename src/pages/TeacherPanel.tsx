import Sky from '../components/Sky';
import { Suspense, lazy, useEffect, useState } from 'react';
import { collection, onSnapshot, orderBy, query } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { db, ensureSignedIn, functions } from '../lib/firebase';
import { isValidSessionCode, normaliseSessionCode } from '../lib/session';
import { LangToggle, useI18n, type StringKey } from '../lib/i18n';

const ClassMode = lazy(() => import('./ClassMode'));

const MODE_LABEL = { class: 'teacher.modeClass', free: 'teacher.modeFree', match: 'teacher.modeMatch' } as const;
const MODE_SUB = { class: 'teacher.modeClassSub', free: 'teacher.modeFreeSub', match: 'teacher.modeMatchSub' } as const;

/** Easy to read out loud: no 0/O or 1/I. */
function randomCode() {
  const pick = (from: string, n: number) => Array.from({ length: n }, () => from[Math.floor(Math.random() * from.length)]).join('');
  return `${pick('ABCDEFGHJKLMNPQRSTUVWXYZ', 4)}-${pick('23456789', 3)}`;
}

interface SessionRow {
  id: string;
  title?: string;
  active?: boolean;
  mode?: 'class' | 'free' | 'match';
  createdAt?: { toMillis(): number };
}

interface ObjectDoc {
  id: string;
  type?: 'image' | 'slides';
  imageUrl?: string;
  slidesUrl?: string;
  ownerName?: string;
  status?: 'pending' | 'approved' | 'rejected';
  updatedAt?: { toMillis(): number };
}

export default function TeacherPanel() {
  const { t } = useI18n();
  const [passcode, setPasscode] = useState('');
  const [unlocked, setUnlocked] = useState(false);
  const [sessions, setSessions] = useState<SessionRow[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [docs, setDocs] = useState<ObjectDoc[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [live, setLive] = useState(false);

  // New-session form
  const [newCode, setNewCode] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [topic, setTopic] = useState('');
  const [topicEn, setTopicEn] = useState('');
  const [newMode, setNewMode] = useState<'class' | 'free' | 'match'>('class');

  useEffect(() => {
    if (!unlocked) return;
    // Subscribe only after sign-in lands — the rules reject anonymous reads.
    let unsub: (() => void) | undefined;
    let cancelled = false;
    ensureSignedIn()
      .then(() => {
        if (cancelled) return;
        const q = query(collection(db, 'sessions'), orderBy('createdAt', 'desc'));
        unsub = onSnapshot(q, (snap) => {
          setSessions(snap.docs.map((d) => ({ ...(d.data() as SessionRow), id: d.id })));
          // Open on the latest class instead of an empty page.
          setSelected((cur) => cur ?? snap.docs[0]?.id ?? null);
        });
      })
      .catch(console.error);
    return () => {
      cancelled = true;
      unsub?.();
    };
  }, [unlocked]);

  useEffect(() => {
    if (!unlocked || !selected) {
      setDocs([]);
      return;
    }
    const q = query(collection(db, 'sessions', selected, 'objects'), orderBy('updatedAt', 'desc'));
    return onSnapshot(q, (snap) =>
      setDocs(snap.docs.map((d) => ({ ...(d.data() as ObjectDoc), id: d.id }))),
    );
  }, [unlocked, selected]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const code = normaliseSessionCode(newCode) || randomCode();
    if (!isValidSessionCode(code)) return setError(t('teacher.errCode'));
    setBusy(true);
    try {
      await ensureSignedIn(); // a quick typist is ahead of the sign-in
      await httpsCallable(functions, 'createSession')({
        code,
        ...(newMode === 'class' ? { topic: topic.trim(), topicEn: topicEn.trim() } : { title: newTitle }),
        mode: newMode,
        passcode,
      });
      // The AI writes questions about the topic in the background; plain ones are there already.
      if (newMode === 'class' && (topic + topicEn).trim()) {
        httpsCallable(functions, 'teacherAi', { timeout: 65_000 })({ code, passcode, kind: 'lesson' }).catch(console.error);
      }
      setTopic('');
      setTopicEn('');
      setNewCode('');
      setNewTitle('');
      setSelected(code);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Create failed.');
    } finally {
      setBusy(false);
    }
  }

  async function toggleActive(code: string, active: boolean) {
    try {
      await httpsCallable(functions, 'setSessionActive')({ code, active, passcode });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed.');
    }
  }
  async function moderate(objectId: string, status: 'approved' | 'rejected') {
    if (!selected) return;
    await httpsCallable(functions, 'moderateObject')({ code: selected, objectId, status, passcode });
  }

  function studentUrl(code: string) {
    return `${window.location.origin}/?code=${encodeURIComponent(code)}`;
  }

  const field = 'w-full h-12 px-3 rounded-xl bg-white border-2 border-ink/20 focus:border-board outline-none';

  if (!unlocked) {
    return (
      <div className="min-h-dvh relative gc-hall text-ink break-keep flex items-center justify-center p-4">
        <Sky />
        <LangToggle className="absolute top-4 right-4 z-10" />
        <form
          className="gc-rise relative w-full max-w-sm bg-white text-ink rounded-3xl p-6 sm:p-8"
          onSubmit={(e) => {
            e.preventDefault();
            setUnlocked(true);
          }}
        >
          <h1 className="text-3xl font-extrabold mb-5">{t('teacher.title')}</h1>
          <label htmlFor="teacher-pass" className="font-bold">{t('teacher.passcode')}</label>
          <input
            id="teacher-pass"
            type="password"
            value={passcode}
            onChange={(e) => setPasscode(e.target.value)}
            className={`${field} mt-1.5 mb-4 text-ink`}
            autoFocus
          />
          <button disabled={!passcode} className="w-full h-14 rounded-xl bg-sun text-ink hover:brightness-95 disabled:opacity-50 font-extrabold text-lg">
            {t('teacher.unlock')}
          </button>
        </form>
      </div>
    );
  }

  const current = sessions.find((s) => s.id === selected);

  if (live && selected) {
    return (
      <Suspense fallback={null}>
        <ClassMode
          sessionCode={selected}
          title={current?.title ?? selected}
          name={t('class.teacher')}
          passcode={passcode}
          onLeave={() => setLive(false)}
        />
      </Suspense>
    );
  }

  const plain = 'h-12 px-4 rounded-xl font-bold bg-ink/8 hover:bg-ink/15';

  return (
    <div className="min-h-dvh bg-floor text-ink break-keep">
      <header className="h-14 px-4 sm:px-6 bg-board text-white flex items-center justify-between">
        <h1 className="font-extrabold text-lg">{t('teacher.title')}</h1>
        <LangToggle className="shadow-none" />
      </header>
      {error && <p role="alert" className="bg-intl text-white font-bold text-center px-4 py-2">{error}</p>}

      <div className="max-w-6xl mx-auto p-4 sm:p-6 grid gap-6 lg:grid-cols-[1fr_21rem] items-start">
        <main className="space-y-6 min-w-0">
          {selected ? (
            <>
              <section className="bg-board text-white rounded-3xl p-5 sm:p-8">
                <h2 className="text-2xl sm:text-3xl font-extrabold text-balance">{current?.title && current.title !== selected ? current.title : t(MODE_LABEL[current?.mode ?? 'free'])}</h2>
                <p className="mt-1 text-white/80">
                  {t(MODE_LABEL[current?.mode ?? 'free'])} · {current?.active ? t('teacher.live') : t('teacher.closed')}
                </p>
                <div className="mt-6 grid gap-6 sm:grid-cols-[1fr_auto] items-end">
                  <div className="min-w-0">
                    <p className="font-bold text-white/80">{t('teacher.shareCode')}</p>
                    <p className="text-4xl sm:text-5xl font-extrabold tracking-wide break-all">{selected}</p>
                    <a href={studentUrl(selected)} target="_blank" rel="noreferrer" className="text-sm underline break-all text-white/80">
                      {studentUrl(selected)}
                    </a>
                  </div>
                  {current?.mode === 'class' && current.active && (
                    <button onClick={() => setLive(true)} className="h-16 px-8 rounded-xl bg-sun hover:brightness-95 text-ink text-xl font-extrabold">
                      {t('class.t.run')}
                    </button>
                  )}
                </div>
                <div className="mt-5 flex flex-wrap gap-2">
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(studentUrl(selected)).then(() => {
                        setCopied(true);
                        setTimeout(() => setCopied(false), 1500);
                      });
                    }}
                    className="h-12 px-4 rounded-xl font-bold bg-white text-ink hover:bg-wall"
                  >
                    {copied ? t('teacher.copied') : t('teacher.copy')}
                  </button>
                  <button onClick={() => toggleActive(selected, !current?.active)} className="h-12 px-4 rounded-xl font-bold bg-white/15 hover:bg-white/25">
                    {current?.active ? t('teacher.closeSession') : t('teacher.openSession')}
                  </button>
                </div>
              </section>

              <section>
                <h3 className="text-xl font-extrabold mb-3">{t('teacher.queue')}</h3>
                {docs.length === 0 && <p className="text-ink/75">{t('teacher.noUploads')}</p>}
                <ul className="grid gap-4 grid-cols-[repeat(auto-fill,minmax(220px,1fr))]">
                  {docs.map((d) => (
                    <li key={d.id} className="bg-white border-2 border-ink/10 rounded-xl overflow-hidden">
                      {d.type === 'slides' && d.slidesUrl ? (
                        <iframe
                          src={d.slidesUrl}
                          title={d.id}
                          className="w-full h-40 bg-black"
                          sandbox="allow-scripts allow-same-origin allow-popups"
                          referrerPolicy="no-referrer"
                        />
                      ) : d.imageUrl ? (
                        <img src={d.imageUrl} alt="" className="w-full h-40 object-contain bg-ink" />
                      ) : (
                        <div className="h-40 grid place-items-center">{t('teacher.empty')}</div>
                      )}
                      <div className="p-3">
                        <div className="flex items-center justify-between gap-2 font-bold">
                          <span className="truncate">{t('board.by', { name: d.ownerName ?? '?' })}</span>
                          <span
                            className={`text-sm rounded px-2 shrink-0 ${
                              d.status === 'approved' ? 'bg-board text-white' : d.status === 'rejected' ? 'bg-intl text-white' : 'bg-sun'
                            }`}
                          >
                            {t(`teacher.st.${d.status ?? 'pending'}` as StringKey)}
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-2 mt-3">
                          <button disabled={d.status === 'approved'} onClick={() => moderate(d.id, 'approved')} className={`${plain} disabled:opacity-40`}>
                            {t('teacher.approve')}
                          </button>
                          <button disabled={d.status === 'rejected'} onClick={() => moderate(d.id, 'rejected')} className={`${plain} disabled:opacity-40`}>
                            {t('teacher.reject')}
                          </button>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            </>
          ) : (
            <p className="text-lg bg-white border-2 border-ink/10 rounded-2xl p-6">{t('teacher.none')}</p>
          )}
        </main>

        <aside className="space-y-6 min-w-0">
          <form onSubmit={handleCreate} className="bg-white border-2 border-ink/10 rounded-2xl p-4 space-y-3">
            <h2 className="text-xl font-extrabold">{t('teacher.new')}</h2>
            {newMode === 'class' ? (
              <fieldset className="space-y-2">
                <legend className="font-bold mb-1.5">{t('lesson.ask')}</legend>
                <input type="text" aria-label={t('lesson.ko')} value={topic} maxLength={60} onChange={(e) => setTopic(e.target.value)} placeholder={t('lesson.koPh')} className={field} />
                <input type="text" aria-label={t('lesson.en')} value={topicEn} maxLength={60} onChange={(e) => setTopicEn(e.target.value)} placeholder={t('lesson.enPh')} className={field} />
              </fieldset>
            ) : (
              <input
                type="text"
                aria-label={t('teacher.titlePh')}
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder={t('teacher.titlePh')}
                className={field}
              />
            )}
            <input
              type="text"
              aria-label={t('teacher.codePh')}
              value={newCode}
              onChange={(e) => setNewCode(e.target.value.toUpperCase())}
              placeholder={t('teacher.codePh')}
              className={field}
            />
            <div className="space-y-1.5">
              {(['class', 'free', 'match'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  aria-pressed={newMode === m}
                  onClick={() => setNewMode(m)}
                  className={`w-full text-left px-3 py-2 rounded-xl ${newMode === m ? 'bg-board text-white' : 'bg-ink/8 hover:bg-ink/15'}`}
                >
                  <span className="block font-bold">{t(MODE_LABEL[m])}</span>
                  <span className="block text-sm opacity-85">{t(MODE_SUB[m])}</span>
                </button>
              ))}
            </div>
            <button disabled={busy} className="w-full h-12 rounded-xl bg-sun hover:brightness-95 disabled:opacity-40 font-extrabold">
              {busy ? '…' : t('teacher.create')}
            </button>
          </form>

          {sessions.length > 0 && (
            <nav aria-label={t('teacher.sessions')}>
              <h2 className="text-xl font-extrabold mb-2">{t('teacher.sessions')}</h2>
              <ul className="space-y-1.5 max-h-[50vh] overflow-y-auto">
                {sessions.map((x) => (
                  <li key={x.id}>
                    <button
                      onClick={() => setSelected(x.id)}
                      aria-current={selected === x.id}
                      className={`w-full text-left px-3 py-2.5 rounded-xl border-2 ${selected === x.id ? 'bg-white border-board' : 'bg-white/60 border-transparent hover:bg-white'}`}
                    >
                      <span className="flex justify-between gap-2 font-bold">
                        <span className="truncate">{x.title ?? x.id}</span>
                        <span className={`text-sm shrink-0 ${x.active ? 'text-board' : 'text-ink/60'}`}>
                          {x.active ? t('teacher.live') : t('teacher.closed')}
                        </span>
                      </span>
                      <span className="block text-sm text-ink/70 truncate">{x.id} · {t(MODE_LABEL[x.mode ?? 'free'])}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </nav>
          )}
        </aside>
      </div>
    </div>
  );
}
