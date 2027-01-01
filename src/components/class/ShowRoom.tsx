import { useEffect, useState, type ReactNode } from 'react';
import type { ClassViewProps, Room } from './ClassView';
import { PersonTile } from './People';
import { SlideView } from './Stage';
import Meet from './Meet';
import SmallTalk from './SmallTalk';
import { Listen, saidBy, speak } from './Speak';
import { LeadNote, Say } from './Lead';
import { LEAD_MS, useQuiet } from '../../hooks/useQuiet';
import { askPhrases, phraseAsks, REACT, RESCUE } from '../../../functions/src/smalltalk';
import Icon, { type IconName } from '../Icon';
import { clock } from '../../lib/classMode';
import { deckKey, visiblePages } from '../../lib/deck';
import { useI18n } from '../../lib/i18n';
import { BASIC_ASKS, CUE_MS, MEET_MS, MIN_ASKS, STICKERS, STICKER_MS, askedAt, askedCount, chatting, lastStep, liveStep, mayEnd, sayOn, turnOf, whoEnds, type Line } from '../../../functions/src/show';

const BIG = 'min-h-13 px-4 py-2 rounded-xl font-extrabold flex items-center justify-center gap-2 disabled:opacity-50';
export const STICKER_ICON: Record<(typeof STICKERS)[number], IconName> = { clear: 'sound', fun: 'heart', new: 'spark' };

/** How a question can begin. */
const STARTS = [
  { en: 'What is ___?', ko: '~은 뭐야?' },
  { en: 'Why ___?', ko: '왜 ~해?' },
  { en: 'Do you like ___?', ko: '~ 좋아해?' },
  { en: 'Can I ___?', ko: '내가 ~해도 돼?' },
];
/** For whoever has to answer and did not catch the question. */
const ASK_AGAIN = [0, 1, 2] as const;

