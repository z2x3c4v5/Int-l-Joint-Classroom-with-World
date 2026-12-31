import type { Pick, SmallCard } from './smalltalk';

/**
 * Small talk from the real world: the weather and the time in the two schools'
 * cities. The teacher picks the nearest big city, so no pupil's place is ever
 * looked up. Weather: Open-Meteo (free without a key for non-commercial use,
 * under 10,000 calls a day, credit required). The time needs no service.
 */
export const WORLD_TALK = false; // On hold: with this on, the teacher can pick the two cities again.

export interface City {
  id: string;
  ko: string;
  en: string;
  tz: string;
  lat: number;
  lon: number;
}
const city = (id: string, ko: string, en: string, tz: string, lat: number, lon: number): City => ({ id, ko, en, tz, lat, lon });
const KST = 'Asia/Seoul';

export const HOME_CITIES: City[] = [
  city('seoul', '서울', 'Seoul', KST, 37.57, 126.98), city('busan', '부산', 'Busan', KST, 35.18, 129.08),
  city('incheon', '인천', 'Incheon', KST, 37.46, 126.71), city('daegu', '대구', 'Daegu', KST, 35.87, 128.6),
  city('daejeon', '대전', 'Daejeon', KST, 36.35, 127.38), city('gwangju', '광주', 'Gwangju', KST, 35.16, 126.85),
  city('ulsan', '울산', 'Ulsan', KST, 35.54, 129.31), city('changwon', '창원', 'Changwon', KST, 35.23, 128.68),
  city('suwon', '수원', 'Suwon', KST, 37.26, 127.03), city('jeonju', '전주', 'Jeonju', KST, 35.82, 127.15),
  city('cheongju', '청주', 'Cheongju', KST, 36.64, 127.49), city('gangneung', '강릉', 'Gangneung', KST, 37.75, 128.88),
  city('jeju', '제주', 'Jeju', KST, 33.5, 126.53),
];
export const AWAY_CITIES: City[] = [
  city('kualalumpur', '말레이시아 쿠알라룸푸르', 'Kuala Lumpur', 'Asia/Kuala_Lumpur', 3.14, 101.69),
  city('penang', '말레이시아 페낭', 'Penang', 'Asia/Kuala_Lumpur', 5.41, 100.33),
  city('johorbahru', '말레이시아 조호르바루', 'Johor Bahru', 'Asia/Kuala_Lumpur', 1.49, 103.74),
  city('kotakinabalu', '말레이시아 코타키나발루', 'Kota Kinabalu', 'Asia/Kuching', 5.98, 116.07),
  city('kuching', '말레이시아 쿠칭', 'Kuching', 'Asia/Kuching', 1.55, 110.34),
  city('singapore', '싱가포르', 'Singapore', 'Asia/Singapore', 1.35, 103.82),
  city('jakarta', '인도네시아 자카르타', 'Jakarta', 'Asia/Jakarta', -6.2, 106.85),
  city('bangkok', '태국 방콕', 'Bangkok', 'Asia/Bangkok', 13.76, 100.5),
  city('hanoi', '베트남 하노이', 'Hanoi', 'Asia/Bangkok', 21.03, 105.85),
  city('hcmc', '베트남 호찌민', 'Ho Chi Minh City', 'Asia/Ho_Chi_Minh', 10.82, 106.63),
  city('manila', '필리핀 마닐라', 'Manila', 'Asia/Manila', 14.6, 120.98),
  city('taipei', '대만 타이베이', 'Taipei', 'Asia/Taipei', 25.03, 121.57),
  city('tokyo', '일본 도쿄', 'Tokyo', 'Asia/Tokyo', 35.68, 139.69),
  city('osaka', '일본 오사카', 'Osaka', 'Asia/Tokyo', 34.69, 135.5),
  city('beijing', '중국 베이징', 'Beijing', 'Asia/Shanghai', 39.9, 116.41),
  city('shanghai', '중국 상하이', 'Shanghai', 'Asia/Shanghai', 31.23, 121.47),
  city('hongkong', '홍콩', 'Hong Kong', 'Asia/Hong_Kong', 22.32, 114.17),
  city('ulaanbaatar', '몽골 울란바토르', 'Ulaanbaatar', 'Asia/Ulaanbaatar', 47.89, 106.91),
  city('delhi', '인도 델리', 'Delhi', 'Asia/Kolkata', 28.61, 77.21),
  city('tashkent', '우즈베키스탄 타슈켄트', 'Tashkent', 'Asia/Tashkent', 41.3, 69.24),
  city('dubai', '아랍에미리트 두바이', 'Dubai', 'Asia/Dubai', 25.2, 55.27),
  city('istanbul', '튀르키예 이스탄불', 'Istanbul', 'Europe/Istanbul', 41.01, 28.98),
  city('sydney', '호주 시드니', 'Sydney', 'Australia/Sydney', -33.87, 151.21),
  city('melbourne', '호주 멜버른', 'Melbourne', 'Australia/Melbourne', -37.81, 144.96),
  city('auckland', '뉴질랜드 오클랜드', 'Auckland', 'Pacific/Auckland', -36.85, 174.76),
  city('london', '영국 런던', 'London', 'Europe/London', 51.51, -0.13),
  city('paris', '프랑스 파리', 'Paris', 'Europe/Paris', 48.86, 2.35),
  city('berlin', '독일 베를린', 'Berlin', 'Europe/Berlin', 52.52, 13.4),
  city('nairobi', '케냐 나이로비', 'Nairobi', 'Africa/Nairobi', -1.29, 36.82),
  city('newyork', '미국 뉴욕', 'New York', 'America/New_York', 40.71, -74.01),
  city('losangeles', '미국 로스앤젤레스', 'Los Angeles', 'America/Los_Angeles', 34.05, -118.24),
  city('honolulu', '미국 호놀룰루', 'Honolulu', 'Pacific/Honolulu', 21.31, -157.86),
  city('vancouver', '캐나다 밴쿠버', 'Vancouver', 'America/Vancouver', 49.28, -123.12),
  city('toronto', '캐나다 토론토', 'Toronto', 'America/Toronto', 43.65, -79.38),
];
export const cityOf = (id: unknown) => [...HOME_CITIES, ...AWAY_CITIES].find((c) => c.id === id);

