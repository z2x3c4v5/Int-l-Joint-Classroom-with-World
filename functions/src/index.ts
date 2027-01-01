import { showsFile } from './slides';
import { onCall, onRequest, HttpsError } from 'firebase-functions/v2/https';
import { onObjectFinalized } from 'firebase-functions/v2/storage';
import { defineSecret } from 'firebase-functions/params';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { getDatabase } from 'firebase-admin/database';
import { AccessToken } from 'livekit-server-sdk';
import { ImageAnnotatorClient } from '@google-cloud/vision';
import { newWorld, withWeather, type World } from './world';
import { makeGroups, metKey, repairGroups, type Group, type GroupMember } from './grouping';
import { aiChat, OPENAI_API_KEY, voiceSecret } from './ai';
import { BASIC_LINES, HINT_PROMPT, parseHint, takeHint, takeVoice, targetFor, type HintLine, type Refusal, type RoomHelp, VOICE_ENABLED } from './help';
import { cardNow, OVERTIME_MS } from './topics';
import { addMinute, basicReview, chooseAsk, CHECKS, collect, deckCards, deckInput, deckKey, DECK_PROMPT, giveStickers, joinShow, newShow, nextStep, parseAsks, parseDeck, parseReviews, REVIEW_PROMPT, reviewInput, startOrder, startRead, type Checks, type DeckRead, type ReportRow, type ShowRecord } from './show';
import { COPILOT_PROMPT, parseCustom, parseReply, type CustomTopic } from './copilot';
import { LESSON_PROMPT, lessonInput, newLesson, parseLesson, type Lesson } from './smalltalk';
import { countryOf } from './country';

initializeApp();

const LIVEKIT_API_KEY = defineSecret('LIVEKIT_API_KEY');
const LIVEKIT_API_SECRET = defineSecret('LIVEKIT_API_SECRET');
const TEACHER_PASSCODE = defineSecret('TEACHER_PASSCODE');

// Singapore: near Korea and South-East Asia, and where the Asian Realtime Database lives.
// Must match VITE_FB_REGION. (The image check below has to run where the Storage bucket is.)
const REGION = 'asia-southeast1';

const SESSION_RE = /^[A-Z0-9-]{3,16}$/;
// stage-main = everyone together, grp-* = one 1:1 room.
const ROOM_RE = /^(grp|stage)-[a-z0-9-]+$/;

/* ─────────────────────────  LiveKit token  ───────────────────────── */

/**
 * May this student enter the room, and may they speak in it? Decided from
 * server-side data only, so knowing a room's name is not enough to get in.
 */
function roomAccess(session: FirebaseFirestore.DocumentData, roomId: string, uid: string): { publish: boolean } | null {
  if (session.mode !== 'class') return null;
  const cls = session.class as ClassState | undefined;
  if (roomId === 'stage-main') return { publish: false }; // pupils speak only in their own 1:1 room
  const mine = (cls?.phase === 'pairs' || cls?.phase === 'show') && cls.groups.some((g) => g.id === roomId && g.uids.includes(uid));
  return mine ? { publish: true } : null;
}

export const mintLiveKitToken = onCall(
  { secrets: [LIVEKIT_API_KEY, LIVEKIT_API_SECRET, TEACHER_PASSCODE], region: REGION },
  async (req) => {
    if (!req.auth) throw new HttpsError('unauthenticated', 'Sign in first.');
    const { sessionCode, paId, name, passcode } = req.data as {
      sessionCode?: string;
      paId?: string;
      name?: string;
      passcode?: string;
    };
    if (!sessionCode || !paId) throw new HttpsError('invalid-argument', 'sessionCode + paId required.');
    if (!SESSION_RE.test(sessionCode)) throw new HttpsError('invalid-argument', 'Bad sessionCode.');
    if (!ROOM_RE.test(paId)) throw new HttpsError('invalid-argument', 'Bad paId.');

    const snap = await getFirestore().doc(`sessions/${sessionCode}`).get();
    if (!snap.exists || snap.data()?.active !== true) {
      throw new HttpsError('failed-precondition', 'Session is not open.');
    }

    // The teacher may enter any room of the class; students only their own.
    if (passcode) checkTeacher(passcode);
    const access = passcode ? { publish: true } : roomAccess(snap.data()!, paId, req.auth.uid);
    if (!access) throw new HttpsError('permission-denied', 'This is not your room.');

    // Identity is always the signed-in user, never something the client claims.
    const identity = req.auth.uid;
    const at = new AccessToken(LIVEKIT_API_KEY.value(), LIVEKIT_API_SECRET.value(), {
      identity,
      name: name?.slice(0, 32) ?? identity,
      ttl: 10 * 60, // only limits JOINING; an open call keeps going
    });
    at.addGrant({
      roomJoin: true,
      room: `${sessionCode}__${paId}`,
      canPublish: access.publish,
      canSubscribe: true,
      canPublishData: access.publish,
    });
    return { token: await at.toJwt() };
  },
);

