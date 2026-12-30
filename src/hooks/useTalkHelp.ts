import { useEffect, useRef, useState } from 'react';
import { onValue, ref } from 'firebase/database';
import { httpsCallable } from 'firebase/functions';
import { RoomEvent, Track, type LocalTrackPublication, type Participant, type Room } from 'livekit-client';
import { functions, rtdb } from '../lib/firebase';
import { NO_HELP, type RoomHelp } from '../../functions/src/help';

interface Reply {
  ok: boolean;
  reason?: string;
  secret?: string;
  url?: string;
}

const TOPIC = 'caption';
/** The last words are still being translated when the 20 seconds are over. */
const FLUSH_MS = 2500;

/** AI help per talk room. Pupils follow their own room, the teacher all of them. */
export function useHelps(code: string, roomId: string | null, all: boolean): Record<string, RoomHelp> {
  const [helps, setHelps] = useState<Record<string, RoomHelp>>({});
  useEffect(() => {
    setHelps({});
    if (!all && !roomId) return;
    return onValue(
      ref(rtdb, `rooms/${code}/help${all ? '' : `/${roomId}`}`),
      (s) => {
        const raw = (all ? s.val() : { [roomId!]: s.val() }) as Record<string, RoomHelp | null> | null;
        setHelps(Object.fromEntries(Object.entries(raw ?? {}).map(([id, h]) => [id, { ...NO_HELP, ...h }])));
      },
      console.error,
    );
  }, [code, roomId, all]);
  return helps;
}

/**
 * Live interpreting for one 20-second turn. Each pupil's browser sends its own
 * microphone to the AI and passes the result on to the room: the words as
 * captions, the voice as an extra audio track. Nothing is sent outside a turn,
 * and a muted microphone stays silent for the AI too.
 */
export function useInterpreter(code: string, room: Room | null, uid: string | null, help: RoomHelp | undefined, now: number, speak: boolean) {
  const [captions, setCaptions] = useState<Record<string, string>>({});
  const mine = useRef<Promise<Reply> | null>(null);
  const nowRef = useRef(now);
  nowRef.current = now;
  const until = help?.voiceUntil ?? 0;

  const call = async (kind: 'hint' | 'voice' | 'join') =>
    (await httpsCallable<object, Reply>(functions, 'talkHelp', { timeout: 50_000 })({ code, kind })).data;

  useEffect(() => {
    if (!room) return;
    const got = (data: Uint8Array, from?: Participant, _kind?: unknown, topic?: string) => {
      if (topic !== TOPIC || !from) return;
      setCaptions((c) => ({ ...c, [from.identity]: new TextDecoder().decode(data).slice(-400) }));
    };
    room.on(RoomEvent.DataReceived, got);
    return () => {
      room.off(RoomEvent.DataReceived, got);
      setCaptions({});
    };
  }, [room]);

  useEffect(() => {
    if (!room || until <= nowRef.current) return;
    setCaptions({});
    if (!uid || !speak) return;
    const pc = new RTCPeerConnection();
    const events = pc.createDataChannel('oai-events');
    let closed = false;
    let voice: Promise<LocalTrackPublication> | null = null;
    let text = '';
    let sent = 0;

    const share = () => {
      sent = Date.now();
      room.localParticipant.publishData(new TextEncoder().encode(text.slice(-300)), { reliable: true, topic: TOPIC }).catch(console.error);
    };
    let later: ReturnType<typeof setTimeout> | undefined;
    events.onmessage = (e) => {
      const m = JSON.parse(e.data as string) as { type?: string; delta?: string };
      if (m.type === 'error') console.error('Interpreter', m);
      if (m.type !== 'session.output_transcript.delta' || !m.delta) return;
      text += m.delta;
      setCaptions((c) => ({ ...c, [uid]: text }));
      clearTimeout(later);
      if (Date.now() - sent > 200) share();
      else later = setTimeout(share, 200);
    };
    pc.ontrack = (e) => {
      if (closed) return;
      voice = room.localParticipant.publishTrack(e.track, { name: 'interpreter', source: Track.Source.Unknown });
      voice.catch(console.error);
    };

    const close = () => {
      if (closed) return;
      closed = true;
      clearTimeout(later);
      // Also when it was still being published. After leaving, the room is gone anyway.
      voice?.then((pub) => pub.track && room.localParticipant.unpublishTrack(pub.track)).catch(() => {});
      pc.close();
    };
    const end = setTimeout(() => {
      if (events.readyState === 'open') events.send(JSON.stringify({ type: 'session.close' }));
      setTimeout(close, FLUSH_MS);
    }, until - nowRef.current);

    void (async () => {
      const mic = room.localParticipant.getTrackPublication(Track.Source.Microphone)?.audioTrack?.mediaStreamTrack;
      if (!mic) return close();
      const key = await (mine.current ?? call('join'));
      mine.current = null;
      if (closed || !key.secret || !key.url) return close();
      pc.addTrack(mic, new MediaStream([mic]));
      await pc.setLocalDescription(await pc.createOffer());
      const res = await fetch(key.url, {
        method: 'POST',
        headers: { Authorization: `Bearer ${key.secret}`, 'Content-Type': 'application/sdp' },
        body: pc.localDescription!.sdp,
      });
      if (!res.ok) throw new Error(`Interpreter ${res.status}`);
      const sdp = await res.text();
      if (!closed) await pc.setRemoteDescription({ type: 'answer', sdp });
    })().catch((err) => {
      console.error(err);
      close();
    });
    return () => {
      clearTimeout(end);
      close();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room, uid, speak, until]);

  return {
    captions,
    ask: async (kind: 'hint' | 'voice'): Promise<string | null> => {
      const reply = call(kind);
      // The turn may show up in the database before this call returns.
      if (kind === 'voice') mine.current = reply;
      try {
        const r = await reply;
        if (!r.ok) mine.current = null;
        return r.ok ? null : r.reason ?? 'fail';
      } catch (err) {
        console.error(err);
        mine.current = null;
        return 'fail';
      }
    },
  };
}