const SKY = {
  sunny: ['☀️', 'sunny', '맑음'], cloudy: ['☁️', 'cloudy', '흐림'], foggy: ['🌫️', 'foggy', '안개'],
  rainy: ['🌧️', 'rainy', '비'], snowy: ['❄️', 'snowy', '눈'], stormy: ['⛈️', 'stormy', '천둥 번개'],
} as const;
export type Sky = keyof typeof SKY;
export interface Weather {
  t: number;
  sky: Sky;
}

/** Where the two schools are, and what it is like there. One pair per class. */
export interface World {
  home: string;
  away: string;
  /** When the weather was read; 0 = not yet, and the time questions work alone. */
  at: number;
  w: [Weather, Weather] | null;
  /** Made-up weather, in the demo. */
  sample?: boolean;
}
export const WEATHER_MS = 30 * 60_000;

export function newWorld(home: unknown, away: unknown): World | null {
  const h = HOME_CITIES.find((c) => c.id === home);
  const a = AWAY_CITIES.find((c) => c.id === away);
  return h && a ? { home: h.id, away: a.id, at: 0, w: null } : null;
}

export function weatherUrl(w: World): string {
  const two = [cityOf(w.home)!, cityOf(w.away)!];
  return `https://api.open-meteo.com/v1/forecast?latitude=${two.map((c) => c.lat)}&longitude=${two.map((c) => c.lon)}&current=temperature_2m,weather_code`;
}

/** WMO weather codes, as groups a child knows. */
function skyOf(code: number): Sky {
  if (code <= 1) return 'sunny';
  if (code <= 3) return 'cloudy';
  if (code === 45 || code === 48) return 'foggy';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snowy';
  return code >= 95 ? 'stormy' : 'rainy';
}

