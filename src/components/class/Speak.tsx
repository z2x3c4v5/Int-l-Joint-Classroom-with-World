import { useState } from 'react';
import type { Said } from './People';
import Icon from '../Icon';
import type { Member } from '../../lib/classMode';
import { useI18n } from '../../lib/i18n';
import { RESCUE } from '../../../functions/src/smalltalk';

/** How long a sent phrase stays on the friend's screen. */
const SAY_MS = 9000;
const canSpeak = typeof speechSynthesis !== 'undefined' && typeof SpeechSynthesisUtterance !== 'undefined';

/** Reads English aloud, slowly, with the voice built into the device: free, and nothing is sent anywhere. */
export function speak(en: string, lang: 'en-US' | 'ko-KR' = 'en-US'): Promise<void> {
  if (!canSpeak) return Promise.resolve();
  const u = new SpeechSynthesisUtterance(en.replace(/_+/g, ', '));
  u.lang = lang;
  u.rate = 0.8;
  const voice = speechSynthesis.getVoices().filter((v) => v.lang.slice(0, 2).toLowerCase() === lang.slice(0, 2));
  u.voice = voice.find((v) => /^en[-_]US/i.test(v.lang)) ?? voice[0] ?? null;
  speechSynthesis.cancel();
  // Some devices never say that they are finished, or have no voice at all.
  return new Promise((ok) => {
    const id = setTimeout(ok, 2000 + en.length * 120);
    u.onend = u.onerror = () => {
      clearTimeout(id);
      ok();
    };
    speechSynthesis.speak(u);
  });
}

/** For pupils who can't read or say the English yet. */
export function Listen({ en, small }: { en: string; small?: boolean }) {
  const { t, lang } = useI18n();
  if (!canSpeak || lang !== 'ko') return null;
  return (
    <button onClick={() => speak(en)} aria-label={t('say.listen')} title={t('say.listen')} className={`shrink-0 grid place-items-center rounded-full bg-board text-white hover:bg-board-deep active:scale-90 transition-transform ${small ? 'w-10 h-10 tight:w-8 tight:h-8' : 'w-11 h-11 tight:w-9 tight:h-9'}`}>
      <Icon name="sound" size={20} />
    </button>
  );
}

/** The rescue phrase this friend has just sent. */
export function saidBy(m: Member | undefined, now: number): Said | null {
  return m?.say !== undefined && m.sayTs && now - m.sayTs < SAY_MS ? RESCUE[m.say] ?? null : null;
}

/** "Quick phrases": tapped here, read by the friend. */
export function RescuePanel({ onSay, onClose }: { onSay: (k: number) => void; onClose: () => void }) {
  const { t, lang } = useI18n();
  const [sent, setSent] = useState<number | null>(null);
  const line = sent === null ? null : RESCUE[sent];
  return (
    <section aria-label={t('say.title')} className="gc-rise absolute z-20 inset-x-2 bottom-full mb-1 mx-auto max-w-2xl max-h-[62dvh] overflow-y-auto rounded-2xl bg-white text-ink shadow-2xl p-3 tight:p-2">
      <div className="flex items-center gap-2 mb-2 tight:mb-1">
        <p className="flex-1 font-extrabold sm:text-lg leading-snug">{t('say.title')} <span className="font-medium text-sm text-ink/70 short:hidden">{t('say.sub')}</span></p>
        <button onClick={onClose} className="min-h-10 px-3 rounded-lg font-bold bg-ink/8">{t('say.close')}</button>
      </div>
      {line && (
        <div role="status" key={sent} className="gc-pop mb-2 rounded-xl bg-sun/40 px-3 py-2 flex items-center gap-2">
          <p className="flex-1 leading-tight"><span className="block text-xs font-bold">{t('say.sent')}</span><b lang="en" className="sm:text-lg">{line.en}</b></p>
          <Listen en={line.en} small />
        </div>
      )}
      <ul className="grid grid-cols-2 short:grid-cols-4 gap-2 tight:gap-1.5">
        {RESCUE.slice(0, 8).map((r, k) => (
          <li key={r.en} className="grid">
            <button
              aria-pressed={k === sent}
              onClick={() => {
                setSent(k);
                onSay(k);
                if (lang === 'ko') void speak(r.en);
              }}
              className={`min-h-13 px-2.5 py-1.5 rounded-xl text-left flex items-center gap-2 leading-tight ${k === sent ? 'bg-sun' : 'bg-floor hover:bg-wall'}`}
            >
              <span aria-hidden className="text-xl">{r.e}</span>
              <span className="min-w-0"><b className="block text-sm sm:text-base">{lang === 'ko' ? r.ko : r.en}</b>{lang === 'ko' && <span lang="en" className="block text-xs text-ink/70 tight:hidden">{r.en}</span>}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
