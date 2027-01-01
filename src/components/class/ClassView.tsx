import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { InviteCard, RoomGrid, TeacherRail } from './Teacher';
import Meet from './Meet';
import SmallTalk from './SmallTalk';
import { Crowd, PersonTile, type PersonMedia } from './People';
import { DeckDialog, SlideView } from './Stage';
import { wordCount, readDrill, TIMES } from '../../lib/drill';
import { romanize } from '../../lib/romanize';
import Icon, { type IconName } from '../Icon';
import Drill from './Drill';
import ReadyBoard from './ReadyBoard';
import DeviceCheck from './DeviceCheck';
import ShowRoom from './ShowRoom';
import type { ApprovedAsks, ShowMove } from '../../hooks/useShow';
import type { AskCard, ReportRow, ShowRecord } from '../../../functions/src/show';
import WaitingRoom from './WaitingRoom';
import { Listen, RescuePanel, saidBy } from './Speak';
import {
  CLASS_EMOJIS,
  clock,
  currentCard,
  chatFrom,
  isTimed,
  isWaiting,
  livePhase,
  roundTopic,
  type ClassAction,
  type ClassPhase,
  type ClassState,
  type Member,
} from '../../lib/classMode';
import type { DeckPage, DeckStep } from '../../lib/deck';
import { HINTS_PER_ROUND, NO_HELP, VOICES_PER_ROUND, VOICE_ENABLED, VOICE_MS, type RoomHelp } from '../../../functions/src/help';
import type { AiReply } from '../../../functions/src/copilot';
import { LangToggle, useI18n, type StringKey } from '../../lib/i18n';
import type { DeckAi } from '../../hooks/useShow';
import type { DeckRead } from '../../../functions/src/show';

export type { PersonMedia };

export interface ClassViewProps {
  role: 'student' | 'teacher';
  title: string;
  /** Class code, shown big to the teacher so students can join. */
  code: string;
  myUid: string;
  state: ClassState;
  members: Member[];
  now: number;
  online: boolean;
  /** Live camera/mic per person. Missing = show their initial instead. */
  media: Record<string, PersonMedia>;
  share: { name: string; videoEl: HTMLVideoElement } | null;
  /** Slides per student. */
  decks: Record<string, DeckPage[]>;
  /** Pair presentations: where each pair is, approved questions per presenter. */
  talks: Record<string, ShowRecord>;
  asks: Record<string, ApprovedAsks>;
  /** The teacher's feedback for me. */
  report: string;
  onShow: (m: ShowMove) => Promise<void>;
  onAnalyze?: (uid: string) => Promise<{ about: string; asks: AskCard[] }>;
  onReport?: () => Promise<{ rows: ReportRow[] }>;
  onReviews?: () => Promise<{ reviews: Record<string, string>; aiFailed: boolean }>;
  /** The AI reading my slides by itself. */
  deckAi?: DeckAi;
  /** Teacher: how far that is for each pupil. */
  reads?: Record<string, DeckRead>;
  onAddPages: (files: File[], onStep: (s: DeckStep) => void) => Promise<void>;
  onRemovePage: (id: string) => Promise<void>;
  /** I am presenting and turned to this page. */
  onPage: (page: number) => void;
  /** AI help per talk room: hints given, interpreting turns used. */
  helps: Record<string, RoomHelp>;
  /** While interpreting: each person's words in the other language. */
  captions: Record<string, string>;
  /** Resolves to why not ('used', 'off', …), or null when it worked. */
  onHelp: (kind: 'hint' | 'voice') => Promise<string | null>;
  /** A call is open and my mic/camera can be used. */
  canTalk: boolean;
  micOn: boolean;
  camOn: boolean;
  screenOn: boolean;
  saver: boolean;
  /** Switched on by the app because the line is weak. */
  autoSaver?: boolean;
  needsTapForSound: boolean;
  onMic: () => void;
  onCam: () => void;
  onShare: () => void;
  onSaver: () => void;
  onSound: () => void;
  onHand: (up: boolean) => void;
  onEmo: (e: string) => void;
  /** Small talk: on to this question / this answer tapped. */
  onDrill: (phrases: number) => void;
  onSmall: (small: number) => void;
  onPick: (pick: string, small: number) => void;
  /** Send a rescue phrase to my room. */
  onSay: (k: number) => void;
  onLeave: () => void;
  /* teacher */
  busy?: boolean;
  error?: string | null;
  visiting?: string | null;
  onVisit?: (groupId: string | null) => void;
  /** Resolves to true when it worked. */
  onControl?: (a: ClassAction) => Promise<boolean>;
  onAsk?: (text: string) => Promise<AiReply>;
  /** Lets the class see slides the automatic check hasn't cleared. */
  onApprove?: (pageIds: string[]) => Promise<void> | void;
}

