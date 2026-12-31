import { useEffect, useRef, useState } from 'react';
import ClassView, { type PersonMedia } from '../components/class/ClassView';
import { lookFromName } from '../game/sprites';
import { CLASS_EMOJIS, EMPTY_CLASS, isWaiting, livePhase, type ClassAction, type ClassState, type Member } from '../lib/classMode';
import { basicPlan, type AiReply } from '../../functions/src/copilot';
import { DEMO_ART } from '../lib/demoArt';
import { demoFace } from '../lib/demoFaces';
import { filesToPages, MAX_PAGES, type DeckPage } from '../lib/deck';
import { cardNow } from '../lib/classMode';
import { BASIC_LINES, NO_HELP, takeHint, takeVoice, type HintLine, type RoomHelp } from '../../functions/src/help';
import { addMinute, basicReview, chooseAsk, collect, deckCards, type DeckHelp, giveStickers, lastStep, DECK_PROMPT, liveStep, newShow, nextStep, parseDeck, startOrder, STICKER_MS, chatting, turnOf, type Checks, type ShowRecord } from '../../functions/src/show';
import type { ApprovedAsks, ShowMove } from '../hooks/useShow';
import { deckKey, visiblePages } from '../lib/deck';
import { demoAi } from '../lib/demoAi';
import { LESSON_PROMPT, newLesson, parseLesson, pickKey, pickOf, smallAt, smallCards, smallNumber, type Lesson, type SmallCard } from '../../functions/src/smalltalk';
import { makeGroups, metKey, repairGroups } from '../../functions/src/grouping';
import { useI18n } from '../lib/i18n';

/**
 * Offline walk-through of class mode with pretend classmates: no login, no
 * camera, no backend. Uses the real screens and the real matching logic.
 */
const KR = ['민수', '서연', '지우', '하준', '윤아', '도윤', '채원'];
const INTL = ['Mary', 'Hiroshi', 'Somchai', 'Mei', 'Ali', 'Aisyah', 'Wei'];
const ME = 'u0';
const START: Member[] = [...KR.map((n) => [n, 'KR'] as const), ...INTL.map((n) => [n, 'INTL'] as const)].map(([name, country], i) => ({
  uid: `u${i}`, name, country, look: lookFromName(name + i), hand: 0,
}));