/* ─────────────────────────  Image moderation  ───────────────────────── */

export const moderateUploadedImage = onObjectFinalized(
  // Storage triggers must run in the bucket's own region.
  { region: 'us-east1' },
  async (event) => {
    const { bucket, name, contentType } = event.data;
    if (!name?.startsWith('presentations/')) return;
    if (!contentType?.startsWith('image/')) return;

    const parts = name.split('/');
    if (parts.length < 4) return;
    const [, sessionCode, objectId] = parts;
    if (!SESSION_RE.test(sessionCode)) return;

    const vision = new ImageAnnotatorClient();
    const [result] = await vision.safeSearchDetection(`gs://${bucket}/${name}`);
    const ss = result.safeSearchAnnotation ?? {};
    const blockLevels = new Set(['LIKELY', 'VERY_LIKELY']);
    const rejected =
      blockLevels.has(String(ss.adult)) ||
      blockLevels.has(String(ss.violence)) ||
      blockLevels.has(String(ss.racy));

    const db = getFirestore();
    const ref = db.doc(`sessions/${sessionCode}/objects/${objectId}`);
    // Pages can be swapped or removed while Vision looks, and this can also
    // finish before the page is saved: the result counts for this file only.
    for (let attempt = 0; attempt < 4; attempt++) {
      const done = await db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        if (!showsFile(snap.get('imageUrl'), bucket, name)) return false;
        tx.update(ref, {
          status: rejected ? 'rejected' : 'approved',
          safeSearch: {
            adult: ss.adult ?? 'UNKNOWN',
            violence: ss.violence ?? 'UNKNOWN',
            racy: ss.racy ?? 'UNKNOWN',
          },
          moderatedAt: FieldValue.serverTimestamp(),
        });
        return true;
      });
      if (done) return;
      await new Promise((r) => setTimeout(r, 1500));
    }
  },
);

/* ─────────────────────────  Teacher admin  ───────────────────────── */

function checkTeacher(passcode: string | undefined) {
  const expected = TEACHER_PASSCODE.value();
  if (!expected) throw new HttpsError('failed-precondition', 'Teacher passcode not configured.');
  if (passcode !== expected) throw new HttpsError('permission-denied', 'Wrong teacher passcode.');
}

export const createSession = onCall(
  { secrets: [TEACHER_PASSCODE], region: REGION },
  async (req) => {
    if (!req.auth) throw new HttpsError('unauthenticated', 'Sign in first.');
    const { code, passcode, topic, topicEn, phrases } = req.data as {
      code?: string;
      topic?: string;
      topicEn?: string;
      phrases?: unknown;
      passcode?: string;
    };
    checkTeacher(passcode);
    if (!code || !SESSION_RE.test(code)) {
      throw new HttpsError('invalid-argument', 'Bad code (use 3–16 of A–Z 0–9 -).');
    }
    const ref = getFirestore().doc(`sessions/${code}`);
    const existing = await ref.get();
    if (existing.exists) throw new HttpsError('already-exists', 'Code is already in use.');
    const lesson = newLesson(topic, topicEn, phrases);
    await ref.set({
      title: (lesson?.ko || code).slice(0, 80),
      active: true,
      mode: 'class',
      ...(lesson && { class: { ...EMPTY_CLASS, lesson } }),
      createdAt: FieldValue.serverTimestamp(),
      createdBy: req.auth.uid,
    });
    return { ok: true };
  },
);

export const setSessionActive = onCall(
  { secrets: [TEACHER_PASSCODE], region: REGION },
  async (req) => {
    if (!req.auth) throw new HttpsError('unauthenticated', 'Sign in first.');
    const { code, active, passcode } = req.data as {
      code?: string;
      active?: boolean;
      passcode?: string;
    };
    checkTeacher(passcode);
    if (!code || !SESSION_RE.test(code)) throw new HttpsError('invalid-argument', 'Bad code.');
    await getFirestore().doc(`sessions/${code}`).update({ active: !!active });
    return { ok: true };
  },
);

export const moderateObject = onCall(
  { secrets: [TEACHER_PASSCODE], region: REGION },
  async (req) => {
    if (!req.auth) throw new HttpsError('unauthenticated', 'Sign in first.');
    const { code, objectId, status, passcode } = req.data as {
      code?: string;
      objectId?: string;
      status?: 'approved' | 'rejected';
      passcode?: string;
    };
    checkTeacher(passcode);
    if (!code || !SESSION_RE.test(code) || !objectId) {
      throw new HttpsError('invalid-argument', 'Bad input.');
    }
    if (status !== 'approved' && status !== 'rejected') {
      throw new HttpsError('invalid-argument', 'Bad status.');
    }
    await getFirestore().doc(`sessions/${code}/objects/${objectId}`).set(
      { status, moderatedAt: FieldValue.serverTimestamp(), moderatedBy: req.auth.uid },
      { merge: true },
    );
    return { ok: true };
  },
);

