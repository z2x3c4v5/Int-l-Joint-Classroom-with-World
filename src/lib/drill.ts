import type { Lesson } from '../../functions/src/smalltalk';
import type { Lang } from './i18n';

/** Every phrase is said this often before the next one opens. */
export const TIMES = 3;

/** First words for meeting a buddy, in the other school's language: [to say, how to read it, meaning]. */
export const DRILL: Record<Lang, [string, string, string][]> = {
  ko: [
    ["Hi! I'm {name}. Nice to meet you!", '', '안녕! 나는 {name}. 만나서 반가워!'],
    ['Can I get your name, please?', '', '이름을 알려 줄래?'],
    ['Can you see my poster?', '', '내 포스터 보여?'],
    ['Can you hear me?', '', '내 말 들려?'],
    ["How's the weather?", '', '날씨는 어때?'],
    ['Can you say that again, please?', '', '다시 한번 말해 줄래?'],
  ],
  en: [
    ['안녕! 만나서 반가워!', 'annyeong! mannaseo bangawo!', 'Hi! Nice to meet you!'],
    ['이름이 뭐야?', 'ireumi mwoya?', "What's your name?"],
    ['내 포스터 보여?', 'nae poseuteo boyeo?', 'Can you see my poster?'],
    ['내 말 들려?', 'nae mal deullyeo?', 'Can you hear me?'],
    ['거기 날씨 어때?', 'geogi nalssi eottae?', "How's the weather there?"],
    ['다시 말해 줄래?', 'dasi malhae jullae?', 'Can you say that again?'],
  ],
};

export interface Word {
  say: string;
  /** How to read it, or the pattern behind it. */
  read: string;
  means: string;
  voice: 'en-US' | 'ko-KR';
}
/** The greetings, then the key expressions of the lesson (in English for both schools). */
export const wordsFor = (lang: Lang, lesson: Lesson | null): Word[] => [
  ...DRILL[lang].map(([say, read, means]): Word => ({ say, read, means, voice: lang === 'ko' ? 'en-US' : 'ko-KR' })),
  ...(lesson?.phrases ?? []).map((p): Word => ({
    say: p.ex || p.en, read: p.ex && p.ex !== p.en ? p.en : '', means: lang === 'ko' ? p.ko : '', voice: 'en-US',
  })),
];
export const wordCount = (lesson: Lesson | null) => DRILL.ko.length + (lesson?.phrases.length ?? 0);

const key = (code: string, lang: Lang) => `gc.drill.${code}.${lang}`;

/** How many times something has been said in this class, on this tab: survives a reload. */
export function readDrill(code: string, lang: Lang, total: number): number {
  try {
    return Math.min(total * TIMES, Math.max(0, Math.floor(Number(sessionStorage.getItem(key(code, lang))) || 0)));
  } catch {
    return 0;
  }
}

export function saveDrill(code: string, lang: Lang, said: number) {
  try {
    sessionStorage.setItem(key(code, lang), String(said));
  } catch {
    /* storage blocked */
  }
}