/** A sample poster, drawn here so the demo needs no files. */
const POSTER = `data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 500"><rect width="800" height="500" fill="#fff4d6"/><text x="400" y="85" font-family="sans-serif" font-size="46" font-weight="800" text-anchor="middle" fill="#21302b">My favorite food: Bibimbap</text><ellipse cx="400" cy="395" rx="190" ry="24" fill="#dcbf8c"/><path d="M200 250h400q-10 150-200 150T200 250z" fill="#8a4b2a"/><ellipse cx="400" cy="250" rx="200" ry="70" fill="#a85f38"/><ellipse cx="400" cy="250" rx="178" ry="58" fill="#fff"/><path d="M400 250L250 219Q310 190 400 192z" fill="#4c9a4e"/><path d="M400 250L400 192Q500 190 550 219z" fill="#ef8a32"/><path d="M400 250L550 219Q600 255 545 283z" fill="#7a4a30"/><path d="M400 250L545 283Q480 310 400 308z" fill="#d9e2a0"/><path d="M400 250L400 308Q310 310 255 283z" fill="#c2392b"/><path d="M400 250L255 283Q200 255 250 219z" fill="#e9d9b0"/><ellipse cx="400" cy="248" rx="62" ry="30" fill="#fffdf6"/><ellipse cx="400" cy="244" rx="28" ry="15" fill="#ffb81f"/><text x="400" y="468" font-family="sans-serif" font-size="30" text-anchor="middle" fill="#21302b">rice + vegetables + egg + spicy sauce</text></svg>`,
)}`;

const page = (title: string, body: string) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 450"><rect width="800" height="450" fill="#fff4d6"/><text x="400" y="80" font-family="sans-serif" font-size="46" font-weight="800" text-anchor="middle" fill="#14204a">${title}</text>${body}</svg>`)}`;
const line = (y: number, color: string, text: string) =>
  `<circle cx="190" cy="${y - 14}" r="24" fill="${color}"/><text x="240" y="${y}" font-family="sans-serif" font-size="38" fill="#14204a">${text}</text>`;
const deck = (id: string, urls: string[]): DeckPage[] => urls.map((url, order) => ({ id: `${id}-${order}`, url, status: 'approved', order }));
const MARY = 'u7';
const TEACHER = 'teacher';
const DECKS: Record<string, DeckPage[]> = {
  [ME]: deck(ME, [
    POSTER,
    page('What is in it?', line(170, '#f4f1ea', 'rice') + line(235, '#4c9a4e', 'spinach and cucumber') + line(300, '#ef8a32', 'carrots') + line(365, '#ffb81f', 'a fried egg')),
    page('How do we eat it?', line(180, '#d63a22', '1. Add spicy sauce.') + line(260, '#1f4fd8', '2. Mix it all together.') + line(340, '#ffcb3d', '3. Enjoy it with friends!')),
  ]),
  [MARY]: deck(MARY, [DEMO_ART.beach, DEMO_ART.night, page('Thank you!', line(230, '#d63a22', 'Any questions?'))]),
};
/** Sample AI hints for the food cards; the live class asks the AI. */
const HINTS: HintLine[][] = [
  [{ en: 'My favorite food is bibimbap.', ko: '내가 가장 좋아하는 음식은 비빔밥이야.' }, { en: 'I like chicken because it is yummy.', ko: '맛있어서 치킨을 좋아해.' }, { en: 'Do you like spicy food?', ko: '너는 매운 음식을 좋아해?' }],
  [{ en: 'Kimchi is famous in Korea.', ko: '한국에서는 김치가 유명해.' }, { en: 'Many people eat it every day.', ko: '많은 사람이 매일 먹어.' }, { en: 'What is famous in your country?', ko: '너희 나라는 뭐가 유명해?' }],
];
/** What an interpreted turn could sound like: [friend → me, me → friend]. */
const TURN = ['저는 나시르막을 제일 좋아해요. 코코넛 밥에 매운 소스를 곁들인 음식이에요. 한국에도 비슷한 게 있나요?', 'I like bibimbap best. It is rice with vegetables and spicy sauce, so I think they are a little similar!'];
const typed = (s: string, from: number, ms: number, now: number) => s.slice(0, Math.max(0, Math.floor(((now - from) / ms) * s.length)));

/** What the AI would make of these slides. */
const MADE: Record<string, Omit<DeckHelp, 'small'> & { about: string }> = {
  [ME]: {
    about: 'Bibimbap: what is in it and how to eat it.',
    sum: { en: 'This talk is about bibimbap, a Korean food. You mix rice, vegetables and an egg.', ko: '한국 음식 비빔밥 이야기예요. 밥에 채소와 달걀을 넣고 비벼 먹어요.' },
    words: [{ en: 'rice', ko: '밥' }, { en: 'vegetables', ko: '채소' }, { en: 'spicy sauce', ko: '매운 소스' }, { en: 'mix', ko: '비비다' }],
    say: [
      { en: 'Hello! Today I will talk about my favorite food, bibimbap.', ko: '안녕! 오늘은 내가 가장 좋아하는 음식, 비빔밥을 이야기할게.' },
      { en: 'It has rice, spinach, cucumber, carrots and a fried egg.', ko: '밥, 시금치, 오이, 당근, 달걀 프라이가 들어 있어.' },
      { en: 'Add spicy sauce and mix it all together. Thank you for listening!', ko: '매운 소스를 넣고 모두 비벼. 들어 줘서 고마워!' },
    ],
    asks: [
      { q: 'What is in bibimbap?', answer: 'It has ___ and ___ in it.', ko: '비빔밥에는 뭐가 들어 있어?' },
      { q: 'Is the sauce very spicy?', answer: "Yes, it is. / No, it isn't.", ko: '소스가 많이 매워?' },
      { q: 'Why do you like bibimbap?', answer: 'I like it because ___.', ko: '왜 비빔밥을 좋아해?' },
      { q: 'Who makes bibimbap at your home?', answer: 'My ___ makes it.', ko: '집에서 누가 비빔밥을 만들어?' },
      { q: 'Do you know a food like this from my country?', answer: 'Yes, I know ___. / Not yet. Tell me!', ko: '우리나라에도 비슷한 음식이 있는 거 알아?' },
    ],
  },
  [MARY]: {
    about: 'A beach by day and by night.',
    sum: { en: 'This talk is about a beach. You can see it in the day and at night.', ko: '바닷가 이야기예요. 낮의 모습과 밤의 모습을 보여 줘요.' },
    words: [{ en: 'beach', ko: '바닷가' }, { en: 'lantern', ko: '등불' }, { en: 'fireworks', ko: '불꽃놀이' }, { en: 'at night', ko: '밤에' }],
    say: [
      { en: 'Hello! Today I will talk about the beach.', ko: '안녕! 오늘은 바닷가를 이야기할게.' },
      { en: 'At night, there are lanterns and fireworks.', ko: '밤에는 등불과 불꽃놀이가 있어.' },
      { en: 'Any questions? Thank you for listening!', ko: '질문 있어? 들어 줘서 고마워!' },
    ],
    asks: [
      { q: 'What do you do at the beach?', answer: 'I usually ___ at the beach.', ko: '바닷가에서 뭘 해?' },
      { q: 'What can I eat there at night?', answer: 'You can eat ___.', ko: '밤에 거기서 뭘 먹을 수 있어?' },
      { q: 'Do you like the day or the night more?', answer: 'I like the ___ more because ___.', ko: '낮이 좋아, 밤이 좋아?' },
      { q: 'Who do you go there with?', answer: 'I go there with my ___.', ko: '거기 누구랑 가?' },
      { q: 'Do you want to see a beach in Korea?', answer: 'Yes! I want to ___.', ko: '한국 바닷가도 보고 싶어?' },
    ],
  },
};

/** What the AI would make of a topic typed by the teacher. */
const LESSON: Lesson = {
  ko: '우리가 소개하는 우리나라', en: 'Our country, our stories',
  cards: [
    { q: 'What is your country famous for?', starter: 'My country is famous for ___.', ko: '너희 나라는 뭐가 유명해?' },
    { q: 'What place should I visit first?', starter: 'You should visit ___ first.', ko: '내가 어디를 가장 먼저 가 보면 좋을까?' },
    { q: 'What food should I try there?', starter: 'You should try ___. It is ___.', ko: '거기서 어떤 음식을 먹어 보면 좋을까?' },
    { q: 'What do you like most about your country?', starter: 'I like ___ because ___.', ko: '너희 나라의 어떤 점이 가장 좋아?' },
    { q: 'What do you want to know about my country?', starter: 'I want to know about ___.', ko: '우리나라에 대해 뭐가 궁금해?' },
  ],
  small: [
    { q: 'What should I do in your country?', ko: '너희 나라에 가면 뭘 해 보면 좋을까?', picks: [
      { e: '🏖️', en: 'Go to the beach.', ko: '바닷가 가기' }, { e: '🍽️', en: 'Eat a lot!', ko: '많이 먹기' }, { e: '⛰️', en: 'Climb a mountain.', ko: '산 오르기' },
      { e: '🛍️', en: 'Go to a market.', ko: '시장 구경' }, { e: '🏯', en: 'See old buildings.', ko: '옛 건물 보기' }, { e: '🎤', en: 'Sing with me!', ko: '같이 노래하기' },
    ] },
    { q: 'What do you want to see in my country?', ko: '우리나라에서 뭘 보고 싶어?', picks: [
      { e: '🌊', en: 'I want to see the sea.', ko: '바다' }, { e: '🌳', en: 'I want to see the forests.', ko: '숲' }, { e: '🌃', en: 'I want to see the big city.', ko: '큰 도시' },
      { e: '🏫', en: 'I want to see your school.', ko: '너희 학교' }, { e: '🎆', en: 'I want to see a festival.', ko: '축제' }, { e: '🐯', en: 'I want to see the animals.', ko: '동물' },
    ] },
  ],
};

const SLIDE_TALK: Record<string, SmallCard[]> = {
  [ME]: [{ q: 'What do you want in your bibimbap?', ko: '비빔밥에 뭘 넣고 싶어?', picks: [
    { e: '🍳', en: 'I want an egg.', ko: '달걀' }, { e: '🥩', en: 'I want meat.', ko: '고기' }, { e: '🥕', en: 'I want carrots.', ko: '당근' },
    { e: '🌶️', en: 'I want spicy sauce.', ko: '매운 소스' }, { e: '🧀', en: 'I want cheese!', ko: '치즈' }, { e: '🥬', en: 'I want lots of vegetables.', ko: '채소 많이' },
  ], more: { q: 'Can you cook it?', ko: '직접 만들 수 있어?', a: "Yes, I can. / No, I can't, but ___." } }],
  [MARY]: [{ q: 'What do you want to do at the beach?', ko: '바닷가에서 뭐 하고 싶어?', picks: [
    { e: '🏊', en: 'I want to swim.', ko: '수영' }, { e: '🏖️', en: 'I want to play in the sand.', ko: '모래놀이' }, { e: '🐚', en: 'I want to find shells.', ko: '조개 줍기' },
    { e: '🍦', en: 'I want to eat ice cream.', ko: '아이스크림 먹기' }, { e: '📸', en: 'I want to take pictures.', ko: '사진 찍기' }, { e: '😎', en: 'I want to rest.', ko: '쉬기' },
  ], more: { q: 'Who do you want to go with?', ko: '누구랑 가고 싶어?', a: 'I want to go with ___.' } }],
};

const FACES = new Map([...START.map((m) => m.uid), TEACHER].map((u, i) => [u, demoFace(i)]));

export default function ClassDemo() {
  const { lang } = useI18n();
  const ko = lang === 'ko';
  const [role, setRole] = useState<'student' | 'teacher'>('student');
  const [state, setState] = useState<ClassState>({ ...EMPTY_CLASS, lesson: LESSON, teacherUid: TEACHER });
  const [everyone, setMembers] = useState<Member[]>(START);
  const [waitFrom, setWaitFrom] = useState(Date.now());
  const [now, setNow] = useState(Date.now());
  const [visiting, setVisiting] = useState<string | null>(null);
  const [mic, setMic] = useState(true);
  const [cam, setCam] = useState(true);
  const [saver, setSaver] = useState(false);
  const [decks, setDecks] = useState(DECKS);
  // Classmates arrive one by one in the waiting room.
  const waiting = isWaiting(state);
  const members = waiting ? everyone.filter((_, i) => i === 0 || now - waitFrom > ((i * 5) % 14) * 700).map((m, i) => (i ? { ...m, drill: Math.min(6, Math.floor((now - waitFrom) / (4000 + ((i * 7) % 5) * 1500))) } : m)) : everyone;
  const met = useRef(new Set<string>());
  const ids = useRef(0);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, []);
  // Classmates react now and then.
  useEffect(() => {
    const id = setInterval(() => {
      const i = 1 + Math.floor(Math.random() * (START.length - 1));
      const roll = Math.random();
      setMembers((list) =>
        list.map((m, k) => {
          if (k !== i) return m;
          if (roll < 0.3) return { ...m, hand: m.hand ? 0 : Date.now() };
          return { ...m, emo: CLASS_EMOJIS[Math.floor(Math.random() * CLASS_EMOJIS.length)], emoTs: Date.now() };
        }),
      );
    }, 2200);
    return () => clearInterval(id);
  }, []);

  // AI help, simulated with the same limits the server uses.
  const [helps, setHelps] = useState<Record<string, RoomHelp>>({});
  async function helpFor(id: string, kind: 'hint' | 'voice', s: ClassState): Promise<string | null> {
    const t = Date.now();
    const { i } = cardNow(s, t);
    const next = kind === 'hint' ? takeHint(helps[id] ?? null, i) : takeVoice(helps[id] ?? null, ME, t);
    if (typeof next === 'string') return next;
    setHelps((h) => ({ ...h, [id]: next }));
    if (kind === 'hint') {
      await new Promise((r) => setTimeout(r, 1200));
      setHelps((h) => ({ ...h, [id]: { ...(h[id] ?? NO_HELP), lines: (s.topicId === 'food' && HINTS[i]) || BASIC_LINES } }));
    }
    return null;
  }

  // Pair presentations: the same rules as the server, with a partner who plays along.
  const [talks, setTalks] = useState<Record<string, ShowRecord>>({});
  const [asks, setAsks] = useState<Record<string, ApprovedAsks>>(() => Object.fromEntries([ME, MARY].map((u) => [u, deckCards({ ...MADE[u], small: SLIDE_TALK[u] }, deckKey(visiblePages(DECKS[u])))])));
  // My own pictures get real questions where the page can ask an AI.
  const [aiState, setAiState] = useState<'reading' | 'basic' | 'demo'>('demo');
  const mine = decks[ME] ?? [];
  const myKey = mine.some((x) => x.status === 'pending') || !mine.length ? '' : deckKey(visiblePages(mine));
  const readSlides = async (u: string) => {
    const text = await demoAi(`${DECK_PROMPT}\n\nThese are the slides, in order.`, visiblePages(decks[u]).map((x) => x.url));
    return text === null ? null : parseDeck(text);
  };
  useEffect(() => {
    if (!myKey || asks[ME]?.key === myKey) return;
    let stop = false;
    const id = setTimeout(async () => {
      if (!window.claude?.use) return setAiState('demo');
      setAiState('reading');
      const d = await readSlides(ME).catch((err: unknown) => (console.error(err), undefined));
      if (stop) return;
      if (d?.asks.length) setAsks((all) => ({ ...all, [ME]: deckCards(d, myKey) }));
      else setAiState(d === null ? 'demo' : 'basic');
    }, 1500);
    return () => {
      stop = true;
      clearTimeout(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myKey]);
  const [notes, setNotes] = useState<Record<string, { about?: string; checks?: Checks }>>({});
  const [reports, setReports] = useState<Record<string, string>>({});
  const myShow = state.phase === 'show' ? state.groups.find((g) => g.uids.includes(ME)) : undefined;
  const myRec = myShow && talks[myShow.id];
  const at = myRec ? liveStep(myRec, now) : null;
  const patchRec = (id: string, f: (r: ShowRecord) => ShowRecord | null) => setTalks((all) => (all[id] ? { ...all, [id]: f(all[id]) ?? all[id] } : all));
  useEffect(() => {
    if (!myRec || !at || !myShow) return;
    const turn = turnOf(myRec, at.step);
    if (turn.kind === 'talk') setMembers((l) => l.map((m) => (m.uid === turn.presenter ? { ...m, page: 0 } : m)));
    const later = (ms: number, f: (r: ShowRecord) => ShowRecord | null) => setTimeout(() => patchRec(myShow.id, f), ms);
    const ids: ReturnType<typeof setTimeout>[] = [];
    if (turn.kind === 'stickers') for (const u of myRec.order) { if (u !== ME) ids.push(later(2500, (r) => giveStickers(r, u, ME, ['clear', 'fun']))); }
    else if (turn.kind === 'ask' && turn.presenter === ME) {
      // My buddy asks three of the questions, one after the other.
      const u = turn.listeners[0];
      [0, 2, 4].forEach((k, i) => ids.push(later(2500 + i * 12_000, (r) => chooseAsk(r, u, at.step, 'read', k, Date.now()))));
      ids.push(later(38_000, (r) => nextStep(r, at.step, Date.now())));
    }
    else if (turn.kind === 'talk' && turn.presenter !== ME) {
      ids.push(setTimeout(() => setMembers((l) => l.map((m) => (m.uid === turn.presenter ? { ...m, page: 1 } : m))), 6000), setTimeout(() => setMembers((l) => l.map((m) => (m.uid === turn.presenter ? { ...m, page: 2 } : m))), 12_000));
      ids.push(later(18_000, (r) => nextStep(r, at.step, Date.now())));
    }
    return () => ids.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myShow?.id, at?.step]);
  async function onShow(m: ShowMove) {
    if (!myShow) return;
    const t = Date.now();
    patchRec(myShow.id, (r) => (m.kind === 'next' ? nextStep(r, m.step, t) : m.kind === 'ask' ? chooseAsk(r, ME, m.step, m.how, m.k, t) : giveStickers(r, ME, m.to, m.stickers)));
  }

  // In small talk the friends answer too, sometimes the same as I did.
  const friends = myShow?.uids.filter((u) => u !== ME).join() ?? '';
  const talkAt = myShow && myRec && chatting(myRec, now) ? smallAt(state.round, myShow.uids.map((u) => everyone.find((m) => m.uid === u)?.small)) : -1;
  const myPick = pickOf(everyone[0].pick, state.round, talkAt);
  useEffect(() => {
    if (talkAt < 0 || !myShow) return;
    const { picks } = (() => { const c = smallCards(myShow.id, { lesson: state.lesson, slides: myShow.uids.map((u) => asks[u]?.small ?? []), at: state.startedAt }); return c[talkAt % c.length]; })();
    const ids = friends.split(',').map((u, i) => setTimeout(() => {
      const k = talkAt % 2 && myPick !== null ? myPick : (talkAt + i + 1) % picks.length;
      setMembers((l) => l.map((m) => (m.uid === u && pickOf(m.pick, state.round, talkAt) === null ? { ...m, pick: pickKey(state.round, talkAt, k), small: smallNumber(state.round, talkAt) } : m)));
    }, (talkAt % 2 && myPick === null ? 9000 : 2500) + i * 1500));
    return () => ids.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [talkAt, friends, myPick]);

  const patchMe = (p: Partial<Member>) => setMembers((l) => l.map((m) => (m.uid === ME ? { ...m, ...p } : m)));
  const newId = () => `grp-${++ids.current}`;

  async function control(a: ClassAction): Promise<boolean> {
    const t = Date.now();
    setNow(t);
    if (a.action === 'show') {
      const groups = makeGroups(everyone, met.current).map((uids) => ({ id: newId(), uids }));
      // Mary has slides, so she is my partner here.
      const mine = groups.find((g) => g.uids.includes(ME))!;
      const foreign = (u: string) => everyone.find((x) => x.uid === u)?.country === 'INTL';
      const other = mine.uids.find(foreign)!;
      if (!mine.uids.includes(MARY)) for (const g of groups) g.uids = g.uids.map((u) => (u === MARY ? other : u === other ? MARY : u));
      const endsAt = t + a.minutes * 60_000;
      setTalks((all) => ({ ...all, ...Object.fromEntries(groups.map((g) => [g.id, newShow(
        // I start the first time, then we take turns, as in class.
        startOrder(g.uids, talks, (u) => !!asks[u], () => (g === mine ? 0 : Math.random())), Object.fromEntries(g.uids.map((u) => { const m = everyone.find((x) => x.uid === u)!; return [u, { name: m.name, country: m.country }]; })), a.minutes * 60_000, t,
      )])) }));
      setState({ ...state, phase: 'show', waiting: false, round: state.round + 1, topicId: '', custom: null, groups, notice: '', startedAt: t, endsAt, plannedMs: a.minutes * 60_000 });
    } else if (a.action === 'cards') {
      setAsks((all) => ({ ...all, [a.uid]: all[a.uid]?.key === a.key ? { ...all[a.uid], cards: a.cards } : { cards: a.cards, key: a.key } }));
      setNotes((n) => ({ ...n, [a.uid]: { ...n[a.uid], about: a.about } }));
    } else if (a.action === 'check') setNotes((n) => ({ ...n, [a.uid]: { ...n[a.uid], checks: a.checks } }));
    else if (a.action === 'review') setReports((r) => ({ ...r, [a.uid]: a.text }));
    else if (a.action === 'lesson') {
      const was = newLesson(a.ko, a.en);
      setState({ ...state, lesson: was });
      if (was) {
        void demoAi(`${LESSON_PROMPT}\n\n${JSON.stringify({ topic: a.ko || a.en, inEnglish: a.en || undefined })}`)
          .then((text) => text && setState((s) => (s.lesson === was ? { ...s, lesson: parseLesson(text, was) } : s))).catch(console.error);
      }
    }
    else if (a.action === 'help') setState({ ...state, aiHint: a.aiHint, aiVoice: a.aiVoice });
    else if (a.action === 'repair' || a.action === 'round') {
      const groups = a.action === 'round'
        ? makeGroups(everyone, met.current).map((uids) => ({ id: newId(), uids }))
        : repairGroups(state.groups, members, met.current, newId);
      for (const g of groups) g.uids.forEach((x, i) => g.uids.slice(i + 1).forEach((y) => met.current.add(metKey(x, y))));
      setState(a.action !== 'round' ? { ...state, groups } : {
        ...state, phase: 'pairs', waiting: false, round: state.round + 1, topicId: a.topicId, custom: a.topicId === 'lesson' ? state.lesson : a.custom ?? null, groups, notice: '',
        startedAt: t, endsAt: t + a.minutes * 60_000, plannedMs: a.minutes * 60_000,
      });
    } else if (a.action === 'lobby') setState({ ...state, phase: 'lobby', waiting: false, groups: [] });
    else if (a.action === 'extend') {
      if (state.phase === 'show') for (const g of state.groups) patchRec(g.id, (r) => addMinute(r, t));
      setState({ ...state, endsAt: Math.max(t, state.endsAt) + 60_000 });
    }
    else if (a.action === 'notice') setState({ ...state, notice: a.notice });
    return true;
  }

  /** The demo has no AI behind it; it shows the shape of an answer. */
  async function ask(q: string): Promise<AiReply> {
    await new Promise((r) => setTimeout(r, 900));
    if (/\?|？/.test(q)) return { say: ko ? '(체험판 예시 답변) 3번 방이 1분째 조용해요. 들어가서 첫 질문을 함께 읽어 주세요.' : '(Sample answer) Room 3 has been quiet for a minute. Drop in and read the first question together.', steps: [] };
    return { say: ko ? '(체험판 예시 답변) 쉬운 인사로 시작해 짝 발표, 오늘의 주제 대화로 이어지는 40분 수업이에요.' : '(Sample answer) A 40-minute lesson: easy hellos, pair talks, then today’s topic.', steps: basicPlan(40, !!state.lesson) };
  }

  const phase = livePhase(state, now);
  const rooms = phase === 'pairs' || phase === 'show' ? state.groups : [];
  const group = rooms.length ? rooms.find((g) => (role === 'teacher' ? g.id === visiting : g.uids.includes(ME))) : undefined;
  const talking = group?.uids ?? [];
  const aid = group && helps[group.id];
  const captions: Record<string, string> = {};
  if (aid?.voiceUntil && group) {
    for (const u of group.uids) captions[u] = u === ME ? typed(TURN[1], aid.voiceFrom + 11_000, 8000, now) : typed(TURN[0], aid.voiceFrom + 1500, 9000, now);
  }
  const rows = () => collect(talks, Object.fromEntries(members.map((m, i) => [m.uid, 45 + ((i * 37) % 120)])), notes);

  const media: Record<string, PersonMedia> = {};
  talking.forEach((u, i) => {
    const own = u === ME && role === 'student';
    media[u] = {
      videoEl: FACES.get(u) ?? null, camOn: (!own || cam) && (!saver || own), micOn: !own || mic, isLocal: own,
      speaking: Math.floor(now / 4000) % talking.length === i && (!own || mic),
    };
  });
  // The teacher is with the class, except while pupils talk among themselves.
  if ((!rooms.length && !(waiting && role === 'student')) || (role === 'teacher' && group)) {
    media[TEACHER] = { videoEl: FACES.get(TEACHER)!, camOn: role === 'teacher' ? cam : !saver, micOn: true, speaking: phase === 'lobby', isLocal: role === 'teacher' };
  }

  const jump = (label: string, on: boolean, go: () => void) => (
    <button onClick={go} aria-pressed={on} className={`h-9 px-3 rounded-lg text-sm font-bold whitespace-nowrap ${on ? 'bg-white text-ink' : 'text-white hover:bg-white/15'}`}>
      {label}
    </button>
  );

  return (
    // The transform makes ClassView's fixed layout fill the area below the demo bar.
    <div className="fixed inset-0 flex flex-col bg-ink">
      <div className="shrink-0 flex items-center gap-1 px-3 py-1.5 overflow-x-auto">
        <span className="text-white/75 text-sm mr-2 whitespace-nowrap">{ko ? '체험판 · 카메라는 그림으로 대신' : 'Demo · drawings stand in for cameras'}</span>
        {jump(ko ? '학생 화면' : 'Student', role === 'student', () => setRole('student'))}
        {jump(ko ? '선생님 화면' : 'Teacher', role === 'teacher', () => setRole('teacher'))}
        <span className="w-px h-5 bg-white/30 mx-2 shrink-0" />
        {jump(ko ? '대기실' : 'Waiting room', waiting, () => {
          setWaitFrom(Date.now());
          setState({ ...EMPTY_CLASS, lesson: LESSON, teacherUid: TEACHER });
        })}
        {jump(ko ? '모이기' : 'Gather', phase === 'lobby' && !waiting, () => control({ action: 'lobby' }))}
        {jump(ko ? '1:1 짝꿍 톡: 발표' : 'Buddy Talk: slides', phase === 'show' && talkAt < 0, () => void control({ action: 'show', minutes: 12 }))}
        {jump(ko ? '1:1 짝꿍 톡: 스몰톡' : 'Buddy Talk: small talk', talkAt >= 0, () => {
          setRole('student');
          void control({ action: 'show', minutes: 12 }).then(() => setTalks((all) => Object.fromEntries(Object.entries(all).map(([id, r]) => [id, r.order.includes(ME) ? { ...r, step: lastStep(r), from: Date.now() - STICKER_MS } : r]))));
        })}
      </div>
      <div className="relative flex-1 min-h-0" style={{ transform: 'translateZ(0)' }}>
        <ClassView
          role={role}
          title={ko ? '한국·말레이시아 공동수업' : 'Korea and Malaysia joint class'}
          code="DEOKCHEON-1"
          myUid={role === 'student' ? ME : ''}
          state={state}
          members={members}
          now={now}
          online
          media={media}
          share={null}
          decks={decks}
          talks={talks}
          asks={asks}
          deckAi={!decks[ME]?.length ? undefined : asks[ME]?.key === deckKey(visiblePages(decks[ME])) ? 'ready' : aiState}
          report={reports[ME] ?? ''}
          onShow={onShow}
          onAnalyze={async (u) => {
            const d = await readSlides(u).catch(() => null);
            if (d?.asks.length) {
              setAsks((all) => ({ ...all, [u]: deckCards(d, deckKey(visiblePages(decks[u]))) }));
              return d;
            }
            await new Promise((r) => setTimeout(r, 1500));
            return MADE[u] ?? MADE[ME];
          }}
          onReport={async () => ({ rows: rows() })}
          onReviews={async () => {
            await new Promise((r) => setTimeout(r, 1200));
            return { reviews: Object.fromEntries(rows().map((r) => [r.uid, basicReview(r)])), aiFailed: false };
          }}
          helps={helps}
          captions={captions}
          onHelp={async (kind) => (group ? helpFor(group.id, kind, state) : 'off')}
          canTalk
          micOn={mic}
          camOn={cam}
          screenOn={false}
          saver={saver}
          needsTapForSound={false}
          onMic={() => setMic(!mic)}
          onCam={() => setCam(!cam)}
          onShare={() => {}}
          onSaver={() => setSaver(!saver)}
          onSound={() => {}}
          onHand={(up) => patchMe({ hand: up ? Date.now() : 0 })}
          onEmo={(emo) => patchMe({ emo, emoTs: Date.now() })}
          onDrill={(drill) => patchMe({ drill })}
          onSmall={(small) => patchMe({ small })}
          onPick={(pick, small) => patchMe({ pick, small, sayTs: 0 })}
          onSay={(say) => patchMe({ say, sayTs: Date.now() })}
          onPage={(n) => patchMe({ page: n })}
          onAddPages={async (files, onStep) => {
            const got = await filesToPages(files, MAX_PAGES - (decks[ME]?.length ?? 0), onStep);
            for (const [k, f] of got.entries()) {
              onStep({ kind: 'upload', n: k + 1, total: got.length });
              await new Promise((r) => setTimeout(r, 350));
              const added: DeckPage = { id: `new${Date.now()}`, url: URL.createObjectURL(f), status: 'pending', order: Date.now() };
              setDecks((d) => ({ ...d, [ME]: [...(d[ME] ?? []), added] }));
              // The live class checks every page with SafeSearch; here it always passes.
              setTimeout(() => setDecks((d) => ({ ...d, [ME]: d[ME].map((x) => (x.id === added.id ? { ...x, status: 'approved' } : x)) })), 1800);
            }
          }}
          onRemovePage={async (id) => setDecks((d) => ({ ...d, [ME]: d[ME].filter((x) => x.id !== id) }))}
          onLeave={() => control({ action: 'lobby' })}
          visiting={visiting}
          onVisit={setVisiting}
          onControl={control}
          onAsk={ask}
        />
      </div>
    </div>
  );
}