/* ─────────────────────────  Class mode (teacher-led)  ─────────────────────────
 *
 * The whole lesson is one small `class` map on the session doc. Every client
 * watches that single doc and follows along, so 70 students move into their
 * 1:1 rooms (and back) at the same moment.
 */
interface ClassState {
  phase: 'lobby' | 'pairs' | 'show'; // show = pupils present to their partner
  waiting: boolean; // pupils stay in the waiting room until the first activity
  round: number;
  topicId: string;
  startedAt: number; // epoch ms, server clock
  endsAt: number;
  plannedMs: number; // round length as started; question pacing ignores +1 min
  groups: Group[];
  notice: string;
  teacherUid: string;
  lesson: Lesson | null; // today's topic, set before class
  world: World | null; // the two cities, for small talk
  custom: CustomTopic | null; // this round's own question cards
  aiHint: boolean; // the teacher allows AI help for stuck pairs; off by default, pupils are children
  aiVoice: boolean;
}

const EMPTY_CLASS: ClassState = {
  phase: 'lobby', waiting: true, round: 0, topicId: '', startedAt: 0, endsAt: 0, plannedMs: 0,
  groups: [], notice: '', teacherUid: '',
  lesson: null, world: null, custom: null, aiHint: false, aiVoice: true,
};

/** Only our own uploads. */
function isPictureUrl(u: string) {
  return (
    u.startsWith('https://firebasestorage.googleapis.com/') ||
    (process.env.FUNCTIONS_EMULATOR === 'true' && u.startsWith('http://127.0.0.1:9199/'))
  );
}

const newGroupId = () => `grp-${getFirestore().collection('_ids').doc().id.slice(0, 12).toLowerCase()}`;