export function parseWeather(raw: unknown): [Weather, Weather] | null {
  if (!Array.isArray(raw) || raw.length !== 2) return null;
  const out = raw.map((r) => ({ t: r?.current?.temperature_2m as unknown, code: r?.current?.weather_code as unknown }));
  if (!out.every((o) => typeof o.t === 'number' && typeof o.code === 'number')) return null;
  const [a, b] = out.map((o) => ({ t: Math.round(o.t as number), sky: skyOf(o.code as number) }));
  return [a, b];
}

/**
 * The teacher's browser reads the weather and hands it over: the free limit is
 * counted per address, and a cloud server shares its address with strangers.
 */
export function withWeather(world: World | null, d: { home?: unknown; away?: unknown; w?: unknown }, now: number): World | null {
  if (!world || d.home !== world.home || d.away !== world.away || !Array.isArray(d.w) || d.w.length !== 2) return world;
  const w = d.w.map((x) => ({ t: Math.round(Number(x?.t)), sky: x?.sky as Sky }));
  return w.every((x) => Math.abs(x.t) <= 60 && Object.hasOwn(SKY, x.sky)) ? { ...world, at: now, w: [w[0], w[1]] } : world;
}

/* ─────────────  questions  ───────────── */

const pick = (e: string, en: string, ko: string): Pick => ({ e, en, ko });
/** Without the country, in Korean: "말레이시아 쿠알라룸푸르" → "쿠알라룸푸르". */
const shortKo = (c: City) => c.ko.split(' ').pop()!;

/** 부산 → 부산이, 제주 → 제주가. */
const subject = (w: string) => w + ((w.charCodeAt(w.length - 1) - 0xac00) % 28 ? '이' : '가');

/** Minutes a city's clock is ahead of UTC. */
function offset(tz: string, now: number): number {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(now).map((x) => [x.type, Number(x.value)]));
  return Math.round((Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - now) / 60_000);
}
const clockIn = (tz: string, now: number) => new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: 'numeric', minute: '2-digit' }).format(now);

const DAY: Record<'hot' | 'cold' | 'wet' | 'nice', SmallCard> = {
  hot: { q: 'What do you do on a hot day?', ko: '더운 날에는 뭐 해?', picks: [
    pick('🍦', 'I eat ice cream.', '아이스크림 먹기'), pick('🏊', 'I go swimming.', '수영하기'), pick('🧊', 'I drink cold water.', '찬물 마시기'),
    pick('🏠', 'I stay at home.', '집에 있기'), pick('🍉', 'I eat watermelon.', '수박 먹기'), pick('⚽', 'I still play outside!', '그래도 밖에서 놀기'),
  ], more: { q: 'What do you wear on a hot day?', ko: '더운 날에는 뭘 입어?', a: 'I wear ___.' } },
  cold: { q: 'What do you do on a cold day?', ko: '추운 날에는 뭐 해?', picks: [
    pick('🍜', 'I eat hot noodles.', '따뜻한 국수 먹기'), pick('🧣', 'I wear a warm coat.', '따뜻한 외투 입기'), pick('🛌', 'I stay in bed.', '이불 속에 있기'),
    pick('☕', 'I drink something hot.', '따뜻한 것 마시기'), pick('⛸️', 'I play on the ice.', '얼음 위에서 놀기'), pick('🤔', "It's never cold here!", '여긴 안 추워'),
  ], more: { q: 'Do you like cold weather?', ko: '추운 날씨 좋아해?', a: "Yes, I do. / No, I don't, because ___." } },
  wet: { q: 'What do you do on a rainy day?', ko: '비 오는 날에는 뭐 해?', picks: [
    pick('🎮', 'I play games.', '게임하기'), pick('📚', 'I read books.', '책 읽기'), pick('☔', 'I walk in the rain.', '비 맞으며 걷기'),
    pick('🍲', 'I eat something warm.', '따뜻한 것 먹기'), pick('😴', 'I sleep.', '잠자기'), pick('🎬', 'I watch a movie.', '영화 보기'),
  ], more: { q: 'Does it rain a lot in your city?', ko: '너희 도시에는 비가 많이 와?', a: "Yes, it does. / No, it doesn't." } },
  nice: { q: 'What do you do on a sunny day?', ko: '날씨 좋은 날에는 뭐 해?', picks: [
    pick('🚲', 'I ride my bike.', '자전거 타기'), pick('🧺', 'I go on a picnic.', '소풍 가기'), pick('⚽', 'I play outside.', '밖에서 놀기'),
    pick('🚶', 'I take a walk.', '산책하기'), pick('📸', 'I take pictures.', '사진 찍기'), pick('🏠', 'I still stay at home.', '그래도 집에 있기'),
  ], more: { q: 'Who do you play with?', ko: '누구랑 놀아?', a: 'I play with ___.' } },
};

