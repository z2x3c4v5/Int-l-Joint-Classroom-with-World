import { useEffect, useMemo, useRef, useState } from 'react';
import { Track, type Room } from 'livekit-client';
import { httpsCallable } from 'firebase/functions';
import ClassView, { type PersonMedia } from '../components/class/ClassView';
import { useClass } from '../hooks/useClass';
import { useLiveKitForPA } from '../hooks/useLiveKitForPA';
import { useSaid, useShow, useDeckReader } from '../hooks/useShow';
import { useHelps, useInterpreter } from '../hooks/useTalkHelp';
import { usePresentationObjects } from '../hooks/usePresentationObjects';
import { functions, keepAwake } from '../lib/firebase';
import { cardNow, isWaiting, livePhase, tableGroups, type ClassAction, type ClassCountry, type Picture, type TalkCard } from '../lib/classMode';
import { HINTS_PER_ROUND, STUCK_MS } from '../../functions/src/help';
import { liveStep, startPage, turnOf, type AskCard, type ReportRow } from '../../functions/src/show';
import type { AiReply } from '../../functions/src/copilot';
import { removePresentationImage, uploadImageFile, uploadPresentationImage } from '../lib/uploadImage';
import { deckKey, visiblePages, decksFrom, filesToPages, MAX_PAGES, type DeckStep } from '../lib/deck';
import { useI18n } from '../lib/i18n';

const HALL = 'stage-main';
const SAVER_KEY = 'gc.saver';

interface Props {
  sessionCode: string;
  title: string;
  name: string;
  student?: { country: ClassCountry; look: string };
  /** Present = teacher. */
  passcode?: string;
  onLeave: () => void;
}

