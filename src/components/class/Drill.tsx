import { useEffect, useRef, useState } from 'react';
import { speak } from './Speak';
import { romanize } from '../../lib/romanize';
import Icon from '../Icon';
import { readDrill, saveDrill, TIMES, wordsFor } from '../../lib/drill';
import type { Lesson } from '../../../functions/src/smalltalk';
import { useI18n } from '../../lib/i18n';

type Beat = 'idle' | 'listen' | 'talk' | 'good' | 'quiet';
/** This much voice is one try; a cough or a click is not. */
const VOICE_MS = 400;
const WAIT_MS = 6000;

/**
 * First words, said three times each: hear it, say it, and the next phrase
 * opens. The mic only tells whether there was a voice (not which words), on
 * this device; nothing is recorded or sent.
 */
export default function Drill({ code, name, lesson, onProgress }: { code: string; name: string; lesson: Lesson | null; onProgress: (phrases: number) => void }) {
  const { t, lang } = useI18n();
  const words = wordsFor(lang, lesson);
  const total = words.length;
  const [said, setSaid] = useState(() => readDrill(code, lang, total));
  const [beat, setBeat] = useState<Beat>('idle');
  /** No microphone to listen with: the pupil says so by hand. */
  const [byHand, setByHand] = useState(false);
  const run = useRef(0);
  const mic = useRef<{ stream: MediaStream; audio: AudioContext; loud: () => number } | null>(null);
  const bar = useRef<HTMLDivElement>(null);
  const done = said >= total * TIMES;
  const at = Math.min(total - 1, Math.floor(said / TIMES));
  const times = done ? TIMES : said % TIMES;
  const { read, voice: accent } = words[at];
  const say = words[at].say.replace('{name}', romanize(name));
  const means = words[at].means.replace('{name}', name);

  const report = useRef(onProgress);
  report.current = onProgress;
  const phrases = Math.floor(said / TIMES);
  useEffect(() => report.current(phrases), [phrases]);

  function closeMic() {
    mic.current?.stream.getTracks().forEach((x) => x.stop());
    void mic.current?.audio.close();
    mic.current = null;
  }
  useEffect(() => () => {
    run.current++;
    closeMic();
  }, []);

  function count(n: number) {
    setSaid(n);
    saveDrill(code, lang, n);
  }

  async function openMic(): Promise<boolean> {
    if (mic.current) return true;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const audio = new AudioContext();
      await audio.resume();
      const meter = audio.createAnalyser();
      meter.fftSize = 4096;
      audio.createMediaStreamSource(stream).connect(meter);
      const data = new Uint8Array(meter.fftSize);
      mic.current = { stream, audio, loud: () => {
        meter.getByteTimeDomainData(data);
        return Math.min(1, data.reduce((m, v) => Math.max(m, Math.abs(v - 128)), 0) / 60);
      } };
      return true;
    } catch {
      return false;
    }
  }

  /** One phrase to the end, from however many times it has been said. */
  async function start() {
    const mine = ++run.current;
    const gone = () => run.current !== mine;
    const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
    setBeat('listen');
    const heard = await openMic();
    if (gone()) return closeMic();
    setByHand(!heard);
    for (let n = said; ; ) {
      setBeat('listen');
      await speak(say, accent);
      await pause(250);
      if (gone()) return;
      setBeat('talk');
      if (!heard) return; // the button below counts
      let voice = 0;
      for (const from = Date.now(); Date.now() - from < WAIT_MS && voice < VOICE_MS; ) {
        await pause(100);
        if (gone()) return;
        const loud = mic.current?.loud() ?? 0;
        if (bar.current) bar.current.style.width = `${Math.round(loud * 100)}%`;
        if (loud > 0.2) voice += 100;
      }
      if (voice < VOICE_MS) {
        closeMic();
        return setBeat('quiet');
      }
      // Let the sentence end before the next one begins.
      for (let still = 0; still < 500; ) {
        await pause(100);
        if (gone()) return;
        still = (mic.current?.loud() ?? 0) > 0.2 ? 0 : still + 100;
        if ((voice += 100) > WAIT_MS) break;
      }
      n++;
      setBeat('good');
      count(n);
      await pause(700);
      if (gone()) return;
      if (n % TIMES === 0) {
        closeMic();
        return setBeat('idle');
      }
    }
  }

  function countByHand() {
    const n = said + 1;
    count(n);
    if (n % TIMES === 0) setBeat('idle');
    else void start();
  }

  if (done) {
    return (
      <div className="gc-rise rounded-xl bg-sun px-4 py-3">
        <p className="font-extrabold sm:text-lg">{t('drill.done')}</p>
        <ul className="mt-1 text-sm sm:text-base leading-snug grid sm:grid-cols-2 gap-x-4">{words.map((w) => <li key={w.say} lang={w.voice.slice(0, 2)}>✓ {w.say.replace('{name}', romanize(name))}</li>)}</ul>
      </div>
    );
  }
  const busy = beat === 'listen' || beat === 'talk' || beat === 'good';
  return (
    <div>
      <div key={at} className="gc-slide rounded-xl bg-floor px-3 py-2.5 flex items-center gap-3">
        <div className="flex-1 min-w-0">
          <p lang={accent.slice(0, 2)} className="text-lg sm:text-2xl short:text-lg font-extrabold leading-snug text-balance">{say}</p>
          {read && <p className="text-sm">{read}</p>}
          {means && <p className="text-sm sm:text-base short:text-sm text-ink/75">{means}</p>}
        </div>
        <div role="img" aria-label={t('drill.times', { n: times, total: TIMES })} className="shrink-0 flex gap-1">
          {Array.from({ length: TIMES }, (_, i) => (
            <span key={i} className={`w-7 h-7 sm:w-9 sm:h-9 grid place-items-center rounded-full font-extrabold ${i < times ? 'gc-pop bg-sun' : 'bg-white text-ink/60'}`}>{i < times ? '★' : i + 1}</span>
          ))}
        </div>
      </div>
      {busy ? (
        <div role="status" className={`mt-2 min-h-13 rounded-xl px-4 py-2 font-extrabold sm:text-lg flex flex-col justify-center ${beat === 'talk' ? 'bg-intl text-white' : beat === 'good' ? 'bg-sun' : 'bg-ink/8'}`}>
          <span className="flex items-center gap-2"><Icon name={beat === 'listen' ? 'sound' : beat === 'talk' ? 'mic' : 'heart'} size={22} /> {t(`drill.${beat}`)}</span>
          {beat === 'talk' && !byHand && <span className="mt-1.5 h-2 rounded-full bg-white/35 overflow-hidden"><span ref={bar} className="block h-full bg-white rounded-full" style={{ width: 0 }} /></span>}
        </div>
      ) : (
        <button onClick={() => void start()} className="mt-2 w-full min-h-13 px-4 rounded-xl bg-board text-white font-extrabold sm:text-lg flex items-center justify-center gap-2 hover:bg-board-deep">
          <Icon name="sound" size={22} /> {t(beat === 'quiet' ? 'drill.again' : 'drill.start')}
        </button>
      )}
      {beat === 'talk' && byHand && <button onClick={countByHand} className="mt-2 w-full min-h-13 rounded-xl bg-board text-white font-extrabold">{t('drill.said')}</button>}
      <p className={`mt-1.5 text-sm text-ink/75 ${beat === 'quiet' || byHand ? '' : 'short:hidden'}`}>{beat === 'quiet' ? <b className="text-intl">{t('drill.quiet')}</b> : byHand ? t('drill.noMic') : t('drill.how')}</p>
    </div>
  );
}
