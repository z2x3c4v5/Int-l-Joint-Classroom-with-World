import { useEffect, useRef, useState } from 'react';
import Icon from '../Icon';
import { useI18n } from '../../lib/i18n';

/**
 * Try the camera and mic before the first talk, so permission prompts and
 * dead microphones show up while waiting instead of eating talk time.
 * Everything stays in the browser; nobody else sees or hears it.
 */
export default function DeviceCheck({ onGood }: { onGood?: () => void }) {
  const { t } = useI18n();
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [failed, setFailed] = useState(false);
  const [heard, setHeard] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const goodRef = useRef(onGood);
  goodRef.current = onGood;
  const aliveRef = useRef(true);

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);

  async function start() {
    setFailed(false);
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      if (!aliveRef.current) return s.getTracks().forEach((x) => x.stop());
      setStream(s);
    } catch {
      setFailed(true);
    }
  }

  useEffect(() => {
    if (!stream) return;
    const video = videoRef.current!;
    video.srcObject = stream;
    video.play().catch(() => {});
    const audio = new AudioContext();
    const meter = audio.createAnalyser();
    // Longer than the 100 ms between looks, so a short word is never missed.
    meter.fftSize = 8192;
    audio.createMediaStreamSource(stream).connect(meter);
    const data = new Uint8Array(meter.fftSize);
    const id = setInterval(() => {
      meter.getByteTimeDomainData(data);
      const level = Math.min(1, Math.max(...Array.from(data, (v) => Math.abs(v - 128))) / 60);
      if (barRef.current) barRef.current.style.width = `${Math.round(level * 100)}%`;
      if (level > 0.25) {
        setHeard(true);
        goodRef.current?.();
      }
    }, 100);
    return () => {
      clearInterval(id);
      stream.getTracks().forEach((x) => x.stop());
      void audio.close();
    };
  }, [stream]);

  if (!stream) {
    return (
      <div className="flex flex-col items-start gap-2">
        <button onClick={start} className="h-12 px-5 rounded-xl bg-board text-white font-extrabold flex items-center gap-2 hover:bg-board-deep">
          <Icon name="cam" /> {t('check.start')}
        </button>
        <p className="text-sm text-ink/75">{failed ? t('check.failed') : t('check.why')}</p>
      </div>
    );
  }
  return (
    <div className="w-40 sm:w-56">
      <video ref={videoRef} muted playsInline className="w-full aspect-video object-cover rounded-lg bg-black -scale-x-100" />
      <div className="mt-2 h-2.5 rounded-full bg-ink/12 overflow-hidden">
        <div ref={barRef} className="h-full bg-board rounded-full" style={{ width: 0 }} />
      </div>
      <p className="mt-1.5 text-sm font-bold text-center">{heard ? t('check.good') : t('check.say')}</p>
      <button onClick={() => setStream(null)} className="block mx-auto mt-1 text-sm underline">{t('check.stop')}</button>
    </div>
  );
}
