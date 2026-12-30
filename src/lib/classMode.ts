import type { Look } from '../game/sprites';
import type { CustomTopic, Step } from '../../functions/src/copilot';
import type { AskCard, Checks } from '../../functions/src/show';
import type { TalkCard } from '../../functions/src/topics';

export { PICTURE_CARDS, TOPICS, cardNow, currentCard, pictureCard, roundTopic, topicById } from '../../functions/src/topics';
export type { TalkCard, Topic } from '../../functions/src/topics';

export type ClassPhase = 'lobby' | 'pairs' | 'zones' | 'show' | 'present';
export type ClassCountry = 'KR' | 'INTL';

/** The whole lesson state: one map on the session doc, written only by the server. */
export interface ClassState {
  phase: ClassPhase;
  /** Before class: pupils are in the waiting room until the first activity. */
  waiting: boolean;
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
  /** The teacher lets AI give hints / interpret when a pair is stuck. Off by default: pupils are children. */
  aiHint: boolean;
  aiVoice: boolean;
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
  phase: 'lobby', waiting: true, round: 0, topicId: '', startedAt: 0, endsAt: 0, plannedMs: 0,
  groups: [], presenters: [], notice: '', teacherUid: '',
  custom: null, pictures: [], tables: 0, cap: 2, locked: false, aiHint: false, aiVoice: true,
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
  | { action: 'show'; minutes: number; team?: boolean }
  | { action: 'cards'; uid: string; cards: AskCard[]; about: string; key: string }
  | { action: 'check'; uid: string; checks: Checks }
  | { action: 'review'; uid: string; text: string }
  | { action: 'pictures'; pictures: Picture[] }
  | { action: 'lock'; locked: boolean }
  | { action: 'help'; aiHint: boolean; aiVoice: boolean }
  | { action: 'present'; presenters: string[] }
  | { action: 'notice'; notice: string };

export const isTimed = (phase: ClassPhase) => phase === 'pairs' || phase === 'zones' || phase === 'show';

/** A finished round returns everyone to the hall by itself, with no server call. */
export function livePhase(s: ClassState, now: number): ClassPhase {
  return isTimed(s.phase) && now >= s.endsAt ? 'lobby' : s.phase;
}

/** The waiting room, before the teacher has opened the class. */
export const isWaiting = (s: ClassState) => s.waiting && s.phase === 'lobby';

export function clock(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/* ─────────────  picture tables  ───────────── */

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
    case 'show':
      return { action: 'show', minutes: step.minutes };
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