/** Class mode, live: connects ClassView to Firebase and LiveKit. */
export default function ClassMode({ sessionCode, title, name, student, passcode, onLeave }: Props) {
  const { t } = useI18n();
  const isTeacher = !!passcode;
  const self = useMemo(() => (student ? { name, country: student.country, look: student.look } : null), [name, student]);
  const cls = useClass(sessionCode, isTeacher ? null : self);
  const { state, now, uid } = cls;
  const phase = livePhase(state, now);

  // A pupil needs their own slides and those of the people they are listening to.
  const near = uid ? [uid, ...(state.groups.find((g) => g.uids.includes(uid))?.uids ?? []), ...state.presenters] : [];
  const decks = decksFrom(usePresentationObjects(sessionCode, isTeacher ? undefined : [...new Set(near)].sort()));
  const [visiting, setVisiting] = useState<string | null>(null);
  // My seat as I tapped it, until the server confirms: walking starts at once.
  const [tapped, setTapped] = useState<{ table: number | null; round: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saver, setSaver] = useState(() => {
    try {
      return localStorage.getItem(SAVER_KEY) === '1';
    } catch {
      return false;
    }
  });

  // Which call am I in, and may I speak there? The server enforces the same rule.
  const seats = { ...cls.seats };
  if (uid && tapped?.round === state.round) {
    if (tapped.table === null) delete seats[uid];
    else seats[uid] = tapped.table;
  }
  const rooms = phase === 'pairs' || phase === 'show' ? state.groups : phase === 'zones' ? tableGroups(state, cls.seats, cls.members) : [];
  const visitOk = rooms.some((g) => g.id === visiting && g.uids.length > 0);
  // The call follows the confirmed seat, not the tapped one.
  const mine = rooms.find((g) => !!uid && g.uids.includes(uid));
  const roomId = isTeacher ? (visitOk ? visiting! : HALL) : mine?.id ?? HALL;
  const publish = isTeacher || !!mine || (phase === 'present' && !!uid && state.presenters.includes(uid));

  // Pupils in the waiting room are not in a call: nobody is seen, no minutes are used.
  const lk = useLiveKitForPA(sessionCode, cls.active && !(isWaiting(state) && !isTeacher) ? roomId : null, name, {
    publish,
    light: true,
    receiveVideo: !saver,
    passcode,
  });

  // Last resort on a weak line: keep the voices, drop the faces. Coming back is the pupil's tap,
  // because sound alone always looks like a good line.
  const [autoSaver, setAutoSaver] = useState(false);
  const retryAt = useRef(0);
  // Never switch on a camera that the pupil had switched off.
  const camWasOff = useRef(false);
  useEffect(() => {
    if (!lk.weak || isTeacher || saver || Date.now() < retryAt.current) return;
    setAutoSaver(true);
    setSaver(true);
    camWasOff.current = !lk.camOn;
    if (lk.camOn) lk.toggleCam().catch(console.error);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lk.weak]);
  function switchSaver(next: boolean) {
    setSaver(next);
    setAutoSaver(false);
    retryAt.current = Date.now() + 60_000;
    // Sending video costs as much as receiving it, so stop both.
    if (publish && lk.room && next === lk.camOn && !(autoSaver && camWasOff.current)) lk.toggleCam().catch(console.error);
  }

  useEffect(() => (isTeacher ? keepAwake(['classControl', 'mintLiveKitToken', 'showTalk', 'takeSeat']) : undefined), [isTeacher]);

  useEffect(() => {
    if (!visitOk) setVisiting(null);
  }, [visitOk]);

  const show = useShow(sessionCode, uid, phase === 'show' ? mine?.id ?? null : null, isTeacher);
  // My slides are read by the AI on their own: complete, checked, nobody has to press anything.
  const [adding, setAdding] = useState(false);
  const myDeck = (!isTeacher && uid && decks[uid]) || [];
  const complete = !adding && !myDeck.some((p) => p.status === 'pending');
  const myPages = visiblePages(myDeck);
  const deckAi = useDeckReader(sessionCode, complete && myPages.length ? deckKey(myPages) : '', show.asks[uid ?? '']?.key);
  const rec = mine && show.talks[mine.id];
  const step = rec ? liveStep(rec, now).step : -1;
  const turn = rec && turnOf(rec, step);
  const myTalk = turn?.kind === 'talk' && turn.presenter === uid;

  // Every presentation starts on its first slide.
  const presenting = phase === 'present' && !!uid && state.presenters.includes(uid);
  useEffect(() => {
    if (presenting) cls.setPage(0);
    if (!rec || !myTalk) return;
    const page = startPage(rec, step, (u) => visiblePages(decks[u]).length > 0, (u) => cls.members.find((m) => m.uid === u)?.page ?? 0);
    if (page !== null) cls.setPage(page);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [presenting, myTalk, step]);

  // Fetch the slides of my room at once, so that no page turn waits for the network.
  const roomSlides = phase === 'show' && mine ? mine.uids.flatMap((u) => visiblePages(decks[u]).map((p) => p.url)).join('\n') : '';
  useEffect(() => {
    let stop = false;
    void (async () => {
      for (const url of roomSlides.split('\n').filter(Boolean)) {
        if (stop) return;
        const img = new Image();
        img.src = url;
        await img.decode().catch(() => {});
      }
    })();
    return () => {
      stop = true;
    };
  }, [roomSlides]);

  // A raised hand belongs to the moment it was raised in.
  useEffect(() => {
    cls.setHand(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, state.round]);

  // Tells the teacher (and the AI, as a number) which rooms have gone quiet.
  const talking = !!uid && !isTeacher && !!mine && lk.micOn && lk.speakers.has(uid);
  useSaid(sessionCode, uid, talking && phase === 'show');
  const lastMark = useRef(0);
  useEffect(() => {
    if (!talking || Date.now() - lastMark.current < 10_000) return;
    lastMark.current = Date.now();
    cls.markTalk();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [talking, now]);

  // AI help for the pair: the server owns the limits, this only asks.
  const helps = useHelps(sessionCode, mine?.id ?? null, isTeacher);
  const help = mine && helps[mine.id];
  const voice = useInterpreter(sessionCode, lk.room, uid, help, now, !!mine);
  // Where the interpreter speaks, the original goes quiet underneath.
  const voiceOn = Object.values(helps).some((h) => h.voiceUntil > now);
  const covered = voiceOn ? Object.keys(voice.captions).filter((u) => u !== uid).sort().join() : '';
  useEffect(() => {
    lk.setVolumes(Object.fromEntries(covered.split(',').filter(Boolean).map((u) => [u, 0.25])));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [covered, lk.room]);

  // Stuck: nobody at all has spoken for a while. One browser per room asks.
  const heardAt = useRef(0);
  const together = !!mine && phase !== 'show' && mine.uids.length > 1 && mine.uids.every((u) => cls.members.some((m) => m.uid === u));
  if (!together || !lk.room || lk.speakers.size > 0 || voiceOn) heardAt.current = now;
  const card = mine && phase !== 'show' ? cardNow(state, phase === 'zones' ? cls.seats[uid ?? ''] ?? 0 : null, now).i : -1;
  const stuck =
    !isTeacher && state.aiHint && together && mine.uids[0] === uid && now - heardAt.current > STUCK_MS &&
    help?.card !== card && (help?.hints ?? 0) < HINTS_PER_ROUND && state.endsAt - now > 15_000;
  useEffect(() => {
    if (stuck) void voice.ask('hint');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stuck, card]);

  async function sit(table: number | null) {
    setTapped({ table, round: state.round });
    try {
      const { data } = await httpsCallable<object, { ok: boolean; reason?: string }>(functions, 'takeSeat')({ code: sessionCode, table });
      return data.ok ? null : data.reason === 'full' ? ('zone.errFull' as const) : ('zone.locked' as const);
    } catch (err) {
      console.error(err);
      return 'zone.errMove' as const;
    } finally {
      setTapped(null);
    }
  }

  const askAi = async <T,>(data: object) =>
    (await httpsCallable<object, T>(functions, 'teacherAi', { timeout: 65_000 })({ code: sessionCode, passcode, ...data })).data;

  async function addPicture(f: File): Promise<{ picture: Picture; aiFailed: boolean }> {
    const { url } = await uploadImageFile(sessionCode, 'tables', f);
    const id = `p${Date.now().toString(36)}`;
    try {
      const { title, cards } = await askAi<{ title: string; cards: TalkCard[] }>({ kind: 'picture', url });
      return { picture: { id, url, title, cards }, aiFailed: false };
    } catch (err) {
      console.error(err);
      return { picture: { id, url, title: '', cards: [] }, aiFailed: true };
    }
  }

  async function addPages(files: File[], onStep: (s: DeckStep) => void) {
    setAdding(true);
    try {
      await upload(files, onStep);
    } finally {
      setAdding(false);
    }
  }

  async function upload(files: File[], onStep: (s: DeckStep) => void) {
    const mine = decks[uid ?? ''] ?? [];
    const pages = await filesToPages(files, MAX_PAGES - mine.length, onStep);
    const used = new Set(mine.map((p) => p.id));
    let order = Math.max(0, ...mine.map((p) => p.order));
    for (const [k, page] of pages.entries()) {
      onStep({ kind: 'upload', n: k + 1, total: pages.length });
      const id = Array.from({ length: MAX_PAGES }, (_, i) => `stage-${uid}-p${i}`).find((x) => !used.has(x));
      if (!id) break;
      used.add(id);
      await uploadPresentationImage(sessionCode, id, page, name, ++order);
    }
  }

  async function approve(ids: string[]) {
    try {
      await Promise.all(ids.map((objectId) => httpsCallable(functions, 'moderateObject')({ code: sessionCode, objectId, status: 'approved', passcode })));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed.');
    }
  }

  async function control(a: ClassAction): Promise<boolean> {
    if (!passcode) return false;
    setBusy(true);
    setError(null);
    try {
      await httpsCallable(functions, 'classControl')({ code: sessionCode, passcode, ...a });
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed.');
      return false;
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (isTeacher) void control({ action: 'hello' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isTeacher, sessionCode]);

  const localEl = useLocalVideo(lk.room, lk.camOn && publish);
  const media: Record<string, PersonMedia> = {};
  for (const m of Object.values(lk.remotes)) {
    media[m.identity] = { videoEl: m.videoEl, micOn: m.micOn, camOn: m.camOn, speaking: lk.speakers.has(m.identity) };
  }
  if (uid && publish && lk.room) {
    media[uid] = { videoEl: localEl, micOn: lk.micOn, camOn: lk.camOn, speaking: lk.micOn && lk.speakers.has(uid), isLocal: true };
  }

  if (!cls.active) {
    return (
      <div className="fixed inset-0 bg-board text-white flex flex-col items-center justify-center gap-3 p-6 text-center">
        <h1 className="text-4xl font-extrabold">{t('class.closedTitle')}</h1>
        <p className="text-lg">{t('class.closedSub')}</p>
        <button onClick={onLeave} className="mt-3 h-12 px-6 rounded-xl bg-sun text-ink font-extrabold">{t('class.goHome')}</button>
      </div>
    );
  }

  return (
    <ClassView
      role={isTeacher ? 'teacher' : 'student'}
      title={title}
      code={sessionCode}
      myUid={isTeacher ? '' : uid ?? ''}
      state={state}
      members={cls.members}
      now={now}
      seats={seats}
      onSeat={sit}
      online={cls.online}
      media={media}
      share={lk.screenShare}
      decks={decks}
      canTalk={!!lk.room && publish}
      micOn={lk.micOn}
      camOn={lk.camOn}
      screenOn={lk.screenOn}
      saver={saver}
      autoSaver={autoSaver}
      needsTapForSound={!!lk.room && !lk.canPlayAudio}
      onMic={() => lk.toggleMic().catch(console.error)}
      onCam={() => lk.toggleCam().catch(console.error)}
      onShare={() => void lk.toggleScreen()}
      onSaver={() => {
        const next = !saver;
        switchSaver(next);
        try {
          localStorage.setItem(SAVER_KEY, next ? '1' : '0');
        } catch {
          /* storage blocked */
        }
      }}
      onSound={() => lk.startAudio().catch(console.error)}
      onHand={cls.setHand}
      onEmo={cls.sendEmo}
      helps={helps}
      captions={voice.captions}
      onHelp={voice.ask}
      talks={show.talks}
      asks={show.asks}
      reads={show.reads}
      deckAi={deckAi}
      report={show.report}
      onShow={show.move}
      onAnalyze={(who) => askAi<{ about: string; asks: AskCard[] }>({ kind: 'deck', uid: who })}
      onReport={() => askAi<{ rows: ReportRow[] }>({ kind: 'report' })}
      onReviews={() => askAi<{ reviews: Record<string, string>; aiFailed: boolean }>({ kind: 'reviews' })}
      onAddPages={addPages}
      onRemovePage={(id) => removePresentationImage(sessionCode, id)}
      onPage={cls.setPage}
      onApprove={approve}
      onLeave={onLeave}
      busy={busy}
      error={error}
      visiting={visitOk ? visiting : null}
      onVisit={setVisiting}
      onControl={control}
      onAsk={(text) => askAi<AiReply>({ text })}
      onAddPicture={addPicture}
    />
  );
}

function useLocalVideo(room: Room | null, on: boolean) {
  const [el, setEl] = useState<HTMLVideoElement | null>(null);
  useEffect(() => {
    const track = on ? room?.localParticipant.getTrackPublication(Track.Source.Camera)?.videoTrack : undefined;
    if (!track) {
      setEl(null);
      return;
    }
    const v = document.createElement('video');
    v.muted = true;
    v.playsInline = true;
    v.autoplay = true;
    track.attach(v);
    setEl(v);
    return () => {
      track.detach(v);
    };
  }, [room, on]);
  return el;
}