export const classControl = onCall(
  { secrets: [TEACHER_PASSCODE], region: REGION },
  async (req) => {
    if (!req.auth) throw new HttpsError('unauthenticated', 'Sign in first.');
    const d = req.data as {
      code?: string;
      passcode?: string;
      action?: string;
      minutes?: number;
      topicId?: string;
      notice?: string;
      custom?: unknown;
      ko?: string;
      phrases?: unknown;
      en?: string;
      home?: string;
      away?: string;
      w?: unknown;
      aiHint?: boolean;
      aiVoice?: boolean;
      uid?: string;
      cards?: unknown;
      about?: string;
      key?: string;
      checks?: unknown;
      text?: string;
    };
    checkTeacher(d.passcode);
    const code = d.code;
    if (!code || !SESSION_RE.test(code)) throw new HttpsError('invalid-argument', 'Bad code.');

    if (await aboutOnePupil(code, d)) return { ok: true };

    const db = getFirestore();
    const ref = db.doc(`sessions/${code}`);
    const metRef = db.doc(`sessions/${code}/private/met`); // no client access
    const teacherUid = req.auth.uid;

    const needsMembers = d.action === 'round' || d.action === 'show' || d.action === 'repair';
    const raw = needsMembers ? (await getDatabase().ref(`rooms/${code}/members`).get()).val() : null;
    const members: GroupMember[] = Object.entries((raw ?? {}) as Record<string, { country?: string; name?: string }>)
      .filter(([uid]) => uid !== teacherUid)
      .map(([uid, m]) => ({ uid, country: m?.country === 'KR' ? 'KR' : 'INTL' }));

    // A new activity starts with a fresh allowance of AI help.
    if (d.action === 'round') await getDatabase().ref(`rooms/${code}/help`).remove();
    let after: ClassState | null = null;

    await db.runTransaction(async (tx) => {
      const session = (await tx.get(ref)).data();
      if (!session || session.mode !== 'class') throw new HttpsError('failed-precondition', 'Not a class-mode session.');
      const met = new Set<string>(needsMembers ? ((await tx.get(metRef)).data()?.keys ?? []) : []);
      const cur: ClassState = { ...EMPTY_CLASS, ...(session.class ?? {}), teacherUid };
      const now = Date.now();
      let next = cur;

      switch (d.action) {
        case 'hello': // teacher opened the console; claim the teacher seat
          break;
        case 'lobby':
          next = { ...cur, phase: 'lobby', waiting: false, groups: [] };
          break;
        case 'round': {
          const minutes = Math.min(30, Math.max(1, Number(d.minutes) || 5));
          const lesson = d.topicId === 'lesson' && cur.lesson ? { ko: cur.lesson.ko, en: cur.lesson.en, cards: cur.lesson.cards } : null;
          const custom = d.topicId === 'custom' ? parseCustom(d.custom) : lesson;
          if (!d.topicId || !/^[a-z]{2,20}$/.test(d.topicId) || (d.topicId === 'custom' && !custom)) throw new HttpsError('invalid-argument', 'Bad topic.');
          const groups = makeGroups(members, met).map((uids) => ({ id: newGroupId(), uids }));
          if (!groups.length) throw new HttpsError('failed-precondition', 'Need at least 2 students.');
          next = {
            ...cur, phase: 'pairs', waiting: false, round: cur.round + 1, topicId: d.topicId, custom, groups, notice: '',
            startedAt: now, endsAt: now + minutes * 60_000, plannedMs: minutes * 60_000,
          };
          break;
        }
        case 'show': {
          const minutes = Math.min(30, Math.max(6, Number(d.minutes) || 12));
          const groups = makeGroups(members, met).map((uids) => ({ id: newGroupId(), uids }));
          if (!groups.length) throw new HttpsError('failed-precondition', 'Need at least 2 students.');
          next = {
            ...cur, phase: 'show', waiting: false, round: cur.round + 1, topicId: '', custom: null, groups, notice: '',
            startedAt: now, endsAt: now + minutes * 60_000, plannedMs: minutes * 60_000,
          };
          break;
        }
        case 'lesson': {
          const lesson = newLesson(d.ko, d.en, d.phrases);
          // The same words again keep the questions that are already there.
          next = lesson && cur.lesson && lessonInput(cur.lesson) === lessonInput(lesson) ? cur : { ...cur, lesson };
          break;
        }
        case 'places': {
          const world = newWorld(d.home, d.away);
          if (!world) throw new HttpsError('invalid-argument', 'Bad city.');
          next = cur.world?.home === world.home && cur.world.away === world.away ? cur : { ...cur, world };
          break;
        }
        case 'weather':
          next = { ...cur, world: withWeather(cur.world, d, Date.now()) };
          break;
        case 'help':
          next = { ...cur, aiHint: d.aiHint === true, aiVoice: d.aiVoice === true };
          break;
        case 'repair':
          if (cur.phase !== 'pairs' && cur.phase !== 'show') throw new HttpsError('failed-precondition', 'No round is running.');
          next = { ...cur, groups: repairGroups(cur.groups, members, met, newGroupId) };
          break;
        case 'extend':
          if (cur.phase !== 'pairs' && cur.phase !== 'show') throw new HttpsError('failed-precondition', 'No round is running.');
          next = { ...cur, endsAt: Math.max(now, cur.endsAt) + 60_000 };
          break;
        case 'notice':
          next = { ...cur, notice: String(d.notice ?? '').slice(0, 120) };
          break;
        default:
          throw new HttpsError('invalid-argument', 'Bad action.');
      }

      // A class named after its topic keeps that name in step.
      const renamed = d.action === 'lesson' && next.lesson && (session.title === cur.lesson?.ko || session.title === code);
      tx.update(ref, { class: next, ...(renamed && { title: next.lesson!.ko }) });
      after = next;
      if (needsMembers) {
        for (const g of next.groups)
          for (let i = 0; i < g.uids.length; i++)
            for (let j = i + 1; j < g.uids.length; j++) met.add(metKey(g.uids[i], g.uids[j]));
        tx.set(metRef, { keys: [...met] });
      }
    });
    if (d.action === 'show' || d.action === 'repair' || d.action === 'extend') await syncShow(code, after, d.action === 'extend', raw);
    return { ok: true };
  },
);

const UID_RE = /^[\w-]{1,128}$/;

/** Teacher notes on one pupil: approved questions, quick checks, feedback. */
async function aboutOnePupil(
  code: string,
  d: { action?: string; uid?: string; cards?: unknown; about?: string; key?: string; checks?: unknown; text?: string },
): Promise<boolean> {
  if (d.action !== 'cards' && d.action !== 'check' && d.action !== 'review') return false;
  if (!d.uid || !UID_RE.test(d.uid)) throw new HttpsError('invalid-argument', 'Bad pupil.');
  const room = getDatabase().ref(`rooms/${code}`);
  if (d.action === 'cards') {
    const cards = parseAsks(d.cards);
    const key = String(d.key ?? '').slice(0, 40);
    // What else the AI made of the slides stays, as long as they are the same slides.
    const same = (await room.child(`cards/${d.uid}/key`).get()).val() === key;
    await room.update({
      ...(cards.length ? (same ? { [`cards/${d.uid}/cards`]: cards } : { [`cards/${d.uid}`]: { cards, key } }) : { [`cards/${d.uid}`]: null }),
      ...(cards.length && d.about ? { [`notes/${d.uid}/about`]: String(d.about).slice(0, 200) } : {}),
    });
  } else if (d.action === 'check') {
    const raw = (d.checks ?? {}) as Record<string, unknown>;
    const checks: Checks = {};
    for (const k of CHECKS) if ([1, 2, 3].includes(raw[k] as number)) checks[k] = raw[k] as number;
    await room.child(`notes/${d.uid}/checks`).set(checks);
  } else {
    const text = String(d.text ?? '').trim().slice(0, 400);
    await room.child(`reports/${d.uid}`).set(text ? { text, at: Date.now() } : null);
  }
  return true;
}

