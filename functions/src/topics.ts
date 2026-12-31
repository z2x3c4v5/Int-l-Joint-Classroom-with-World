import type { CustomTopic } from './copilot';

/** Question cards and their pacing, shared by the app and the server. */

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

export interface Pace {
  topicId: string;
  custom: CustomTopic | null;
  startedAt: number;
  plannedMs: number;
}

/** This round's topic: today's lesson or another one with its own cards, or a listed one. */
export const roundTopic = (s: Pick<Pace, 'custom' | 'topicId'>): Topic =>
  s.custom?.cards.length ? { id: 'custom', icon: '✨', ...s.custom } : topicById(s.topicId);

/**
 * Which question the pair is on. Derived from the shared clock, so partners
 * on different continents see the same card without sending any messages.
 * Extra time (+1 min) keeps the last card instead of shuffling earlier ones.
 */
export function currentCard(s: Pace, now: number): number {
  const n = roundTopic(s).cards.length;
  const slot = Math.max(1, s.plannedMs * (1 - CHAT_SHARE)) / n;
  return Math.max(0, Math.min(n - 1, Math.floor((now - s.startedAt) / slot)));
}

/** Small talk goes on this long after the time is up, if nobody ends it: open calls cost money. */
export const OVERTIME_MS = 15 * 60_000;

/** Every 1:1 ends in small talk: this much of its time is kept for it. */
export const CHAT_SHARE = 0.25;
export const chatFrom = (s: Pace) => s.startedAt + s.plannedMs * (1 - CHAT_SHARE);

/** The question a 1:1 pair is looking at right now. */
export function cardNow(s: Pace, now: number) {
  const i = currentCard(s, now);
  return { i, card: roundTopic(s).cards[i] };
}