/** Cards from the two cities. `now` is the start of the round, so that a whole room gets the same ones. */
export function worldCards(world: World | null, now: number): SmallCard[] {
  const h = cityOf(world?.home);
  const a = cityOf(world?.away);
  if (!world || !h || !a) return [];
  const out: SmallCard[] = [];
  if (world.w) {
    const [x, y] = world.w;
    const line = (c: City, w: Weather, ko: boolean) => `${SKY[w.sky][0]} ${ko ? shortKo(c) : c.en} ${w.t}°C, ${SKY[w.sky][ko ? 2 : 1]}`;
    const fact = { ko: `${line(h, x, true)} · ${line(a, y, true)}`, en: `${line(h, x, false)} · ${line(a, y, false)}`, by: world.sample ? 'sample' : 'Open-Meteo.com' };
    const gap = x.t - y.t;
    out.push({
      q: 'Which city is hotter now?', ko: '지금 어느 도시가 더 더울까?',
      picks: [pick('🔵', `${h.en} is hotter.`, shortKo(h)), pick('🔴', `${a.en} is hotter.`, shortKo(a)), pick('🟰', 'They are about the same.', '비슷해')],
      right: Math.abs(gap) < 2 ? 2 : gap > 0 ? 0 : 1, fact,
      more: { q: 'Do you like hot days?', ko: '더운 날 좋아해?', a: "Yes, I do. / No, I don't." },
    });
    const wet = (w: Weather) => ['rainy', 'stormy'].includes(w.sky);
    const kind = Math.max(x.t, y.t) >= 27 ? 'hot' : wet(x) || wet(y) ? 'wet' : Math.min(x.t, y.t) <= 8 ? 'cold' : 'nice';
    out.push(DAY[kind]);
    // Winter here, summer there: worth talking about both.
    if (kind === 'hot' && Math.min(x.t, y.t) <= 8) out.push(DAY.cold);
    else if (kind === 'hot' && (wet(x) || wet(y))) out.push(DAY.wet);
  }
  const ahead = offset(h.tz, now) - offset(a.tz, now);
  out.push({
    q: 'Is it the same time in our cities?', ko: '우리 두 도시는 시각이 같을까?',
    picks: [pick('🟰', "Yes, it's the same.", '응, 같아'), pick('🔵', `No, ${h.en} is ahead.`, `${subject(shortKo(h))} 더 빨라`),
      pick('🔴', `No, ${a.en} is ahead.`, `${subject(shortKo(a))} 더 빨라`)],
    right: ahead === 0 ? 0 : ahead > 0 ? 1 : 2,
    fact: { ko: `🕐 ${shortKo(h)} ${clockIn(h.tz, now)} · ${shortKo(a)} ${clockIn(a.tz, now)}`, en: `🕐 ${h.en} ${clockIn(h.tz, now)} · ${a.en} ${clockIn(a.tz, now)}` },
    more: { q: 'What time do you go to school?', ko: '학교에 몇 시에 가?', a: 'I go to school at ___.' },
  });
  return out;
}
