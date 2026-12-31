import { useEffect, useState, type ReactNode } from 'react';
import type { ClassViewProps, Room } from './ClassView';
import { PersonTile } from './People';
import { SlideView } from './Stage';
import Meet from './Meet';
import SmallTalk from './SmallTalk';
import { Listen, saidBy, speak } from './Speak';
import { LeadNote, Say } from './Lead';
import { LEAD_MS, useQuiet } from '../../hooks/useQuiet';
import { REACT, RESCUE } from '../../../functions/src/smalltalk';
import Icon, { type IconName } from '../Icon';
import { clock } from '../../lib/classMode';
import { deckKey, visiblePages } from '../../lib/deck';
import { useI18n } from '../../lib/i18n';
import { BASIC_ASKS, CUE_MS, MEET_MS, STICKERS, STICKER_MS, chatting, lastStep, liveStep, turnOf } from '../../../functions/src/show';

const BIG = 'min-h-13 px-4 py-2 rounded-xl font-extrabold flex items-center justify-center gap-2 disabled:opacity-50';
export const STICKER_ICON: Record<(typeof STICKERS)[number], IconName> = { clear: 'sound', fun: 'heart', new: 'spark' };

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
  const speaker = now1?.kind === 'talk' && !now1.n ? now1.presenter : '';
  const cue = !!speaker && (opening ? rec!.from - p.now < MEET_MS - 3000 : step > 0 && p.now - live!.from < CUE_MS);
  useEffect(() => {
    if (cue && inRoom) speak(speaker !== me ? 'Now, listen to your friend.' : step ? "It's your turn. Please start your presentation!" : 'You go first. Please start your presentation!');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cue, speaker]);

  // Nobody has to know what to do in a silence: the room goes on by itself.
  const chosen = !!rec?.asks?.[`s${step}`];
  const quiet = useQuiet(`${step}${chosen}`, cue || opening || (rec?.order ?? []).some((u) => p.media[u]?.speaking), p.now);
  const lead = inRoom && quiet >= LEAD_MS;
  const undecided = lead && now1?.kind === 'ask' && now1.asker === me && !chosen;
  useEffect(() => {
    if (undecided && now1?.kind === 'ask') void p.onShow({ kind: 'ask', step, how: 'read', k: now1.n });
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

  const ask = rec.asks?.[`s${step}`];
  // Only questions about the very slides on screen.
  const made = p.asks[presenter];
  const ready = pages.length && made?.key === deckKey(pages) ? made.cards : [];
  const plain = [...(p.state.lesson?.asks ?? []), ...BASIC_ASKS];
  const cards = BASIC_ASKS.map((_, i) => ready[i] ?? plain[i]);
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
        <Title>{t(turn.n ? 'show.youAgain' : 'show.you')}</Title>
        <div className={`grid gap-2.5 tight:gap-1.5 ${pages.length ? 'lg:grid-cols-[minmax(0,1fr)_auto] lg:items-start' : ''}`}>
          <Script key={step} lines={script(p.state.lesson?.say, turn.n)} lead={quiet} />
          {next(t('show.toAsk'))}
        </div>
        {slow && <p className="tight:hidden text-ink/75">{t('class.slow')}</p>}
      </>
    ) : (
      <>
        <Title>{t('show.listen', { name: nameOf(presenter) })}</Title>
        <p className="sm:text-lg tight:text-sm text-ink/75">{t(turn.asker === me ? 'show.soonYou' : 'show.soon')}</p>
        {inRoom && (
          <ul aria-label={t('lead.react')} className="grid grid-cols-2 gap-2">
            {REACT.map((k) => (
              <li key={k} className="grid">
                <button onClick={() => { p.onSay(k); if (lang === 'ko') void speak(RESCUE[k].en); }} className="min-h-12 tight:min-h-10 px-3 py-1 rounded-xl bg-floor hover:bg-wall text-left text-sm sm:text-base leading-tight flex items-center gap-2">
                  <span aria-hidden className="text-xl">{RESCUE[k].e}</span>
                  <span><b lang="en" className="block">{RESCUE[k].en}</b>{lang === 'ko' && <span className="block text-xs text-ink/70 tight:hidden">{RESCUE[k].ko}</span>}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </>
    );
  } else {
    const card = ask && cards[ask.k];
    const spare = ask && ask.k !== 2 ? 2 : turn.n;
    body = turn.asker === me ? (
      !ask ? (
        <>
          <Title>{t('show.choose')}</Title>
          <div className="grid gap-2 short:grid-cols-2">
            <button disabled={busy} onClick={() => void act({ kind: 'ask', step, how: 'own', k: turn.n })} className={`${BIG} bg-sun`}><Icon name="talk" /> {t('show.own')}</button>
            <button disabled={busy} onClick={() => void act({ kind: 'ask', step, how: 'read', k: turn.n })} className={`${BIG} bg-floor`}><Icon name="copy" /> {t(ready.length ? 'show.readAi' : 'show.read')}</button>
          </div>
        </>
      ) : ask.how === 'own' ? (
        <>
          <Title>{t('show.ownNow')}</Title>
          <Say label={t('show.begin')} en={card!.begin} lead={lead} />
          <div className="grid grid-cols-2 gap-2">
            <button disabled={busy} onClick={() => void act({ kind: 'ask', step, how: 'read', k: turn.n })} className={`${BIG} bg-ink/8 text-sm`}>{t('show.helpMe')}</button>
            {next(t('show.asked'))}
          </div>
        </>
      ) : (
        <>
          {lead ? <LeadNote on en={card!.q} /> : <p className="font-bold text-ink/75">{t('show.readNow')}</p>}
          <div className="flex items-start gap-2">
            <p lang="en" className="flex-1 text-2xl lg:text-3xl tight:text-lg font-extrabold leading-tight text-balance">{card!.q}</p>
            <Listen en={card!.q} />
          </div>
          {lang === 'ko' && <p className="text-ink/75">{card!.ko}</p>}
          <div className="grid grid-cols-2 gap-2">
            <button disabled={busy} onClick={() => void act({ kind: 'ask', step, how: 'read', k: spare })} className={`${BIG} bg-ink/8 text-sm`}>{t('show.other')}</button>
            {next(t('show.asked'))}
          </div>
        </>
      )
    ) : presenter === me ? (
      <>
        <Title>{t('show.answer', { name: nameOf(turn.asker) })}</Title>
        {ask?.how === 'read' && <p lang="en" className="text-xl lg:text-2xl tight:text-base font-extrabold leading-tight">{card!.q}</p>}
        {ask?.how === 'read' && lang === 'ko' && <p className="text-ink/75 short:hidden">{card!.ko}</p>}
        <Row>
          <Say label={t('show.answerSay')} en={ask?.how === 'read' && card!.answer ? card!.answer : 'Good question! I think ___.'} lead={lead} />
          {next(t('show.answered'), 'bg-ink/8')}
        </Row>
      </>
    ) : (
      <Title>{t('show.asking', { name: nameOf(turn.asker) })}</Title>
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
    <div className={`${facesOnly ? 'gc-talk' : 'gc-zone'} min-h-0 min-w-0 px-2 sm:px-4`}>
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
            <span className="font-bold truncate">{ask?.how === 'read' && ready[ask.k] ? <ByAi /> : turn.kind === 'stickers' ? t('class.phase.buddy') : t('show.whose', { name: nameOf(presenter) })}</span>
            <span className={`font-extrabold tabular-nums whitespace-nowrap rounded-full px-3 py-1 text-white ${turn.kind === 'ask' ? 'bg-intl' : 'bg-ink'}`}>
              {live.until === Infinity ? (p.now < p.state.endsAt ? `${t('class.timeLeft')} ${clock(p.state.endsAt - p.now)}` : t('small.until')) : clock(live.until - p.now)}
            </span>
          </div>
          <div className="flex items-center gap-1.5" role="img" aria-label={t('show.progress', { n: Math.min(step + 1, lastStep(rec)), total: lastStep(rec) })}>
            {Array.from({ length: lastStep(rec) }, (_, i) => (
              <span key={i} className={`h-2 rounded-full ${i % 2 ? 'flex-1' : 'flex-[2]'} ${i < step ? 'bg-board' : i === step ? 'bg-sun' : 'bg-ink/12'}`} />
            ))}
            {/* What all this leads to. */}
            <span className={`rounded-full px-2 text-xs leading-5 font-bold flex items-center gap-1 whitespace-nowrap ${finished ? 'bg-sun' : 'bg-ink/8 text-ink/75'}`}><Icon name="talk" size={14} /> {t('small.title')}</span>
          </div>
          <div key={`${step}${ask?.how}`} role="status" className="gc-slide flex-1 flex flex-col gap-2.5 tight:gap-1.5 justify-center">{body}</div>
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

/** On a wide screen side by side, so that the slides above keep their size. */
const Row = ({ children }: { children: ReactNode }) => <div className="grid gap-2.5 tight:gap-1.5 lg:grid-cols-[minmax(0,1fr)_auto]">{children}</div>;

/** First half: hello and the first sentences. Second half: the rest and thanks. */
function script(say: string[] | undefined, n: number): string[] {
  const all = say?.length ? say : ['This is ___.', 'I like it because ___.'];
  const half = Math.ceil(all.length / 2);
  return n ? [...all.slice(half), 'Thank you for listening!'] : ['Hello! Today I will talk about ___.', ...all.slice(0, half)];
}

/** One sentence at a time, so that nobody gets lost. A silence brings the current one out loud. */
function Script({ lines, lead }: { lines: string[]; lead: number }) {
  const { t } = useI18n();
  const [k, setK] = useState(0);
  const last = k >= lines.length - 1;
  return (
    <div className="grid short:grid-cols-[minmax(0,1fr)_auto] gap-1.5">
      <Say key={k} label={`${t('class.sayIt')} ${k + 1} / ${lines.length}`} en={lines[k]} lead={lead >= LEAD_MS} />
      <div className="flex gap-2">
        {k > 0 && <button onClick={() => setK(k - 1)} className="short:hidden min-h-10 px-3 rounded-xl bg-ink/8 font-bold text-sm">{t('lead.back')}</button>}
        {!last && <button aria-label={t('lead.next')} onClick={() => setK(k + 1)} className="flex-1 min-h-10 px-3 rounded-xl bg-ink/8 hover:bg-ink/15 font-bold text-sm flex items-center justify-center gap-1"><span className="short:hidden">{t('lead.next')}</span> <Icon name="next" size={16} /></button>}
      </div>
    </div>
  );
}
