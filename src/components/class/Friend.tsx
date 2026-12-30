import type { ReactNode } from 'react';

/**
 * Every friend is a postage stamp with an animal on it. The animal comes from
 * the name, so it is the same on every screen and nobody has to pick or dress
 * anything; the paper's colour says Korea or overseas. (No dog, pig or monkey:
 * they can hurt in some of our partner countries.)
 */
const INK = '#14204a';
const eyes = (y = 56, dx = 15, r = 4.6, fill = INK) => (
  <g fill={fill}><circle cx={50 - dx} cy={y} r={r} /><circle cx={50 + dx} cy={y} r={r} /></g>
);
const smile = (y = 70, w = 7) => <path d={`M${50 - w} ${y}q${w / 2} ${w * 0.8} ${w} 0q${w / 2} ${w * 0.8} ${w} 0`} fill="none" stroke={INK} strokeWidth="3" strokeLinecap="round" />;
const nose = (y = 65, fill = INK) => <ellipse cx="50" cy={y} rx="5.500" ry="4" fill={fill} />;
const blush = <g fill="#ff8f7a" opacity=".55"><circle cx="24" cy="68" r="6" /><circle cx="76" cy="68" r="6" /></g>;
const both = (el: ReactNode) => <>{el}<g transform="matrix(-1 0 0 1 100 0)">{el}</g></>;
const head = (fill: string, rx = 37, ry = 33) => <ellipse cx="50" cy="60" rx={rx} ry={ry} fill={fill} />;

const ANIMALS: ReactNode[] = [
  // cat
  <>{both(<path d="M15 50L18 14L44 32z" fill="#f2a03d" />)}{both(<path d="M22 38L23 23L35 32z" fill="#ffd9b0" />)}{head('#f2a03d')}<path d="M50 28v13M39 30l2 10M61 30l-2 10" stroke="#c9741a" strokeWidth="4.500" strokeLinecap="round" />{eyes()}{nose(65, '#d6573f')}{smile()}{both(<path d="M20 62H5M20 69L7 73" stroke={INK} strokeWidth="2" strokeLinecap="round" />)}</>,
  // rabbit
  <>{both(<ellipse cx="35" cy="24" rx="10" ry="25" fill="#fff" transform="rotate(-8 35 24)" />)}{both(<ellipse cx="35" cy="25" rx="4.500" ry="17" fill="#ffb7c0" transform="rotate(-8 35 25)" />)}{head('#fff', 35, 31)}{eyes(58)}{blush}{nose(66, '#ff8f9d')}{smile(71)}</>,
  // panda
  <>{both(<circle cx="21" cy="30" r="13" fill={INK} />)}{head('#fff')}{both(<ellipse cx="34" cy="57" rx="10" ry="12" fill={INK} transform="rotate(25 34 57)" />)}{eyes(56, 15, 4, '#fff')}{nose(67)}{smile(73, 6)}</>,
  // bear
  <>{both(<circle cx="21" cy="31" r="13" fill="#9a6238" />)}{both(<circle cx="21" cy="31" r="6.500" fill="#d9a878" />)}{head('#9a6238')}<ellipse cx="50" cy="70" rx="17" ry="13" fill="#eccba4" />{eyes(53)}{nose(64)}{smile(71, 6)}</>,
  // fox
  <>{both(<path d="M13 48L15 10L43 31z" fill="#e8632c" />)}{both(<path d="M20 34L21 21L32 30z" fill={INK} />)}<path d="M12 48Q50 14 88 48Q84 76 50 93Q16 76 12 48z" fill="#e8632c" />{both(<path d="M13 56Q34 58 50 80V93Q18 78 13 56z" fill="#fff" />)}{eyes(56, 16)}{nose(80)}</>,
  // koala
  <>{both(<circle cx="17" cy="42" r="17" fill="#8b98ad" />)}{both(<circle cx="17" cy="43" r="9" fill="#f3c9cf" />)}{head('#a7b3c6', 34)}{eyes(55, 17)}<ellipse cx="50" cy="64" rx="8" ry="12" fill={INK} />{smile(81, 5)}</>,
  // tiger
  <>{both(<circle cx="21" cy="32" r="12" fill="#ffb52e" />)}{both(<circle cx="21" cy="32" r="5.500" fill="#fff" />)}{head('#ffb52e')}<path d="M50 27v14M39 29l3 10M61 29l-3 10" stroke={INK} strokeWidth="4.500" strokeLinecap="round" />{both(<path d="M14 56l11 3M15 68l10-1" stroke={INK} strokeWidth="4.500" strokeLinecap="round" />)}<ellipse cx="50" cy="73" rx="16" ry="12" fill="#fff" />{eyes(54)}{nose(67)}{smile(73, 6)}</>,
  // penguin
  <><ellipse cx="50" cy="57" rx="37" ry="37" fill="#26375f" />{both(<ellipse cx="37" cy="63" rx="17" ry="22" fill="#fff" />)}<ellipse cx="50" cy="75" rx="22" ry="17" fill="#fff" />{eyes(57, 13)}{blush}<path d="M40 66h20l-10 11z" fill="#ff9f1c" /></>,
  // owl
  <>{both(<path d="M17 46L16 17L42 28z" fill="#7b5ba6" />)}<ellipse cx="50" cy="58" rx="37" ry="36" fill="#7b5ba6" />{both(<circle cx="34" cy="53" r="17" fill="#fff" />)}{eyes(53, 15, 8)}{eyes(50, 13, 2.500, '#fff')}<path d="M43 63h14l-7 12z" fill="#ffb52e" /><path d="M36 82q4 5 8 0q6 5 12 0q4 5 8 0" fill="none" stroke="#c9b3e6" strokeWidth="3" strokeLinecap="round" /></>,
  // lion
  <>{Array.from({ length: 12 }, (_, i) => <circle key={i} cx={50 + 33 * Math.cos((i * Math.PI) / 6)} cy={56 + 31 * Math.sin((i * Math.PI) / 6)} r="13" fill="#b8571f" />)}<ellipse cx="50" cy="58" rx="30" ry="28" fill="#ffc95c" />{eyes(54, 13)}<ellipse cx="50" cy="70" rx="13" ry="10" fill="#fff3d6" />{nose(64)}{smile(70, 6)}</>,
  // deer
  <>{both(<path d="M34 34Q29 20 31 6M31 21L17 12" fill="none" stroke="#8a5a32" strokeWidth="5.500" strokeLinecap="round" />)}{both(<ellipse cx="14" cy="45" rx="13" ry="7.500" fill="#c98b52" transform="rotate(20 14 45)" />)}<ellipse cx="50" cy="60" rx="31" ry="33" fill="#c98b52" /><ellipse cx="50" cy="77" rx="18" ry="14" fill="#fbe6cb" /><g fill="#fff"><circle cx="50" cy="35" r="3" /><circle cx="41" cy="40" r="2.500" /><circle cx="59" cy="40" r="2.500" /></g>{eyes(56, 16)}{nose(70)}{smile(77, 6)}</>,
  // chick
  <><path d="M50 26Q44 12 36 14M50 26Q50 10 57 8M50 26Q58 17 66 18" fill="none" stroke="#e59400" strokeWidth="4.500" strokeLinecap="round" /><ellipse cx="50" cy="60" rx="37" ry="35" fill="#ffd84a" />{eyes(56, 17)}{blush}<path d="M38 64Q50 56 62 64Q50 77 38 64z" fill="#f27a1a" /></>,
  // frog
  <>{both(<circle cx="29" cy="33" r="15" fill="#54b15f" />)}{head('#54b15f', 39, 30)}{both(<circle cx="29" cy="32" r="9" fill="#fff" />)}{eyes(32, 20, 5)}{blush}<path d="M30 66Q50 82 70 66" fill="none" stroke={INK} strokeWidth="3.500" strokeLinecap="round" /></>,
  // elephant
  <>{both(<ellipse cx="16" cy="50" rx="17" ry="23" fill="#7fa3cf" />)}{both(<ellipse cx="16" cy="51" rx="9" ry="14" fill="#f3c9cf" />)}<ellipse cx="50" cy="52" rx="30" ry="31" fill="#9dbde2" />{eyes(50, 15)}<path d="M50 60Q49 84 62 88" fill="none" stroke="#7fa3cf" strokeWidth="13" strokeLinecap="round" /><path d="M44 70h11M46 78h11" stroke="#5f86b8" strokeWidth="2.500" strokeLinecap="round" /></>,
];

