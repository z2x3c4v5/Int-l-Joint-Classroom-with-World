import { useEffect, useRef, useState } from 'react';
import ClassView, { type PersonMedia } from '../components/class/ClassView';
import { lookFromName } from '../game/sprites';
import { CLASS_EMOJIS, EMPTY_CLASS, isWaiting, livePhase, tableGroups, type ClassAction, type ClassState, type Member } from '../lib/classMode';
import { basicPlan, type AiReply } from '../../functions/src/copilot';
import { BUILTIN_PICTURES, pictureSrc } from '../lib/pictures';
import { demoFace } from '../lib/demoFaces';
import { filesToPages, MAX_PAGES, type DeckPage } from '../lib/deck';
import { cardNow } from '../lib/classMode';
import { BASIC_LINES, NO_HELP, takeHint, takeVoice, type HintLine, type RoomHelp } from '../../functions/src/help';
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
  [MARY]: deck(MARY, [pictureSrc('builtin:beach'), pictureSrc('builtin:night'), page('Thank you!', line(230, '#d63a22', 'Any questions?'))]),
};
/** Sample AI hints for the food cards; the live class asks the AI. */
const HINTS: HintLine[][] = [
  [{ en: 'My favorite food is bibimbap.', ko: '내가 가장 좋아하는 음식은 비빔밥이야.' }, { en: 'I like chicken because it is yummy.', ko: '맛있어서 치킨을 좋아해.' }, { en: 'Do you like spicy food?', ko: '너는 매운 음식을 좋아해?' }],
  [{ en: 'Kimchi is famous in Korea.', ko: '한국에서는 김치가 유명해.' }, { en: 'Many people eat it every day.', ko: '많은 사람이 매일 먹어.' }, { en: 'What is famous in your country?', ko: '너희 나라는 뭐가 유명해?' }],
];
/** What an interpreted turn could sound like: [friend → me, me → friend]. */
const TURN = ['저는 나시르막을 제일 좋아해요. 코코넛 밥에 매운 소스를 곁들인 음식이에요. 한국에도 비슷한 게 있나요?', 'I like bibimbap best. It is rice with vegetables and spicy sauce, so I think they are a little similar!'];
const typed = (s: string, from: number, ms: number, now: number) => s.slice(0, Math.max(0, Math.floor(((now - from) / ms) * s.length)));

const FACES = new Map(START.map((m, i) => [m.uid, demoFace(m.look, i)]));
FACES.set(TEACHER, demoFace(START[1].look, 2, true));

