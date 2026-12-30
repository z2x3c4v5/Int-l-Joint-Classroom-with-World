import { useEffect, useRef, useState, type ReactNode } from 'react';
import Icon, { type IconName } from '../Icon';
import DeviceCheck from './DeviceCheck';
import { getSprite, SPRITE_H, SPRITE_W, type Look } from '../../game/sprites';
import {
  CLASS_EMOJIS,
  TOPICS,
  clock,
  currentCard,
  livePhase,
  topicById,
  type ClassAction,
  type ClassPhase,
  type ClassState,
  type Member,
} from '../../lib/classMode';
import { findLonely } from '../../../functions/src/grouping';
import { LangToggle, useI18n, type StringKey } from '../../lib/i18n';

export interface PersonMedia {
  videoEl: HTMLVideoElement | null;
  micOn: boolean;
  camOn: boolean;
  speaking: boolean;
  isLocal?: boolean;
}

export interface Poster {
  url: string;
  status: 'pending' | 'approved' | 'rejected';
}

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
  /** Live camera/mic per person. Missing = show their character instead. */
  media: Record<string, PersonMedia>;
  share: { name: string; videoEl: HTMLVideoElement } | null;
  posters: Record<string, Poster>;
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
  onPoster: (f: File) => Promise<void>;
  onLeave: () => void;
  /* teacher */
  busy?: boolean;
  error?: string | null;
  visiting?: string | null;
  onVisit?: (groupId: string | null) => void;
  onControl?: (a: ClassAction) => void;
}

const EMO_MS = 4000;
const INTRO_MS = 4000;
const PHASES: ClassPhase[] = ['lobby', 'pairs', 'present'];

/**
 * Class mode, drawn from props only (no Firebase, no LiveKit), so the live
 * class and the offline demo share exactly the same screens.
 */