/** A stamp's edge: small bites all around a 100 × 116 sheet. */
const EDGE = (() => {
  const side = (n: number, len: number, x: number, y: number) => {
    const gap = len / n / 4;
    const step = `l${x * gap} ${y * gap}a${gap} ${gap} 0 0 0 ${x * gap * 2} ${y * gap * 2}l${x * gap} ${y * gap}`;
    return step.repeat(n);
  };
  return `M0 0${side(7, 100, 1, 0)}${side(8, 116, 0, 1)}${side(7, 100, -1, 0)}${side(8, 116, 0, -1)}z`;
})();

export function animalOf(name: string): number {
  let h = 0x811c9dc5;
  for (const c of name) h = Math.imul(h ^ c.codePointAt(0)!, 0x01000193);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  return ((h ^ (h >>> 13)) >>> 0) % ANIMALS.length;
}

/** One friend. `size` is the stamp's width. */
export function Face({ m, size }: { m: { name: string; country: 'KR' | 'INTL' }; size: number }) {
  return (
    <svg aria-hidden data-face width={size} height={size * 1.16} viewBox="0 0 100 116" className="shrink-0 drop-shadow-[0_1px_1px_rgb(20_32_74/0.35)]">
      <path d={EDGE} fill="#fff" />
      <rect x="9" y="9" width="82" height="98" rx="3" fill={m.country === 'KR' ? '#8fc0ff' : '#ffae98'} />
      <svg x="13" y="20" width="74" height="78" viewBox="0 0 100 100" overflow="visible">{ANIMALS[animalOf(m.name)]}</svg>
    </svg>
  );
}