/** Every presenting pair has a record of where it is; pairs made by "repair" get one too. */
async function syncShow(code: string, cls: ClassState | null, extended: boolean, raw: Record<string, { name?: string; country?: string }> | null) {
  if (cls?.phase !== 'show') return;
  const talks = getDatabase().ref(`rooms/${code}/talks`);
  const [before, cards] = await Promise.all([talks.get(), getDatabase().ref(`rooms/${code}/cards`).get()]);
  const all = (before.val() ?? {}) as Record<string, ShowRecord>;
  const person = (u: string) => ({ name: String(raw?.[u]?.name ?? '').slice(0, 16), country: raw?.[u]?.country === 'KR' ? ('KR' as const) : ('INTL' as const) });
  await Promise.all(
    cls.groups.map(async (g) => {
      const ref = talks.child(g.id);
      const old = all[g.id];
      if (!old) {
        const now = Date.now();
        await ref.set(newShow(startOrder(g.uids, all, (u) => cards.child(u).exists()), Object.fromEntries(g.uids.map((u) => [u, person(u)])), cls.endsAt - now, now));
        return;
      }
      const joined = g.uids.filter((u) => !old.order.includes(u));
      if (!extended && !joined.length) return;
      await ref.transaction((cur: ShowRecord | null) => {
        if (!cur) return cur;
        if (extended) return addMinute(cur, Date.now());
        return joinShow(cur, joined, Object.fromEntries(joined.map((u) => [u, person(u)])));
      });
    }),
  );
}

/**
 * What a pupil may do while pairs present: move their own pair on, choose how
 * to ask, give stickers. No free text and no AI behind it.
 */
export const showTalk = onCall({ region: REGION }, async (req) => {
  if (!req.auth) throw new HttpsError('unauthenticated', 'Sign in first.');
  const uid = req.auth.uid;
  const d = req.data as { code?: string; kind?: string; step?: number; how?: string; k?: number; to?: string; stickers?: unknown };
  if (!d.code || !SESSION_RE.test(d.code)) throw new HttpsError('invalid-argument', 'Bad code.');
  const session = (await getFirestore().doc(`sessions/${d.code}`).get()).data();
  const cls: ClassState = { ...EMPTY_CLASS, ...(session?.class ?? {}) };
  const group = cls.groups.find((g) => g.uids.includes(uid));
  if (session?.active !== true || cls.phase !== 'show' || !group) throw new HttpsError('permission-denied', 'Not presenting now.');
  const step = Number(d.step);
  const to = String(d.to ?? '');
  if (d.kind === 'stickers' ? !UID_RE.test(to) : !Number.isInteger(step) || step < 0) throw new HttpsError('invalid-argument', 'Bad input.');
  const result = await getDatabase().ref(`rooms/${d.code}/talks/${group.id}`).transaction((cur: ShowRecord | null) => {
    if (!cur) return cur; // an empty cache: Firebase asks again with the real value
    const now = Date.now();
    const next = d.kind === 'next' ? nextStep(cur, uid, step, now)
      : d.kind === 'ask' ? chooseAsk(cur, uid, step, d.how === 'own' ? 'own' : 'read', Number(d.k), now)
      : d.kind === 'stickers' ? giveStickers(cur, uid, to, d.stickers)
      : null;
    return next ?? undefined;
  });
  return { ok: result.committed };
});

/* ─────────────────────────  AI help for a stuck pair  ───────────────────────── */

/** The talk room this pupil is really in right now. */
function myRoom(cls: ClassState, uid: string) {
  return cls.phase === 'pairs' && Date.now() < cls.endsAt ? cls.groups.find((g) => g.uids.includes(uid)) : undefined;
}

/** Many rooms stop at the same question; one instance asks the AI once. */
const hintCache = new Map<string, HintLine[]>();

async function hintFor(card: { q: string; starter: string }): Promise<HintLine[]> {
  const key = `${card.q}|${card.starter}`;
  const known = hintCache.get(key);
  if (known) return known;
  try {
    const lines = parseHint(await aiChat(HINT_PROMPT, JSON.stringify({ question: card.q, starter: card.starter })));
    if (lines.length < 2) return BASIC_LINES;
    if (hintCache.size > 300) hintCache.clear();
    hintCache.set(key, lines);
    return lines;
  } catch (err) {
    console.error(err);
    return BASIC_LINES;
  }
}

