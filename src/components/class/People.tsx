import { useEffect, useRef } from 'react';
import { getSprite, SPRITE_H, SPRITE_W, type Look } from '../../game/sprites';
import type { Member } from '../../lib/classMode';
import { useI18n, type StringKey } from '../../lib/i18n';

const EMO_MS = 4000;

export function Character({ look, height, bob }: { look: Look; height: number; bob?: boolean }) {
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
      style={{ height, width: (height * SPRITE_W) / SPRITE_H, imageRendering: 'pixelated', animationDelay: `-${look.hairColor * 0.3 + look.shirt * 0.17}s` }}
    />
  );
}

export function CountryTag({ m }: { m: Member }) {
  const { t } = useI18n();
  return (
    <span className={`px-2 py-0.5 rounded text-xs font-bold text-white shrink-0 ${m.country === 'KR' ? 'bg-kr' : 'bg-intl'}`}>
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
      className={`${emo ? 'gc-float' : 'gc-pop'} absolute -top-2 right-1 z-10 bg-white rounded-full w-8 h-8 grid place-items-center text-lg shadow`}
    >
      {emo ?? '✋'}
    </span>
  );
}
