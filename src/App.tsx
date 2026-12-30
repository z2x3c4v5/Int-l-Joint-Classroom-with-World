import { lazy, useState } from 'react';
import NicknameEntry, { type JoinPayload } from './components/NicknameEntry';

// Each mode loads only what it needs; the entry form stays small on slow lines.
const ClassMode = lazy(() => import('./pages/ClassMode'));
const MatchMode = lazy(() => import('./pages/MatchMode'));
const Classroom = lazy(() => import('./pages/Classroom'));

export default function App() {
  const [info, setInfo] = useState<JoinPayload | null>(null);
  if (!info) return <NicknameEntry onJoined={setInfo} />;
  if (info.mode === 'class') return <ClassFlow info={info} onLeave={() => setInfo(null)} />;
  if (info.mode === 'match') return <MatchMode info={info} onLeave={() => setInfo(null)} />;
  return <Classroom info={info} onLeave={() => setInfo(null)} />;
}

function ClassFlow({ info, onLeave }: { info: JoinPayload; onLeave: () => void }) {
  const [student] = useState({ country: info.country ?? ('KR' as const), look: info.look ?? '' });
  return (
    <ClassMode sessionCode={info.sessionCode} title={info.sessionTitle} name={info.nickname} student={student} onLeave={onLeave} />
  );
}
