import type { Look } from '../game/sprites';
import type { CustomTopic, Step } from '../../functions/src/copilot';

export type ClassPhase = 'lobby' | 'pairs' | 'zones' | 'present';
export type ClassCountry = 'KR' | 'INTL';

/** The whole lesson state: one map on the session doc, written only by the server. */
export interface ClassState {
  phase: ClassPhase;
  round: number;
  topicId: string;
  startedAt: number;
  endsAt: number;
  plannedMs: number;
  groups: { id: string; uids: string[] }[];
  presenters: string[];
  notice: string;
  teacherUid: string;
  /** Question cards the AI wrote for this round. */
  custom: CustomTopic | null;
  /* picture tables */
  pictures: Picture[];
  tables: number;
  cap: number;
  locked: boolean;
}

/** One picture on a table. Table n shows pictures[n % pictures.length]. */
export interface Picture {
  id: string;
  title: string;
  /** An upload, or 'builtin:<id>' for a drawing that ships with the app. */
  url: string;
  cards: TalkCard[];
}

export const EMPTY_CLASS: ClassState = {
  phase: 'lobby', round: 0, topicId: '', startedAt: 0, endsAt: 0, plannedMs: 0,
  groups: [], presenters: [], notice: '', teacherUid: '',
  custom: null, pictures: [], tables: 0, cap: 2, locked: false,
};

export interface Member {
  uid: string;
  name: string;
  country: ClassCountry;
  look: Look;
  /** When the hand went up (0 = down). */
  hand: number;
  emo?: string;
  emoTs?: number;
  /** Which slide of their deck they are showing. */
  page?: number;
  /** Last time this student was heard speaking. */
  talkAt?: number;
}

export const CLASS_EMOJIS = ['👏', '😀', '👍', '❤️', '🎉', '👋'];

export type ClassAction =
  | { action: 'hello' | 'lobby' | 'repair' | 'extend' | 'autoseat' }
  | { action: 'round'; topicId: string; minutes: number; custom?: CustomTopic }
  | { action: 'zones'; minutes: number; tables: number; cap: number; pictures?: Picture[] }
  | { action: 'pictures'; pictures: Picture[] }
  | { action: 'lock'; locked: boolean }
  | { action: 'present'; presenters: string[] }
  | { action: 'notice'; notice: string };

export const isTimed = (phase: ClassPhase) => phase === 'pairs' || phase === 'zones';

/** A finished round returns everyone to the hall by itself, with no server call. */
export function livePhase(s: ClassState, now: number): ClassPhase {
  return isTimed(s.phase) && now >= s.endsAt ? 'lobby' : s.phase;
}

export interface TalkCard {
  q: string;
  starter: string;
  ko: string;
}
export interface Topic {
  id: string;
  icon: string;
  ko: string;
  en: string;
  cards: TalkCard[];
}

export const TOPICS: Topic[] = [
  {
    id: 'hello', icon: '👋', ko: '처음 만나기', en: 'Nice to meet you',
    cards: [
      { q: "What's your name? Where are you from?", starter: "I'm ___. I'm from ___.", ko: '이름과 사는 곳을 말해요' },
      { q: 'How old are you? What grade are you in?', starter: "I'm ___ years old. I'm in grade ___.", ko: '나이와 학년을 말해요' },
      { q: 'What do you like to do after school?', starter: 'After school, I like to ___.', ko: '방과 후에 하는 일을 말해요' },
      { q: 'What are you good at?', starter: "I'm good at ___.", ko: '잘하는 것을 말해요' },
      { q: 'Teach your friend how to say hello in your language!', starter: 'In my language, we say ___.', ko: '우리말 인사를 가르쳐 줘요' },
    ],
  },
  {
    id: 'school', icon: '🏫', ko: '학교생활', en: 'School life',
    cards: [
      { q: 'What time does your school start?', starter: 'My school starts at ___.', ko: '학교 시작 시간을 말해요' },
      { q: "What's your favorite subject? Why?", starter: 'I like ___ because ___.', ko: '좋아하는 과목과 이유를 말해요' },
      { q: 'What do you eat for school lunch?', starter: 'We usually eat ___.', ko: '급식 메뉴를 말해요' },
      { q: 'Do you wear a uniform? What does it look like?', starter: "Yes, it's ___. / No, we don't.", ko: '교복을 입는지 말해요' },
      { q: "What's one thing you want to change at school?", starter: 'I want to ___.', ko: '학교에서 바꾸고 싶은 점을 말해요' },
    ],
  },
  {
    id: 'food', icon: '🍜', ko: '음식', en: 'Food',
    cards: [
      { q: "What's your favorite food?", starter: 'My favorite food is ___.', ko: '좋아하는 음식을 말해요' },
      { q: 'What food is famous in your country?', starter: '___ is famous in my country.', ko: '우리나라 유명한 음식을 소개해요' },
      { q: 'What does it taste like?', starter: "It's sweet / salty / spicy.", ko: '맛을 설명해요' },
      { q: 'Can you cook something?', starter: "I can make ___. / I can't cook yet.", ko: '할 줄 아는 요리를 말해요' },
      { q: 'What food do you want your friend to try?', starter: 'Please try ___!', ko: '친구에게 음식을 추천해요' },
    ],
  },
  {
    id: 'festival', icon: '🏮', ko: '명절과 축제', en: 'Festivals',
    cards: [
      { q: 'What is the biggest holiday in your country?', starter: 'The biggest holiday is ___.', ko: '가장 큰 명절을 소개해요' },
      { q: 'When is it?', starter: "It's in ___.", ko: '언제인지 말해요' },
      { q: 'What do you do on that day?', starter: 'We ___ with my family.', ko: '그날 하는 일을 말해요' },
      { q: 'What special food or clothes do you have?', starter: 'We eat ___. We wear ___.', ko: '특별한 음식과 옷을 말해요' },
      { q: "Which of your friend's holidays sounds fun? Why?", starter: '___ sounds fun because ___.', ko: '친구 나라 명절에 대한 느낌을 말해요' },
    ],
  },
  {
    id: 'hobby', icon: '⚽', ko: '취미', en: 'Hobbies',
    cards: [
      { q: "What's your hobby?", starter: 'My hobby is ___.', ko: '취미를 말해요' },
      { q: 'How often do you do it?', starter: 'I do it every day / twice a week.', ko: '얼마나 자주 하는지 말해요' },
      { q: 'Who do you do it with?', starter: 'I do it with ___.', ko: '누구와 하는지 말해요' },
      { q: 'What music, games or sports do you like?', starter: 'I really like ___.', ko: '좋아하는 음악, 게임, 운동을 말해요' },
      { q: 'What do you want to try together?', starter: "Let's ___ together!", ko: '함께 해 보고 싶은 것을 말해요' },
    ],
  },
  {
    id: 'town', icon: '🏙️', ko: '우리 동네', en: 'My town',
    cards: [
      { q: 'Where do you live? Is it a big city?', starter: 'I live in ___. It is ___.', ko: '사는 곳을 소개해요' },
      { q: "How's the weather there today?", starter: "It's ___ today.", ko: '오늘 날씨를 말해요' },
      { q: "What's a fun place near your home?", starter: 'There is a ___ near my home.', ko: '집 근처 재미있는 곳을 말해요' },
      { q: 'How do you go to school?', starter: 'I go by bus / on foot.', ko: '학교 가는 방법을 말해요' },
      { q: 'If your friend visits, where will you go together?', starter: "Let's go to ___!", ko: '친구를 데려가고 싶은 곳을 말해요' },
    ],
  },
];