/** Pupils present to their partner; the letter says whose turn it is and what to do. */
export default function ShowRoom(p: ClassViewProps & { room: Room }) {
  const { t, lang } = useI18n();
  const rec = p.talks[p.room.id];
  const [busy, setBusy] = useState(false);
  const me = p.myUid;
  const inRoom = p.room.uids.includes(me);
  const live = rec ? liveStep(rec, p.now) : null;
  const step = live?.step ?? -1;
  // A tap belongs to the step it was made in.
  useEffect(() => setBusy(false), [step]);
  // Stickers, then small talk by itself. The last sticker is seen for a moment first.
  const finished = !!rec && step >= lastStep(rec);
  const over = !!rec && chatting(rec, p.now);
  const [chat, setChat] = useState(over);
  useEffect(() => {
    const id = setTimeout(() => setChat(over), over ? 1200 : 0);
    return () => clearTimeout(id);
  }, [over]);

  // The host: who my friend is, who starts, and "start now" for every speaker. Nobody has to decide or ask.
  const opening = !!rec && step === 0 && p.now < rec.from;
  const now1 = rec && !finished && step >= 0 ? turnOf(rec, step) : null;
  const speaker = now1?.kind === 'talk' ? now1.presenter : '';
  const cue = !!speaker && (opening ? rec!.from - p.now < MEET_MS - 3000 : step > 0 && p.now - live!.from < CUE_MS);
  useEffect(() => {
    if (cue && inRoom) speak(speaker !== me ? 'Now, listen to your friend.' : step ? "It's your turn. Please start your presentation!" : 'You go first. Please start your presentation!');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cue, speaker]);

  // Nobody has to know what to do in a silence: the room goes on by itself.
  const asked = rec && now1?.kind === 'ask' ? askedAt(rec, step) : [];
  const quiet = useQuiet(`${step}-${asked.length}`, cue || opening || (rec?.order ?? []).some((u) => p.media[u]?.speaking), p.now);
  const lead = inRoom && quiet >= LEAD_MS;
  // The list of questions, or the one I am asking right now.
  const [list, setList] = useState(true);
  useEffect(() => setList(true), [step]);
  const pick = (how: 'own' | 'read', k: number) => {
    setList(false);
    void p.onShow({ kind: 'ask', step, how, k });
  };
  const undecided = lead && now1?.kind === 'ask' && now1.listeners[0] === me && !asked.length;
  useEffect(() => {
    if (undecided) pick('read', 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [undecided]);

  const member = (uid: string) => p.members.find((m) => m.uid === uid);
  const slow = lang === 'en' && !!rec?.order.some((u) => u !== me && rec.people[u]?.country === 'KR');
  const nameOf = (uid: string) => member(uid)?.name ?? rec?.people[uid]?.name ?? t('class.away');
  const tile = (uid: string, className = '') => (
    <PersonTile key={uid} member={member(uid)} name={nameOf(uid)} media={p.media[uid]} isMe={uid === me} says={uid === me ? null : saidBy(member(uid), p.now)} className={className} />
  );
  const teacher = p.media[p.state.teacherUid] ? <PersonTile key="teacher" name={t('class.teacher')} media={p.media[p.state.teacherUid]} /> : null;
  if (!rec || !live) return <p className="m-auto text-white text-xl font-bold">{t('show.wait')}</p>;

  if (finished && chat) return <SmallTalk {...p} />;

  const turn = turnOf(rec, step);
  const presenter = turn.kind === 'stickers' ? '' : turn.presenter;
  const pages = visiblePages(p.decks[presenter]);
  const page = Math.min(pages.length - 1, Math.max(0, member(presenter)?.page ?? 0));
  const facesOnly = turn.kind === 'stickers' || !pages.length;
  const act = async (m: Parameters<typeof p.onShow>[0]) => {
    setBusy(true);
    await p.onShow(m);
    setBusy(false);
  };
  const next = (label: string, tone = 'bg-board text-white') => (
    <button disabled={busy} onClick={() => void act({ kind: 'next', step })} className={`${BIG} ${tone}`}>{label} <Icon name="next" size={20} /></button>
  );
  const friends = rec.order.filter((u) => u !== me);
  /** Short things to say with one tap; they also appear on the friend's screen. */
  const phrases = (list: readonly number[], label: string) => (
    <ul aria-label={label} className="flex flex-wrap gap-1.5 short:hidden">
      {list.map((k) => (
        <li key={k}>
          <button title={RESCUE[k][lang]} onClick={() => { p.onSay(k); if (lang === 'ko') void speak(RESCUE[k].en); }} className="min-h-10 px-3 rounded-full bg-ink/8 hover:bg-ink/15 text-sm font-bold flex items-center gap-1.5">
            <span aria-hidden>{RESCUE[k].e}</span> <span lang={lang}>{RESCUE[k][lang]}</span>
          </button>
        </li>
      ))}
    </ul>
  );
  const wrap = p.now >= live.until;
  // Question time is about this talk until enough was asked; then the next speaker begins.
  const ender = whoEnds(rec, step);
  const lastAsk = step === lastStep(rec) - 1;
  const goOn = (hint?: string) => !mayEnd(rec, step, p.now)
    ? <p className="self-center text-center font-extrabold tabular-nums tight:text-sm">{t('show.count', { n: askedCount(rec, step), total: MIN_ASKS })}</p>
    : ender === me && inRoom
      ? <div className={`min-w-0 grid gap-1 rounded-2xl ${lead ? 'gc-pop' : ''}`}>{next(t(lastAsk ? 'show.answered' : 'show.myTurn'))}{hint && <span className="tight:hidden text-center text-sm text-ink/75">{hint}</span>}</div>
      : <p className="self-center text-center text-sm font-bold text-ink/75">{t(lastAsk ? 'show.waitAnswer' : 'show.waitNext', { name: nameOf(ender) })}</p>;

  const ask = asked[asked.length - 1];
  // Only what the AI made of the very slides on screen.
  const made = pages.length && p.asks[presenter]?.key === deckKey(pages) ? p.asks[presenter] : null;
  const byAi = !!made?.cards.length;
  // Without the AI: today's expressions first, then questions that fit anything.
  const cards = byAi ? made!.cards : [...phraseAsks(p.state.lesson), ...BASIC_ASKS].slice(0, BASIC_ASKS.length);
  // Ways to begin a question: what the lesson is about comes first.
  const today = askPhrases(p.state.lesson);
  const starts = [...today, ...(lang === 'ko' ? STARTS : [])].slice(0, STARTS.length);
  const picking = turn.kind === 'ask' && turn.listeners.includes(me) && (list || ask?.uid !== me);
  let body: ReactNode;
  if (turn.kind === 'stickers') {
    body = (
      <>
        <Title>{t('show.done')}</Title>
        {inRoom ? <p className="text-ink/75 tight:hidden">{t('show.giveSticker')}</p> : null}
        {inRoom && friends.map((u) => {
          const mine = rec.stickers?.[u]?.[me] ?? [];
          return (
            <div key={u} className="mt-2 short:mt-0">
              <p className={`font-extrabold mb-1.5 ${friends.length < 2 ? 'short:hidden' : ''}`}>{t('show.toFriend', { name: nameOf(u) })}</p>
              <div className="grid grid-cols-3 gap-2">
                {STICKERS.map((s) => {
                  const on = mine.includes(s);
                  return (
                    <button key={s} aria-pressed={on} disabled={busy} onClick={() => void act({ kind: 'stickers', to: u, stickers: on ? mine.filter((x) => x !== s) : [...mine, s] })} className={`min-h-20 tight:min-h-14 p-2 rounded-2xl text-sm font-extrabold flex flex-col items-center justify-center gap-1 ${on ? 'bg-sun gc-pop' : 'bg-ink/8'}`}>
                      <Icon name={STICKER_ICON[s]} size={26} /> {t(`show.st.${s}`)}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
        <div className="mt-1 rounded-xl bg-floor px-3 py-2 tight:py-1">
          <p className="font-bold flex items-center gap-1.5 tight:text-sm"><Icon name="talk" size={20} /> {t('small.soon')}</p>
          <div className="mt-1.5 h-2 rounded-full bg-white overflow-hidden"><div className="h-full bg-board rounded-full transition-[width] duration-1000 ease-linear" style={{ width: `${Math.min(100, ((p.now - live.from) / STICKER_MS) * 100)}%` }} /></div>
        </div>
      </>
    );
  } else if (turn.kind === 'talk') {
    body = presenter === me ? (
      <>
        <Title>{t('show.you')}</Title>
        <div className={`grid gap-2.5 tight:gap-1.5 ${pages.length ? 'lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center' : ''}`}>
          <Script key={page} lines={sayOn(made?.say, Math.max(0, page), Math.max(1, pages.length))} lead={lead} />
          {next(t('show.toAsk'))}
        </div>
        {slow && <p className="tight:hidden text-ink/75">{t('class.slow')}</p>}
      </>
    ) : (
      <>
        <div className={made ? 'short:hidden' : ''}><Title>{t('show.listen', { name: nameOf(presenter) })}</Title></div>
        {made?.sum && (
          <div className="rounded-xl bg-sun/35 px-3 py-2 tight:py-1 leading-snug">
            <p className="text-xs sm:text-sm font-bold text-ink/75 tight:hidden">{t('show.about')}</p>
            <p lang={lang} className="font-bold tight:text-sm">{made.sum[lang] || made.sum.en}</p>
          </div>
        )}
        {!!made?.words?.length && (
          <ul aria-label={t('show.words')} className="flex flex-wrap gap-1.5">
            {made.words.map((w) => (
              <li key={w.en}>
                <button onClick={() => void speak(w.en)} className="min-h-10 tight:min-h-8 px-3 rounded-full bg-floor hover:bg-wall text-sm flex items-center gap-1.5">
                  <Icon name="sound" size={15} /><b lang="en">{w.en}</b>{lang === 'ko' && <span className="text-ink/75">{w.ko}</span>}
                </button>
              </li>
            ))}
          </ul>
        )}
        {!made && inRoom && <p className="sm:text-lg tight:text-sm text-ink/75">{t('show.soon')}</p>}
        {inRoom && phrases(REACT, t('lead.react'))}
      </>
    );
  } else {
    const card = ask?.how === 'read' ? cards[ask.k] ?? cards[0] : null;
    const mineNow = picking ? null : ask;
    const done = new Set(asked.filter((a) => a.how === 'read').map((a) => a.k));
    body = turn.listeners.includes(me) ? (
      mineNow ? (
        <>
          {!card ? (
            <>
              <Title>{t('show.ownNow')}</Title>
              {/* How a question can begin, for pupils who know what to ask but not how. */}
              {starts.length > 0 && (
                <ul aria-label={t('show.starts')} className="flex flex-wrap gap-1.5">
                  {starts.map((x, i) => (
                    <li key={x.en} className={today.length && i > 1 ? 'short:hidden' : ''}><button onClick={() => void speak(x.en)} className={`min-h-10 tight:min-h-8 px-3 rounded-full text-sm text-left flex items-center gap-1.5 ${today.some((y) => y.en === x.en) ? 'bg-sun' : 'bg-floor hover:bg-wall'}`}><Icon name="sound" size={15} /><b lang="en">{x.en}</b>{lang === 'ko' && <span className="text-ink/75 short:hidden">{x.ko}</span>}</button></li>
                  ))}
                </ul>
              )}
            </>
          ) : (
            <>
              {lead ? <LeadNote on en={card.q} /> : <p className="font-bold text-ink/75 tight:text-sm">{t('show.readNow')}</p>}
              <div className="flex items-start gap-2">
                <p lang="en" className="flex-1 text-2xl lg:text-3xl tight:text-lg font-extrabold leading-tight text-balance">{card.q}</p>
                <Listen en={card.q} />
              </div>
              {lang === 'ko' && <p className="text-ink/75 tight:text-sm">{card.ko}</p>}
            </>
          )}
          <div className="grid grid-cols-2 gap-2">
            <button onClick={() => setList(true)} className={`${BIG} bg-sun`}>{t('show.other')}</button>
            {goOn(t('show.hear'))}
          </div>
        </>
      ) : (
        <>
          <div className="short:hidden"><Title>{t('show.choose')}</Title></div>
          {ask && ask.uid !== me && card && <p className="text-sm font-bold">{t('show.theyAsked', { name: nameOf(ask.uid) })} <span lang="en">{card.q}</span></p>}
          <ul className="grid gap-1.5 sm:gap-2 sm:grid-cols-2">
            {cards.map((c, k) => (
              <li key={k} className={`flex items-center gap-1.5 pr-1.5 rounded-xl ${done.has(k) ? 'bg-ink/6 text-ink/70' : 'bg-floor hover:bg-wall'}`}>
                <button onClick={() => pick('read', k)} className="flex-1 self-stretch min-h-12 tight:min-h-10 pl-3 pr-1 py-1.5 tight:py-1 rounded-xl text-left leading-tight">
                  <b lang="en" className="block sm:text-lg tight:text-sm short:text-xs">{done.has(k) && '✓ '}{c.q}</b>
                  {lang === 'ko' && <span className="block text-sm tight:text-xs text-ink/75">{c.ko}</span>}
                </button>
                <span className="short:hidden"><Listen en={c.q} small /></span>
              </li>
            ))}
            <li className="grid"><button onClick={() => pick('own', 0)} className="min-h-12 tight:min-h-10 px-3 rounded-xl bg-sun font-extrabold tight:text-sm text-left flex items-center gap-2"><Icon name="talk" /> {t('show.own')}</button></li>
          </ul>
          <div className={`grid ${mayEnd(rec, step, p.now) ? '' : 'short:hidden'}`}>{goOn()}</div>
        </>
      )
    ) : presenter === me ? (
      <>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Title>{t(ask ? 'show.answer' : 'show.answerSoon', { name: nameOf(ask?.uid ?? turn.listeners[0] ?? '') })}</Title>
          {/* Beside the title where the letter is wide and low, otherwise at the end. */}
          {inRoom && <div className="max-lg:hidden">{phrases(ASK_AGAIN, t('lead.react'))}</div>}
        </div>
        {card && <p lang="en" className="text-xl lg:text-2xl tight:text-base font-extrabold leading-tight">{card.q}</p>}
        {card && lang === 'ko' && <p className="text-ink/75 short:hidden">{card.ko}</p>}
        <div className={`grid gap-2 tight:gap-1.5 items-center ${pages.length ? 'lg:grid-cols-[minmax(0,1fr)_auto] short:grid-cols-[minmax(0,1fr)_auto]' : ''}`}>
          {ask ? <Say key={asked.length} label={t('show.answerSay')} en={card?.answer || 'Good question! I think ___.'} lead={lead} /> : <span className={pages.length ? 'max-lg:hidden' : 'hidden'} />}
          {goOn()}
        </div>
        {inRoom && <div className="lg:hidden short:hidden">{phrases(ASK_AGAIN, t('lead.react'))}</div>}
      </>
    ) : (
      <>
        <Title>{t('show.asking', { name: nameOf(presenter) })}</Title>
        {card && <p lang="en" className="text-xl font-extrabold">{card.q}</p>}
        {goOn()}
      </>
    );
  }

  return (
    <div className="relative flex-1 min-h-0 grid">
    {inRoom && (opening || cue) && (
      <Meet
        title={!cue ? t('show.meet') : t(step ? 'show.nextIs' : 'show.firstIs', { name: nameOf(speaker) })}
        sub={cue ? t(speaker === me ? 'show.start' : 'show.listenNow') : undefined}
        star={cue ? speaker : undefined}
        people={rec.order.map((uid) => ({ uid, member: member(uid) }))}
      />
    )}
    <div className={`${facesOnly ? 'gc-talk' : picking ? 'gc-zone gc-pick' : 'gc-zone'} min-h-0 min-w-0 px-2 sm:px-4`}>
      {/* Nothing to show but each other: the same big face as in small talk. */}
      {facesOnly ? (
        <div className="relative min-w-0 min-h-0 grid grid-flow-col auto-cols-fr gap-2" style={{ gridArea: 'cams' }}>
          {(inRoom ? friends : rec.order).map((u) => tile(u))}
          {teacher}
          {inRoom && <div className="absolute right-2 bottom-2 w-[24%] min-w-20 max-w-44 aspect-[4/3] grid rounded-2xl ring-4 ring-board">{tile(me)}</div>}
        </div>
      ) : (<>
      <div className="min-w-0 min-h-0 grid grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,1fr)] *:[grid-area:auto]!" style={{ gridArea: 'main' }}>
        <SlideView key={presenter} low pages={pages} page={page} mine={presenter === me} onPage={p.onPage} />
      </div>
      <div className="gc-cams" style={{ gridArea: 'cams' }}>
        {/* Friends first, my own face last. */}
        {[...rec.order].sort((a, b) => Number(a === me) - Number(b === me)).map((u) => tile(u))}
        {teacher}
      </div>
      </>)}
      <section className="gc-letter min-w-0 min-h-0" style={{ gridArea: 'letter' }}>
        <div className="h-full overflow-y-auto bg-white rounded-lg p-3 sm:px-5 sm:py-4 tight:px-3 tight:py-1.5 flex flex-col gap-2.5 tight:gap-1.5">
          <div className="flex items-center justify-between gap-3 text-sm">
            <span className="font-bold truncate">{turn.kind === 'ask' && byAi ? <ByAi /> : turn.kind === 'stickers' ? t('class.phase.buddy') : t('show.whose', { name: nameOf(presenter) })}</span>
            <span className={`font-extrabold tabular-nums whitespace-nowrap rounded-full px-3 py-1 ${wrap ? 'gc-pop bg-sun text-ink' : turn.kind === 'ask' ? 'bg-intl text-white' : 'bg-ink text-white'}`}>
              {live.until === Infinity ? (p.now < p.state.endsAt ? `${t('class.timeLeft')} ${clock(p.state.endsAt - p.now)}` : t('small.until')) : wrap ? `${t('show.wrap')} ${clock(live.end - p.now)}` : clock(live.until - p.now)}
            </span>
          </div>
          <div className="flex items-center gap-1.5" role="img" aria-label={t('show.progress', { n: Math.min(step + 1, lastStep(rec)), total: lastStep(rec) })}>
            {Array.from({ length: lastStep(rec) }, (_, i) => (
              <span key={i} className={`h-2 rounded-full flex-1 ${i < step ? 'bg-board' : i === step ? 'bg-sun' : 'bg-ink/12'}`} />
            ))}
            {/* What all this leads to. */}
            <span className={`rounded-full px-2 text-xs leading-5 font-bold flex items-center gap-1 whitespace-nowrap ${finished ? 'bg-sun' : 'bg-ink/8 text-ink/75'}`}><Icon name="talk" size={14} /> {t('small.title')}</span>
          </div>
          <div key={`${step}${list}${ask?.how}${ask?.k}`} role="status" className="gc-slide flex-1 flex flex-col gap-2.5 tight:gap-1.5 justify-center">{body}</div>
        </div>
      </section>
    </div>
    </div>
  );
}

/** So that pupils and teacher can tell the AI's questions from the plain ones. */
function ByAi() {
  const { t } = useI18n();
  return <span className="inline-flex items-center gap-1 rounded-full bg-sun text-ink px-2.5 py-0.5 text-sm font-bold"><Icon name="spark" size={16} /> {t('show.byAi')}</span>;
}

const Title = ({ children }: { children: ReactNode }) => <p className="text-xl sm:text-2xl tight:text-lg font-extrabold leading-tight text-balance">{children}</p>;

/** What to say about the slide on screen, one sentence at a time, so that nobody gets lost. */
function Script({ lines, lead }: { lines: Line[]; lead: boolean }) {
  const { t, lang } = useI18n();
  const [k, setK] = useState(0);
  const line = lines[Math.min(k, lines.length - 1)];
  const step = 'min-h-10 px-3 rounded-xl bg-ink/8 hover:bg-ink/15 font-bold text-sm flex items-center justify-center gap-1';
  return (
    <div className="min-w-0 grid short:grid-cols-[minmax(0,1fr)_auto] gap-1.5">
      <div className="min-w-0">
        <Say key={k} label={lines.length > 1 ? `${t('class.sayIt')} ${k + 1} / ${lines.length}` : t('class.sayIt')} en={line.en} lead={lead} />
        {lang === 'ko' && line.ko && <p className="mt-1 px-3 text-sm text-ink/75 short:hidden">{line.ko}</p>}
      </div>
      {lines.length > 1 && (
        <div className="flex gap-2">
          {k > 0 && <button onClick={() => setK(k - 1)} className={`${step} short:hidden`}>{t('lead.back')}</button>}
          {k < lines.length - 1 && <button aria-label={t('lead.next')} onClick={() => setK(k + 1)} className={`${step} flex-1`}><span className="short:hidden">{t('lead.next')}</span> <Icon name="next" size={16} /></button>}
        </div>
      )}
    </div>
  );
}