/**
 * Pupils' only door to the AI. They send no text: a hint is about the question
 * card the server knows they are on, and interpreting lasts one short turn.
 */
export const talkHelp = onCall({ secrets: [OPENAI_API_KEY], region: REGION, timeoutSeconds: 60 }, async (req) => {
  if (!req.auth) throw new HttpsError('unauthenticated', 'Sign in first.');
  const uid = req.auth.uid;
  const { code, kind } = req.data as { code?: string; kind?: string };
  if (!code || !SESSION_RE.test(code)) throw new HttpsError('invalid-argument', 'Bad code.');
  const session = (await getFirestore().doc(`sessions/${code}`).get()).data();
  if (session?.active !== true || session.mode !== 'class') throw new HttpsError('failed-precondition', 'Class is not open.');
  const cls: ClassState = { ...EMPTY_CLASS, ...(session.class ?? {}) };
  const room = myRoom(cls, uid);
  if (!room) throw new HttpsError('permission-denied', 'Not in a talk room.');
  const ref = getDatabase().ref(`rooms/${code}/help/${room.id}`);

  /** Applies a rule from help.ts; null when it said no. */
  const take = async (rule: (cur: RoomHelp | null) => RoomHelp | Refusal) => {
    let no: Refusal | null = null;
    await ref.transaction((cur: RoomHelp | null) => {
      const next = rule(cur);
      no = typeof next === 'string' ? next : null;
      // The first try may see an empty cache; returning null makes it look again.
      return no ? (cur === null ? null : undefined) : next;
    });
    return no as Refusal | null;
  };

  if (kind === 'hint') {
    if (!cls.aiHint) return { ok: false, reason: 'off' };
    const { i, card } = cardNow(cls, Date.now());
    const no = await take((cur) => takeHint(cur, i));
    if (no) return { ok: false, reason: no };
    const lines = await hintFor(card);
    // They may have moved on to the next question and its own hint.
    await ref.transaction((cur: RoomHelp | null) => (cur && cur.card === i ? { ...cur, lines } : cur));
    return { ok: true };
  }

  if (kind !== 'voice' && kind !== 'join') throw new HttpsError('invalid-argument', 'Bad kind.');
  if (!VOICE_ENABLED || !cls.aiVoice) return { ok: false, reason: 'off' };
  const people = await Promise.all(
    room.uids.map(async (u) => [u, (await getDatabase().ref(`rooms/${code}/members/${u}/country`).get()).val()] as const),
  );
  const language = targetFor(uid, Object.fromEntries(people.filter(([, c]) => c)));
  if (!language) return { ok: false, reason: 'off' };
  if (kind === 'voice') {
    const no = await take((cur) => takeVoice(cur, uid, Date.now()));
    if (no) return { ok: false, reason: no };
    try {
      return { ok: true, ...(await voiceSecret(language)) };
    } catch (err) {
      // A turn that never worked doesn't count.
      await ref.transaction((cur: RoomHelp | null) => (cur ? { ...cur, voices: Math.max(0, cur.voices - 1), voiceFrom: 0, voiceUntil: 0 } : cur));
      throw err;
    }
  }
  // The partner's side of a turn that is already running, once each.
  const no = await take((cur) =>
    !cur || cur.voiceUntil <= Date.now() || cur.joined?.[uid] ? 'busy' : { ...cur, joined: { ...cur.joined, [uid]: true } },
  );
  return no ? { ok: false, reason: no } : { ok: true, ...(await voiceSecret(language)) };
});

/* ─────────────────────────  AI assistant (teacher only)  ───────────────────────── */

/**
 * Turns a teacher's sentence into proposed steps, or today's topic into
 * question cards. Pupils never talk to it, and it is told counts, never names.
 */
export const teacherAi = onCall(
  { secrets: [TEACHER_PASSCODE, OPENAI_API_KEY], region: REGION, timeoutSeconds: 60 },
  async (req) => {
    if (!req.auth) throw new HttpsError('unauthenticated', 'Sign in first.');
    const d = req.data as { code?: string; passcode?: string; kind?: string; text?: string; url?: string; uid?: string };
    checkTeacher(d.passcode);
    if (!d.code || !SESSION_RE.test(d.code)) throw new HttpsError('invalid-argument', 'Bad code.');

    if (d.kind === 'lesson') return writeLesson(d.code);
    if (d.kind === 'deck') {
      const lesson = (await getFirestore().doc(`sessions/${d.code}`).get()).data()?.class?.lesson;
      const { urls } = await deckPages(d.code, d.uid);
      const deck = await readDeck(urls, lesson);
      await getDatabase().ref(`rooms/${d.code}/cards/${d.uid}`).set(deckCards(deck, deckKey(urls)));
      return deck;
    }
    if (d.kind === 'report') return { rows: await reportRows(d.code) };
    if (d.kind === 'reviews') return writeReviews(await reportRows(d.code));

    const text = String(d.text ?? '').trim().slice(0, 500);
    if (!text) throw new HttpsError('invalid-argument', 'Say something first.');
    const [session, room] = await Promise.all([
      getFirestore().doc(`sessions/${d.code}`).get(),
      getDatabase().ref(`rooms/${d.code}`).get(),
    ]);
    const cls: ClassState = { ...EMPTY_CLASS, ...(session.data()?.class ?? {}) };
    return parseReply(await aiChat(COPILOT_PROMPT, `Class status: ${JSON.stringify(classStatus(cls, room.val()))}\n\nTeacher: ${text}`));
  },
);

