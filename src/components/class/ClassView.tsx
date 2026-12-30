import { useEffect, useState, type ReactNode } from 'react';
import AiPanel from './AiPanel';
import PictureTables, { PictureSetup } from './PictureTables';
import { Character, CountryTag, Crowd, PersonTile, type PersonMedia } from './People';
import Stage, { DeckDialog } from './Stage';
import Icon, { type IconName } from '../Icon';
import DeviceCheck from './DeviceCheck';
import {
  CLASS_EMOJIS,
  TOPICS,
  clock,
  PICTURE_CARDS,
  currentCard,
  livePhase,
  pictureCard,
  roundTopic,
  tableGroups,
  type ClassAction,
  type ClassPhase,
  type ClassState,
  type Member,
  type Picture,
} from '../../lib/classMode';
import type { DeckPage } from '../../lib/deck';
import { findLonely } from '../../../functions/src/grouping';
import type { AiReply } from '../../../functions/src/copilot';
import { pictureSrc } from '../../lib/pictures';
import { LangToggle, useI18n, type StringKey } from '../../lib/i18n';

export type { PersonMedia };

export interface ClassViewProps {
  role: 'student' | 'teacher';
  title: string;
  /** Class code, shown big to the teacher so students can join. */
  code: string;
  myUid: string;
  state: ClassState;
  members: Member[];
  /** Picture tables: who sits at which table. */
  seats: Record<string, number>;
  /** Sit at a table, or stand up with null. Resolves to a message key on failure. */
  onSeat: (table: number | null) => Promise<StringKey | null>;
  now: number;
  online: boolean;
  /** Live camera/mic per person. Missing = show their character instead. */
  media: Record<string, PersonMedia>;
  share: { name: string; videoEl: HTMLVideoElement } | null;
  /** Slides per student. */
  decks: Record<string, DeckPage[]>;
  onAddPages: (files: File[]) => Promise<void>;
  onRemovePage: (id: string) => Promise<void>;
  /** I am presenting and turned to this page. */
  onPage: (page: number) => void;
  /** A call is open and my mic/camera can be used. */
  canTalk: boolean;
  micOn: boolean;
  camOn: boolean;
  screenOn: boolean;
  saver: boolean;
  needsTapForSound: boolean;
  onMic: () => void;
  onCam: () => void;
  onShare: () => void;
  onSaver: () => void;
  onSound: () => void;
  onHand: (up: boolean) => void;
  onEmo: (e: string) => void;
  onLeave: () => void;
  /* teacher */
  busy?: boolean;
  error?: string | null;
  visiting?: string | null;
  onVisit?: (groupId: string | null) => void;
  /** Resolves to true when it worked. */
  onControl?: (a: ClassAction) => Promise<boolean>;
  onAsk?: (text: string) => Promise<AiReply>;
  /** Stores a picture for the tables and has the AI write its questions. */
  onAddPicture?: (f: File) => Promise<{ picture: Picture; aiFailed: boolean }>;
  /** Lets the class see slides the automatic check hasn't cleared. */
  onApprove?: (pageIds: string[]) => void;
}

const INTRO_MS = 4000;
const PHASES: ClassPhase[] = ['lobby', 'pairs', 'zones', 'present'];
/** Time to watch my character walk to the table before the picture opens. */
const WALK_MS = 900;

/**
 * Class mode, drawn from props only (no Firebase, no LiveKit), so the live
 * class and the offline demo share exactly the same screens.
 *
 * One rule for every screen: what we look at is biggest, faces are to its
 * right (below it on an upright phone), buttons are at the bottom.
 */
