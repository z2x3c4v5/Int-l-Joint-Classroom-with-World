import { useEffect, useMemo, useState } from 'react';
import { Track, type Room } from 'livekit-client';
import { httpsCallable } from 'firebase/functions';
import ClassView, { type PersonMedia, type Poster } from '../components/class/ClassView';
import { useClass } from '../hooks/useClass';
import { useLiveKitForPA } from '../hooks/useLiveKitForPA';
import { usePresentationObjects } from '../hooks/usePresentationObjects';
import { functions } from '../lib/firebase';
import { livePhase, type ClassAction, type ClassCountry } from '../lib/classMode';
import { uploadPresentationImage } from '../lib/uploadImage';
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
  const visitOk = phase === 'pairs' && state.groups.some((g) => g.id === visiting);
  const mine = phase === 'pairs' ? state.groups.find((g) => !!uid && g.uids.includes(uid)) : undefined;
  const roomId = isTeacher ? (visitOk ? visiting! : HALL) : mine?.id ?? HALL;
  const publish = isTeacher || !!mine || (phase === 'present' && !!uid && state.presenters.includes(uid));

  const lk = useLiveKitForPA(sessionCode, cls.active ? roomId : null, name, {
    publish,
    light: true,
    receiveVideo: !saver,
    passcode,
  });

  useEffect(() => {
    if (!visitOk) setVisiting(null);
  }, [visitOk]);

  // A raised hand belongs to the moment it was raised in.
  useEffect(() => {
    cls.setHand(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, state.round]);

  async function control(a: ClassAction) {
    if (!passcode) return;
    setBusy(true);
    setError(null);
    try {
      await httpsCallable(functions, 'classControl')({ code: sessionCode, passcode, ...a });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed.');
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

  const slots = usePresentationObjects(sessionCode);
  const posters: Record<string, Poster> = {};
  for (const [id, s] of Object.entries(slots)) {
    if (id.startsWith('stage-') && s.imageUrl && s.status !== 'empty') posters[id.slice(6)] = { url: s.imageUrl, status: s.status };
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
      online={cls.online}
      media={media}
      share={lk.screenShare}
      posters={posters}
      canTalk={!!lk.room && publish}
      micOn={lk.micOn}
      camOn={lk.camOn}
      screenOn={lk.screenOn}
      saver={saver}
      needsTapForSound={!!lk.room && !lk.canPlayAudio}
      onMic={() => lk.toggleMic().catch(console.error)}
      onCam={() => lk.toggleCam().catch(console.error)}
      onShare={() => void lk.toggleScreen()}
      onSaver={() => {
        const next = !saver;
        setSaver(next);
        // Sending video costs as much as receiving it, so stop both.
        if (publish && lk.room && next === lk.camOn) lk.toggleCam().catch(console.error);
        try {
          localStorage.setItem(SAVER_KEY, next ? '1' : '0');
        } catch {
          /* storage blocked */
        }
      }}
      onSound={() => lk.startAudio().catch(console.error)}
      onHand={cls.setHand}
      onEmo={cls.sendEmo}
      onPoster={(f) => uploadPresentationImage(sessionCode, `stage-${uid}`, f, name)}
      onLeave={onLeave}
      busy={busy}
      error={error}
      visiting={visitOk ? visiting : null}
      onVisit={setVisiting}
      onControl={(a) => void control(a)}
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