export default function ClassDemo() {
  const { lang } = useI18n();
  const ko = lang === 'ko';
  const [role, setRole] = useState<'student' | 'teacher'>('student');
  const [state, setState] = useState<ClassState>({ ...EMPTY_CLASS, teacherUid: TEACHER });
  const [everyone, setMembers] = useState<Member[]>(START);
  const [waitFrom, setWaitFrom] = useState(Date.now());
  const [now, setNow] = useState(Date.now());
  const [visiting, setVisiting] = useState<string | null>(null);
  const [seats, setSeats] = useState<Record<string, number>>({});
  const [mic, setMic] = useState(true);
  const [cam, setCam] = useState(true);
  const [saver, setSaver] = useState(false);
  const [decks, setDecks] = useState(DECKS);
  // Classmates arrive one by one in the waiting room.
  const waiting = isWaiting(state);
  const members = waiting ? everyone.filter((_, i) => i === 0 || now - waitFrom > ((i * 5) % 14) * 700) : everyone;
  const met = useRef(new Set<string>());
  const ids = useRef(0);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, []);
  // Mary turns her own pages, as a real presenter would.
  const maryOn = state.phase === 'present' && state.presenters.includes(MARY);
  useEffect(() => {
    if (!maryOn) return;
    const go = (f: (n: number) => number) => setMembers((l) => l.map((m) => (m.uid === MARY ? { ...m, page: f(m.page ?? 0) } : m)));
    go(() => 0);
    const id = setInterval(() => go((n) => (n + 1) % 3), 5000);
    return () => clearInterval(id);
  }, [maryOn]);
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

  // At the picture tables they pick seats one by one, joining me first.
  const zonesOpen = livePhase(state, now) === 'zones' && !state.locked;
  useEffect(() => {
    if (!zonesOpen) return;
    const id = setInterval(() => {
      setSeats((cur) => {
        const free = START.filter((m) => m.uid !== ME && cur[m.uid] === undefined);
        if (!free.length) return cur;
        const count = (i: number) => Object.values(cur).filter((x) => x === i).length;
        const open = Array.from({ length: state.tables }, (_, i) => i).filter((i) => count(i) < state.cap);
        if (!open.length) return cur;
        const table = open.includes(cur[ME]) ? cur[ME] : open.find((i) => count(i) === 1) ?? open[Math.floor(Math.random() * open.length)];
        const pupil = free.find((m) => m.country === 'INTL') ?? free[0];
        return { ...cur, [pupil.uid]: table };
      });
    }, 1600);
    return () => clearInterval(id);
  }, [zonesOpen, state.round, state.tables, state.cap]);

  // AI help, simulated with the same limits the server uses.
  const [helps, setHelps] = useState<Record<string, RoomHelp>>({});
  const [stuckAt, setStuckAt] = useState(0);
  async function helpFor(id: string, kind: 'hint' | 'voice', s: ClassState, table: number | null): Promise<string | null> {
    const t = Date.now();
    const { i } = cardNow(s, table, t);
    const next = kind === 'hint' ? takeHint(helps[id] ?? null, i) : takeVoice(helps[id] ?? null, ME, t);
    if (typeof next === 'string') return next;
    setHelps((h) => ({ ...h, [id]: next }));
    if (kind === 'hint') {
      await new Promise((r) => setTimeout(r, 1200));
      setHelps((h) => ({ ...h, [id]: { ...(h[id] ?? NO_HELP), lines: (s.topicId === 'food' && table === null && HINTS[i]) || BASIC_LINES } }));
    }
    return null;
  }

  const patchMe = (p: Partial<Member>) => setMembers((l) => l.map((m) => (m.uid === ME ? { ...m, ...p } : m)));
  const newId = () => `grp-${++ids.current}`;

  async function control(a: ClassAction): Promise<boolean> {
    const t = Date.now();
    setNow(t);
    if (state.phase === 'zones' && (a.action === 'repair' || a.action === 'autoseat')) {
      const list = a.action === 'autoseat'
        ? makeGroups(members, met.current).map((uids, i) => ({ id: String(i), uids }))
        : (() => {
            const now = tableGroups(state, seats, members).filter((g) => g.uids.length).map((g) => ({ id: String(g.table), uids: g.uids }));
            const used = new Set(now.map((g) => g.id));
            return repairGroups(now, members, met.current, () => {
              let n = 0;
              while (used.has(String(n))) n++;
              used.add(String(n));
              return String(n);
            });
          })();
      setSeats(Object.fromEntries(list.flatMap((g) => g.uids.map((u) => [u, Number(g.id)]))));
      setState({ ...state, tables: Math.max(state.tables, ...list.map((g) => Number(g.id) + 1)) });
    } else if (a.action === 'zones') {
      setSeats({});
      setState({
        ...state, phase: 'zones', waiting: false, round: state.round + 1, pictures: a.pictures ?? state.pictures, tables: a.tables, cap: a.cap, locked: false,
        custom: null, groups: [], presenters: [], notice: '', startedAt: t, endsAt: t + a.minutes * 60_000, plannedMs: a.minutes * 60_000,
      });
    } else if (a.action === 'pictures') setState({ ...state, pictures: a.pictures });
    else if (a.action === 'help') setState({ ...state, aiHint: a.aiHint, aiVoice: a.aiVoice });
    else if (a.action === 'lock') setState({ ...state, locked: a.locked });
    else if (a.action === 'repair' || a.action === 'round') {
      const groups = a.action === 'round'
        ? makeGroups(members, met.current).map((uids) => ({ id: newId(), uids }))
        : repairGroups(state.groups, members, met.current, newId);
      for (const g of groups) g.uids.forEach((x, i) => g.uids.slice(i + 1).forEach((y) => met.current.add(metKey(x, y))));
      setState(a.action !== 'round' ? { ...state, groups } : {
        ...state, phase: 'pairs', waiting: false, round: state.round + 1, topicId: a.topicId, custom: a.custom ?? null, groups, presenters: [], notice: '',
        startedAt: t, endsAt: t + a.minutes * 60_000, plannedMs: a.minutes * 60_000,
      });
    } else if (a.action === 'lobby') setState({ ...state, phase: 'lobby', waiting: false, groups: [], presenters: [] });
    else if (a.action === 'extend') setState({ ...state, endsAt: Math.max(t, state.endsAt) + 60_000 });
    else if (a.action === 'present') setState({ ...state, phase: 'present', waiting: false, groups: [], presenters: a.presenters });
    else if (a.action === 'notice') setState({ ...state, notice: a.notice });
    return true;
  }

  /** The demo has no AI behind it; it shows the shape of an answer. */
  async function ask(q: string): Promise<AiReply> {
    await new Promise((r) => setTimeout(r, 900));
    if (/\?|？/.test(q)) return { say: ko ? '(체험판 예시 답변) 3번 방이 1분째 조용해요. 들어가서 첫 질문을 함께 읽어 주세요.' : '(Sample answer) Room 3 has been quiet for a minute. Drop in and read the first question together.', steps: [] };
    return { say: ko ? '(체험판 예시 답변) 쉬운 인사로 시작해 그림 이야기, 발표로 이어지는 40분 수업이에요.' : '(Sample answer) A 40-minute lesson: easy hellos, picture talk, then presentations.', steps: basicPlan(40) };
  }

  const phase = livePhase(state, now);
  const rooms = phase === 'pairs' ? state.groups : phase === 'zones' ? tableGroups(state, seats, members) : [];
  const group = rooms.length ? rooms.find((g) => (role === 'teacher' ? g.id === visiting : g.uids.includes(ME))) : undefined;
  const talking = group?.uids ?? (phase === 'present' ? state.presenters : []);
  const aid = group && helps[group.id];
  const captions: Record<string, string> = {};
  if (aid?.voiceUntil && group) {
    for (const u of group.uids) captions[u] = u === ME ? typed(TURN[1], aid.voiceFrom + 11_000, 8000, now) : typed(TURN[0], aid.voiceFrom + 1500, 9000, now);
  }
  // Shows what happens when nobody speaks: a hint comes by itself.
  const stuck = stuckAt > 0 && !!group && role === 'student' && phase === 'pairs' && now - stuckAt > 8000 && !aid;
  useEffect(() => {
    if (stuck && group) void helpFor(group.id, 'hint', state, null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stuck]);

  const media: Record<string, PersonMedia> = {};
  talking.forEach((u, i) => {
    const own = u === ME && role === 'student';
    media[u] = {
      videoEl: FACES.get(u) ?? null, camOn: (!own || cam) && (!saver || own), micOn: !own || mic, isLocal: own,
      speaking: !(stuckAt && phase === 'pairs' && !aid?.lines) && Math.floor(now / 4000) % talking.length === i && (!own || mic),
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
          setState({ ...EMPTY_CLASS, teacherUid: TEACHER });
        })}
        {jump(ko ? '모이기' : 'Gather', phase === 'lobby' && !waiting, () => control({ action: 'lobby' }))}
        {jump(ko ? '1:1 대화' : '1:1 talk', phase === 'pairs' && !stuckAt, () => {
          setStuckAt(0);
          void control({ action: 'round', topicId: 'food', minutes: 5 });
        })}
        {jump(ko ? '대화가 막혔을 때' : 'When a pair is stuck', phase === 'pairs' && !!stuckAt, () => {
          setRole('student');
          setStuckAt(Date.now());
          void control({ action: 'round', topicId: 'food', minutes: 5 });
        })}
        {jump(ko ? '그림 테이블' : 'Picture tables', phase === 'zones', () => void control({ action: 'zones', minutes: 5, tables: 8, cap: 2, pictures: state.pictures.length ? state.pictures : BUILTIN_PICTURES }))}
        {jump(ko ? '친구 발표 보기' : "Friend's talk", phase === 'present' && !state.presenters.includes(ME), () => void control({ action: 'present', presenters: [MARY] }))}
        {jump(ko ? '내가 발표하기' : 'My talk', phase === 'present' && state.presenters.includes(ME), () => {
          patchMe({ page: 0 });
          void control({ action: 'present', presenters: [ME] });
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
          seats={seats}
          onSeat={async (table) => {
            setSeats(({ [ME]: _old, ...rest }) => (table === null ? rest : { ...rest, [ME]: table }));
            return null;
          }}
          online
          media={media}
          share={null}
          decks={decks}
          helps={helps}
          captions={captions}
          onHelp={async (kind) => (group ? helpFor(group.id, kind, state, phase === 'zones' ? seats[ME] : null) : 'off')}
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
          onAddPicture={async (f) => ({ picture: { id: `p${Date.now()}`, title: '', url: URL.createObjectURL(f), cards: [] }, aiFailed: false })}
        />
      </div>
    </div>
  );
}
