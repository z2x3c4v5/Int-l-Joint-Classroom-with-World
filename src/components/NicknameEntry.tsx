import { useEffect, useRef, useState } from 'react';
import { isValidSessionCode, normaliseSessionCode } from '../lib/session';
import type { ClassCountry } from '../lib/classMode';
import Sky from './Sky';
import { LangToggle, useI18n } from '../lib/i18n';

export interface JoinPayload {
  nickname: string;
  sessionCode: string;
  sessionTitle: string;
  country: ClassCountry;
}

interface Props {
  onJoined: (info: JoinPayload) => void;
}

// Who used this tablet last. Never shown: every pupil types their own name.
const NAME_KEY = 'gc.name';
const sameName = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

export default function NicknameEntry({ onJoined }: Props) {
  const { t, inKorea } = useI18n();
  const [code, setCode] = useState('');
  const [nickname, setNickname] = useState('');
  // Preselected from the visitor's IP; a tap overrides it.
  const [picked, setCountry] = useState<ClassCountry | null>(null);
  const country: ClassCountry = picked ?? (inKorea ? 'KR' : 'INTL');
  const [found, setFound] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const nameRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const p = new URLSearchParams(location.search).get('code');
    if (p) setCode(normaliseSessionCode(p));
  }, []);

  // Look the class up as soon as the code looks valid.
  useEffect(() => {
    const cleanCode = normaliseSessionCode(code);
    if (!isValidSessionCode(cleanCode)) {
      setFound(false);
      return;
    }
    let cancelled = false;
    let id: ReturnType<typeof setTimeout>;
    async function look(tries: number) {
      try {
        const { ensureSignedIn, fetchSession } = await import('../lib/door');
        await ensureSignedIn();
        const s = await fetchSession(cleanCode);
        if (cancelled) return;
        setFound(!!s);
        // Here before the teacher has opened the class: look again.
        if (!s) id = setTimeout(() => void look(0), 5000);
      } catch {
        if (cancelled) return;
        setFound(false);
        // Shaky school Wi-Fi: keep trying, or the class is never found.
        id = setTimeout(() => void look(tries + 1), Math.min(10_000, 1000 * 2 ** tries));
      }
    }
    id = setTimeout(() => void look(0), 300);
    return () => {
      cancelled = true;
      clearTimeout(id);
    };
  }, [code]);

  // Fetch the classroom while they are still typing their name.
  useEffect(() => {
    if (found) void import('../pages/ClassMode').catch(() => {});
  }, [found]);

  async function handleJoin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const cleanCode = normaliseSessionCode(code);
    const cleanName = nickname.trim();
    if (!isValidSessionCode(cleanCode)) {
      setError(t('entry.errCode'));
      return;
    }
    if (cleanName.length < 2 || cleanName.length > 16) {
      setError(t('entry.errName'));
      nameRef.current?.focus();
      return;
    }
    setBusy(true);
    try {
      const { ensureSignedIn, fetchSession, newPerson, signInWithNickname } = await import('../lib/door');
      await ensureSignedIn();
      const session = await fetchSession(cleanCode);
      if (!session) {
        setError(t('entry.errNoClass'));
        setBusy(false);
        return;
      }
      if (!session.active) {
        setError(t('entry.errClosed'));
        setBusy(false);
        return;
      }
      // A shared tablet: the next pupil must not get the last one's slides and feedback.
      let last: string | null = null;
      try {
        last = localStorage.getItem(NAME_KEY);
      } catch {
        /* storage blocked */
      }
      if (last && !sameName(last, cleanName)) await newPerson();
      await signInWithNickname(cleanName);
      try {
        localStorage.setItem(NAME_KEY, cleanName);
      } catch {
        /* storage blocked */
      }
      onJoined({
        nickname: cleanName,
        sessionCode: cleanCode,
        sessionTitle: session.title,
        country,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to join.');
      setBusy(false);
    }
  }

  const field =
    'mt-1.5 w-full h-14 px-4 rounded-xl bg-white border-2 border-ink/20 focus:border-board outline-none text-lg placeholder:text-ink/40';

  return (
    <div className="min-h-dvh relative gc-hall text-ink break-keep flex items-center justify-center p-4 sm:p-8">
      <Sky />
      <LangToggle className="absolute top-4 right-4 z-10" />
      <form
        onSubmit={handleJoin}
        className="gc-rise w-full max-w-xl mt-12 md:mt-0 relative bg-white rounded-3xl p-2"
      >
        <div className="p-5 sm:p-8 flex flex-col gap-4 sm:gap-5">
          <div>
            <h1 className="text-3xl sm:text-4xl font-extrabold leading-tight text-balance">{t('entry.title')}</h1>
            <p className="mt-1.5 text-ink/75">{t('entry.sub')}</p>
          </div>

          <label className="block">
            <span className="font-bold">{t('entry.code')}</span>
            <input
              type="text"
              autoCapitalize="characters"
              autoComplete="off"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="DEOKCHEON-1"
              className={`${field} font-bold tracking-wider`}
              disabled={busy}
            />
            {found && (
              <span className="mt-1.5 inline-block text-sm font-bold text-board">
                {t('class.found')}
              </span>
            )}
          </label>

          <label className="block">
            <span className="font-bold">{t('entry.name')}</span>
            <input
              ref={nameRef}
              type="text"
              autoComplete="off"
              maxLength={16}
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              placeholder={t('entry.namePh')}
              className={field}
              disabled={busy}
            />
          </label>

          {found && (
            <fieldset>
              <legend className="font-bold">{t('entry.from')}</legend>
              <div className="mt-1.5 grid grid-cols-2 gap-2">
                {(['KR', 'INTL'] as const).map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-pressed={country === c}
                    onClick={() => setCountry(c)}
                    className={`h-14 rounded-xl font-bold text-lg border-2 ${
                      country !== c
                        ? 'bg-white border-ink/20 hover:border-ink/50'
                        : c === 'KR'
                          ? 'bg-kr border-kr text-white'
                          : 'bg-intl border-intl text-white'
                    }`}
                  >
                    {c === 'KR' ? t('entry.korea') : t('entry.overseas')}
                  </button>
                ))}
              </div>
            </fieldset>
          )}

          {error && <p role="alert" className="text-intl font-bold">{error}</p>}

          <button
            type="submit"
            disabled={busy}
            className="mt-auto w-full h-16 rounded-xl bg-sun hover:brightness-95 active:translate-y-0.5 disabled:opacity-50 font-extrabold text-xl"
          >
            {busy ? t('entry.joining') : t('class.join')}
          </button>
          <p className="text-sm text-ink/70 text-center text-balance">{t('class.note')}</p>
        </div>
      </form>
    </div>
  );
}
