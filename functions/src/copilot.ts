/**
 * What the AI may ask the classroom to do. Everything it returns is checked
 * here, so a confused model can at worst propose a boring lesson. Pure: the
 * demo and the tests use the same code.
 */
/** 'lesson' = today's topic, set by the teacher before class. */
export const TOPIC_IDS = ['lesson', 'hello', 'school', 'food', 'festival', 'hobby', 'town'];

export interface Card {
  q: string;
  starter: string;
  ko: string;
}
export interface CustomTopic {
  ko: string;
  en: string;
  cards: Card[];
}
export type Step =
  | { type: 'pairs'; minutes: number; topicId: string; custom?: CustomTopic }
  | { type: 'show' | 'present' | 'lobby'; minutes: number }
  | { type: 'repair' | 'extend' }
  | { type: 'notice'; text: string };

export interface AiReply {
  say: string;
  steps: Step[];
}

const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const minutes = (v: unknown) => Math.min(30, Math.max(1, Math.round(Number(v)) || 5));

export function parseCards(raw: unknown): Card[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(0, 6)
    .map((c) => ({ q: text(c?.q, 140), starter: text(c?.starter, 100), ko: text(c?.ko, 80) }))
    .filter((c) => c.q);
}

export function parseCustom(raw: unknown): CustomTopic | null {
  const r = raw as { ko?: unknown; en?: unknown; cards?: unknown } | null | undefined;
  const cards = parseCards(r?.cards);
  if (cards.length < 2) return null;
  const en = text(r?.en, 40) || 'Free talk';
  return { en, ko: text(r?.ko, 40) || en, cards };
}

function parseStep(raw: unknown): Step | null {
  const r = (raw ?? {}) as Record<string, unknown>;
  switch (r.type) {
    case 'pairs': {
      const custom = parseCustom(r.custom);
      if (custom) return { type: 'pairs', minutes: minutes(r.minutes), topicId: 'custom', custom };
      return { type: 'pairs', minutes: minutes(r.minutes), topicId: TOPIC_IDS.includes(r.topicId as string) ? (r.topicId as string) : 'hello' };
    }
    case 'show':
      return { type: 'show', minutes: Math.max(6, minutes(r.minutes)) };
    case 'present':
    case 'lobby':
      return { type: r.type, minutes: minutes(r.minutes) };
    case 'repair':
    case 'extend':
      return { type: r.type };
    case 'notice': {
      const t = text(r.text, 120);
      return t ? { type: 'notice', text: t } : null;
    }
    default:
      return null;
  }
}

/** Models like to wrap JSON in prose or a code fence; take the outer object. */
export function parseJson(raw: string): Record<string, unknown> | null {
  const a = raw.indexOf('{');
  const b = raw.lastIndexOf('}');
  if (a < 0 || b < a) return null;
  try {
    return JSON.parse(raw.slice(a, b + 1)) as Record<string, unknown>;
  } catch {
    return null;
  }
}

export function parseReply(raw: string): AiReply {
  const j = parseJson(raw);
  if (!j) return { say: text(raw, 600), steps: [] };
  const steps = (Array.isArray(j.steps) ? j.steps : []).slice(0, 12).map(parseStep).filter((s): s is Step => !!s);
  return { say: text(j.say, 600), steps };
}

export const COPILOT_PROMPT = [
  'You are the assistant of a teacher who runs a live online English exchange between elementary pupils in Korea and abroad. Only the teacher reads you.',
  'You see head counts and room numbers, never names. You propose steps; the teacher presses the button.',
  'Reply with ONE JSON object and nothing else: {"say": string, "steps": Step[]}.',
  '"say": at most 3 short sentences, in the language the teacher wrote in.',
  'Step is one of:',
  '{"type":"pairs","minutes":1-30,"topicId":"lesson|hello|school|food|festival|hobby|town"} everyone talks 1:1 with a new partner from the other country, guided by question cards; "lesson" is today\'s topic from the status, the others are general;',
  'the same with "custom":{"ko":string,"en":string,"cards":[{"q":string,"starter":string,"ko":string}]} instead of topicId when no listed topic fits: 5 cards, q and starter in A1-A2 English with ___ for blanks, ko a short Korean explanation;',
  '{"type":"show","minutes":6-30} pupils present their slides to one partner from abroad, with question stops; 12 minutes suits a pair, and whoever finishes early goes on with guided small talk;',
  '{"type":"present","minutes":n} pupils present on stage; {"type":"lobby","minutes":n} everyone gathers and listens to the teacher;',
  '{"type":"repair"} find partners for pupils without one; {"type":"extend"} one more minute; {"type":"notice","text":string} short message to all pupils, in simple English plus Korean.',
  'For a lesson plan, make the minutes add up to the requested length minus about 10% for moving, start with an easy topic, build the lesson around today\'s topic if there is one, and end with present or lobby.',
  'For a question about the class, answer in "say" and add steps only if they help. Never invent facts that are not in the status.',
].join('\n');

/**
 * A sensible lesson without any AI: used by the button "basic plan" and the
 * demo. Break the ice, present to a partner, talk about the topic, show some.
 */
export function basicPlan(total: number, lesson = false): Step[] {
  const n = Math.min(90, Math.max(15, Math.round(total) || 40));
  const talk = Math.max(2, Math.round(n * 0.12));
  return [
    { type: 'lobby', minutes: Math.max(2, Math.round(n * 0.08)) },
    { type: 'pairs', minutes: talk, topicId: 'hello' },
    { type: 'show', minutes: Math.min(30, Math.max(6, Math.round(n * 0.4))) },
    { type: 'pairs', minutes: talk, topicId: lesson ? 'lesson' : 'food' },
    { type: 'present', minutes: Math.max(3, Math.round(n * 0.2)) },
  ];
}