/** Questions about today's topic, saved with the class as soon as they are written. */
async function writeLesson(code: string) {
  const ref = getFirestore().doc(`sessions/${code}`);
  const was = (await ref.get()).data()?.class?.lesson as Lesson | null | undefined;
  if (!was) throw new HttpsError('failed-precondition', 'No topic yet.');
  const lesson = parseLesson(await aiChat(LESSON_PROMPT, lessonInput(was)), was);
  if (!lesson.small.length) throw new HttpsError('internal', 'The AI gave no questions. Try again.');
  await getFirestore().runTransaction(async (tx) => {
    const now = (await tx.get(ref)).data()?.class?.lesson as Lesson | null | undefined;
    // Meanwhile the teacher may have changed the topic.
    if (now?.ko === was.ko && now.en === was.en) tx.update(ref, { 'class.lesson': lesson });
  });
  return { ok: true };
}

/** One pupil's slides that passed the safety check, in order. */
async function deckPages(code: string, uid?: string) {
  if (!uid || !UID_RE.test(uid)) throw new HttpsError('invalid-argument', 'Bad pupil.');
  const objects = getFirestore().collection(`sessions/${code}/objects`);
  const ids = [`stage-${uid}`, ...Array.from({ length: 10 }, (_, i) => `stage-${uid}-p${i}`)];
  const all = (await getFirestore().getAll(...ids.map((id) => objects.doc(id)))).map((s) => s.data());
  const pages = all
    .filter((p) => p?.status === 'approved' && isPictureUrl(String(p.imageUrl ?? '')))
    .sort((a, b) => (Number(a!.order) || 0) - (Number(b!.order) || 0));
  return { urls: pages.map((p) => String(p!.imageUrl)), pending: all.some((p) => p?.status === 'pending') };
}

/** Questions about one pupil's slides. */
async function readDeck(urls: string[], lesson?: Lesson | null) {
  if (!urls.length) throw new HttpsError('failed-precondition', 'No approved slides.');
  const images = await Promise.all(urls.map(async (url) => {
    const img = await fetch(url, { signal: AbortSignal.timeout(15_000) });
    const bytes = Buffer.from(await img.arrayBuffer());
    if (!img.ok || bytes.length > 4 * 1024 * 1024) throw new HttpsError('invalid-argument', 'Bad picture.');
    return `data:image/jpeg;base64,${bytes.toString('base64')}`;
  }));
  const deck = parseDeck(await aiChat(DECK_PROMPT, deckInput(images.length, lesson), images));
  if (!deck.asks.length) throw new HttpsError('internal', 'The AI gave no questions. Try again.');
  return deck;
}

/** AI readings one class may start by itself in total: a guard against misuse. */
const CLASS_READS = 600;

/**
 * Called by a pupil's page once their upload has passed the safety check: the
 * AI reads the slides and the questions are ready, without the teacher doing
 * anything. The teacher can still change them.
 */
