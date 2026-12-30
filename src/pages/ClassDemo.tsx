import { useEffect, useRef, useState } from 'react';
import ClassView, { type PersonMedia, type Poster } from '../components/class/ClassView';
import { lookFromName } from '../game/sprites';
import { CLASS_EMOJIS, EMPTY_CLASS, livePhase, type ClassAction, type ClassState, type Member } from '../lib/classMode';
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

export default function ClassDemo() {
  const { lang } = useI18n();
  const ko = lang === 'ko';
  const [role, setRole] = useState<'student' | 'teacher'>('student');
  const [state, setState] = useState<ClassState>(EMPTY_CLASS);
  const [members, setMembers] = useState<Member[]>(START);
  const [now, setNow] = useState(Date.now());
  const [visiting, setVisiting] = useState<string | null>(null);
  const [mic, setMic] = useState(true);
  const [cam, setCam] = useState(true);
  const [saver, setSaver] = useState(false);
  const [posters, setPosters] = useState<Record<string, Poster>>({ [ME]: { url: POSTER, status: 'approved' } });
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

  const patchMe = (p: Partial<Member>) => setMembers((l) => l.map((m) => (m.uid === ME ? { ...m, ...p } : m)));
  const newId = () => `grp-${++ids.current}`;

  function control(a: ClassAction) {
    const t = Date.now();
    setNow(t);
    if (a.action === 'repair' || a.action === 'round') {
      const groups = a.action === 'round'
        ? makeGroups(members, met.current).map((uids) => ({ id: newId(), uids }))
        : repairGroups(state.groups, members, met.current, newId);
      for (const g of groups) g.uids.forEach((x, i) => g.uids.slice(i + 1).forEach((y) => met.current.add(metKey(x, y))));
      setState(a.action !== 'round' ? { ...state, groups } : {
        ...state, phase: 'pairs', round: state.round + 1, topicId: a.topicId, groups, presenters: [], notice: '',
        startedAt: t, endsAt: t + a.minutes * 60_000, plannedMs: a.minutes * 60_000,
      });
    } else if (a.action === 'lobby') setState({ ...state, phase: 'lobby', groups: [], presenters: [] });
    else if (a.action === 'extend') setState({ ...state, endsAt: Math.max(t, state.endsAt) + 60_000 });
    else if (a.action === 'present') setState({ ...state, phase: 'present', groups: [], presenters: a.presenters });
    else if (a.action === 'notice') setState({ ...state, notice: a.notice });
  }

  const phase = livePhase(state, now);
  const group = phase === 'pairs' ? state.groups.find((g) => (role === 'teacher' ? g.id === visiting : g.uids.includes(ME))) : undefined;
  const talking = group?.uids ?? (phase === 'present' ? state.presenters : []);
  const media: Record<string, PersonMedia> = {};
  talking.forEach((u, i) => {
    media[u] = { videoEl: null, camOn: false, micOn: u !== ME || mic, speaking: Math.floor(now / 4000) % talking.length === i && (u !== ME || mic) };
  });

  const jump = (label: string, on: boolean, go: () => void) => (
    <button onClick={go} aria-pressed={on} className={`h-9 px-3 rounded-lg text-sm font-bold whitespace-nowrap ${on ? 'bg-white text-ink' : 'text-white hover:bg-white/15'}`}>
      {label}
    </button>
  );

  return (
    // The transform makes ClassView's fixed layout fill the area below the demo bar.
    <div className="fixed inset-0 flex flex-col bg-ink">
      <div className="shrink-0 flex items-center gap-1 px-3 py-1.5 overflow-x-auto">
        <span className="text-white/75 text-sm mr-2 whitespace-nowrap">{ko ? '체험판 (가상 학생)' : 'Demo (pretend students)'}</span>
        {jump(ko ? '학생 화면' : 'Student', role === 'student', () => setRole('student'))}
        {jump(ko ? '선생님 화면' : 'Teacher', role === 'teacher', () => setRole('teacher'))}
        <span className="w-px h-5 bg-white/30 mx-2 shrink-0" />
        {jump(ko ? '모이기' : 'Gather', phase === 'lobby', () => control({ action: 'lobby' }))}
        {jump(ko ? '1:1 대화' : '1:1 talk', phase === 'pairs', () => control({ action: 'round', topicId: 'food', minutes: 5 }))}
        {jump(ko ? '발표' : 'Show time', phase === 'present', () => control({ action: 'present', presenters: [ME] }))}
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
          posters={posters}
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
          onPoster={async (f) => setPosters((x) => ({ ...x, [ME]: { url: URL.createObjectURL(f), status: 'approved' } }))}
          onLeave={() => control({ action: 'lobby' })}
          visiting={visiting}
          onVisit={setVisiting}
          onControl={control}
        />
      </div>
    </div>
  );
}
