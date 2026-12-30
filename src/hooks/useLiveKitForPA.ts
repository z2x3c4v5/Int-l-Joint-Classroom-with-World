import { useEffect, useRef, useState } from 'react';
import {
  AudioPresets,
  ConnectionQuality,
  VideoPreset,
  Room,
  RoomEvent,
  Track,
  DisconnectReason,
  type LocalTrack,
  type RemoteParticipant,
  type RemoteTrack,
  type RemoteTrackPublication,
} from 'livekit-client';
import { httpsCallable } from 'firebase/functions';
import { functions } from '../lib/firebase';

/** Faces for led classes: smooth enough to talk to, light enough for school Wi-Fi. */
const FACE = new VideoPreset(640, 360, 300_000, 15);
const SMALL_FACE = new VideoPreset(320, 180, 110_000, 15);
const WEAK_MS = 12_000;

const LIVEKIT_URL = import.meta.env.VITE_LIVEKIT_URL as string;

export interface RemoteMedia {
  identity: string;
  name: string;
  videoEl: HTMLVideoElement | null;
  audioEl: HTMLAudioElement | null;
  micOn: boolean;
  camOn: boolean;
}

export interface ActiveScreenShare {
  identity: string;
  name: string;
  videoEl: HTMLVideoElement;
  isLocal: boolean;
}

/**
 * Joins a LiveKit room scoped to the current Private Area (or the shared
 * hallway room). Leaves automatically when the user walks out — that's the
 * private guarantee. With paId = null the hook holds no connection.
 *
 * `proximity` mode (the hallway): nothing is auto-subscribed. The caller
 * passes the set of nearby identities to setNearby() and only those people's
 * tracks are subscribed, so far-away students cost no bandwidth and can't be
 * heard at all.
 */
