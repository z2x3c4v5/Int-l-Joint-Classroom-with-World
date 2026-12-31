import type { Card } from './copilot';
import type { AskCard } from './show';
import type { SmallCard } from './smalltalk';

/**
 * Themes that English textbooks for grades 5-6 share, whatever the publisher.
 * Everything a 1:1 needs is written out here, so a lesson runs without AI.
 * The teacher can change the key expressions to those of their own book.
 */
export interface Unit {
  id: string;
  ko: string;
  en: string;
  /** Question and answer on one line, as the teacher sees and edits them. */
  keys: string[];
  /** Meanings of the key questions. */
  kos: string[];
  /** Sentences that carry a pupil through the presentation. */
  say: string[];
  /** Questions for the friend's presentation: [question, how an answer starts, meaning]. */
  asks: [string, string, string][];
  small: SmallCard;
}

const small = (q: string, ko: string, picks: string, more: [string, string, string]): SmallCard => ({
  q, ko, picks: picks.split(' / ').map((x) => { const [e, en, k] = x.split('|'); return { e, en, ko: k }; }), more: { q: more[0], ko: more[1], a: more[2] },
});

export const UNITS: Unit[] = [
  { id: 'country', ko: '우리나라 자랑거리', en: 'The best of my country',
    keys: ['What is famous in your country? ___ is famous.', 'Where are you from? I am from ___.'], kos: ['너희 나라는 뭐가 유명해?', '너는 어디에서 왔어?'],
    say: ['This is ___.', 'It is famous in my country.', 'You can see it in ___.', 'I like it because ___.'],
    asks: [['Why is it famous?', 'It is famous because ___.', '그건 왜 유명해?'], ['Do you like it?', 'Yes, I do. It is ___.', '너는 그거 좋아해?'], ['What should I see first?', 'You should see ___ first.', '나는 뭘 먼저 보면 좋을까?']],
    small: small('What do you want to try in my country?', '우리나라에서 뭐 해 보고 싶어?', '🍲|I want to try the food.|음식 먹기 / 🏯|I want to see old places.|옛 건물 보기 / 🎤|I want to go to a concert.|공연 보기 / 🛍️|I want to go shopping.|쇼핑하기 / 👫|I want to meet you!|너 만나기', ['What food do you want to eat?', '무슨 음식을 먹고 싶어?', 'I want to eat ___.']) },
  { id: 'subject', ko: '좋아하는 과목', en: 'My favorite subject',
    keys: ["What's your favorite subject? My favorite subject is ___.", 'Why do you like it? Because it is ___.'], kos: ['가장 좋아하는 과목이 뭐야?', '왜 좋아해?'],
    say: ['My favorite subject is ___.', 'I like it because it is ___.', 'We have it on ___.', 'In class, we ___.'],
    asks: [['Are you good at it?', 'Yes, I am. / I am still learning.', '그거 잘해?'], ['What do you do in that class?', 'We ___ in class.', '그 시간에 뭐 해?'], ['What subject is hard for you?', '___ is hard for me.', '어려운 과목은 뭐야?']],
    small: small('What do you like at school?', '학교에서 뭐가 좋아?', '🍱|I like lunch time.|점심시간 / 👫|I like my friends.|친구들 / 🏃|I like P.E. class.|체육 시간 / 📚|I like the library.|도서관 / 🔔|I like break time.|쉬는 시간', ['What do you do at break time?', '쉬는 시간에 뭐 해?', 'I ___ with my friends.']) },
  { id: 'order', ko: '음식 소개와 주문', en: 'Food and ordering',
    keys: ["What would you like? I'd like ___.", 'How does it taste? It is ___.'], kos: ['뭐 드시겠어요?', '맛이 어때?'],
    say: ['This food is ___.', 'It has ___ in it.', 'It is sweet / salty / spicy.', 'Please try it!'],
    asks: [['Is it spicy?', "Yes, it is. / No, it isn't.", '그거 매워?'], ['When do you eat it?', 'I eat it on ___.', '그건 언제 먹어?'], ['Can you make it?', "Yes, I can. / No, I can't.", '그거 만들 수 있어?']],
    small: small('What would you like for lunch?', '점심으로 뭐 먹을래?', "🍔|I'd like a hamburger.|햄버거 / 🍜|I'd like noodles.|국수 / 🍛|I'd like curry and rice.|카레라이스 / 🥪|I'd like a sandwich.|샌드위치 / 🍕|I'd like pizza.|피자", ['What would you like to drink?', '마실 건 뭐로 할래?', "I'd like ___."]) },
  { id: 'holiday', ko: '명절과 기념일', en: 'Holidays and special days',
    keys: ["When is your favorite holiday? It's in ___.", 'What do you do on that day? We ___.'], kos: ['가장 좋아하는 명절이 언제야?', '그날 뭐 해?'],
    say: ['I will tell you about ___.', "It's in ___.", 'We eat ___ on that day.', 'We ___ with our family.'],
    asks: [['What do you eat on that day?', 'We eat ___.', '그날 뭐 먹어?'], ['What do you wear?', 'We wear ___.', '뭘 입어?'], ['Is it a fun day for you?', 'Yes! I like ___.', '너한테 즐거운 날이야?']],
    small: small('What do you want for your birthday?', '생일에 뭐 받고 싶어?', '🐶|I want a puppy.|강아지 / 📱|I want a new phone.|새 휴대폰 / 👟|I want new shoes.|새 신발 / 🎮|I want a game.|게임 / 🎂|I want a big cake.|큰 케이크', ['When is your birthday?', '생일이 언제야?', "It's in ___."]) },
  { id: 'job', ko: '장래 희망', en: 'My dream job',
    keys: ['What do you want to be? I want to be ___.', 'Why do you want to be that? Because I like ___.'], kos: ['너는 뭐가 되고 싶어?', '왜 그게 되고 싶어?'],
    say: ['I want to be ___.', 'I like ___.', 'I am good at ___.', 'I want to help ___.'],
    asks: [['What are you good at?', 'I am good at ___.', '너는 뭘 잘해?'], ['What do you do for your dream?', 'I practice ___ every day.', '꿈을 위해 뭘 해?'], ['Who do you want to be like?', 'I want to be like ___.', '누구처럼 되고 싶어?']],
    small: small('Which job looks fun?', '어떤 직업이 재미있어 보여?', '👩‍🚀|An astronaut!|우주 비행사 / 🍰|A baker!|제빵사 / 🎤|A singer!|가수 / 🧑‍🚒|A firefighter!|소방관 / 🦁|An animal doctor!|수의사', ['Is it a hard job?', '힘든 일일까?', 'Yes, because ___.']) },
  { id: 'daily', ko: '나의 하루', en: 'My day',
    keys: ['What time do you get up? I get up at ___.', 'What do you do after school? I ___ after school.'], kos: ['몇 시에 일어나?', '방과 후에 뭐 해?'],
    say: ['I get up at ___.', 'I go to school at ___.', 'After school, I ___.', 'I go to bed at ___.'],
    asks: [['What time do you go to bed?', 'I go to bed at ___.', '몇 시에 자?'], ['How do you go to school?', 'I walk. / I go by ___.', '학교에 어떻게 가?'], ['What is the best time of your day?', 'I like ___ time.', '하루 중 언제가 가장 좋아?']],
    small: small('What do you do in the evening?', '저녁에 뭐 해?', '📺|I watch TV.|TV 보기 / 📖|I do my homework.|숙제하기 / 🎮|I play games.|게임하기 / 🍽️|I eat with my family.|가족과 밥 먹기 / 🐕|I walk my dog.|개 산책', ['How often do you do it?', '얼마나 자주 해?', 'Every day. / Sometimes.']) },
  { id: 'free', ko: '여가와 취미', en: 'My free time',
    keys: ['What do you do in your free time? I ___.', 'How often do you do it? I do it ___ a week.'], kos: ['여가 시간에 뭐 해?', '얼마나 자주 해?'],
    say: ['In my free time, I ___.', 'I do it with ___.', 'I do it ___ a week.', 'It is fun because ___.'],
    asks: [['Who do you do it with?', 'I do it with ___.', '누구랑 같이 해?'], ['Is it easy or hard?', 'It is ___.', '쉬워, 어려워?'], ['Can you teach me?', 'Sure! First, ___.', '나한테 가르쳐 줄래?']],
    small: small('What do you want to learn?', '뭘 배워 보고 싶어?', '🎸|I want to learn the guitar.|기타 / 🏄|I want to learn surfing.|서핑 / 🍳|I want to learn cooking.|요리 / 💃|I want to learn dancing.|춤 / 🗣️|I want to learn your language.|너희 나라 말', ['Is it hard to learn?', '배우기 어려울까?', 'I think it is ___.']) },
  { id: 'past', ko: '방학에 한 일', en: 'My vacation',
    keys: ['What did you do during your vacation? I went to ___.', 'How was it? It was ___.'], kos: ['방학에 뭐 했어?', '어땠어?'],
    say: ['I went to ___.', 'I went there with ___.', 'I saw ___. I ate ___.', 'It was ___.'],
    asks: [['Who did you go with?', 'I went with ___.', '누구랑 갔어?'], ['What did you eat there?', 'I ate ___.', '거기서 뭐 먹었어?'], ['Do you want to go again?', 'Yes, because ___.', '또 가고 싶어?']],
    small: small('What did you do last weekend?', '지난 주말에 뭐 했어?', '🏠|I stayed home.|집에 있었어 / 👫|I met my friends.|친구를 만났어 / 🎬|I watched a movie.|영화를 봤어 / ⚽|I played outside.|밖에서 놀았어 / 😴|I slept a lot.|많이 잤어', ['Was it fun?', '재미있었어?', 'Yes, it was ___.']) },
  { id: 'plan', ko: '앞으로 할 일', en: 'My plans',
    keys: ['What are you going to do this vacation? I am going to ___.', 'Who are you going to go with? With my ___.'], kos: ['이번 방학에 뭐 할 거야?', '누구랑 갈 거야?'],
    say: ['This vacation, I am going to ___.', 'I am going to go with ___.', 'First, I will ___.', 'Then, I will ___.'],
    asks: [['How long are you going to stay?', 'For ___ days.', '얼마나 있을 거야?'], ['How are you going to go there?', 'I am going to go by ___.', '거기 어떻게 갈 거야?'], ['What do you want to eat there?', 'I want to eat ___.', '거기서 뭐 먹고 싶어?']],
    small: small('What will you do this weekend?', '이번 주말에 뭐 할 거야?', '🛌|I will rest at home.|집에서 쉬기 / 👫|I will meet my friends.|친구 만나기 / 🎮|I will play games.|게임하기 / 📚|I will study.|공부하기 / 🏞️|I will go to the park.|공원 가기', ['Who will you be with?', '누구랑 있을 거야?', 'With my ___.']) },
  { id: 'town', ko: '우리 동네와 길 안내', en: 'My town',
    keys: ['Where is the ___? It is next to ___.', 'How can I get to the ___? Go straight and turn ___.'], kos: ['그건 어디에 있어?', '거기 어떻게 가?'],
    say: ['This is my town, ___.', 'There is a ___ in my town.', 'It is next to ___.', 'I often go there to ___.'],
    asks: [['What is your favorite place there?', 'My favorite place is ___.', '거기서 제일 좋아하는 곳은 어디야?'], ['Is your town big or small?', 'It is ___.', '너희 동네는 커, 작아?'], ['What can I do there?', 'You can ___.', '거기서 뭘 할 수 있어?']],
    small: small('Where do you go with friends?', '친구랑 어디 가?', '🏞️|We go to the park.|공원 / 🍜|We go to eat.|먹으러 / 🎮|We go to play games.|게임하러 / 🏪|We go to the store.|가게 / 🏠|We go to my house.|우리 집', ['What do you do there?', '거기서 뭐 해?', 'We ___.']) },
  { id: 'earth', ko: '지구를 지켜요', en: 'Save the Earth',
    keys: ['How can we save the Earth? We should ___.', 'What do you do for the Earth? I ___.'], kos: ['지구를 어떻게 지킬 수 있을까?', '지구를 위해 뭘 해?'],
    say: ['The Earth is sick because ___.', 'We should ___.', 'We should not ___.', "Let's ___ together!"],
    asks: [['What can we do at school?', 'We can ___ at school.', '학교에서는 뭘 할 수 있어?'], ['Is it easy to do?', 'Yes, it is. / It is hard because ___.', '하기 쉬워?'], ['Do you do it every day?', 'Yes, I do. / Sometimes.', '매일 해?']],
    small: small('Which one is easy for you?', '뭐가 제일 쉬워?', '♻️|Recycling is easy.|분리배출 / 💡|Turning off the lights is easy.|불 끄기 / 🥤|Using my own cup is easy.|내 컵 쓰기 / 🚶|Walking to school is easy.|걸어서 학교 가기 / 🍽️|Eating all my food is easy.|음식 안 남기기', ['Which one is hard?', '뭐가 어려워?', '___ is hard.']) },
  { id: 'people', ko: '사람 소개와 생김새', en: 'People I like',
    keys: ['Who is this? This is ___.', 'What does this person look like? He / She has ___.'], kos: ['이 사람은 누구야?', '어떻게 생겼어?'],
    say: ['This is ___.', 'He / She is ___.', 'He / She has ___ hair.', 'I like him / her because ___.'],
    asks: [['Why do you like this person?', 'Because ___.', '왜 이 사람을 좋아해?'], ['What is this person good at?', 'Good at ___.', '이 사람은 뭘 잘해?'], ['What do you want to say to this person?', 'I want to say ___.', '이 사람에게 무슨 말을 하고 싶어?']],
    small: small('What are your friends like?', '네 친구들은 어때?', '😂|They are funny.|웃겨 / 🤗|They are kind.|친절해 / 🏃|They are active.|활발해 / 🤫|They are quiet.|조용해 / 🧠|They are smart.|똑똑해', ['What do you do together?', '같이 뭐 해?', 'We ___ together.']) },
];

export const unitById = (id: unknown): Unit | undefined => UNITS.find((u) => u.id === id);

/** "What do you want to be? I want to be ___." → question and answer. A line without a question is only for saying. */
export function readKeys(raw: string): { cards: Card[]; say: string[] } {
  const cards: Card[] = [];
  const say: string[] = [];
  for (const line of raw.split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 5)) {
    const cut = line.indexOf('?') + 1;
    if (!cut) {
      say.push(line.slice(0, 100));
      continue;
    }
    const starter = line.slice(cut).trim().slice(0, 100);
    cards.push({ q: line.slice(0, cut).slice(0, 120), starter: starter || '___.', ko: '' });
    if (starter) say.push(starter);
  }
  return { cards, say };
}

const begin = (q: string) => `${q.split(' ').slice(0, 3).join(' ')} …`;
export const toAsk = (c: Card): AskCard => ({ q: c.q, begin: begin(c.q), answer: c.starter, ko: c.ko });