export const topicById = (id: string): Topic => TOPICS.find((t) => t.id === id) ?? TOPICS[0];

/** This round's topic: a listed one, or cards the AI wrote for the teacher. */
export const roundTopic = (s: ClassState): Topic =>
  s.custom?.cards.length ? { id: 'custom', icon: '✨', ...s.custom } : topicById(s.topicId);

/**
 * Which question the pair is on. Derived from the shared clock, so partners
 * on different continents see the same card without sending any messages.
 * Extra time (+1 min) keeps the last card instead of shuffling earlier ones.
 */
export function currentCard(s: ClassState, now: number): number {
  const n = roundTopic(s).cards.length;
  const slot = Math.max(1, s.plannedMs) / n;
  return Math.max(0, Math.min(n - 1, Math.floor((now - s.startedAt) / slot)));
}

export function clock(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/* ─────────────  picture tables  ───────────── */

/** Works for any picture, for uploads without their own questions. */
export const PICTURE_CARDS: TalkCard[] = [
  { q: 'What do you see in the picture?', starter: 'I see ___.', ko: '그림에 보이는 것을 말해요' },
  { q: 'What do you like in the picture? Why?', starter: 'I like ___ because ___.', ko: '마음에 드는 것과 이유를 말해요' },
  { q: 'How does this picture make you feel?', starter: 'I feel ___.', ko: '그림을 본 느낌을 말해요' },
  { q: 'Is there something like this in your country?', starter: 'In my country, there is ___.', ko: '우리나라에도 비슷한 것이 있는지 말해요' },
  { q: 'Ask your friend one question about the picture!', starter: 'What is ___? / Where is ___?', ko: '그림에 대해 친구에게 질문해요' },
];

const CARD_MS = 60_000;

/** Pupils sit down at different times, so tables simply change card every minute. */
export function pictureCard(s: ClassState, now: number, total: number) {
  const since = Math.max(0, now - s.startedAt);
  return { i: Math.floor(since / CARD_MS) % total, nextIn: CARD_MS - (since % CARD_MS), slot: CARD_MS };
}

/** Who sits where, leaving out anyone who has gone offline. */
export function tableGroups(s: ClassState, seats: Record<string, number>, members: Member[]) {
  const online = new Set(members.map((m) => m.uid));
  return Array.from({ length: s.tables }, (_, i) => ({
    id: `zone-${s.round}-${i}`,
    table: i,
    // One fixed order, so everybody at the table agrees on whose turn it is.
    uids: Object.keys(seats).filter((u) => seats[u] === i && online.has(u)).sort(),
  }));
}

export const tablesFor = (pictures: number, pupils: number, cap: number) =>
  Math.min(40, Math.max(pictures, Math.ceil(pupils / cap)));

/* ─────────────  AI assistant  ───────────── */

/** A proposed step as the button press it stands for. */
export function stepAction(step: Step, s: ClassState, pupils: number, fallback: Picture[]): ClassAction {
  switch (step.type) {
    case 'pairs':
      return { action: 'round', topicId: step.topicId, minutes: step.minutes, ...(step.custom ? { custom: step.custom } : {}) };
    case 'zones': {
      const pictures = s.pictures.length ? s.pictures : fallback;
      return { action: 'zones', minutes: step.minutes, cap: 2, tables: tablesFor(pictures.length, pupils, 2), pictures };
    }
    case 'present':
      return { action: 'present', presenters: [] };
    case 'lock':
    case 'unlock':
      return { action: 'lock', locked: step.type === 'lock' };
    case 'notice':
      return { action: 'notice', notice: step.text };
    default:
      return { action: step.type };
  }
}