export default function ClassView(p: ClassViewProps) {
  const { t } = useI18n();
  const phase = livePhase(p.state, p.now);
  const teacher = p.role === 'teacher';
  const myGroup = phase === 'pairs' ? p.state.groups.find((g) => g.uids.includes(p.myUid)) : undefined;
  const tables = phase === 'zones' ? tableGroups(p.state, p.seats, p.members) : [];
  const rooms: Room[] = phase === 'zones' ? tables.filter((g) => g.uids.length) : phase === 'pairs' ? p.state.groups : [];
  const visited = teacher ? rooms.find((g) => g.id === p.visiting) : undefined;
  const myTable = tables.find((g) => g.uids.includes(p.myUid));
  const arrived = useDelayed(myTable?.id ?? null, WALK_MS);
  const room = myGroup ?? visited ?? (myTable && arrived === myTable.id ? myTable : undefined);
  const [deckOpen, setDeckOpen] = useState(false);

  return (
    <div className="fixed inset-0 flex flex-col bg-board text-ink break-keep">
      <header className="flex items-center gap-2 sm:gap-3 px-3 sm:px-5 pt-[env(safe-area-inset-top)] min-h-14 short:min-h-11 shrink-0 text-white">
        <h1 className="font-extrabold truncate min-w-0 flex-1 md:flex-none md:max-w-[28vw]">{p.title}</h1>
        <Steps phase={phase} />
        <div className="hidden md:block flex-1" />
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
      {p.state.notice && <Banner>{p.state.notice}</Banner>}

      <div className="flex-1 min-h-0 flex flex-col lg:flex-row">
        <main className="flex-1 min-h-0 min-w-0 flex flex-col">
          {room ? (
            <TalkRoom key={room.id} {...p} room={room} zone={phase === 'zones'} />
          ) : teacher && (phase === 'pairs' || phase === 'zones') ? (
            <RoomGrid {...p} rooms={rooms} />
          ) : phase === 'zones' ? (
            <PictureTables state={p.state} tables={tables} members={p.members} myUid={p.myUid} now={p.now} onSeat={p.onSeat} />
          ) : phase === 'present' ? (
            <Stage
              presenters={p.state.presenters}
              members={p.members}
              myUid={p.myUid}
              now={p.now}
              media={p.media}
              teacherUid={p.state.teacherUid}
              share={p.share}
              decks={p.decks}
              onPage={p.onPage}
            />
          ) : (
            <Lobby {...p} phase={phase} />
          )}
          <Toolbar {...p} phase={phase} inTalk={!!room && !teacher} onDeck={() => setDeckOpen(true)} />
        </main>
        {teacher && <TeacherRail {...p} phase={phase} />}
      </div>
      {deckOpen && <DeckDialog pages={p.decks[p.myUid] ?? []} onAdd={p.onAddPages} onRemove={p.onRemovePage} onClose={() => setDeckOpen(false)} />}
    </div>
  );
}

interface Room {
  id: string;
  uids: string[];
  /** Picture tables only. */
  table?: number;
}

/** The value as it was `ms` ago (null passes through at once). */
function useDelayed(value: string | null, ms: number) {
  const [late, setLate] = useState<string | null>(null);
  useEffect(() => {
    if (value === null) return setLate(null);
    const id = setTimeout(() => setLate(value), ms);
    return () => clearTimeout(id);
  }, [value, ms]);
  return late;
}

/* ─────────────  header  ───────────── */

