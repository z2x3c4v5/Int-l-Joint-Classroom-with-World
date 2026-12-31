import type { Look } from '../game/sprites';
import type { CustomTopic, Step } from '../../functions/src/copilot';
import type { AskCard, Checks } from '../../functions/src/show';
import { OVERTIME_MS } from '../../functions/src/topics';
import type { Lesson } from '../../functions/src/smalltalk';
import type { World } from '../../functions/src/world';

export { TOPICS, OVERTIME_MS, cardNow, chatFrom, currentCard, roundTopic, topicById } from '../../functions/src/topics';
export type { TalkCard, Topic } from '../../functions/src/topics';

export type ClassPhase = 'lobby' | 'pairs' | 'show';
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
  notice: string;
  teacherUid: string;
  /** Today's topic, set by the teacher before class. */
  lesson: Lesson | null;
  /** The two schools' cities and their weather, for small talk. */
  world: World | null;
  /** This round's own question cards: today's topic, or what the AI wrote. */
  custom: CustomTopic | null;
  /** The teacher lets AI give hints / interpret when a pair is stuck. Off by default: pupils are children. */
  aiHint: boolean;
  aiVoice: boolean;
}

export const EMPTY_CLASS: ClassState = {
  phase: 'lobby', waiting: true, round: 0, topicId: '', startedAt: 0, endsAt: 0, plannedMs: 0,
  groups: [], notice: '', teacherUid: '',
  lesson: null, world: null, custom: null, aiHint: false, aiVoice: true,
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
  /** Greetings practised so far. */
  drill?: number;
  /** Small talk: how far, and the answer tapped (see smalltalk.ts). */
  small?: number;
  pick?: string;
  /** A rescue phrase sent to the room, and when. */
  say?: number;
  sayTs?: number;
  /** Last time this student was heard speaking. */
  talkAt?: number;
}

export const CLASS_EMOJIS = ['👏', '😀', '👍', '❤️', '🎉', '👋'];

export type ClassAction =
  | { action: 'hello' | 'lobby' | 'repair' | 'extend' }
  | { action: 'round'; topicId: string; minutes: number; custom?: CustomTopic }
  | { action: 'show'; minutes: number }
  | { action: 'cards'; uid: string; cards: AskCard[]; about: string; key: string }
  | { action: 'check'; uid: string; checks: Checks }
  | { action: 'review'; uid: string; text: string }
  | { action: 'lesson'; ko: string; en: string; unit: string; keys: string }
  | { action: 'places'; home: string; away: string }
  | { action: 'weather'; home: string; away: string; w: World['w'] }
  | { action: 'help'; aiHint: boolean; aiVoice: boolean }
  | { action: 'notice'; notice: string };

export const isTimed = (phase: ClassPhase) => phase === 'pairs' || phase === 'show';

/**
 * When the time is up pairs stay together in small talk until the teacher
 * starts the next one or gathers everyone. Forgotten calls end by themselves.
 */
export function livePhase(s: ClassState, now: number): ClassPhase {
  return isTimed(s.phase) && now >= s.endsAt + OVERTIME_MS ? 'lobby' : s.phase;
}

/** The waiting room, before the teacher has opened the class. */
export const isWaiting = (s: ClassState) => s.waiting && s.phase === 'lobby';

export function clock(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/* ─────────────  AI assistant  ───────────── */

/** A proposed step as the button press it stands for. */
export function stepAction(step: Step): ClassAction {
  switch (step.type) {
    case 'pairs':
      return { action: 'round', topicId: step.topicId, minutes: step.minutes, ...(step.custom ? { custom: step.custom } : {}) };
    case 'show':
      return { action: 'show', minutes: step.minutes };
    case 'notice':
      return { action: 'notice', notice: step.text };
    default:
      return { action: step.type };
  }
}