export const readMyDeck = onCall(
  // A whole class uploads at once and ten pictures are heavy: few per machine, many machines.
  { secrets: [OPENAI_API_KEY], region: REGION, timeoutSeconds: 60, memory: '512MiB', concurrency: 6 },
  async (req) => {
  if (!req.auth) throw new HttpsError('unauthenticated', 'Sign in first.');
  const uid = req.auth.uid;
  const { code } = req.data as { code?: string };
  if (!code || !SESSION_RE.test(code)) throw new HttpsError('invalid-argument', 'Bad code.');
  const room = getDatabase().ref(`rooms/${code}`);
  const [session, member] = await Promise.all([getFirestore().doc(`sessions/${code}`).get(), room.child(`members/${uid}`).get()]);
  if (session.data()?.active !== true || session.data()?.mode !== 'class' || !member.exists()) {
    throw new HttpsError('failed-precondition', 'Not in this class.');
  }
  const { urls, pending } = await deckPages(code, uid);
  if (pending || !urls.length) return { ok: false, reason: 'busy' };
  const key = deckKey(urls);
  // The teacher may have written questions for these very slides.
  if ((await room.child(`cards/${uid}/key`).get()).val() === key) return { ok: true };

  const lock = room.child(`decks/${uid}`);
  let no: 'done' | 'busy' | 'limit' | null = null;
  await lock.transaction((cur: DeckRead | null) => {
    const next = startRead(cur, key, Date.now());
    no = typeof next === 'string' ? next : null;
    return no ? undefined : next;
  });
  if (no) return { ok: no === 'done', reason: no };
  const finish = (state: DeckRead['state']) =>
    lock.transaction((cur: DeckRead | null) => (cur && cur.key === key ? { ...cur, state } : cur));
  try {
    const total = await room.child('deckReads').transaction((n: number | null) => (n ?? 0) + 1);
    if (total.snapshot.val() > CLASS_READS) throw new HttpsError('resource-exhausted', 'Too many readings.');
    const deck = await readDeck(urls, session.data()?.class?.lesson);
    // Meanwhile the pupil may have swapped a page, or the teacher written questions.
    const [now, cards] = await Promise.all([lock.get(), room.child(`cards/${uid}/key`).get()]);
    if (now.val()?.key === key && cards.val() !== key) {
      await room.update({ [`cards/${uid}`]: deckCards(deck, key), [`notes/${uid}/about`]: deck.about });
    }
    await finish('done');
    return { ok: true };
  } catch (err) {
    await finish('failed');
    throw err;
  }
});

async function reportRows(code: string): Promise<ReportRow[]> {
  const room = getDatabase().ref(`rooms/${code}`);
  const [talks, said, notes] = await Promise.all(['talks', 'said', 'notes'].map(async (k) => (await room.child(k).get()).val() ?? {}));
  return collect(talks, said, notes);
}

/** Drafts only; the teacher edits and sends each one. */
async function writeReviews(rows: ReportRow[]) {
  const groups = Array.from({ length: Math.ceil(rows.length / 12) }, (_, i) => rows.slice(i * 12, i * 12 + 12));
  let aiFailed = false;
  const parts = await Promise.all(groups.map(async (g) => {
    try {
      return parseReviews(await aiChat(REVIEW_PROMPT, reviewInput(g)), g);
    } catch (err) {
      console.error(err);
      return {};
    }
  }));
  const reviews: Record<string, string> = Object.assign({}, ...parts);
  for (const r of rows) if (!reviews[r.uid]) {
    reviews[r.uid] = basicReview(r);
    aiFailed = true;
  }
  return { reviews, aiFailed };
}

function classStatus(
  cls: ClassState,
  room: { members?: Record<string, { country?: string; hand?: number; talkAt?: number }>} | null,
) {
  const members = Object.entries(room?.members ?? {}).filter(([uid]) => uid !== cls.teacherUid);
  const now = Date.now();
  const running = (cls.phase === 'pairs' || cls.phase === 'show') && now < cls.endsAt + OVERTIME_MS;
  const roomOf = (uid: string) => {
    const i = cls.groups.findIndex((g) => g.uids.includes(uid));
    return i < 0 ? null : i + 1;
  };
  const rooms: Record<string, { pupils: number; hand: boolean; secondsSinceSomeoneSpoke: number }> = {};
  let withoutRoom = 0;
  if (running) {
    for (const [uid, m] of members) {
      const n = roomOf(uid);
      if (n === null) {
        withoutRoom++;
        continue;
      }
      const r = (rooms[n] ??= { pupils: 0, hand: false, secondsSinceSomeoneSpoke: Infinity });
      r.pupils++;
      if (m.hand) r.hand = true;
      r.secondsSinceSomeoneSpoke = Math.min(r.secondsSinceSomeoneSpoke, Math.round((now - Math.max(m.talkAt ?? 0, cls.startedAt)) / 1000));
    }
  }
  return {
    korea: members.filter(([, m]) => m.country === 'KR').length,
    overseas: members.filter(([, m]) => m.country !== 'KR').length,
    handsUp: members.filter(([, m]) => m.hand).length,
    activity: running ? cls.phase : 'lobby',
    secondsLeft: running ? Math.max(0, Math.round((cls.endsAt - now) / 1000)) : 0,
    roundsDone: cls.round,
    todaysTopic: cls.lesson?.ko ?? null,
    withoutRoom,
    rooms,
  };
}

/* ─────────────────────────  Visitor's country  ───────────────────────── */

/** Picks the first screen's language. The address is looked up and forgotten. */
export const country = onRequest({ region: REGION, cors: true }, (req, res) => {
  const ip = String(req.headers['x-forwarded-for'] ?? '').split(',')[0];
  res.set('Cache-Control', 'private, no-store').json({ country: countryOf(ip) });
});