export function useLiveKitForPA(
  sessionCode: string,
  paId: string | null,
  displayName: string,
  opts: {
    proximity?: boolean;
    /** false = watch only (class-mode audience): no camera/mic is opened. */
    publish?: boolean;
    /** Small video (360p) for weak school networks. */
    light?: boolean;
    /** false = don't download anyone's camera; audio and screen share stay. */
    receiveVideo?: boolean;
    /** Teacher only: lets the server admit them to any room. */
    passcode?: string;
  } = {},
) {
  const proximity = !!opts.proximity;
  const publish = opts.publish !== false;
  const { light, passcode } = opts;
  const receiveVideo = opts.receiveVideo !== false;
  const [room, setRoom] = useState<Room | null>(null);
  const [remotes, setRemotes] = useState<Record<string, RemoteMedia>>({});
  const [screenShare, setScreenShare] = useState<ActiveScreenShare | null>(null);
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [screenOn, setScreenOn] = useState(false);
  const [connecting, setConnecting] = useState(false);
  // Bumped to rejoin after a failed join or a dropped connection.
  const [attempt, setAttempt] = useState(0);
  const retriesRef = useRef(0);
  // What the student chose, so changing rooms never re-opens a muted mic.
  const wantRef = useRef({ mic: true, cam: true });
  const receiveVideoRef = useRef(receiveVideo);
  const roomRef = useRef<Room | null>(null);
  const proximityRef = useRef(proximity);
  // null = subscribe to everyone (private rooms); a Set = only these people.
  const nearbyRef = useRef<Set<string> | null>(null);
  // Per-person volume (0–1) for hallway distance fading.
  const volumesRef = useRef<Record<string, number>>({});
  const [canPlayAudio, setCanPlayAudio] = useState(true);
  // The line has been too weak for a while, even at the lowest picture quality.
  const [weak, setWeak] = useState(false);
  // Identities currently talking (includes the local participant).
  const [speakers, setSpeakers] = useState<Set<string>>(new Set());

  function applySubscriptions(p: RemoteParticipant) {
    const near = !proximityRef.current || (nearbyRef.current?.has(p.identity) ?? false);
    p.trackPublications.forEach((pub) => {
      const want = near && (receiveVideoRef.current || pub.source !== Track.Source.Camera);
      if (pub.isDesired !== want) pub.setSubscribed(want);
    });
  }

  useEffect(() => {
    if (!paId) return;
    let cancelled = false;
    let joined: Room | null = null;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let weakTimer: ReturnType<typeof setTimeout> | undefined;
    proximityRef.current = proximity;
    const sounds = new WeakMap<RemoteTrack, HTMLAudioElement>();

    function rejoinSoon() {
      if (cancelled || retry) return;
      const delay = Math.min(30_000, 2_000 * 2 ** retriesRef.current++);
      retry = setTimeout(() => setAttempt((n) => n + 1), delay);
    }

    async function joinNew(targetPa: string) {
      setConnecting(true);
      let devices: Promise<PromiseSettledResult<LocalTrack[]>[]> | null = null;
      const release = () => void devices?.then((all) => all.forEach((d) => d.status === 'fulfilled' && d.value.forEach((t) => t.stop())));
      try {
        const r = new Room({
          // Small face tiles need no extra-sharp picture on a high-density screen.
          adaptiveStream: light ? { pixelDensity: 1 } : true,
          dynacast: true,
          publishDefaults: light
            ? { simulcast: true, videoSimulcastLayers: [SMALL_FACE], videoEncoding: FACE.encoding, audioPreset: AudioPresets.speech }
            : { simulcast: true },
          ...(light ? { videoCaptureDefaults: { resolution: { ...FACE.resolution, frameRate: 15 } } } : {}),
          // Route audio through Web Audio so per-person volume works
          // everywhere, including iOS Safari (which ignores element.volume).
          webAudioMix: true,
        });
        joined = r;
        // Cameras are slow to start, so start them while the call is being set up. A denied/missing
        // camera or mic must not block the room: try each device on its own.
        const wantCam = wantRef.current.cam && receiveVideoRef.current;
        const wantMic = wantRef.current.mic;
        const me = r.localParticipant;
        if (publish) devices = Promise.allSettled([wantCam ? me.createTracks({ video: true }) : [], wantMic ? me.createTracks({ audio: true }) : []]);

        const getToken = httpsCallable<
          { sessionCode: string; paId: string; name: string; passcode?: string },
          { token: string }
        >(functions, 'mintLiveKitToken');
        const res = await getToken({
          sessionCode,
          paId: targetPa,
          name: displayName,
          ...(passcode ? { passcode } : {}),
        });
        if (cancelled) {
          release();
          return;
        }

        r.on(RoomEvent.Disconnected, (reason) => {
          // Same student in a second tab: stay out instead of fighting over the seat.
          if (cancelled || reason === DisconnectReason.DUPLICATE_IDENTITY) return;
          resetState();
          rejoinSoon();
        });
        r.on(RoomEvent.AudioPlaybackStatusChanged, () => setCanPlayAudio(r.canPlaybackAudio));
        r.on(RoomEvent.ConnectionQualityChanged, (q, who) => {
          if (cancelled || !who.isLocal) return;
          if (q !== ConnectionQuality.Poor && q !== ConnectionQuality.Lost) {
            clearTimeout(weakTimer);
            weakTimer = undefined;
            setWeak(false);
          } else weakTimer ??= setTimeout(() => setWeak(true), WEAK_MS);
        });
        r.on(RoomEvent.ActiveSpeakersChanged, (list) => {
          if (cancelled) return;
          setSpeakers((prev) => {
            const next = new Set(list.map((p) => p.identity));
            if (next.size === prev.size && [...next].every((id) => prev.has(id))) return prev;
            return next;
          });
        });

        r.on(RoomEvent.TrackSubscribed, (track, pub, participant) => {
          if (cancelled) return;
          attachTrack(track, pub, participant);
          const v = volumesRef.current[participant.identity];
          if (v !== undefined) participant.setVolume(v);
        });
        r.on(RoomEvent.TrackUnsubscribed, (track, pub, participant) => {
          track.detach().forEach((el) => el.remove());
          // LiveKit has already let go of the element, so it must be found here.
          sounds.get(track)?.remove();
          if (cancelled) return;
          if (pub.source === Track.Source.ScreenShare) {
            setScreenShare((cur) => (cur?.identity === participant.identity ? null : cur));
            return;
          }
          if (pub.source === Track.Source.ScreenShareAudio || pub.source === Track.Source.Unknown) return;
          // Drop the dead element; remove the tile once nothing is left
          // (e.g. they walked out of hearing range).
          setRemotes((prev) => {
            const cur = prev[participant.identity];
            if (!cur) return prev;
            const next = {
              ...cur,
              videoEl: track.kind === Track.Kind.Video ? null : cur.videoEl,
              audioEl: track.kind === Track.Kind.Audio ? null : cur.audioEl,
            };
            const copy = { ...prev };
            if (!next.videoEl && !next.audioEl) delete copy[participant.identity];
            else copy[participant.identity] = next;
            return copy;
          });
        });
        r.on(RoomEvent.TrackPublished, (_pub, participant) => applySubscriptions(participant));
        r.on(RoomEvent.ParticipantConnected, (participant) => applySubscriptions(participant));
        r.on(RoomEvent.ParticipantDisconnected, (p) => {
          if (cancelled) return;
          setRemotes((prev) => {
            const next = { ...prev };
            delete next[p.identity];
            return next;
          });
          setScreenShare((cur) => (cur?.identity === p.identity ? null : cur));
        });
        r.on(RoomEvent.TrackMuted, (pub, p) => {
          if (cancelled || p.isLocal || pub.source === Track.Source.ScreenShare || pub.source === Track.Source.Unknown) return;
          updateRemoteMute(p.identity, pub.kind, true);
        });
        r.on(RoomEvent.TrackUnmuted, (pub, p) => {
          if (cancelled || p.isLocal || pub.source === Track.Source.ScreenShare || pub.source === Track.Source.Unknown) return;
          updateRemoteMute(p.identity, pub.kind, false);
        });

        await r.connect(LIVEKIT_URL, res.data.token, { autoSubscribe: !proximityRef.current });
        if (cancelled) {
          release();
          await r.disconnect();
          return;
        }
        retriesRef.current = 0;
        roomRef.current = r;
        if (!publish) {
          r.remoteParticipants.forEach(applySubscriptions);
          setCamOn(false);
          setMicOn(false);
          setCanPlayAudio(r.canPlaybackAudio);
          setRoom(r);
          return;
        }
        // People already in the room don't fire TrackPublished — sync them now.
        r.remoteParticipants.forEach(applySubscriptions);
        const [cam, mic] = await devices!;
        // They may have walked out while the permission prompt was open.
        if (cancelled) {
          release();
          await r.disconnect();
          return;
        }
        await Promise.all([cam, mic].flatMap((d) => (d.status === 'fulfilled' ? d.value.map((t) => me.publishTrack(t)) : [])));
        setCamOn(wantCam && cam.status === 'fulfilled');
        setMicOn(wantMic && mic.status === 'fulfilled');
        if (cam.status === 'rejected') console.warn('Camera unavailable', cam.reason);
        if (mic.status === 'rejected') console.warn('Microphone unavailable', mic.reason);
        setRoom(r);
      } catch (err) {
        release();
        if (!cancelled) {
          console.error('LiveKit join failed', err);
          rejoinSoon();
        }
      } finally {
        if (!cancelled) setConnecting(false);
      }
    }

    function attachTrack(track: RemoteTrack, pub: RemoteTrackPublication, participant: RemoteParticipant) {
      // Screen share is treated as a single global tile, not stacked under
      // the participant's webcam tile.
      if (pub.source === Track.Source.ScreenShare && track.kind === Track.Kind.Video) {
        const el = document.createElement('video');
        el.autoplay = true;
        el.playsInline = true;
        el.muted = true;
        track.attach(el);
        setScreenShare({
          identity: participant.identity,
          name: participant.name ?? participant.identity,
          videoEl: el,
          isLocal: false,
        });
        return;
      }
      // Unknown = the AI interpreter's voice, played next to the pupil's own.
      if (pub.source === Track.Source.ScreenShareAudio || (pub.source === Track.Source.Unknown && track.kind === Track.Kind.Audio)) {
        const el = document.createElement('audio');
        el.autoplay = true;
        track.attach(el);
        document.body.appendChild(el);
        sounds.set(track, el);
        return;
      }

      setRemotes((prev) => {
        const cur = prev[participant.identity] ?? {
          identity: participant.identity,
          name: participant.name ?? participant.identity,
          videoEl: null,
          audioEl: null,
          micOn: true,
          camOn: true,
        };
        if (track.kind === Track.Kind.Video) {
          const el = document.createElement('video');
          el.autoplay = true;
          el.playsInline = true;
          el.muted = true;
          track.attach(el);
          return { ...prev, [participant.identity]: { ...cur, videoEl: el } };
        }
        if (track.kind === Track.Kind.Audio) {
          const el = document.createElement('audio');
          el.autoplay = true;
          track.attach(el);
          document.body.appendChild(el);
        sounds.set(track, el);
          return { ...prev, [participant.identity]: { ...cur, audioEl: el } };
        }
        return prev;
      });
    }

    function updateRemoteMute(identity: string, kind: Track.Kind, muted: boolean) {
      setRemotes((prev) => {
        const cur = prev[identity];
        if (!cur) return prev;
        if (kind === Track.Kind.Audio) return { ...prev, [identity]: { ...cur, micOn: !muted } };
        if (kind === Track.Kind.Video) return { ...prev, [identity]: { ...cur, camOn: !muted } };
        return prev;
      });
    }

    function resetState() {
      roomRef.current = null;
      setRoom(null);
      setRemotes({});
      setScreenShare(null);
      setScreenOn(false);
      setSpeakers(new Set());
      setConnecting(false);
      setWeak(false);
    }

    void joinNew(paId);

    // Runs on every room change AND on unmount: the call must really end,
    // or the camera would stay live after the student leaves.
    return () => {
      cancelled = true;
      clearTimeout(retry);
      clearTimeout(weakTimer);
      void joined?.disconnect();
      resetState();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionCode, paId, displayName, publish, passcode, attempt]);

  useEffect(() => {
    receiveVideoRef.current = receiveVideo;
    roomRef.current?.remoteParticipants.forEach(applySubscriptions);
  }, [receiveVideo]);

  /** Distance fading: 0 = silent, 1 = full. Unlisted people play at full. */
  function setVolumes(v: Record<string, number>) {
    volumesRef.current = v;
    roomRef.current?.remoteParticipants.forEach((p) => {
      const vol = v[p.identity] ?? 1;
      p.setVolume(vol);
      p.setVolume(vol, Track.Source.ScreenShareAudio);
    });
  }

  /** Must run inside a click/tap if the browser blocked autoplay audio. */
  async function startAudio() {
    await roomRef.current?.startAudio();
    setCanPlayAudio(roomRef.current?.canPlaybackAudio ?? true);
  }

  /** Hallway only: subscribe to exactly these identities, drop everyone else. */
  function setNearby(ids: Set<string>) {
    nearbyRef.current = ids;
    roomRef.current?.remoteParticipants.forEach(applySubscriptions);
  }

  async function toggleMic() {
    if (!room) return;
    const enabled = !micOn;
    wantRef.current.mic = enabled;
    await room.localParticipant.setMicrophoneEnabled(enabled);
    setMicOn(enabled);
  }
  async function toggleCam() {
    if (!room) return;
    const enabled = !camOn;
    wantRef.current.cam = enabled;
    await room.localParticipant.setCameraEnabled(enabled);
    setCamOn(enabled);
  }
  async function toggleScreen() {
    if (!room) return;
    const enabled = !screenOn;
    try {
      await room.localParticipant.setScreenShareEnabled(enabled, { audio: true });
      setScreenOn(enabled);
      if (enabled) {
        const pub = room.localParticipant.getTrackPublication(Track.Source.ScreenShare);
        const track = pub?.videoTrack;
        if (track) {
          const el = document.createElement('video');
          el.autoplay = true;
          el.playsInline = true;
          el.muted = true;
          track.attach(el);
          setScreenShare({
            identity: room.localParticipant.identity,
            name: displayName,
            videoEl: el,
            isLocal: true,
          });
        }
        // Whoever stops via the browser bar (not our button) — listen for end.
        const pubAfter = room.localParticipant.getTrackPublication(Track.Source.ScreenShare);
        pubAfter?.videoTrack?.once('ended', () => {
          setScreenOn(false);
          setScreenShare((cur) => (cur?.isLocal ? null : cur));
        });
      } else {
        setScreenShare((cur) => (cur?.isLocal ? null : cur));
      }
    } catch (err) {
      console.error('Screen share toggle failed', err);
      setScreenOn(false);
    }
  }

  return {
    room,
    remotes,
    screenShare,
    micOn,
    camOn,
    screenOn,
    connecting,
    toggleMic,
    toggleCam,
    toggleScreen,
    setNearby,
    setVolumes,
    canPlayAudio,
    startAudio,
    speakers,
    weak,
  };
}
