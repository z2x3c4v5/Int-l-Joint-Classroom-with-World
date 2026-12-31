import { useEffect, useRef } from 'react';
import type { Member } from '../../lib/classMode';
import { useI18n, type StringKey } from '../../lib/i18n';
import Icon from '../Icon';
import { Face } from './Friend';

export { Face };

const EMO_MS = 4000;

export interface Said {
  en: string;
  ko: string;
}

export interface PersonMedia {
  /** A <video>; the demo passes a drawing instead. */
  videoEl: HTMLElement | null;
  micOn: boolean;
  camOn: boolean;
  speaking: boolean;
  isLocal?: boolean;
}

export function CountryTag({ m }: { m: Member }) {
  const { t } = useI18n();
  return (
    <span className={`px-2 py-0.5 rounded-full text-xs font-bold text-white shrink-0 ${m.country === 'KR' ? 'bg-kr' : 'bg-intl'}`}>
      {t(`class.country.${m.country}` as StringKey)}
    </span>
  );
}

/** A reaction that floats up and fades, or a raised hand that stays. */
export function Emote({ m, now }: { m: Member; now: number }) {
  const emo = m.emo && m.emoTs && now - m.emoTs < EMO_MS ? m.emo : null;
  if (!emo && !m.hand) return null;
  return (
    <span
      key={emo ? `${emo}${m.emoTs}` : 'hand'}
      className={`${emo ? 'gc-float' : 'gc-pop'} absolute -top-2 right-0 z-10 bg-white rounded-full w-8 h-8 grid place-items-center text-lg shadow`}
    >
      {emo ?? '✋'}
    </span>
  );
}

export function Video({ el, mirror, fit = 'cover' }: { el: HTMLElement; mirror?: boolean; fit?: 'cover' | 'contain' }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = ref.current!;
    el.style.cssText = `width:100%;height:100%;object-fit:${fit};${mirror ? 'transform:scaleX(-1)' : ''}`;
    node.appendChild(el);
    // Moving a <video> in the page pauses it.
    if (el instanceof HTMLVideoElement) el.play().catch(() => {});
    return () => {
      if (el.parentNode === node) node.removeChild(el);
    };
  }, [el, mirror, fit]);
  return <div ref={ref} className="absolute inset-0" />;
}

/** One person on camera; falls back to their stamp when there is no picture. */
export function PersonTile({
  member, name, media, isMe, says, className = '',
}: {
  member?: Member;
  name: string;
  media?: PersonMedia;
  isMe?: boolean;
  /** A sentence they tapped: shown to whoever is in the room. */
  says?: Said | null;
  className?: string;
}) {
  const { t, lang } = useI18n();
  const showVideo = media?.videoEl && media.camOn;
  return (
    <div
      data-tile={name}
      className={`relative min-h-0 min-w-0 rounded-2xl overflow-hidden transition-shadow ${
        !member ? 'bg-board-deep' : member.country === 'KR' ? 'bg-[#a8d0ff]' : 'bg-[#ffc4b3]'
      } ${media?.speaking ? 'ring-4 ring-sun' : ''} ${className}`}
    >
      {showVideo ? (
        <Video el={media.videoEl!} mirror={media.isLocal} />
      ) : (
        <div className="absolute inset-0 grid place-items-center">
          {member ? <Face m={member} size={72} /> : <span className="text-white/70"><Icon name="camOff" size={36} /></span>}
        </div>
      )}
      {says && (
        <p key={says.en} role="status" className="gc-pop absolute left-1.5 top-1.5 max-w-[calc(100%-0.75rem)] rounded-xl rounded-bl-none bg-sun text-ink px-2.5 py-1.5 tight:py-1 leading-tight">
          <b lang="en" className="block text-base sm:text-xl tight:text-sm text-balance">{says.en}</b>
          {lang === 'ko' && <span className="block text-xs sm:text-sm">{says.ko}</span>}
        </p>
      )}
      <div className="absolute left-1.5 bottom-1.5 right-1.5 flex items-center gap-1 min-w-0">
        <span className="bg-white text-ink text-xs sm:text-sm font-bold rounded-full pl-1.5 pr-2.5 py-0.5 max-w-full flex items-center gap-1.5 min-w-0">
          <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${!member ? 'bg-sun' : member.country === 'KR' ? 'bg-kr' : 'bg-intl'}`} />
          <span className="truncate">{isMe ? t('class.me') : name}</span>
        </span>
        {media && !media.micOn && <span className="bg-intl text-white rounded-full p-1 shrink-0"><Icon name="micOff" size={14} /></span>}
      </div>
    </div>
  );
}

/** The class standing together. One scrolling line while someone presents. */
/** Kim Minsu → Minsu, where there is no room for more. */
export const shortName = (m: Member) => (m.country === 'KR' ? m.name.replace(/^[A-Z][a-z]+ (?=[A-Z][a-z]+$)/, '') : m.name);

export function Crowd({ members, myUid, now, line }: { members: Member[]; myUid: string; now: number; line?: boolean }) {
  const { t } = useI18n();
  const kr = members.filter((m) => m.country === 'KR').length;
  return (
    <section className="text-white min-w-0" aria-label={t('class.inClass', { n: members.length })}>
      {!line && (
        <p className="text-center font-bold text-sm">
          {t('class.inClass', { n: members.length })} · {t('class.country.KR')} {kr} · {t('class.country.INTL')} {members.length - kr}
        </p>
      )}
      <ul className={line ? 'flex gap-1 overflow-x-auto pt-3 pb-1 [justify-content:safe_center]' : 'flex flex-wrap justify-center gap-x-1.5 gap-y-3 pt-4 pb-3'}>
        {members.map((m) => (
          <li key={m.uid} className="relative shrink-0 w-17 flex flex-col items-center">
            <Emote m={m} now={now} />
            <Face m={m} size={line ? 34 : 48} />
            <span className={`max-w-full truncate rounded-full px-1.5 text-xs leading-5 font-bold ${m.uid === myUid ? 'bg-sun text-ink' : m.country === 'KR' ? 'bg-white text-kr' : 'bg-white text-intl'}`}>
              {shortName(m)}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