const INTRO_MS = 4000;
const AFTER_VOICE_MS = 8000;
const HELP_BUTTON = 'min-h-12 tight:min-h-11 px-2 rounded-xl font-bold bg-board text-white hover:bg-board-deep disabled:bg-ink/10 disabled:text-ink/50 flex items-center justify-center gap-1.5 whitespace-nowrap text-sm sm:text-base';
/** The whole lesson, as pupils see it: waiting room → gather → 1:1. */
const STEPS = ['lobby', 'buddy'] as const;
/**
 * Class mode, drawn from props only (no Firebase, no LiveKit), so the live
 * class and the offline demo share exactly the same screens.
 *
 * One rule for every screen: what we look at is biggest, faces are to its
 * right (below it on an upright phone), buttons are at the bottom.
 */
export default function ClassView(props: ClassViewProps) {
  const { t, lang } = useI18n();
  // Names in Hangul can't be read overseas: English screens show them in letters.
  const members = useMemo(() => (lang === 'en' ? props.members.map((m) => ({ ...m, name: romanize(m.name) })) : props.members), [lang, props.members]);
  const talks = useMemo(() => (lang === 'en' ? Object.fromEntries(Object.entries(props.talks).map(([id, r]) => [id, {
    ...r, people: Object.fromEntries(Object.entries(r.people ?? {}).map(([u, x]) => [u, { ...x, name: romanize(x.name) }])),
  }])) : props.talks), [lang, props.talks]);
  const p = { ...props, members, talks };
  const phase = livePhase(p.state, p.now);
  const teacher = p.role === 'teacher';
  const waiting = isWaiting(p.state);
  const inGroups = phase === 'pairs' || phase === 'show';
  const rooms: Room[] = inGroups ? p.state.groups : [];
  const room = rooms.find((g) => (teacher ? g.id === p.visiting : g.uids.includes(p.myUid)));
  const [deckOpen, setDeckOpen] = useState(false);

  return (
    <div className="fixed inset-0 flex flex-col bg-board text-ink break-keep">
      <header className="flex items-center gap-2 sm:gap-3 px-3 sm:px-5 pt-[env(safe-area-inset-top)] min-h-14 short:min-h-11 shrink-0 text-white">
        <h1 className="max-sm:hidden font-extrabold truncate min-w-0 flex-1 md:flex-none md:max-w-[28vw]">{lang === 'en' && p.state.lesson?.ko === p.title ? p.state.lesson.en : p.title}</h1>
        <Steps phase={phase} waiting={waiting} />
        <div className="sm:hidden md:block flex-1" />
        <button
          onClick={p.onSaver}
          aria-pressed={p.saver}
          aria-label={t(p.saver ? 'class.saverOn' : 'class.saver')}
          title={t(p.saver ? 'class.saverOn' : 'class.saver')}
          className={`h-10 min-w-10 px-2.5 rounded-full text-sm font-bold flex items-center justify-center gap-1.5 ${p.saver ? 'bg-sun text-ink' : 'bg-white/15 hover:bg-white/25'}`}
        >
          <Icon name="signal" size={18} /> <span className="hidden lg:inline">{t(p.saver ? 'class.saverOn' : 'class.saver')}</span>
        </button>
        <LangToggle className="shadow-none h-10" />
        <button onClick={p.onLeave} aria-label={t('hud.leave')} title={t('hud.leave')} className="h-10 min-w-10 px-2.5 rounded-full text-sm font-bold bg-white/15 hover:bg-white/25 flex items-center justify-center gap-1.5">
          <Icon name="leave" size={18} /> <span className="hidden sm:inline">{t('hud.leave')}</span>
        </button>
      </header>
      {!p.online && <Banner tone="bad">{t('class.offline')}</Banner>}
      {p.autoSaver && p.saver && (
        <Banner>
          {t('class.weak')} <button onClick={p.onSaver} className="ml-2 min-h-9 px-3 rounded-lg bg-ink text-white font-bold">{t('class.weakBack')}</button>
        </Banner>
      )}
      {p.state.notice && <Banner>{p.state.notice}</Banner>}

      <div className="flex-1 min-h-0 flex flex-col lg:flex-row">
        <main className="flex-1 min-h-0 min-w-0 flex flex-col">
          {room && phase === 'show' ? (
            <ShowRoom key={room.id} {...p} room={room} />
          ) : room ? (
            p.now >= chatFrom(p.state) ? <SmallTalk key={`${room.id}-small`} {...p} room={room} /> : <TalkRoom key={room.id} {...p} room={room} />
          ) : teacher && inGroups ? (
            <RoomGrid {...p} rooms={rooms} />
          ) : waiting && !teacher ? (
            <WaitingRoom code={p.code} onDrill={p.onDrill} lesson={p.state.lesson} members={p.members} myUid={p.myUid} now={p.now} pages={p.decks[p.myUid] ?? []} ai={p.deckAi} onDeck={() => setDeckOpen(true)} />
          ) : (
            <Lobby {...p} phase={phase} onDeck={() => setDeckOpen(true)} />
          )}
          <Toolbar {...p} phase={phase} inTalk={!!room && !teacher} onDeck={() => setDeckOpen(true)} />
        </main>
        {teacher && <TeacherRail {...p} phase={phase} />}
      </div>
      {deckOpen && <DeckDialog ai={p.deckAi} made={p.asks[p.myUid]} pages={p.decks[p.myUid] ?? []} onAdd={p.onAddPages} onRemove={p.onRemovePage} onClose={() => setDeckOpen(false)} />}
    </div>
  );
}