function Steps({ phase }: { phase: ClassPhase }) {
  const { t } = useI18n();
  return (
    <ol className="flex items-center gap-1 text-sm">
      {PHASES.map((x) => (
        <li
          key={x}
          aria-current={x === phase ? 'step' : undefined}
          className={`px-3 py-1 rounded-full font-bold whitespace-nowrap ${x === phase ? 'bg-sun text-ink' : 'text-white/75 hidden lg:block'}`}
        >
          {t(`class.phase.${x}` as StringKey)}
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

function Lobby(p: ClassViewProps & { phase: ClassPhase }) {
  const { t } = useI18n();
  const { state, members, phase } = p;
  const student = p.role === 'student';
  const teacherMedia = state.teacherUid ? p.media[state.teacherUid] : undefined;
  const late = phase === 'pairs';
  const roundJustEnded = (state.phase === 'pairs' || state.phase === 'zones') && phase === 'lobby';

  return (
    <div className="relative flex-1 min-h-0 flex flex-col px-2 sm:px-4 gap-2">
      {roundJustEnded && <Confetti key={state.round} />}
      <div className={`flex-1 min-h-0 grid gap-2 sm:gap-3 ${teacherMedia ? 'wide:grid-cols-[3fr_2fr] grid-rows-[1fr_auto] wide:grid-rows-1' : ''}`}>
        {teacherMedia && <PersonTile name={t('class.teacher')} media={teacherMedia} />}
        <div className="min-h-0 min-w-0 overflow-y-auto rounded-2xl bg-white p-4 sm:p-6 tight:py-3 flex flex-col justify-center gap-4 tight:gap-2">
          <div>
            <p className="text-2xl sm:text-3xl xl:text-4xl tight:text-xl font-extrabold text-balance">
              {late ? t('class.lateTitle') : roundJustEnded ? t('class.roundDone', { n: state.round }) : t('class.lobbyTitle')}
            </p>
            <p className="mt-1 text-ink/80 sm:text-lg tight:text-sm text-balance">{late ? t('class.lateSub') : t(student ? 'class.lobbySub' : 'class.t.lobbySub')}</p>
          </div>
          {student && !late && <DeviceCheck />}
          {!student && (
            <div>
              <p className="font-bold">{t('class.joinAt')}</p>
              <p className="text-2xl 2xl:text-4xl font-extrabold break-all text-board">{p.code}</p>
            </div>
          )}
        </div>
      </div>
      <div className="shrink-0 max-h-[38%] overflow-y-auto tight:hidden">
        <Crowd members={members} myUid={p.myUid} now={p.now} />
      </div>
      <div className="shrink-0 hidden tight:block short:hidden">
        <Crowd members={members} myUid={p.myUid} now={p.now} line />
      </div>
    </div>
  );
}

/* ─────────────  1:1 talk and picture tables  ───────────── */

function TalkRoom(p: ClassViewProps & { room: Room; zone: boolean }) {
  const { t, lang } = useI18n();
  const { state, now, zone } = p;
  const { uids, table = 0 } = p.room;
  const picture = zone ? state.pictures[table % Math.max(1, state.pictures.length)] : undefined;
  const topic = roundTopic(state);
  const cards = zone ? (picture?.cards.length ? picture.cards : PICTURE_CARDS) : topic.cards;
  const pace = zone ? pictureCard(state, now, cards.length) : null;
  const i = pace?.i ?? currentCard(state, now);
  const card = cards[i];
  const alone = uids.length < 2;
  const member = (uid: string) => p.members.find((m) => m.uid === uid);
  const nameOf = (uid: string) => member(uid)?.name ?? t('class.away');
  // Take turns going first. uids has one order for everyone, so all agree.
  const first = uids[i % uids.length];
  const left = state.endsAt - now;
  const slot = pace?.slot ?? state.plannedMs / cards.length;
  const nextIn = pace?.nextIn ?? state.startedAt + slot * (i + 1) - now;
  const last = !zone && i === cards.length - 1;
  const teacherHere = p.media[state.teacherUid];
  const partners = uids.filter((u) => u !== p.myUid);
  const me = uids.includes(p.myUid);
  const intro = !zone && me && now - state.startedAt < INTRO_MS;

  const tile = (uid: string, className = '') => (
    <PersonTile key={uid} member={member(uid)} name={nameOf(uid)} media={p.media[uid]} isMe={uid === p.myUid} className={className} />
  );
  const teacherTile = teacherHere && <PersonTile key="teacher" name={t('class.teacher')} media={teacherHere} />;

  const letter = (
    <section className="gc-letter min-w-0 min-h-0" style={{ gridArea: 'letter' }}>
      <div className="h-full overflow-y-auto bg-white rounded-lg p-3 sm:px-5 sm:py-4 tight:px-3 tight:py-1.5 flex flex-col">
        <div className="flex items-center justify-between gap-3 text-sm">
          <span className="font-bold truncate">{zone ? t('zone.table', { n: table + 1 }) : topic[lang]}</span>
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
        <div key={i} className={`gc-slide ${zone ? 'xl:grid xl:grid-cols-2 xl:gap-x-6 xl:items-center' : 'wide:my-auto'}`}>
          <div>
          <p lang="en" className={`mt-2.5 tight:mt-1 font-extrabold leading-tight text-balance ${zone ? 'text-xl lg:text-2xl' : 'text-2xl lg:text-4xl'} tight:text-base`}>{card.q}</p>
          {lang === 'ko' && <p className="mt-1 text-ink/75 sm:text-lg tight:text-xs tight:mt-0">{card.ko}</p>}
          </div>
          <div>
          <p className={`mt-2 sm:mt-3 tight:mt-1.5 rounded-xl bg-floor px-3 py-2 tight:py-1 tight:text-sm ${zone ? '' : 'sm:text-xl'}`}>
            <span className="block tight:hidden text-xs sm:text-sm font-bold text-ink/70">{t('class.sayIt')}</span>
            <b lang="en">{card.starter}</b>
          </p>
          <p className="mt-2 sm:mt-3 tight:mt-1.5 inline-block bg-sun rounded-full px-4 py-1.5 tight:py-0.5 tight:text-sm font-extrabold">
            {alone ? t('zone.alone') : first === p.myUid ? t('class.youFirst') : t('class.first', { name: nameOf(first) })}
          </p>
          </div>
        </div>
        <p className="mt-2 tight:hidden flex flex-wrap justify-between gap-x-4 text-sm text-ink/70">
          <span>{zone ? t('zone.private') : t('class.thenAsk')}</span>
          <span className="tabular-nums">{last ? t('class.last') : t('class.next', { t: clock(nextIn) })}</span>
        </p>
      </div>
    </section>
  );

  if (zone) {
    return (
      <div className="gc-zone flex-1 min-h-0 px-2 sm:px-4">
        {picture && (
          <figure className="gc-open relative min-w-0 min-h-0 bg-white rounded-2xl overflow-hidden" style={{ gridArea: 'main' }}>
            <img src={pictureSrc(picture.url)} alt={picture.title} className="absolute inset-0 w-full h-full object-contain" />
          </figure>
        )}
        <div className="gc-cams" style={{ gridArea: 'cams' }}>
          {partners.map((u) => tile(u))}
          {me && tile(p.myUid)}
          {teacherTile}
        </div>
        {letter}
      </div>
    );
  }

  return (
    <div className="relative flex-1 min-h-0">
      {intro && (
        <div role="status" className="absolute -inset-1 z-20 bg-board text-white flex flex-col items-center justify-center gap-4 text-center p-4">
          <p className="text-2xl font-bold">{t('class.partnerIs')}</p>
          <div className="flex justify-center gap-4 sm:gap-8">
            {partners.map((u, k) => {
              const m = member(u);
              return (
                <div key={u} className={`gc-stamp ${k % 2 ? 'gc-from-right' : 'gc-from-left'}`}>
                  <div className={`w-40 sm:w-60 aspect-square flex items-end justify-center overflow-hidden ${m?.country === 'KR' ? 'bg-[#a8d0ff]' : 'bg-[#ffc4b3]'}`}>
                    {m && <Character look={m.look} height="82%" bob />}
                  </div>
                  <p className="mt-2 text-ink text-2xl sm:text-3xl font-extrabold truncate max-w-40 sm:max-w-60">{nameOf(u)}</p>
                  {m && <CountryTag m={m} />}
                </div>
              );
            })}
          </div>
        </div>
      )}
      <div className="gc-talk h-full px-2 sm:px-4">
        <div className="relative min-w-0 min-h-0 grid grid-flow-col auto-cols-fr gap-2" style={{ gridArea: 'cams' }}>
          {(me ? partners : uids).map((u) => tile(u))}
          {teacherTile}
          {/* My own face: big enough to check, small enough to forget. */}
          {me && <div className="absolute right-2 top-2 w-[26%] min-w-24 max-w-52 aspect-[4/3] grid rounded-2xl ring-4 ring-board">{tile(p.myUid)}</div>}
        </div>
        {letter}
      </div>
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
  const onStage = p.phase === 'present' && p.state.presenters.includes(p.myUid);
  const talking = !student || p.inTalk || onStage;

  return (
    <footer className="shrink-0 px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] short:pt-1 short:pb-1">
      {onStage && <p className="text-center font-bold text-white pb-1.5 tight:hidden">{t('class.onStage')}</p>}
      <div className="flex flex-wrap items-start short:items-center justify-center gap-x-1 gap-y-2 tight:gap-y-1.5 short:gap-x-4">
        {p.needsTapForSound && <Tool icon="sound" label={t('hud.tapAudio')} on onClick={p.onSound} />}
        {talking && (
          <>
            <Tool icon={!p.canTalk || p.micOn ? 'mic' : 'micOff'} label={t('class.mic')} warn={p.canTalk && !p.micOn} disabled={!p.canTalk} onClick={p.onMic} />
            <Tool icon={!p.canTalk || p.camOn ? 'cam' : 'camOff'} label={t('class.cam')} warn={p.canTalk && !p.camOn} disabled={!p.canTalk} onClick={p.onCam} />
          </>
        )}
        {(!student || onStage) && !!navigator.mediaDevices?.getDisplayMedia && <Tool icon="screen" label={t('hud.share')} on={p.screenOn} disabled={!p.canTalk} onClick={p.onShare} />}
        {student && p.inTalk && p.phase === 'zones' && !p.state.locked && <Tool icon="table" label={t('zone.leave')} onClick={() => void p.onSeat(null)} />}
        {student && !onStage && (
          <Tool
            icon="hand"
            label={p.inTalk ? t(me?.hand ? 'class.called' : 'class.callTeacher') : t(me?.hand ? 'class.handDown' : 'class.hand')}
            on={!!me?.hand}
            onClick={() => p.onHand(!me?.hand)}
          />
        )}
        {student && !p.inTalk && p.phase !== 'zones' && <Tool icon="picture" label={t('deck.button')} onClick={p.onDeck} />}
        {student && !p.inTalk && !onStage && (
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

/* ─────────────  teacher  ───────────── */

function RoomGrid(p: ClassViewProps & { rooms: Room[] }) {
  const { t } = useI18n();
  const rooms = p.rooms.map((g) => {
    const people = g.uids.map((uid) => p.members.find((m) => m.uid === uid));
    // Silence is only worth a look once they have had a minute to begin.
    const heard = Math.max(p.state.startedAt, ...people.map((m) => m?.talkAt ?? 0));
    return { g, people, help: people.some((m) => m?.hand), quiet: g.uids.length > 1 && p.now - heard > 60_000 };
  });
  rooms.sort((a, b) => Number(b.help) - Number(a.help) || Number(b.quiet) - Number(a.quiet));
  return (
    <div className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-5">
      <h2 className="font-extrabold text-xl mb-3 text-white">{t('class.t.rooms', { n: rooms.length })}</h2>
      <ul className="grid gap-3 grid-cols-[repeat(auto-fill,minmax(200px,1fr))]">
        {rooms.map(({ g, people, help, quiet }) => (
          <li key={g.id} className={`bg-white rounded-xl p-3 ${help ? 'ring-4 ring-sun' : ''}`}>
            {help && <p className="font-extrabold text-sm mb-1 flex items-center gap-1"><Icon name="hand" size={18} /> {t('class.t.needsHelp')}</p>}
            {!help && quiet && <p className="font-bold text-sm mb-1">{t('class.t.quiet')}</p>}
            {g.table !== undefined && p.state.pictures.length > 0 && (
              <div className="flex items-center gap-2 mb-2 text-sm font-bold">
                <img src={pictureSrc(p.state.pictures[g.table % p.state.pictures.length].url)} alt="" className="w-16 h-10 object-cover rounded" />
                {t('zone.table', { n: g.table + 1 })}
              </div>
            )}
            <div className="flex justify-around items-end">
              {people.map((m, i) => (
                <div key={g.uids[i]} className="flex flex-col items-center min-w-0">
                  {m ? <Character look={m.look} height={56} /> : <span className="h-14 text-2xl grid place-items-center">💤</span>}
                  <span className={`max-w-full truncate text-xs font-bold rounded px-1.5 py-0.5 text-white ${!m ? 'bg-ink/60' : m.country === 'KR' ? 'bg-kr' : 'bg-intl'}`}>
                    {m?.name ?? t('class.away')}
                  </span>
                </div>
              ))}
            </div>
            <button onClick={() => p.onVisit?.(g.id)} className="mt-3 w-full h-11 rounded-lg font-bold bg-board text-white hover:bg-board-deep">
              {t('class.t.visit')}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

const MINUTES = [3, 5, 7, 10];

function TeacherRail(p: ClassViewProps & { phase: ClassPhase }) {
  const { t, lang } = useI18n();
  const { state, phase, members, busy } = p;
  const [topicId, setTopicId] = useState(TOPICS[0].id);
  const [minutes, setMinutes] = useState(5);
  const [notice, setNotice] = useState('');
  const send = (a: ClassAction) => void p.onControl?.(a);
  const kr = members.filter((m) => m.country === 'KR').length;
  const [activity, setActivity] = useState<'pairs' | 'zones'>('pairs');
  const online = new Set(members.map((m) => m.uid));
  const running = phase === 'pairs' ? state.groups : phase === 'zones' ? tableGroups(state, p.seats, members).filter((g) => g.uids.length) : null;
  const lonelyUids = running && members.length > 1 ? findLonely(running, online) : [];
  const lonely = lonelyUids.length;
  const byHand = [...members].sort((a, b) => (a.hand || Infinity) - (b.hand || Infinity) || 0);

  const primary = 'w-full min-h-12 px-3 py-2 rounded-xl font-extrabold bg-sun hover:brightness-95 disabled:opacity-40';
  const plain = 'w-full min-h-11 px-3 py-2 rounded-xl font-bold bg-ink/8 hover:bg-ink/15 disabled:opacity-40';

  return (
    <aside className="shrink-0 lg:w-80 max-h-[45%] lg:max-h-none overflow-y-auto bg-white border-t-4 lg:border-t-0 lg:border-l border-ink/15 p-4 space-y-5">
      <p className="font-extrabold">{t('class.t.roster', { n: members.length, kr, intl: members.length - kr })}</p>
      {p.error && <p role="alert" className="text-intl font-bold text-sm">{p.error}</p>}

      {p.onAsk && p.onControl && (
        <AiPanel
          code={p.code}
          state={state}
          phase={phase}
          now={p.now}
          pupils={members.length}
          lonelyKey={lonelyUids.join()}
          busy={!!busy}
          onAsk={p.onAsk}
          onControl={p.onControl}
        />
      )}

      {running && (
        <div className="space-y-2">
          <div className="bg-board text-white rounded-xl py-3 text-center">
            <div className="text-sm">{t('class.timeLeft')}</div>
            <div className="text-5xl font-extrabold tabular-nums">{clock(state.endsAt - p.now)}</div>
          </div>
          {p.visiting && <button className={primary} onClick={() => p.onVisit?.(null)}>{t('class.t.leaveRoom')}</button>}
          {lonely > 0 && (
            <button className={primary} disabled={busy} onClick={() => send({ action: 'repair' })}>
              {t(phase === 'zones' ? 'zone.t.repair' : 'class.t.repair', { n: lonely })}
            </button>
          )}
          {phase === 'zones' && (
            <div className="grid grid-cols-2 gap-2">
              <button className={plain} disabled={busy || members.length < 2} onClick={() => send({ action: 'autoseat' })}>{t('zone.t.auto')}</button>
              <button className={`${plain} ${state.locked ? 'bg-sun!' : ''}`} aria-pressed={state.locked} disabled={busy} onClick={() => send({ action: 'lock', locked: !state.locked })}>
                {t(state.locked ? 'zone.t.unlock' : 'zone.t.lock')}
              </button>
            </div>
          )}
          <div className="grid grid-cols-2 gap-2">
            <button className={plain} disabled={busy} onClick={() => send({ action: 'extend' })}>{t('class.t.extend')}</button>
            <button className={plain} disabled={busy} onClick={() => send({ action: 'lobby' })}>{t(phase === 'zones' ? 'zone.t.stop' : 'class.t.stop')}</button>
          </div>
        </div>
      )}

      {phase === 'lobby' && (
        <div className="space-y-3">
          <fieldset>
            <legend className="font-bold text-sm mb-1.5">{t('zone.t.activity')}</legend>
            <div className="grid grid-cols-2 gap-1.5">
              {(['pairs', 'zones'] as const).map((x) => (
                <button key={x} aria-pressed={x === activity} onClick={() => setActivity(x)} className={`min-h-11 px-2 rounded-lg text-sm font-bold ${x === activity ? 'bg-board text-white' : 'bg-ink/8 hover:bg-ink/15'}`}>
                  {t(x === 'pairs' ? 'zone.t.pairs' : 'class.phase.zones')}
                </button>
              ))}
            </div>
          </fieldset>
          {activity === 'pairs' && <fieldset>
            <legend className="font-bold text-sm mb-1.5">{t('class.t.topic')}</legend>
            <div className="grid grid-cols-2 gap-1.5">
              {TOPICS.map((x) => (
                <button
                  key={x.id}
                  aria-pressed={x.id === topicId}
                  onClick={() => setTopicId(x.id)}
                  className={`min-h-11 px-2 rounded-lg text-sm font-bold text-left ${x.id === topicId ? 'bg-board text-white' : 'bg-ink/8 hover:bg-ink/15'}`}
                >
                  {x.icon} {x[lang]}
                </button>
              ))}
            </div>
          </fieldset>}
          <fieldset>
            <legend className="font-bold text-sm mb-1.5">{t('class.t.minutes')}</legend>
            <div className="grid grid-cols-4 gap-1.5">
              {MINUTES.map((n) => (
                <button
                  key={n}
                  aria-pressed={n === minutes}
                  onClick={() => setMinutes(n)}
                  className={`h-11 rounded-lg text-sm font-bold ${n === minutes ? 'bg-board text-white' : 'bg-ink/8 hover:bg-ink/15'}`}
                >
                  {t('class.t.min', { n })}
                </button>
              ))}
            </div>
          </fieldset>
          {activity === 'zones' ? (
            <PictureSetup state={state} pupils={members.length} minutes={minutes} busy={!!busy} onControl={send} onAddPicture={p.onAddPicture} />
          ) : (
            <button className={primary} disabled={busy || members.length < 2} onClick={() => send({ action: 'round', topicId, minutes })}>
              {state.round ? t('class.t.startNext', { n: state.round + 1 }) : t('class.t.start')}
            </button>
          )}
          {activity === 'pairs' && members.length < 2 && <p className="text-sm">{t('class.t.need2')}</p>}
        </div>
      )}

      {phase === 'present' ? (
        <div className="space-y-2">
          {state.presenters.map((u) => {
            const waiting = (p.decks[u] ?? []).filter((x) => x.status === 'pending').map((x) => x.id);
            return waiting.length > 0 && p.onApprove ? (
              <button key={u} className={primary} onClick={() => p.onApprove?.(waiting)}>
                {t('deck.approve', { name: members.find((m) => m.uid === u)?.name ?? '?', n: waiting.length })}
              </button>
            ) : null;
          })}
          <p className="font-bold text-sm">{t('class.t.pick')}</p>
          <ul className="max-h-64 overflow-y-auto space-y-1">
            {byHand.map((m) => {
              const on = state.presenters.includes(m.uid);
              return (
                <li key={m.uid}>
                  <button
                    disabled={busy || (!on && state.presenters.length >= 4)}
                    aria-pressed={on}
                    onClick={() =>
                      send({ action: 'present', presenters: on ? state.presenters.filter((u) => u !== m.uid) : [...state.presenters, m.uid] })
                    }
                    className={`w-full min-h-11 px-3 rounded-lg flex items-center gap-2 font-bold disabled:opacity-50 ${on ? 'bg-sun' : 'bg-ink/8 hover:bg-ink/15'}`}
                  >
                    <span className="truncate">{m.name}</span>
                    <CountryTag m={m} />
                    <span className="ml-auto flex gap-1.5">{!!p.decks[m.uid]?.length && <Icon name="picture" size={18} />}{!!m.hand && <Icon name="hand" size={18} />}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          <button className={plain} disabled={busy || !state.presenters.length} onClick={() => send({ action: 'present', presenters: [] })}>
            {t('class.t.clearStage')}
          </button>
          <button className={plain} disabled={busy} onClick={() => send({ action: 'lobby' })}>{t('class.t.toLobby')}</button>
        </div>
      ) : (
        <button className={plain} disabled={busy} onClick={() => send({ action: 'present', presenters: [] })}>{t('class.t.toStage')}</button>
      )}

      <form
        className="space-y-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          if (notice.trim()) send({ action: 'notice', notice: notice.trim() });
          setNotice('');
        }}
      >
        <label htmlFor="class-notice" className="font-bold text-sm block">{t('class.t.notice')}</label>
        <input
          id="class-notice"
          value={notice}
          maxLength={120}
          onChange={(e) => setNotice(e.target.value)}
          className="w-full h-11 px-3 rounded-lg border-2 border-ink/20 focus:border-board outline-none text-base"
        />
        <div className="grid grid-cols-2 gap-1.5">
          <button className={plain} disabled={busy || !notice.trim()}>{t('class.t.send')}</button>
          <button type="button" className={plain} disabled={busy || !state.notice} onClick={() => send({ action: 'notice', notice: '' })}>
            {t('class.t.clear')}
          </button>
        </div>
      </form>
    </aside>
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
