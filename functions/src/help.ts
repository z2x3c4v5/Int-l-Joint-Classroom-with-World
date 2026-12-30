import { parseJson } from './copilot';

/**
 * AI help for a pair that is stuck. Deliberately small: the talk belongs to
 * the pupils. Pure rules, shared by the server, the app and the demo.
 */
export const HINTS_PER_ROUND = 3;
/**
 * The paid 20-second interpreter, parked for now: no button, no switch, and
 * the server refuses it. Set to true to bring all of it back.
 */
export const VOICE_ENABLED: boolean = false;
export const VOICES_PER_ROUND = 2;
export const VOICE_MS = 20_000;
/** Time to connect before the 20 seconds start to count. */
export const VOICE_LEAD_MS = 3_000;
/** Silence in a room before a hint appears by itself. */
export const STUCK_MS = 20_000;

export interface HintLine {
  en: string;
  ko: string;
}
/** One room's help this round, kept in rooms/{code}/help/{roomId}; server-written. */
export interface RoomHelp {
  hints: number;
  /** The question the latest hint belongs to. */
  card: number;
  /** Missing while the AI is writing. */
  lines?: HintLine[];
  voices: number;
  voiceFrom: number;
  voiceUntil: number;
  /** Who already got their connection for this turn. */
  joined?: Record<string, true>;
}

export const NO_HELP: RoomHelp = { hints: 0, card: -1, voices: 0, voiceFrom: 0, voiceUntil: 0 };

export type Refusal = 'off' | 'used' | 'busy';

export function takeHint(cur: RoomHelp | null, card: number): RoomHelp | Refusal {
  const h = { ...NO_HELP, ...cur };
  if (h.card === card) return 'busy';
  if (h.hints >= HINTS_PER_ROUND) return 'used';
  const { lines: _old, ...rest } = h;
  return { ...rest, hints: h.hints + 1, card };
}

export function takeVoice(cur: RoomHelp | null, uid: string, now: number): RoomHelp | Refusal {
  const h = { ...NO_HELP, ...cur };
  if (h.voiceUntil > now) return 'busy';
  if (h.voices >= VOICES_PER_ROUND) return 'used';
  const voiceFrom = now + VOICE_LEAD_MS;
  return { ...h, voices: h.voices + 1, voiceFrom, voiceUntil: voiceFrom + VOICE_MS, joined: { [uid]: true } };
}

/** The other school's language: what this pupil's voice is turned into. */
export function targetFor(uid: string, countries: Record<string, string>): 'ko' | 'en' | null {
  const mine = countries[uid];
  if (!mine) return null;
  if (!Object.entries(countries).some(([u, c]) => u !== uid && (c === 'KR') !== (mine === 'KR'))) return null;
  return mine === 'KR' ? 'en' : 'ko';
}

/** For when the AI is unavailable: phrases that keep any talk going. */
export const BASIC_LINES: HintLine[] = [
  { en: 'Can you say that again, slowly?', ko: '천천히 다시 말해 줄래?' },
  { en: "I'm not sure, but I think ___.", ko: '잘 모르겠지만 ___인 것 같아.' },
  { en: 'How about you?', ko: '너는 어때?' },
];

export const HINT_PROMPT = [
  'Two pupils aged 10-13, one in Korea and one abroad, are practising English 1:1 and have gone quiet on a question card.',
  'Write the smallest help that gets them talking again; they do the talking.',
  'Reply with ONE JSON object and nothing else: {"lines":[{"en":string,"ko":string} x3]}.',
  'Lines 1 and 2: two different short example answers a child could say. Line 3: one easy follow-up question to ask the friend.',
  'A1-A2 English, at most 10 words each. "ko": its natural Korean meaning. Nothing personal such as addresses, phone numbers or accounts.',
].join('\n');

export function parseHint(raw: string): HintLine[] {
  const list = parseJson(raw)?.lines;
  if (!Array.isArray(list)) return [];
  const text = (v: unknown) => (typeof v === 'string' ? v.trim().slice(0, 120) : '');
  return list.slice(0, 3).map((l) => ({ en: text(l?.en), ko: text(l?.ko) })).filter((l) => l.en);
}