export interface Room {
  id: string;
  uids: string[];
}

/* ─────────────  header  ───────────── */

function Steps({ phase, waiting }: { phase: ClassPhase; waiting: boolean }) {
  const { t } = useI18n();
  const at = waiting ? '' : isTimed(phase) ? 'buddy' : 'lobby';
  return (
    <ol className="flex items-center gap-1 text-sm">
      {waiting && <li aria-current="step" className="px-3 py-1 rounded-full font-bold whitespace-nowrap bg-sun text-ink">{t('lounge.title')}</li>}
      {STEPS.map((x) => (
        <li
          key={x}
          aria-current={x === at ? 'step' : undefined}
          className={`px-3 py-1 rounded-full font-bold whitespace-nowrap ${x === at ? 'bg-sun text-ink' : 'text-white/75 hidden lg:block'}`}
        >
          {t(`class.phase.${x}`)}
        </li>
      ))}
    </ol>
  );
}

function Banner({ children, tone }: { children: ReactNode; tone?: 'bad' }) {
  return (
    <div role="status" className={`px-4 py-2 text-center font-bold ${tone ? 'bg-intl text-white' : 'bg-sun text-ink'}`}>
      {children}
    </div>
  );
}

/* ─────────────  gather  ───────────── */

function Lobby(p: ClassViewProps & { phase: ClassPhase; onDeck: () => void }) {
  const { t, lang } = useI18n();
  const { state, members, phase } = p;
  const student = p.role === 'student';
  const teacherMedia = state.teacherUid ? p.media[state.teacherUid] : undefined;
  const waiting = isWaiting(state);
  const late = phase === 'pairs' || phase === 'show';
  const roundJustEnded = !waiting && phase === 'lobby' && state.round > 0;

  // Let in before the first words were done: the rest can still be said here.
  const total = wordCount(state.lesson);
  const [phrases, setPhrases] = useState(() => Math.floor(readDrill(p.code, lang, total) / TIMES));
  const [drilling, setDrilling] = useState(false);
  const me = members.find((m) => m.uid === p.myUid);

  // The teacher shows a screen to everyone: it takes the room, the teacher's face beside it.
  if (p.share) {
    return (
      <div className="flex-1 min-h-0 flex flex-col px-2 sm:px-4 gap-2">
        <div className="gc-split flex-1 min-h-0">
          <SlideView pages={[]} page={0} mine={false} onPage={p.onPage} share={p.share.videoEl} />
          <div className="gc-cams" style={{ gridArea: 'cams' }}>{teacherMedia && <PersonTile name={t('class.teacher')} media={teacherMedia} />}</div>
        </div>
        <div className="shrink-0 short:hidden"><Crowd members={members} myUid={p.myUid} now={p.now} line /></div>
      </div>
    );
  }

  if (!student && !late) {
    return (
      <div className="relative flex-1 min-h-0 flex flex-col-reverse wide:flex-row px-2 sm:px-4 pb-2 gap-2 sm:gap-3">
        {roundJustEnded && <Confetti key={state.round} />}
        <ReadyBoard {...p} />
        <div className="shrink-0 wide:w-56 xl:w-64 flex wide:flex-col gap-2 sm:gap-3">
          {teacherMedia && <div className="grid aspect-[4/3] max-wide:w-36 max-sm:hidden">
            <PersonTile name={t('class.teacher')} media={teacherMedia} />
          </div>}
          <div className="flex-1 wide:flex-none min-w-0"><InviteCard code={p.code} /></div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex-1 min-h-0 flex flex-col px-2 sm:px-4 gap-2">
      {roundJustEnded && <Confetti key={state.round} />}
      <div className={`flex-1 min-h-0 grid gap-2 sm:gap-3 ${teacherMedia ? `wide:grid-cols-[3fr_2fr] wide:grid-rows-1 ${student ? 'grid-rows-[1fr_auto]' : 'sm:grid-cols-[1fr_1fr] max-sm:grid-rows-[1fr_auto]'}` : ''}`}>
        {teacherMedia && <PersonTile name={t('class.teacher')} media={teacherMedia} className={student ? '' : 'max-sm:portrait:hidden'} />}
        <div className="min-h-0 min-w-0 overflow-y-auto rounded-2xl bg-white p-4 sm:p-6 tight:py-3 flex flex-col justify-center-safe gap-4 tight:gap-2 short:px-3 short:py-2 short:gap-1.5">
          <div>
            <p className="text-2xl sm:text-3xl xl:text-4xl tight:text-xl font-extrabold text-balance">
              {waiting ? t('lounge.t.title', { n: members.length }) : late ? t('class.lateTitle') : roundJustEnded ? t('class.roundDone', { n: state.round }) : t('class.lobbyTitle')}
            </p>
            <p className={`mt-1 text-ink/80 sm:text-lg tight:text-sm text-balance ${student ? 'tight:hidden' : ''}`}>{waiting ? t('lounge.t.sub') : late ? t('class.lateSub') : t(student ? 'class.lobbySub' : 'class.t.lobbySub')}</p>
          </div>
          {student && !late && state.lesson && (
            <p className="rounded-2xl bg-sun px-4 py-3 max-sm:py-2 tight:py-1.5 leading-tight">
              <span className="block text-sm font-bold tight:hidden">{t('lesson.today')}</span>
              <b className="block text-xl xl:text-2xl tight:text-base text-balance">{state.lesson[lang]}</b>
            </p>
          )}
          {student && p.report && (
            <div className="gc-rise rounded-2xl bg-sun/35 p-4 tight:p-3">
              <p className="font-extrabold flex items-center gap-1.5"><Icon name="heart" size={20} /> {t('show.report')}</p>
              <p className="mt-1 sm:text-lg leading-snug whitespace-pre-line">{p.report}</p>
            </div>
          )}
          {student && !late && !drilling && !state.round && !p.decks[p.myUid]?.length && (
            <button onClick={p.onDeck} className="min-h-12 px-4 rounded-xl bg-sun font-extrabold flex items-center justify-center gap-2 hover:brightness-95"><Icon name="picture" /> {t('lounge.add')}</button>
          )}
          {student && !late && (drilling ? (
            <Drill key={lang} code={p.code} lesson={state.lesson} name={me?.name ?? '…'} onProgress={(n) => { setPhrases(n); p.onDrill(n); }} />
          ) : phrases < total && (
            <button onClick={() => setDrilling(true)} className="min-h-12 px-4 rounded-xl bg-board text-white font-extrabold flex items-center justify-center gap-2 hover:bg-board-deep">
              <Icon name="talk" /> {t('drill.rest')} <span className="tabular-nums whitespace-nowrap">{phrases} / {total}</span>
            </button>
          ))}
          {student && !late && !drilling && <DeviceCheck />}
          {!student && <InviteCard code={p.code} />}
        </div>
      </div>
      <div className={`shrink-0 max-h-[38%] overflow-y-auto tight:hidden ${student ? 'max-sm:portrait:hidden' : 'max-lg:hidden'}`}>
        <Crowd members={members} myUid={p.myUid} now={p.now} />
      </div>
      <div className={`shrink-0 hidden short:hidden! ${student ? 'tight:block max-sm:portrait:block' : ''}`}>
        <Crowd members={members} myUid={p.myUid} now={p.now} line />
      </div>
    </div>
  );
}

/* ─────────────  1:1 talk  ───────────── */

function TalkRoom(p: ClassViewProps & { room: Room }) {
  const { t, lang } = useI18n();
  const { state, now } = p;
  const { uids } = p.room;
  const topic = roundTopic(state);
  const { cards } = topic;
  const i = currentCard(state, now);
  const card = cards[i];
  const alone = uids.length < 2;
  const buddyKR = uids.some((u) => u !== p.myUid && p.members.find((m) => m.uid === u)?.country === 'KR');
  const member = (uid: string) => p.members.find((m) => m.uid === uid);
  const nameOf = (uid: string) => member(uid)?.name ?? t('class.away');
  // Take turns going first. uids has one order for everyone, so all agree.
  const first = uids[i % uids.length];
  const left = state.endsAt - now;
  const slot = (chatFrom(state) - state.startedAt) / cards.length;
  const nextIn = state.startedAt + slot * (i + 1) - now;
  const last = i === cards.length - 1;
  const teacherHere = p.media[state.teacherUid];
  const partners = uids.filter((u) => u !== p.myUid);
  const me = uids.includes(p.myUid);
  const intro = me && now - state.startedAt < INTRO_MS;
  const help = p.helps[p.room.id] ?? NO_HELP;
  const [asking, setAsking] = useState<'hint' | 'voice' | null>(null);
  const [refused, setRefused] = useState<StringKey | null>(null);
  const hint = help.card === i;
  const mixed = new Set(uids.map((u) => member(u)?.country).filter(Boolean)).size > 1;
  // The last words stay up a little longer, to be read and repeated.
  const voice = help.voiceUntil > 0 && now < help.voiceUntil + AFTER_VOICE_MS;

  async function ask(kind: 'hint' | 'voice') {
    setAsking(kind);
    setRefused(null);
    const no = await p.onHelp(kind);
    if (no && no !== 'busy') setRefused(no === 'used' ? 'help.used' : no === 'off' ? 'help.off' : 'help.fail');
    setAsking(null);
  }

  const tile = (uid: string, className = '') => (
    <PersonTile key={uid} member={member(uid)} name={nameOf(uid)} media={p.media[uid]} isMe={uid === p.myUid} says={uid === p.myUid ? null : saidBy(member(uid), now)} className={className} />
  );
  const teacherTile = teacherHere && <PersonTile key="teacher" name={t('class.teacher')} media={teacherHere} />;

  const letter = (
    <section className="gc-letter min-w-0 min-h-0" style={{ gridArea: 'letter' }}>
      <div className="h-full overflow-y-auto bg-white rounded-lg p-3 sm:px-5 sm:py-4 tight:px-3 tight:py-1.5 flex flex-col">
        <div className="flex items-center justify-between gap-3 text-sm">
          <span className="font-bold truncate">{topic[lang]}</span>
          <span className={`font-extrabold tabular-nums whitespace-nowrap rounded-full px-3 py-1 ${left < 30_000 ? 'bg-intl text-white' : 'bg-ink text-white'}`}>
            {t('class.timeLeft')} {clock(left)}
          </span>
        </div>
        <div className="mt-2.5 tight:mt-1.5 flex gap-1.5" role="img" aria-label={t('class.question', { n: i + 1, total: cards.length })}>
          {cards.map((c, k) => (
            <span key={c.q} className="flex-1 h-2 rounded-full bg-ink/12 overflow-hidden">
              <span className="block h-full bg-board rounded-full" style={{ width: `${k < i ? 100 : k > i ? 0 : Math.min(100, Math.max(4, 100 - (nextIn / slot) * 100))}%` }} />
            </span>
          ))}
        </div>
        {voice ? (
          <VoicePanel help={help} now={now} captions={p.captions} uids={uids} myUid={p.myUid} nameOf={nameOf} micOn={p.micOn} />
        ) : (
          <>
        <div key={i} className={`gc-slide wide:my-auto`}>
          <div>
          <div className="mt-2.5 tight:mt-1 flex items-start gap-2">
            <p lang="en" className="flex-1 font-extrabold leading-tight text-balance text-2xl lg:text-4xl tight:text-base">{card.q}</p>
            <Listen en={card.q} />
          </div>
          {lang === 'ko' && <p className={`mt-1 text-ink/75 sm:text-lg tight:text-xs tight:mt-0 ${hint ? 'short:hidden' : ''}`}>{card.ko}</p>}
          </div>
          <div>
          {hint ? (
            <div className="gc-rise mt-2 sm:mt-3 tight:mt-1.5 rounded-xl bg-sun/35 px-3 py-2 tight:py-1">
              <p className="text-xs sm:text-sm font-bold flex items-center gap-1"><Icon name="spark" size={16} /> {t(help.lines ? 'help.try' : 'help.thinking')}</p>
              <ul className="space-y-1 mt-1">
                {help.lines?.map((l) => (
                  <li key={l.en} className="leading-snug">
                    <b lang="en" className="block sm:text-lg tight:text-sm">{l.en}</b>
                    {lang === 'ko' && <span className="block short:hidden text-sm tight:text-xs text-ink/75">{l.ko}</span>}
                  </li>
                ))}
              </ul>
            </div>
          ) : (
          <div className="mt-2 sm:mt-3 tight:mt-1.5 rounded-xl bg-floor px-3 py-2 tight:py-1 tight:text-sm sm:text-xl flex items-center gap-2">
            <p className="flex-1">
              <span className="block tight:hidden text-xs sm:text-sm font-bold text-ink/70">{t('class.starter')}</span>
              <b lang="en">{card.starter}</b>
            </p>
            <Listen en={card.starter} small />
          </div>
          )}
          <p className={`mt-2 sm:mt-3 tight:mt-1.5 bg-sun ${hint ? 'hidden' : 'inline-block'} rounded-full px-4 py-1.5 tight:py-0.5 tight:text-sm font-extrabold`}>
            {alone ? t('class.alone') : first === p.myUid ? t('class.youFirst') : t('class.first', { name: nameOf(first) })}
          </p>
          </div>
        </div>
        <p className="mt-2 tight:hidden flex flex-wrap justify-between gap-x-4 text-sm text-ink/70">
          <span>{lang === 'en' && buddyKR ? t('class.slow') : t('class.thenAsk')}</span>
          <span className="tabular-nums">{last ? t('class.last') : t('class.next', { t: clock(nextIn) })}</span>
        </p>
        {me && !alone && (
          <div className="mt-3 tight:mt-1.5 grid grid-flow-col auto-cols-fr gap-2">
            {state.aiHint && (
              <button disabled={!!asking || hint || help.hints >= HINTS_PER_ROUND} onClick={() => void ask('hint')} className={HELP_BUTTON}>
                <Icon name="spark" size={20} /> {t('help.hint')} <span className="opacity-70 tabular-nums">{t('help.left', { n: HINTS_PER_ROUND - help.hints })}</span>
              </button>
            )}
            {VOICE_ENABLED && state.aiVoice && mixed && (
              <button disabled={!!asking || help.voices >= VOICES_PER_ROUND} onClick={() => void ask('voice')} className={HELP_BUTTON}>
                <Icon name="talk" size={20} /> {t(asking === 'voice' ? 'help.connecting' : 'help.voice')} <span className="opacity-70 tabular-nums">{t('help.left', { n: VOICES_PER_ROUND - help.voices })}</span>
              </button>
            )}
          </div>
        )}
        {refused && <p role="status" className="mt-1.5 text-sm font-bold text-intl">{t(refused)}</p>}
          </>
        )}
      </div>
    </section>
  );

  return (
    <div className="relative flex-1 min-h-0">
      {intro && <Meet title={t('class.partnerIs')} people={partners.map((uid) => ({ uid, member: member(uid) }))} />}
      <div className="gc-talk h-full px-2 sm:px-4">
        <div className="relative min-w-0 min-h-0 grid grid-flow-col auto-cols-fr gap-2" style={{ gridArea: 'cams' }}>
          {(me ? partners : uids).map((u) => tile(u))}
          {teacherTile}
          {/* My own face: big enough to check, small enough to forget. */}
          {me && <div className="absolute right-2 bottom-2 w-[26%] min-w-24 max-w-52 aspect-[4/3] grid rounded-2xl ring-4 ring-board">{tile(p.myUid)}</div>}
        </div>
        {letter}
      </div>
    </div>
  );
}

/** The 20 seconds of interpreting: what my friend says, and how I sound in their language. */
function VoicePanel({ help, now, captions, uids, myUid, nameOf, micOn }: {
  help: RoomHelp;
  now: number;
  captions: Record<string, string>;
  uids: string[];
  myUid: string;
  nameOf: (uid: string) => string;
  micOn: boolean;
}) {
  const { t } = useI18n();
  const left = Math.max(0, help.voiceUntil - now);
  const over = left <= 0;
  const others = uids.filter((u) => u !== myUid);
  const last = (s: string) => (s.length > 160 ? `…${s.slice(-160)}` : s);
  return (
    <div className="flex-1 flex flex-col gap-2 tight:gap-1.5 mt-2.5 tight:mt-1.5 gc-rise">
      <div className="flex items-center gap-2 font-extrabold sm:text-xl tight:text-sm">
        <Icon name="talk" size={24} />
        <p role="status" className="flex-1">{t(over ? 'voice.over' : now < help.voiceFrom ? 'help.connecting' : 'voice.on')}</p>
        {!over && <span className="tabular-nums bg-intl text-white rounded-full px-3 py-0.5">{Math.min(VOICE_MS / 1000, Math.ceil(left / 1000))}</span>}
      </div>
      <div className="h-2 shrink-0 short:hidden rounded-full bg-ink/12 overflow-hidden">
        <div className="h-full bg-intl rounded-full transition-[width] duration-500 ease-linear" style={{ width: `${Math.min(100, (left / VOICE_MS) * 100)}%` }} />
      </div>
      {others.map((u) => (
        <div key={u} className="grow shrink-0 rounded-xl bg-floor px-3 py-2 tight:py-1">
          <p className="text-sm tight:text-xs font-bold text-ink/75">{t('voice.says', { name: nameOf(u) })}</p>
          <p aria-live="polite" className="text-xl sm:text-2xl tight:text-base short:text-sm font-extrabold leading-snug">{captions[u] ? last(captions[u]) : '…'}</p>
        </div>
      ))}
      {uids.includes(myUid) && (
        <div className="shrink-0 rounded-xl bg-sun/35 px-3 py-2 tight:py-1">
          <p className="text-sm tight:text-xs font-bold text-ink/75">{t(!micOn ? 'voice.muted' : over ? 'voice.repeat' : 'voice.me')}</p>
          <p className="sm:text-lg tight:text-sm font-bold leading-snug">{captions[myUid] ? last(captions[myUid]) : '…'}</p>
        </div>
      )}
      <p className="text-xs sm:text-sm text-ink/70 tight:hidden">{t('voice.note')}</p>
    </div>
  );
}

/* ─────────────  toolbar  ───────────── */

function Tool({ icon, label, on, warn, disabled, onClick }: { icon: IconName; label: string; on?: boolean; warn?: boolean; disabled?: boolean; onClick: () => void }) {
  return (
    <button onClick={onClick} disabled={disabled} aria-pressed={on} className="group w-17 sm:w-24 short:w-auto flex flex-col short:flex-row items-center gap-1 short:gap-1.5 text-white font-bold text-xs sm:text-sm leading-tight text-center disabled:opacity-50">
      <span className={`w-13 h-13 tight:w-11 tight:h-11 rounded-full grid place-items-center transition-transform group-active:scale-90 ${warn ? 'bg-intl text-white' : on ? 'bg-sun text-ink' : 'bg-white text-board'}`}>
        <Icon name={icon} size={24} />
      </span>
      <span>{label}</span>
    </button>
  );
}

function Toolbar(p: ClassViewProps & { phase: ClassPhase; inTalk: boolean; onDeck: () => void }) {
  const { t } = useI18n();
  const me = p.members.find((m) => m.uid === p.myUid);
  const student = p.role === 'student';
  const talking = !student || p.inTalk;
  const [saying, setSaying] = useState(false);
  useEffect(() => setSaying(false), [p.inTalk]);

  return (
    <footer className="relative shrink-0 px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] short:pt-1 short:pb-1">
      {saying && <RescuePanel onSay={p.onSay} onClose={() => setSaying(false)} />}
      <div className="flex flex-wrap items-start short:items-center justify-center gap-x-1 gap-y-2 tight:gap-y-1.5 short:gap-x-4">
        {p.needsTapForSound && <Tool icon="sound" label={t('hud.tapAudio')} on onClick={p.onSound} />}
        {talking && (
          <>
            <Tool icon={!p.canTalk || p.micOn ? 'mic' : 'micOff'} label={t('class.mic')} warn={p.canTalk && !p.micOn} disabled={!p.canTalk} onClick={p.onMic} />
            <Tool icon={!p.canTalk || p.camOn ? 'cam' : 'camOff'} label={t('class.cam')} warn={p.canTalk && !p.camOn} disabled={!p.canTalk} onClick={p.onCam} />
          </>
        )}
        {!student && !!navigator.mediaDevices?.getDisplayMedia && <Tool icon="screen" label={t('hud.share')} on={p.screenOn} disabled={!p.canTalk} onClick={p.onShare} />}
        {student && p.inTalk && <Tool icon="talk" label={t('say.tool')} on={saying} onClick={() => setSaying(!saying)} />}
        {student && (
          <Tool
            icon="hand"
            label={p.inTalk ? t(me?.hand ? 'class.called' : 'class.callTeacher') : t(me?.hand ? 'class.handDown' : 'class.hand')}
            on={!!me?.hand}
            onClick={() => p.onHand(!me?.hand)}
          />
        )}
        {student && !p.inTalk && !isWaiting(p.state) && <Tool icon="picture" label={t('deck.button')} onClick={p.onDeck} />}
        {student && !p.inTalk && (
          <div className="flex bg-white rounded-full px-1.5 h-13 tight:h-11 items-center max-sm:order-first max-sm:mx-[10vw] short:order-none short:mx-0">
            {CLASS_EMOJIS.map((e) => (
              <button key={e} onClick={() => p.onEmo(e)} aria-label={e} className="w-11 h-11 short:h-9 text-2xl rounded-full hover:bg-ink/10 active:scale-125 transition-transform">
                {e}
              </button>
            ))}
          </div>
        )}
      </div>
    </footer>
  );
}

/* ─────────────  motion  ───────────── */

const PAPER = ['#ffcb3d', '#2c68d8', '#cf4a24', '#2f9d72', '#ffffff'];

/** Paper confetti for finishing a talk. Removes itself. */
function Confetti() {
  const [on, setOn] = useState(true);
  useEffect(() => {
    const id = setTimeout(() => setOn(false), 3600);
    return () => clearTimeout(id);
  }, []);
  if (!on) return null;
  return (
    <div aria-hidden className="absolute inset-0 z-20 overflow-hidden pointer-events-none">
      {Array.from({ length: 28 }, (_, i) => (
        <span
          key={i}
          className="gc-paper"
          style={{
            left: `${(i * 37) % 100}%`,
            background: PAPER[i % PAPER.length],
            animationDelay: `${(i % 7) * 0.11}s`,
            ['--dx' as string]: `${((i * 53) % 120) - 60}px`,
            ['--r' as string]: `${((i * 97) % 720) - 360}deg`,
          }}
        />
      ))}
    </div>
  );
}