export default function ClassView(p: ClassViewProps) {
  const { t } = useI18n();
  const phase = livePhase(p.state, p.now);
  const teacher = p.role === 'teacher';
  const myGroup = phase === 'pairs' ? p.state.groups.find((g) => g.uids.includes(p.myUid)) : undefined;
  const visited = teacher && phase === 'pairs' ? p.state.groups.find((g) => g.id === p.visiting) : undefined;

  return (
    <div className="fixed inset-0 flex flex-col bg-wall text-ink break-keep">
      <header className="flex items-center gap-2 sm:gap-4 px-3 sm:px-5 h-14 shrink-0 bg-board text-white">
        <h1 className="font-extrabold truncate min-w-0 flex-1 sm:flex-none sm:max-w-[30vw]">{p.title}</h1>
        <Steps phase={phase} />
        <div className="hidden sm:block flex-1" />
        <LangToggle className="shadow-none" />
        <button onClick={p.onLeave} className="h-9 px-3 rounded-lg text-sm font-bold bg-white/15 hover:bg-white/25">
          {t('hud.leave')}
        </button>
      </header>
      {!p.online && <Banner tone="bad">{t('class.offline')}</Banner>}
      {p.state.notice && <Banner>{p.state.notice}</Banner>}

      <div className="flex-1 min-h-0 flex flex-col lg:flex-row">
        <main className="flex-1 min-h-0 min-w-0 flex flex-col">
          {myGroup || visited ? (
            <TalkRoom {...p} uids={(myGroup ?? visited)!.uids} />
          ) : teacher && phase === 'pairs' ? (
            <RoomGrid {...p} />
          ) : (
            <Hall {...p} phase={phase} />
          )}
          <Toolbar {...p} phase={phase} inTalk={!!myGroup} />
        </main>
        {teacher && <TeacherRail {...p} phase={phase} />}
      </div>
    </div>
  );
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
          className={`px-3 py-1 rounded-full font-bold whitespace-nowrap ${
            x === phase ? 'bg-sun text-ink' : 'text-white/65 hidden md:block'
          }`}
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

/* ─────────────  people  ───────────── */

function Character({ look, height }: { look: Look; height: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const key = JSON.stringify(look);
  useEffect(() => {
    const ctx = ref.current!.getContext('2d')!;
    ctx.clearRect(0, 0, SPRITE_W, SPRITE_H);
    ctx.drawImage(getSprite(look, 'down', 0), 0, 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return (
    <canvas
      ref={ref}
      width={SPRITE_W}
      height={SPRITE_H}
      aria-hidden
      style={{ height, width: (height * SPRITE_W) / SPRITE_H, imageRendering: 'pixelated' }}
    />
  );
}

function Video({ el, mirror, fit = 'cover' }: { el: HTMLVideoElement; mirror?: boolean; fit?: 'cover' | 'contain' }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = ref.current!;
    el.style.cssText = `width:100%;height:100%;object-fit:${fit};${mirror ? 'transform:scaleX(-1)' : ''}`;
    node.appendChild(el);
    // Moving a <video> in the page pauses it.
    el.play().catch(() => {});
    return () => {
      if (el.parentNode === node) node.removeChild(el);
    };
  }, [el, mirror, fit]);
  return <div ref={ref} className="absolute inset-0" />;
}

function CountryTag({ m }: { m: Member }) {
  const { t } = useI18n();
  return (
    <span className={`px-2 py-0.5 rounded text-xs font-bold text-white shrink-0 ${m.country === 'KR' ? 'bg-kr' : 'bg-intl'}`}>
      {t(`class.country.${m.country}` as StringKey)}
    </span>
  );
}

/** One person on camera; falls back to their character on a slow line. */
function PersonTile({ member, name, media, isMe, turn }: { member?: Member; name: string; media?: PersonMedia; isMe?: boolean; turn?: boolean }) {
  const { t } = useI18n();
  const showVideo = media?.videoEl && media.camOn;
  return (
    <div
      className={`relative min-h-0 min-w-0 h-full rounded-xl overflow-hidden bg-board-deep transition-shadow ${
        media?.speaking ? 'ring-4 ring-emerald-400' : turn ? 'ring-4 ring-sun' : ''
      }`}
    >
      {showVideo ? (
        <Video el={media.videoEl!} mirror={media.isLocal} />
      ) : (
        <div className="absolute inset-0 flex items-center justify-center pb-6">
          {member && <Character look={member.look} height={112} />}
        </div>
      )}
      <div className="absolute left-2 bottom-2 right-2 flex flex-wrap items-center gap-1 min-w-0">
        <span className="bg-black/70 text-white text-sm font-bold rounded-lg px-2 py-1 max-w-full truncate">
          {name}
          {isMe && ` (${t('class.me')})`}
        </span>
        {media && !media.micOn && <span className="bg-intl text-white rounded-lg p-1"><Icon name="micOff" size={16} /></span>}
        {member && <CountryTag m={member} />}
      </div>
    </div>
  );
}

function Seat({ m, now, isMe, small }: { m: Member; now: number; isMe: boolean; small: boolean }) {
  const emo = m.emo && m.emoTs && now - m.emoTs < EMO_MS ? m.emo : m.hand ? '✋' : null;
  return (
    <li className={`relative flex flex-col items-center ${small ? 'w-[4.5rem]' : 'w-24'}`}>
      {emo && (
        <span key={`${emo}${m.emoTs}`} className="gc-pop absolute -top-2 right-1 z-10 bg-white rounded-full w-8 h-8 grid place-items-center text-lg shadow">
          {emo}
        </span>
      )}
      <Character look={m.look} height={small ? 56 : 76} />
      {/* Their desk, with a name plate in the country's colour. */}
      <span className="relative -mt-3 w-full rounded-md bg-frame border-b-4 border-[#8f5f30] px-1 py-1 flex justify-center">
        <span
          className={`max-w-full truncate rounded px-1.5 text-xs leading-5 font-bold ${
            isMe ? 'bg-sun text-ink' : m.country === 'KR' ? 'bg-kr text-white' : 'bg-intl text-white'
          }`}
        >
          {m.name}
        </span>
      </span>
    </li>
  );
}

/* ─────────────  hall: gather + show time  ───────────── */

function Hall(p: ClassViewProps & { phase: ClassPhase }) {
  const { t } = useI18n();
  const { state, members, phase } = p;
  const presenting = phase === 'present' ? state.presenters : [];
  const people = presenting.map((uid) => ({ uid, m: members.find((x) => x.uid === uid) }));
  const teacherMedia = state.teacherUid ? p.media[state.teacherUid] : undefined;
  const poster = presenting
    .map((u) => p.posters[u] && { ...p.posters[u], own: u === p.myUid })
    .find((x) => x && (x.status === 'approved' || (x.status === 'pending' && (x.own || p.role === 'teacher'))));
  const seated = members.filter((m) => !presenting.includes(m.uid));
  const late = state.phase === 'pairs' && phase === 'pairs';
  const roundJustEnded = state.phase === 'pairs' && phase === 'lobby';
  const big = p.share ? <Video el={p.share.videoEl} fit="contain" /> : poster ? (
    <img src={poster.url} alt="" className="absolute inset-0 w-full h-full object-contain" />
  ) : null;

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      <section className="flex-[3] min-h-0 px-3 sm:px-6 pt-3 sm:pt-5 bg-wall">
        <div className="h-full max-w-6xl mx-auto bg-board text-white border-[6px] border-frame rounded-lg p-2 sm:p-4 flex flex-col sm:flex-row gap-2 sm:gap-4">
          {phase === 'present' && people.length > 0 ? (
            <>
              {big && <div className="relative flex-[3] min-w-0 min-h-0 bg-black/40 rounded-lg overflow-hidden">{big}</div>}
              <div
                className={`${big ? 'flex-[2] sm:flex-1' : 'flex-1'} min-w-0 min-h-0 grid gap-2 sm:gap-4 ${
                  big ? 'grid-flow-col sm:grid-flow-row auto-cols-fr auto-rows-fr' : people.length === 1 ? 'grid-cols-1' : 'grid-cols-2 auto-rows-fr'
                }`}
              >
                {people.map(({ uid, m }) => (
                  <PersonTile key={uid} member={m} name={m?.name ?? t('class.away')} media={p.media[uid]} isMe={uid === p.myUid} />
                ))}
              </div>
            </>
          ) : (
            <div className="flex-1 min-w-0 min-h-0 overflow-y-auto flex flex-col md:flex-row items-center justify-evenly gap-4 px-2">
              <div className="text-center md:text-left">
              <p className="text-2xl sm:text-4xl font-extrabold text-balance">
                {phase === 'present'
                  ? t('class.nextUp')
                  : late
                    ? t('class.lateTitle')
                    : roundJustEnded
                      ? t('class.roundDone', { n: state.round })
                      : t('class.lobbyTitle')}
              </p>
              <p className="text-white/80 sm:text-lg text-balance">
                {phase === 'present' ? t('class.wantStage') : late ? t('class.lateSub') : t(p.role === 'teacher' ? 'class.t.lobbySub' : 'class.lobbySub')}
              </p>
              {phase === 'lobby' && p.role === 'student' && (
                <ol className="mt-5 hidden sm:flex flex-col gap-2 text-left">
                  {(['class.step1', 'class.step2', 'class.step3'] as const).map((k, i) => (
                    <li key={k} className="flex items-center gap-3 font-bold text-lg">
                      <span className="w-8 h-8 rounded-full bg-sun text-ink grid place-items-center">{i + 1}</span>
                      {t(k)}
                    </li>
                  ))}
                </ol>
              )}
              </div>
              {phase !== 'present' && !late && p.role === 'student' && <DeviceCheck />}
              {phase === 'lobby' && p.role === 'teacher' && (
                <div className="text-center bg-white text-ink rounded-xl px-6 py-4">
                  <p className="font-bold text-sm">{t('class.joinAt')}</p>
                  <p className="text-3xl sm:text-4xl font-extrabold tracking-wide break-all">{p.code}</p>
                </div>
              )}
            </div>
          )}
          {teacherMedia && (
            <div className="w-24 sm:w-44 h-20 sm:h-32 shrink-0 self-end">
              <PersonTile name={t('class.teacher')} media={teacherMedia} />
            </div>
          )}
        </div>
      </section>
      <section className="flex-[2] min-h-0 gc-floor border-t-8 border-frame mt-3 overflow-y-auto">
        <div className="flex items-center justify-center gap-2 text-sm font-bold pt-2">
          {t('class.inClass', { n: members.length })}
          <span className="rounded px-2 bg-kr text-white">{t('class.country.KR')} {members.filter((m) => m.country === 'KR').length}</span>
          <span className="rounded px-2 bg-intl text-white">{t('class.country.INTL')} {members.filter((m) => m.country !== 'KR').length}</span>
        </div>
        <ul className="flex flex-wrap justify-center gap-x-2 gap-y-3 px-4 pt-3 pb-4 max-w-6xl mx-auto">
          {seated.map((m) => (
            <Seat key={m.uid} m={m} now={p.now} isMe={m.uid === p.myUid} small={members.length > 12} />
          ))}
        </ul>
      </section>
    </div>
  );
}

/* ─────────────  1:1 talk  ───────────── */

function TalkRoom(p: ClassViewProps & { uids: string[] }) {
  const { t, lang } = useI18n();
  const { state, now, uids } = p;
  const topic = topicById(state.topicId);
  const i = currentCard(state, now);
  const card = topic.cards[i];
  const nameOf = (uid: string) => p.members.find((m) => m.uid === uid)?.name ?? t('class.away');
  // Take turns going first. uids has one order for everyone, so all agree.
  const first = uids[i % uids.length];
  const left = state.endsAt - now;
  const slot = state.plannedMs / topic.cards.length;
  const nextIn = state.startedAt + slot * (i + 1) - now;
  const last = i === topic.cards.length - 1;
  const teacherHere = p.media[state.teacherUid];
  // Partner first, me last, like any video call.
  const order = [...uids].sort((a, b) => Number(a === p.myUid) - Number(b === p.myUid));

  const partners = uids.filter((u) => u !== p.myUid).map((u) => p.members.find((m) => m.uid === u));
  const intro = p.role === 'student' && now - state.startedAt < INTRO_MS;

  return (
    <div className="relative flex-1 min-h-0">
      {intro && (
        <div role="status" className="absolute inset-0 z-20 bg-sun flex flex-col items-center justify-center gap-4 text-center p-4">
          <p className="text-2xl font-bold">{t('class.partnerIs')}</p>
          <div className="gc-rise flex justify-center gap-8">
            {partners.map((m, i) => (
              <div key={m?.uid ?? i} className="flex flex-col items-center gap-3">
                {m && <Character look={m.look} height={168} />}
                <p className="text-4xl sm:text-5xl font-extrabold">{m?.name ?? t('class.away')}</p>
                {m && <CountryTag m={m} />}
              </div>
            ))}
          </div>
        </div>
      )}
      <div className="h-full flex flex-col gap-3 p-3 sm:p-5 max-w-6xl w-full mx-auto">
      <div
        className="flex-1 min-h-0 grid gap-3"
        style={{ gridTemplateColumns: `repeat(${order.length + (teacherHere ? 1 : 0)}, minmax(0, 1fr))` }}
      >
        {order.map((uid) => (
          <PersonTile
            key={uid}
            member={p.members.find((m) => m.uid === uid)}
            name={nameOf(uid)}
            media={p.media[uid]}
            isMe={uid === p.myUid}
            turn={uid === first}
          />
        ))}
        {teacherHere && <PersonTile name={t('class.teacher')} media={teacherHere} />}
      </div>

      <section className="shrink-0 bg-board text-white border-[6px] border-frame rounded-lg px-4 sm:px-6 py-3 sm:py-4">
        <div className="flex items-center justify-between gap-3 text-sm">
          <span className="font-bold text-white/80 truncate">
            {topic.icon} {topic[lang]} · {t('class.question', { n: i + 1, total: topic.cards.length })}
          </span>
          <span className={`font-extrabold tabular-nums whitespace-nowrap rounded-full px-3 py-1 ${left < 30_000 ? 'bg-sun text-ink' : 'bg-white/15'}`}>
            {t('class.timeLeft')} {clock(left)}
          </span>
        </div>
        <div className="mt-3 flex gap-1.5" aria-hidden>
          {topic.cards.map((c, k) => (
            <span key={c.q} className="flex-1 h-2 rounded-full bg-white/20 overflow-hidden">
              <span
                className="block h-full bg-sun rounded-full"
                style={{ width: `${k < i ? 100 : k > i ? 0 : Math.min(100, Math.max(4, 100 - (nextIn / slot) * 100))}%` }}
              />
            </span>
          ))}
        </div>
        <p lang="en" className="text-xl sm:text-3xl font-extrabold leading-snug mt-3 text-balance">{card.q}</p>
        {lang === 'ko' && <p className="text-white/80 mt-0.5">{card.ko}</p>}
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
          <span className="bg-sun text-ink rounded-lg px-3 py-1.5 font-extrabold">
            {first === p.myUid ? t('class.youFirst') : t('class.first', { name: nameOf(first) })}
          </span>
          <span className="sm:text-lg">
            <span className="text-white/70 text-sm mr-2">{t('class.sayIt')}</span>
            <b lang="en">{card.starter}</b>
          </span>
        </div>
        <div className="mt-2 flex flex-wrap justify-between gap-x-4 text-sm text-white/75">
          <span>{t('class.thenAsk')}</span>
          <span className="tabular-nums">{last ? t('class.last') : t('class.next', { t: clock(nextIn) })}</span>
        </div>
      </section>
      </div>
    </div>
  );
}

/* ─────────────  toolbar  ───────────── */

function Tool({ icon, label, on, warn, disabled, compact, onClick }: { icon: IconName; label: string; on?: boolean; compact?: boolean; warn?: boolean; disabled?: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      aria-pressed={on}
      aria-label={label}
      title={label}
      className={`h-12 px-3 sm:px-4 rounded-xl font-bold text-sm flex items-center gap-2 whitespace-nowrap disabled:opacity-40 ${
        warn ? 'bg-intl text-white' : on ? 'bg-sun text-ink' : 'bg-ink/8 hover:bg-ink/15'
      }`}
    >
      <Icon name={icon} />
      <span className={compact ? 'hidden sm:inline' : ''}>{label}</span>
    </button>
  );
}

function Toolbar(p: ClassViewProps & { phase: ClassPhase; inTalk: boolean }) {
  const { t } = useI18n();
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const me = p.members.find((m) => m.uid === p.myUid);
  const student = p.role === 'student';
  const onStage = p.phase === 'present' && p.state.presenters.includes(p.myUid);
  const talking = !student || p.inTalk || onStage;
  const poster = p.posters[p.myUid];

  async function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    if (!f.type.startsWith('image/')) return setError(t('board.errImage'));
    if (f.size > 8 * 1024 * 1024) return setError(t('board.errSize'));
    setError(null);
    setUploading(true);
    try {
      await p.onPoster(f);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
    }
  }

  const status = error ?? (poster?.status === 'pending' ? t('class.posterWait') : poster?.status === 'rejected' ? t('class.posterNo') : null);

  return (
    <footer className="shrink-0 bg-white border-t border-ink/10 px-3 py-2">
      {onStage && <p className="text-center font-bold pb-2">{t('class.onStage')}</p>}
      {student && !p.inTalk && status && <p className="text-center text-sm pb-2">{status}</p>}
      <div className="flex flex-wrap items-center justify-center gap-2">
        {p.needsTapForSound && <Tool icon="sound" label={t('hud.tapAudio')} on onClick={p.onSound} />}
        {talking && (
          <>
            <Tool icon={!p.canTalk || p.micOn ? 'mic' : 'micOff'} label={t('class.mic')} warn={p.canTalk && !p.micOn} disabled={!p.canTalk} onClick={p.onMic} />
            <Tool icon={!p.canTalk || p.camOn ? 'cam' : 'camOff'} label={t('class.cam')} warn={p.canTalk && !p.camOn} disabled={!p.canTalk} onClick={p.onCam} />
          </>
        )}
        {(!student || onStage) && <Tool icon="screen" label={t('hud.share')} on={p.screenOn} disabled={!p.canTalk} onClick={p.onShare} />}
        {student && !onStage && (
          <Tool
            icon="hand"
            label={p.inTalk ? t(me?.hand ? 'class.called' : 'class.callTeacher') : t(me?.hand ? 'class.handDown' : 'class.hand')}
            on={!!me?.hand}
            onClick={() => p.onHand(!me?.hand)}
          />
        )}
        {student && !p.inTalk && (
          <>
            <Tool compact icon="picture" label={uploading ? t('class.uploading') : t(poster ? 'class.posterChange' : 'class.poster')} disabled={uploading} onClick={() => fileRef.current?.click()} />
            <input ref={fileRef} type="file" accept="image/*" hidden onChange={pick} />
            <div className={onStage ? 'hidden' : 'flex'}>
              {CLASS_EMOJIS.map((e) => (
                <button key={e} onClick={() => p.onEmo(e)} aria-label={e} className="w-11 h-12 text-2xl rounded-xl hover:bg-ink/10">
                  {e}
                </button>
              ))}
            </div>
          </>
        )}
        <Tool compact icon="signal" label={t(p.saver ? 'class.saverOn' : 'class.saver')} on={p.saver} onClick={p.onSaver} />
      </div>
    </footer>
  );
}

/* ─────────────  teacher  ───────────── */

function RoomGrid(p: ClassViewProps) {
  const { t } = useI18n();
  const rooms = p.state.groups.map((g) => {
    const people = g.uids.map((uid) => p.members.find((m) => m.uid === uid));
    return { g, people, help: people.some((m) => m?.hand) };
  });
  rooms.sort((a, b) => Number(b.help) - Number(a.help));
  return (
    <div className="flex-1 min-h-0 overflow-y-auto gc-floor p-3 sm:p-5">
      <h2 className="font-extrabold text-xl mb-3">{t('class.t.rooms', { n: rooms.length })}</h2>
      <ul className="grid gap-3 grid-cols-[repeat(auto-fill,minmax(200px,1fr))]">
        {rooms.map(({ g, people, help }) => (
          <li key={g.id} className={`bg-white rounded-xl p-3 ${help ? 'ring-4 ring-sun' : ''}`}>
            {help && <p className="font-extrabold text-sm mb-1 flex items-center gap-1"><Icon name="hand" size={18} /> {t('class.t.needsHelp')}</p>}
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
  const send = (a: ClassAction) => p.onControl?.(a);
  const kr = members.filter((m) => m.country === 'KR').length;
  const lonely = phase === 'pairs' && members.length > 1 ? findLonely(state.groups, new Set(members.map((m) => m.uid))).length : 0;
  const byHand = [...members].sort((a, b) => (a.hand || Infinity) - (b.hand || Infinity) || 0);

  const primary = 'w-full min-h-12 px-3 py-2 rounded-xl font-extrabold bg-sun hover:brightness-95 disabled:opacity-40';
  const plain = 'w-full min-h-11 px-3 py-2 rounded-xl font-bold bg-ink/8 hover:bg-ink/15 disabled:opacity-40';

  return (
    <aside className="shrink-0 lg:w-80 max-h-[45%] lg:max-h-none overflow-y-auto bg-white border-t-4 lg:border-t-0 lg:border-l border-ink/15 p-4 space-y-5">
      <p className="font-extrabold">{t('class.t.roster', { n: members.length, kr, intl: members.length - kr })}</p>
      {p.error && <p role="alert" className="text-intl font-bold text-sm">{p.error}</p>}

      {phase === 'pairs' && (
        <div className="space-y-2">
          <div className="bg-board text-white rounded-xl py-3 text-center">
            <div className="text-sm">{t('class.timeLeft')}</div>
            <div className="text-5xl font-extrabold tabular-nums">{clock(state.endsAt - p.now)}</div>
          </div>
          {p.visiting && <button className={primary} onClick={() => p.onVisit?.(null)}>{t('class.t.leaveRoom')}</button>}
          {lonely > 0 && (
            <button className={primary} disabled={busy} onClick={() => send({ action: 'repair' })}>
              {t('class.t.repair', { n: lonely })}
            </button>
          )}
          <div className="grid grid-cols-2 gap-2">
            <button className={plain} disabled={busy} onClick={() => send({ action: 'extend' })}>{t('class.t.extend')}</button>
            <button className={plain} disabled={busy} onClick={() => send({ action: 'lobby' })}>{t('class.t.stop')}</button>
          </div>
        </div>
      )}

      {phase === 'lobby' && (
        <div className="space-y-3">
          <fieldset>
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
          </fieldset>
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
          <button className={primary} disabled={busy || members.length < 2} onClick={() => send({ action: 'round', topicId, minutes })}>
            {state.round ? t('class.t.startNext', { n: state.round + 1 }) : t('class.t.start')}
          </button>
          {members.length < 2 && <p className="text-sm">{t('class.t.need2')}</p>}
        </div>
      )}

      {phase === 'present' ? (
        <div className="space-y-2">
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
                    <span className="ml-auto flex gap-1.5">{p.posters[m.uid] && <Icon name="picture" size={18} />}{!!m.hand && <Icon name="hand" size={18} />}</span>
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
          className="w-full h-11 px-3 rounded-lg border-2 border-ink/20 focus:border-board outline-none"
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
