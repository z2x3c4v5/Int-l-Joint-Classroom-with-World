import { useEffect, useRef, useState } from 'react';
import Meet from './Meet';
import type { ClassViewProps, Room } from './ClassView';
import { PersonTile } from './People';
import { Listen, saidBy, speak } from './Speak';
import { LeadNote } from './Lead';
import { LEAD_MS, useQuiet } from '../../hooks/useQuiet';
import Icon from '../Icon';
import { clock } from '../../lib/classMode';
import { useI18n } from '../../lib/i18n';
import { WORLD_TALK } from '../../../functions/src/world';
import { pickKey, pickOf, smallAt, smallCards, smallNumber, WHY } from '../../../functions/src/smalltalk';

/**
 * How every 1:1 ends, right after the talks or the question cards: easy
 * questions with answers to tap. The tapped sentence is read aloud here and
 * shown at the friend's, so a pupil without English can still take part.
 */
export default function SmallTalk(p: ClassViewProps & { room: Room }) {
  const { t, lang } = useI18n();
  const { state, now } = p;
  const { uids } = p.room;
  const member = (u: string) => p.members.find((m) => m.uid === u);
  const nameOf = (u: string) => member(u)?.name ?? t('class.away');
  const cards = smallCards(p.room.id, { lesson: state.lesson, slides: uids.map((u) => p.asks[u]?.small ?? []), world: WORLD_TALK ? state.world : null, presented: state.phase === 'show', at: state.startedAt });
  const at = smallAt(state.round, uids.map((u) => member(u)?.small));
  const card = cards[at % cards.length];
  const me = uids.includes(p.myUid);
  const friends = uids.filter((u) => u !== p.myUid);
  const chosen = (u: string) => pickOf(member(u)?.pick, state.round, at);
  const mine = me ? chosen(p.myUid) : null;
  const my = mine === null ? undefined : card.picks[mine];
  const same = mine === null ? [] : friends.filter((u) => chosen(u) === mine);
  // Three beats: ask → everyone answers → one more question. The last one starts by itself.
  const here = uids.filter((u) => member(u));
  const waitFor = here.filter((u) => chosen(u) === null);
  const all = here.length > 1 && !waitFor.length;
  const more = card.more ?? WHY;
  const first = here[at % Math.max(1, here.length)];
  const asksMore = here[(at + 1) % Math.max(1, here.length)];
  const turn = card.right === undefined ? 'How about you?' : 'What do you think?';
  const line = my && `${my.en} ${turn}`;
  const teacher = p.media[state.teacherUid];

  // From the talk straight on: a moment to breathe, then the first question is there.
  const [hello, setHello] = useState(me && at === 0 && mine === null);
  useEffect(() => {
    if (!hello) return;
    speak("Great job! Now, let's chat.");
    const id = setTimeout(() => setHello(false), 2800);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // My friend may press "next" a moment before I do: that is one step, not two.
  const since = useRef(0);
  const seen = useRef(at);
  useEffect(() => {
    if (seen.current !== at) since.current = Date.now();
    seen.current = at;
  }, [at]);
  const goOn = () => {
    if (Date.now() - since.current > 2500) p.onSmall(smallNumber(state.round, at + 1));
  };

  // Both keep the place, so nobody is thrown back when the one who pressed "next" drops out.
  const place = smallNumber(state.round, at);
  const behind = me && at > 0 && !!member(p.myUid) && member(p.myUid)?.small !== place;
  useEffect(() => {
    if (behind) p.onSmall(place);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [behind, place]);

  // In a silence: the sentence whose turn it is, out loud; after the answers the next question by itself.
  const quiet = useQuiet(`${at}${all}${mine}${hello}`, uids.some((u) => p.media[u]?.speaking), now);
  const lead = me && !hello && here.length > 1 && quiet >= LEAD_MS;
  const cue = all ? (asksMore === p.myUid ? more.q : more.a) : mine !== null ? line : first === p.myUid ? card.q : '';
  const moveOn = lead && all && quiet >= LEAD_MS * 2;
  useEffect(() => {
    if (moveOn) goOn();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moveOn]);

  const next = (className: string) => me && (
    <button onClick={goOn} className={`shrink-0 rounded-xl font-extrabold items-center justify-center gap-1.5 ${all || (my && here.length < 2) ? 'bg-board text-white' : 'bg-[#ececf0]'} ${className}`}>
      {t('small.next')} <Icon name="next" size={20} />
    </button>
  );

  const tile = (u: string) => {
    const k = chosen(u);
    return (
      <PersonTile
        key={u} member={member(u)} name={nameOf(u)} media={p.media[u]} isMe={u === p.myUid}
        says={u === p.myUid ? null : saidBy(member(u), now) ?? (k === null ? null : card.picks[k])}
      />
    );
  };

  return (
    <div className="relative flex-1 min-h-0">
      {hello && <Meet title={t('small.hello')} sub={t('small.helloSub')} people={uids.map((uid) => ({ uid, member: member(uid) }))} />}
      <div className="gc-talk h-full px-2 sm:px-4">
        <div className="relative min-w-0 min-h-0 grid grid-flow-col auto-cols-fr gap-2" style={{ gridArea: 'cams' }}>
          {friends.map(tile)}
          {teacher && <PersonTile name={t('class.teacher')} media={teacher} />}
          {me && <div className="absolute right-2 bottom-2 w-[24%] min-w-20 max-w-44 aspect-[4/3] grid rounded-2xl ring-4 ring-board">{tile(p.myUid)}</div>}
        </div>
        <section className="gc-letter min-w-0 min-h-0" style={{ gridArea: 'letter' }}>
          <div className="h-full overflow-y-auto bg-white rounded-lg p-3 sm:px-5 sm:py-4 tight:px-3 tight:py-1.5 flex flex-col gap-2.5 tight:gap-1.5">
            <div className="flex items-center justify-between gap-3 text-sm">
              <b className="truncate short:hidden flex items-center gap-1.5"><Icon name="talk" size={18} /> {t('small.title')}</b>
              {/* No height to spare on a phone held sideways. */}
              {next('hidden short:flex min-h-9 px-4')}
              <span className="font-extrabold tabular-nums whitespace-nowrap rounded-full px-3 py-1 bg-ink text-white">{now < state.endsAt ? `${t('class.timeLeft')} ${clock(state.endsAt - now)}` : t('small.until')}</span>
            </div>
            {lang === 'en' && friends.some((u) => member(u)?.country === 'KR') && <p className="tight:hidden text-sm sm:text-base text-ink/75">{t('class.slow')}</p>}
            <div key={at} className="gc-slide flex-1 flex flex-col justify-center gap-2.5 tight:gap-1.5">
              <div className="flex items-start gap-2">
                <div className="flex-1 min-w-0">
                  <p lang="en" className="text-xl sm:text-3xl tight:text-lg short:text-base font-extrabold leading-tight text-balance">{card.q}</p>
                  {lang === 'ko' && <p className={`mt-0.5 sm:text-lg tight:text-sm short:text-xs short:mt-0 text-ink/75 ${my ? 'short:hidden' : ''}`}>{card.ko}</p>}
                </div>
                <Listen en={card.q} />
              </div>
              <p role="status" className={`${all && card.fact ? 'short:hidden' : ''} self-start rounded-full bg-floor px-3 py-1 tight:py-0.5 text-sm sm:text-base tight:text-sm short:text-xs font-extrabold`}>
                {here.length < 2 ? t('class.alone')
                  : all ? t(asksMore === p.myUid ? 'small.moreMe' : 'small.moreFriend', { name: nameOf(asksMore) })
                  : mine !== null ? t('small.waitFor', { name: waitFor.map(nameOf).join(' & ') })
                  : t(first === p.myUid ? 'small.meFirst' : 'small.first', { name: nameOf(first) })}
              </p>
              {lead && (cue ? <LeadNote on en={cue} /> : <p role="status" className="gc-pop self-start rounded-full bg-sun px-3 py-1 text-sm font-extrabold">{t('lead.pick')}</p>)}
              {all ? (
                <div className="gc-rise flex flex-col gap-2.5 tight:gap-1.5">
                  <ul className="flex flex-wrap gap-1.5">
                    {here.map((u) => {
                      const x = card.picks[chosen(u)!];
                      return x && (
                        <li key={u} className={`rounded-xl px-3 py-1.5 short:py-0.5 font-bold ${u === p.myUid ? 'bg-sun' : 'bg-floor'}`}>
                          <span aria-hidden>{x.e}</span> {nameOf(u)}<span lang="en" className={card.right === undefined ? 'short:hidden' : 'max-sm:hidden short:hidden'}>: {x.en}</span>{lang === 'ko' && <span className="text-sm font-medium text-ink/75 max-sm:hidden short:hidden"> {x.ko}</span>}{card.right !== undefined && (card.right === chosen(u) ? ' ⭕' : ' ❌')}
                        </li>
                      );
                    })}
                  </ul>
                  {card.fact ? (
                    <p className="rounded-xl bg-ink text-white px-3 py-2 tight:py-1 font-bold sm:text-lg tight:text-sm short:text-xs">{card.fact[lang]}{card.fact.by === 'sample' ? <span className="ml-2 text-xs font-medium opacity-80">({t('small.sample')})</span> : card.fact.by && <a href="https://open-meteo.com/" target="_blank" rel="noreferrer" className="ml-2 text-xs font-medium underline opacity-80">{card.fact.by}</a>}</p>
                  ) : same.length > 0 && <p className="font-extrabold short:hidden">🙌 {t('small.same', { name: same.map(nameOf).join(' & ') })}</p>}
                  <div className="rounded-xl bg-sun/40 px-3 py-2 tight:py-1 flex items-center gap-2">
                    <p className="flex-1 leading-tight">
                      <b lang="en" className="block text-xl sm:text-2xl tight:text-base">{more.q}</b>
                      {lang === 'ko' && <span className="block text-sm short:text-xs text-ink/75">{more.ko}</span>}
                      <span lang="en" className="block mt-1 short:mt-0 font-bold text-board sm:text-lg tight:text-sm">→ {more.a}</span>
                    </p>
                    <Listen en={more.q} small />
                  </div>
                </div>
              ) : (
                <>
              <ul className={`grid grid-cols-3 lg:grid-cols-2 xl:grid-cols-3 gap-1.5 sm:gap-2 short:gap-1.5 ${lang === 'ko' ? '' : 'short:grid-cols-2'}`}>
                {card.picks.map((x, k) => {
                  const by = friends.filter((u) => chosen(u) === k);
                  return (
                    <li key={x.en} className="grid relative">
                      <button
                        disabled={!me}
                        aria-pressed={k === mine}
                        onClick={() => {
                          p.onPick(pickKey(state.round, at, k), smallNumber(state.round, at));
                          if (lang === 'ko') speak(`${x.en} ${turn}`);
                        }}
                        className={`min-h-15 sm:min-h-18 tight:min-h-11 short:min-h-8 px-1.5 py-1 short:py-0 rounded-xl font-bold text-sm sm:text-base tight:text-sm short:text-xs leading-tight flex flex-col short:flex-row items-center justify-center gap-0.5 short:gap-1 text-center ${k === mine ? 'bg-sun' : by.length ? 'bg-sun/35' : 'bg-floor enabled:hover:bg-wall'}`}
                      >
                        <span aria-hidden className="text-xl sm:text-2xl short:text-lg leading-none">{x.e}</span>
                        <span lang={lang}>{lang === 'ko' ? x.ko : x.en}</span>
                      </button>
                      {by.length > 0 && <span className="gc-pop absolute -top-1.5 short:-top-3 right-1 max-w-[85%] truncate rounded-full bg-intl text-white px-2 text-xs font-bold leading-5">{by.map(nameOf).join(' & ')}</span>}
                    </li>
                  );
                })}
              </ul>
              {line && (
                <div role="status" key={mine} className="gc-rise rounded-xl bg-sun/40 px-3 py-2 tight:py-1 flex items-center gap-2">
                  <p className="flex-1 leading-tight">
                    <span className="block text-xs sm:text-sm font-bold text-ink/75">{t('small.repeat')}</span>
                    <b lang="en" className="sm:text-xl tight:text-sm">{line}</b>
                  </p>
                  <Listen en={line} small />
                </div>
              )}
                </>
              )}
            </div>
            {next('flex short:hidden sticky bottom-0 ring-4 ring-white min-h-12 tight:min-h-10')}
          </div>
        </section>
      </div>
    </div>
  );
}
