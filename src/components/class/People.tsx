import { useEffect, useRef } from 'react';
import { getSprite, SPRITE_H, SPRITE_W, type Look } from '../../game/sprites';
import type { Member } from '../../lib/classMode';
import { useI18n, type StringKey } from '../../lib/i18n';
import Icon from '../Icon';

const EMO_MS = 4000;

export interface PersonMedia {
  /** A <video>; the demo passes a drawing instead. */
  videoEl: HTMLElement | null;
  micOn: boolean;
  camOn: boolean;
  speaking: boolean;
  isLocal?: boolean;
}

export function Character({ look, height, bob }: { look: Look; height: number | string; bob?: boolean }) {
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
      className={bob ? 'gc-bob' : ''}
      style={{
        height,
        aspectRatio: `${SPRITE_W} / ${SPRITE_H}`,
        imageRendering: 'pixelated',
        animationDelay: `-${look.hairColor * 0.3 + look.shirt * 0.17}s`,
      }}
    />
  );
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

/** One person on camera; falls back to their character when there is no picture. */
export function PersonTile({
  member, name, media, isMe, className = '',
}: {
  member?: Member;
  name: string;
  media?: PersonMedia;
  isMe?: boolean;
  className?: string;
}) {
  const { t } = useI18n();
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
        <div className="absolute inset-0 flex items-end justify-center">
          {member ? <Character look={member.look} height="72%" /> : <span className="m-auto text-white/70"><Icon name="camOff" size={36} /></span>}
        </div>
      )}
      <div className="absolute left-1.5 bottom-1.5 right-1.5 flex items-center gap-1 min-w-0">
        <span className="bg-white text-ink text-xs sm:text-sm font-bold rounded-full pl-1.5 pr-2.5 py-0.5 max-w-full flex items-center gap-1.5 min-w-0">
          <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${!member ? 'bg-sun' : member.country === 'KR' ? 'bg-kr' : 'bg-intl'}`} />
          <span className="truncate">{name}{isMe && ` (${t('class.me')})`}</span>
        </span>
        {media && !media.micOn && <span className="bg-intl text-white rounded-full p-1 shrink-0"><Icon name="micOff" size={14} /></span>}
      </div>
    </div>
  );
}

/** The class standing together. One scrolling line while someone presents. */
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
          <li key={m.uid} className="relative shrink-0 w-16 flex flex-col items-center">
            <Emote m={m} now={now} />
            <Character look={m.look} height={line ? 40 : 56} bob />
            <span className={`max-w-full truncate rounded-full px-2 text-xs leading-5 font-bold ${m.uid === myUid ? 'bg-sun text-ink' : m.country === 'KR' ? 'bg-white text-kr' : 'bg-white text-intl'}`}>
              {m.name}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
