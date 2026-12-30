import { useState, type ReactNode } from 'react';
import { Emote, Face } from './People';
import DeviceCheck from './DeviceCheck';
import Icon, { type IconName } from '../Icon';
import type { ClassCountry, ClassState, Member } from '../../lib/classMode';
import type { DeckPage } from '../../lib/deck';
import { useI18n, type StringKey } from '../../lib/i18n';

/** First words in the other school's language: [to say, how to read it, meaning]. */
const HELLO: Record<'ko' | 'en', [string, string, string][]> = {
  ko: [
    ["Hi! I'm {name}. Nice to meet you!", '', '안녕! 나는 {name}. 만나서 반가워!'],
    ['What do you like to do?', '', '너는 뭐 하는 걸 좋아해?'],
    ['Can you say that again, please?', '', '다시 한번 말해 줄래?'],
    ['It was fun talking with you!', '', '너랑 이야기해서 재미있었어!'],
  ],
  en: [
    ['안녕! 만나서 반가워!', 'annyeong! mannaseo bangawo!', 'Hi! Nice to meet you!'],
    ['뭐 좋아해?', 'mwo joahae?', 'What do you like?'],
    ['다시 말해 줄래?', 'dasi malhae jullae?', 'Can you say that again?'],
    ['재미있었어. 고마워!', 'jaemiisseosseo. gomawo!', 'That was fun. Thank you!'],
  ],
};

/**
 * Where pupils arrive before class. No call is open yet, so nobody is seen or
 * heard and waiting uses no LiveKit minutes. The teacher's "gather" ends it.
 */
export default function WaitingRoom({ lesson, members, myUid, now, pages, onDeck }: {
  lesson: ClassState['lesson'];
  members: Member[];
  myUid: string;
  now: number;
  pages: DeckPage[];
  onDeck: () => void;
}) {
  const { t, lang } = useI18n();
  const [checked, setChecked] = useState(false);
  const [n, setN] = useState(0);
  const name = members.find((m) => m.uid === myUid)?.name ?? '';
  const [say, read, means] = HELLO[lang][n].map((s) => s.replace('{name}', name));

  return (
    <div className="flex-1 min-h-0 overflow-y-auto px-2 sm:px-4">
      <div className="min-h-full grid content-start wide:content-stretch gap-3 wide:grid-cols-[1.1fr_1fr]">
        <section className="min-w-0 flex flex-col gap-3 text-white">
          <div className="px-1 pt-2 short:pt-0">
            <h2 className="text-3xl sm:text-4xl xl:text-5xl tight:text-2xl font-extrabold text-balance">{name ? t('lounge.hello', { name }) : t('lounge.title')}</h2>
            <p role="status" className="mt-1.5 sm:text-xl tight:text-sm text-balance">{t('lounge.sub')}</p>
            {lesson && (
              <p className="mt-3 tight:mt-2 rounded-2xl bg-sun text-ink px-4 py-3 tight:py-1.5 leading-tight">
                <span className="block text-sm font-bold">{t('lesson.today')}</span>
                <b className="block text-2xl xl:text-3xl tight:text-lg text-balance">{lesson[lang]}</b>
                {lang === 'ko' && lesson.en !== lesson.ko && <span lang="en" className="block short:hidden mt-0.5 sm:text-lg tight:text-sm">{lesson.en}</span>}
              </p>
            )}
          </div>
          <div className="wide:flex-1 short:flex-none! grid grid-cols-2 gap-2 sm:gap-3">
            {(['KR', 'INTL'] as const).map((c) => <School key={c} country={c} members={members} myUid={myUid} now={now} />)}
          </div>
        </section>

        <section className="min-w-0 rounded-2xl bg-white p-4 sm:p-6 tight:p-3 flex flex-col">
          <h3 className="text-xl sm:text-2xl tight:text-lg font-extrabold">{t('lounge.todo')}</h3>
          <ul className="flex-1 mt-1 flex flex-col justify-evenly divide-y divide-ink/10">
            <Todo icon="cam" title={t('lounge.check')} done={checked}>
              <DeviceCheck onGood={() => setChecked(true)} />
            </Todo>
            <Todo icon="picture" title={t('lounge.deck')} done={pages.length > 0}>
              <div className="flex items-center gap-3">
                <button onClick={onDeck} className="min-h-12 px-5 rounded-xl bg-board text-white font-extrabold hover:bg-board-deep">{t('deck.button')}</button>
                <span className="text-sm text-ink/75">{pages.length ? t('tc.pages', { n: pages.length }) : t('lounge.deckSub')}</span>
              </div>
            </Todo>
            <Todo icon="talk" title={t('lounge.say')}>
              <div className="flex items-center gap-2">
                <div key={n} className="gc-slide flex-1 min-w-0 rounded-xl bg-floor px-3 py-2">
                  <p lang={lang === 'ko' ? 'en' : 'ko'} className="sm:text-lg font-extrabold leading-snug">{say}</p>
                  {read && <p className="text-sm">{read}</p>}
                  <p className="text-sm text-ink/75">{means}</p>
                </div>
                <button onClick={() => setN((n + 1) % HELLO[lang].length)} aria-label={t('lounge.nextSay')} title={t('lounge.nextSay')} className="shrink-0 w-12 h-12 grid place-items-center rounded-full bg-sun">
                  <Icon name="next" />
                </button>
              </div>
            </Todo>
          </ul>
        </section>
      </div>
    </div>
  );
}

function Todo({ icon, title, done, children }: { icon: IconName; title: string; done?: boolean; children: ReactNode }) {
  const { t } = useI18n();
  return (
    <li className="py-3 tight:py-2">
      <p className="mb-2 tight:mb-1.5 font-extrabold flex items-center gap-2">
        <Icon name={icon} size={22} /> <span className="flex-1">{title}</span>
        {done && <span className="gc-pop rounded-full bg-sun px-3 py-0.5 text-sm">{t('lounge.done')}</span>}
      </p>
      {children}
    </li>
  );
}

function School({ country, members, myUid, now }: { country: ClassCountry; members: Member[]; myUid: string; now: number }) {
  const { t } = useI18n();
  // Me first, so I can always find myself.
  const here = members.filter((m) => m.country === country).sort((a, b) => Number(b.uid === myUid) - Number(a.uid === myUid));
  return (
    <div className={`min-w-0 rounded-2xl p-2 sm:p-3 text-ink flex flex-col ${country === 'KR' ? 'bg-[#a8d0ff]' : 'bg-[#ffc4b3]'}`}>
      <p className="font-extrabold flex justify-between px-1">
        <span>{t(`class.country.${country}` as StringKey)}</span>
        <span className="tabular-nums">{t('lounge.count', { n: here.length })}</span>
      </p>
      {/* One scrolling row on phones; everyone standing together where there is room. */}
      <ul className="wide:flex-1 flex wide:flex-wrap wide:content-end wide:justify-center short:flex-nowrap! short:justify-start! gap-x-1 gap-y-3 pt-4 overflow-x-auto wide:overflow-visible short:overflow-x-auto!">
        {here.map((m) => (
          <li key={m.uid} className="gc-rise relative shrink-0 w-15 flex flex-col items-center">
            <Emote m={m} now={now} />
            <Face m={m} size={48} />
            <span className={`max-w-full truncate rounded-full px-2 text-xs leading-5 font-bold ${m.uid === myUid ? 'bg-sun' : 'bg-white'}`}>{m.name}</span>
          </li>
        ))}
        {!here.length && <li className="m-auto py-5 text-sm font-bold">{t('lounge.nobody')}</li>}
      </ul>
    </div>
  );
}
