import { newWorld, parseWeather, weatherUrl, WEATHER_MS, WORLD_TALK } from '../../functions/src/world';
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
import { cardNow, chatFrom, isWaiting, livePhase, type ClassAction, type ClassCountry } from '../lib/classMode';
import { HINTS_PER_ROUND, STUCK_MS } from '../../functions/src/help';
import { liveStep, turnOf, type AskCard, type ReportRow } from '../../functions/src/show';
import type { AiReply } from '../../functions/src/copilot';
import { removePresentationImage, uploadPresentationImage } from '../lib/uploadImage';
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
  const near = uid ? [uid, ...(state.groups.find((g) => g.uids.includes(uid))?.uids ?? [])] : [];
  const decks = decksFrom(usePresentationObjects(sessionCode, isTeacher ? undefined : [...new Set(near)].sort()));
  const [visiting, setVisiting] = useState<string | null>(null);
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
  const rooms = phase === 'pairs' || phase === 'show' ? state.groups : [];
  const visitOk = rooms.some((g) => g.id === visiting && g.uids.length > 0);
  const mine = rooms.find((g) => !!uid && g.uids.includes(uid));
  const roomId = isTeacher ? (visitOk ? visiting! : HALL) : mine?.id ?? HALL;
  const publish = isTeacher || !!mine;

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

  useEffect(() => (isTeacher ? keepAwake(['classControl', 'mintLiveKitToken', 'showTalk']) : undefined), [isTeacher]);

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
  useEffect(() => {
    if (myTalk && !turn.n) cls.setPage(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myTalk, step]);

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
  const together = !!mine && phase !== 'show' && now < chatFrom(state) && mine.uids.length > 1 && mine.uids.every((u) => cls.members.some((m) => m.uid === u));
  if (!together || !lk.room || lk.speakers.size > 0 || voiceOn) heardAt.current = now;
  const card = mine && phase !== 'show' && now < chatFrom(state) ? cardNow(state, now).i : -1;
  const stuck =
    !isTeacher && state.aiHint && together && mine.uids[0] === uid && now - heardAt.current > STUCK_MS &&
    help?.card !== card && (help?.hints ?? 0) < HINTS_PER_ROUND && state.endsAt - now > 15_000;
  useEffect(() => {
    if (stuck) void voice.ask('hint');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stuck, card]);

  const askAi = async <T,>(data: object) =>
    (await httpsCallable<object, T>(functions, 'teacherAi', { timeout: 65_000 })({ code: sessionCode, passcode, ...data })).data;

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
      // Questions about a new topic write themselves in the background; until then plain ones are ready.
      if (a.action === 'lesson' && !a.unit && a.ko.trim() + a.en.trim()) askAi({ kind: 'lesson' }).catch(console.error);
      // The weather is read again before each 1:1 unless it is fresh. Without it there are just no weather questions.
      const world = a.action === 'places' ? newWorld(a.home, a.away) : a.action === 'show' || a.action === 'lobby' ? state.world : null;
      if (WORLD_TALK && world && Date.now() - world.at > WEATHER_MS) {
        fetch(weatherUrl(world), { signal: AbortSignal.timeout(8000), referrerPolicy: 'no-referrer' })
          .then(async (r) => {
            const w = parseWeather(await r.json());
            if (w) await httpsCallable(functions, 'classControl')({ code: sessionCode, passcode, action: 'weather', home: world.home, away: world.away, w });
          }).catch(console.error);
      }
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
      title={cls.title || title}
      code={sessionCode}
      myUid={isTeacher ? '' : uid ?? ''}
      state={state}
      members={cls.members}
      now={now}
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
      onDrill={cls.setDrill}
      onSmall={cls.setSmall}
      onPick={cls.setPick}
      onSay={cls.sendSay}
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
