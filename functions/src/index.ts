import { showsFile } from './slides';
import { onCall, onRequest, HttpsError } from 'firebase-functions/v2/https';
import { onObjectFinalized } from 'firebase-functions/v2/storage';
import { onDocumentCreated } from 'firebase-functions/v2/firestore';
import { defineSecret } from 'firebase-functions/params';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { getDatabase } from 'firebase-admin/database';
import { AccessToken } from 'livekit-server-sdk';
import { ImageAnnotatorClient } from '@google-cloud/vision';
import { makeGroups, makeTeams, metKey, repairGroups, type Group, type GroupMember } from './grouping';
import { aiChat, OPENAI_API_KEY, voiceSecret } from './ai';
import { BASIC_LINES, HINT_PROMPT, parseHint, takeHint, takeVoice, targetFor, type HintLine, type Refusal, type RoomHelp, VOICE_ENABLED } from './help';
import { cardNow } from './topics';
import { addMinute, basicReview, chooseAsk, CHECKS, collect, deckKey, DECK_PROMPT, giveStickers, joinShow, newShow, nextStep, parseAsks, parseDeck, parseReviews, REVIEW_PROMPT, reviewInput, startRead, type Checks, type DeckRead, type ReportRow, type ShowRecord } from './show';
import { COPILOT_PROMPT, parseCards, parseCustom, parseJson, parseReply, type Card, type CustomTopic } from './copilot';
import { countryOf } from './country';

initializeApp();

const LIVEKIT_API_KEY = defineSecret('LIVEKIT_API_KEY');
const LIVEKIT_API_SECRET = defineSecret('LIVEKIT_API_SECRET');
const TEACHER_PASSCODE = defineSecret('TEACHER_PASSCODE');

// Singapore: near Korea and South-East Asia, and where the Asian Realtime Database lives.
// Must match VITE_FB_REGION. (The image check below has to run where the Storage bucket is.)
const REGION = 'asia-southeast1';

const SESSION_RE = /^[A-Z0-9-]{3,16}$/;
// Private Areas (pa-*), auto-matched pairs (pair-*) and class mode (stage-main,
// grp-*, zone-*) share one token issuer. Each prefix only works in its own session mode.
const ROOM_RE = /^(pa|pair|grp|zone|stage)-[a-z0-9-]+$/;

/* ─────────────────────────  LiveKit token  ───────────────────────── */

/**
 * May this student enter the room, and may they speak in it? Decided from
 * server-side data only, so knowing a room's name is not enough to get in.
 */
async function roomAccess(
  code: string,
  session: FirebaseFirestore.DocumentData,
  roomId: string,
  uid: string,
): Promise<{ publish: boolean } | null> {
  const mode = session.mode === 'class' || session.mode === 'match' ? session.mode : 'free';
  const kind = roomId.split('-')[0];
  if (mode === 'free') return kind === 'pa' ? { publish: true } : null;
  if (mode === 'match') {
    if (kind !== 'pair') return null;
    const pair = (await getFirestore().doc(`sessions/${code}/pairs/${roomId.slice(5)}`).get()).data();
    const members = (pair?.members ?? []) as Array<{ uid: string }>;
    return pair?.status === 'active' && members.some((m) => m.uid === uid) ? { publish: true } : null;
  }
  const cls = session.class as ClassState | undefined;
  if (roomId === 'stage-main') {
    return { publish: cls?.phase === 'present' && cls.presenters.includes(uid) };
  }
  if (kind === 'zone') {
    // Seats are written only by the server, so this is who really sits there.
    const seat = (await getDatabase().ref(`rooms/${code}/seats/${uid}`).get()).val();
    return cls?.phase === 'zones' && roomId === `zone-${cls.round}-${seat}` ? { publish: true } : null;
  }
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
    const access = passcode ? { publish: true } : await roomAccess(sessionCode, snap.data()!, paId, req.auth.uid);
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
    const { code, title, mode, passcode } = req.data as {
      code?: string;
      title?: string;
      mode?: 'class' | 'free' | 'match';
      passcode?: string;
    };
    checkTeacher(passcode);
    if (!code || !SESSION_RE.test(code)) {
      throw new HttpsError('invalid-argument', 'Bad code (use 3–16 of A–Z 0–9 -).');
    }
    const m = mode === 'match' || mode === 'free' ? mode : 'class';
    const ref = getFirestore().doc(`sessions/${code}`);
    const existing = await ref.get();
    if (existing.exists) throw new HttpsError('already-exists', 'Code is already in use.');
    await ref.set({
      title: (title ?? code).slice(0, 80),
      active: true,
      mode: m,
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
  phase: 'lobby' | 'pairs' | 'zones' | 'show' | 'present'; // show = pupils present to their partner
  waiting: boolean; // pupils stay in the waiting room until the first activity
  round: number;
  topicId: string;
  startedAt: number; // epoch ms, server clock
  endsAt: number;
  plannedMs: number; // round length as started; question pacing ignores +1 min
  groups: Group[];
  presenters: string[];
  notice: string;
  teacherUid: string;
  custom: CustomTopic | null; // question cards the AI wrote for this round
  pictures: Picture[];
  tables: number;
  cap: number;
  locked: boolean; // picture tables: nobody may change seats
  aiHint: boolean; // the teacher allows AI help for stuck pairs; off by default, pupils are children
  aiVoice: boolean;
}

interface Picture {
  id: string;
  title: string;
  url: string;
  cards: Card[];
}

const EMPTY_CLASS: ClassState = {
  phase: 'lobby', waiting: true, round: 0, topicId: '', startedAt: 0, endsAt: 0, plannedMs: 0,
  groups: [], presenters: [], notice: '', teacherUid: '',
  custom: null, pictures: [], tables: 0, cap: 2, locked: false, aiHint: false, aiVoice: true,
};

const MAX_TABLES = 40;

/** Only our own uploads or the app's built-in drawings. */
function isPictureUrl(u: string) {
  return (
    /^builtin:[a-z]{2,20}$/.test(u) ||
    u.startsWith('https://firebasestorage.googleapis.com/') ||
    (process.env.FUNCTIONS_EMULATOR === 'true' && u.startsWith('http://127.0.0.1:9199/'))
  );
}

function parsePictures(raw: unknown): Picture[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(0, 12)
    .map((p) => ({
      id: String(p?.id ?? '').slice(0, 24),
      title: String(p?.title ?? '').slice(0, 60),
      url: String(p?.url ?? '').slice(0, 1000),
      cards: parseCards(p?.cards),
    }))
    .filter((p) => p.id && isPictureUrl(p.url));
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
      presenters?: unknown;
      notice?: string;
      custom?: unknown;
      pictures?: unknown;
      tables?: number;
      cap?: number;
      locked?: boolean;
      aiHint?: boolean;
      aiVoice?: boolean;
      team?: boolean;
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

    const needsMembers = d.action === 'round' || d.action === 'show' || d.action === 'repair' || d.action === 'autoseat';
    const raw = needsMembers ? (await getDatabase().ref(`rooms/${code}/members`).get()).val() : null;
    const members: GroupMember[] = Object.entries((raw ?? {}) as Record<string, { country?: string; name?: string }>)
      .filter(([uid]) => uid !== teacherUid)
      .map(([uid, m]) => ({ uid, country: m?.country === 'KR' ? 'KR' : 'INTL' }));

    const seatsRef = getDatabase().ref(`rooms/${code}/seats`);
    const oldSeats = needsMembers ? ((await seatsRef.get()).val() ?? {}) as Record<string, number> : {};
    // A new activity starts with empty tables.
    if (d.action === 'zones') await seatsRef.remove();
    // …and with a fresh allowance of AI help.
    if (d.action === 'zones' || d.action === 'round') await getDatabase().ref(`rooms/${code}/help`).remove();
    let newSeats: Record<string, number> | null = null;
    let after: ClassState | null = null;

    await db.runTransaction(async (tx) => {
      newSeats = null; // the transaction may run again
      const session = (await tx.get(ref)).data();
      if (!session || session.mode !== 'class') throw new HttpsError('failed-precondition', 'Not a class-mode session.');
      const met = new Set<string>(needsMembers ? ((await tx.get(metRef)).data()?.keys ?? []) : []);
      const cur: ClassState = { ...EMPTY_CLASS, ...(session.class ?? {}), teacherUid };
      const now = Date.now();
      let next = cur;
      let pairedNow: Group[] | null = null;

      switch (d.action) {
        case 'hello': // teacher opened the console; claim the teacher seat
          break;
        case 'lobby':
          next = { ...cur, phase: 'lobby', waiting: false, groups: [], presenters: [] };
          break;
        case 'round': {
          const minutes = Math.min(30, Math.max(1, Number(d.minutes) || 5));
          const custom = d.topicId === 'custom' ? parseCustom(d.custom) : null;
          if (!d.topicId || !/^[a-z]{2,20}$/.test(d.topicId) || (d.topicId === 'custom' && !custom)) throw new HttpsError('invalid-argument', 'Bad topic.');
          const groups = makeGroups(members, met).map((uids) => ({ id: newGroupId(), uids }));
          if (!groups.length) throw new HttpsError('failed-precondition', 'Need at least 2 students.');
          next = {
            ...cur, phase: 'pairs', waiting: false, round: cur.round + 1, topicId: d.topicId, custom, groups, presenters: [], notice: '',
            startedAt: now, endsAt: now + minutes * 60_000, plannedMs: minutes * 60_000,
          };
          break;
        }
        case 'show': {
          const minutes = Math.min(30, Math.max(6, Number(d.minutes) || 12));
          const groups = (d.team === true ? makeTeams : makeGroups)(members, met).map((uids) => ({ id: newGroupId(), uids }));
          if (!groups.length) throw new HttpsError('failed-precondition', 'Need at least 2 students.');
          next = {
            ...cur, phase: 'show', waiting: false, round: cur.round + 1, topicId: '', custom: null, groups, presenters: [], notice: '',
            startedAt: now, endsAt: now + minutes * 60_000, plannedMs: minutes * 60_000,
          };
          break;
        }
        case 'zones': {
          const minutes = Math.min(30, Math.max(1, Number(d.minutes) || 5));
          const pictures = d.pictures ? parsePictures(d.pictures) : cur.pictures;
          if (!pictures.length) throw new HttpsError('failed-precondition', 'Add a picture first.');
          next = {
            ...cur, pictures, phase: 'zones', waiting: false, round: cur.round + 1, topicId: '', custom: null, groups: [], presenters: [], notice: '',
            tables: Math.min(MAX_TABLES, Math.max(1, Math.round(Number(d.tables)) || pictures.length)),
            cap: Math.min(4, Math.max(2, Math.round(Number(d.cap)) || 2)), locked: false,
            startedAt: now, endsAt: now + minutes * 60_000, plannedMs: minutes * 60_000,
          };
          break;
        }
        case 'pictures':
          // Tables show pictures by position, so don't swap them under seated pupils.
          if (cur.phase === 'zones' && now < cur.endsAt) throw new HttpsError('failed-precondition', 'Tables are open.');
          next = { ...cur, pictures: parsePictures(d.pictures) };
          break;
        case 'lock':
          next = { ...cur, locked: d.locked === true };
          break;
        case 'help':
          next = { ...cur, aiHint: d.aiHint === true, aiVoice: d.aiVoice === true };
          break;
        case 'autoseat':
        case 'repair': {
          if (cur.phase !== 'zones') {
            if (d.action === 'autoseat') throw new HttpsError('failed-precondition', 'Picture tables are not open.');
            if (cur.phase !== 'pairs' && cur.phase !== 'show') throw new HttpsError('failed-precondition', 'No round is running.');
            next = { ...cur, groups: repairGroups(cur.groups, members, met, newGroupId) };
            break;
          }
          // Tables are groups too: autoseat starts over, repair keeps running talks.
          const tables: Group[] = [];
          if (d.action === 'repair') {
            for (const [uid, i] of Object.entries(oldSeats)) {
              const t = tables.find((g) => g.id === String(i));
              if (t) t.uids.push(uid);
              else tables.push({ id: String(i), uids: [uid] });
            }
          }
          const used = new Set(tables.map((g) => g.id));
          let n = 0;
          const freeTable = () => {
            while (used.has(String(n))) n++;
            used.add(String(n));
            return String(n);
          };
          const seated = d.action === 'repair'
            ? repairGroups(tables, members, met, freeTable)
            : makeGroups(members, met).map((uids) => ({ id: freeTable(), uids }));
          newSeats = {};
          for (const g of seated) for (const uid of g.uids) newSeats[uid] = Number(g.id);
          next = { ...cur, tables: Math.max(cur.tables, ...seated.map((g) => Number(g.id) + 1)) };
          pairedNow = seated;
          break;
        }
        case 'extend':
          if (cur.phase !== 'pairs' && cur.phase !== 'zones' && cur.phase !== 'show') throw new HttpsError('failed-precondition', 'No round is running.');
          next = { ...cur, endsAt: Math.max(now, cur.endsAt) + 60_000 };
          break;
        case 'present': {
          const list = Array.isArray(d.presenters) ? d.presenters : [];
          const presenters = list.filter((u): u is string => typeof u === 'string' && u.length < 129).slice(0, 4);
          next = { ...cur, phase: 'present', waiting: false, groups: [], presenters };
          break;
        }
        case 'notice':
          next = { ...cur, notice: String(d.notice ?? '').slice(0, 120) };
          break;
        default:
          throw new HttpsError('invalid-argument', 'Bad action.');
      }

      tx.update(ref, { class: next });
      after = next;
      if (needsMembers) {
        for (const g of pairedNow ?? next.groups)
          for (let i = 0; i < g.uids.length; i++)
            for (let j = i + 1; j < g.uids.length; j++) met.add(metKey(g.uids[i], g.uids[j]));
        tx.set(metRef, { keys: [...met] });
      }
    });
    if (newSeats) await seatsRef.set(newSeats);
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
    await room.update({
      [`cards/${d.uid}`]: cards.length ? { cards, key: String(d.key ?? '').slice(0, 40) } : null,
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
  const person = (u: string) => ({ name: String(raw?.[u]?.name ?? '').slice(0, 16), country: raw?.[u]?.country === 'KR' ? ('KR' as const) : ('INTL' as const) });
  await Promise.all(
    cls.groups.map(async (g) => {
      const ref = talks.child(g.id);
      const old = (await ref.get()).val() as ShowRecord | null;
      if (!old) {
        const now = Date.now();
        await ref.set(newShow(g.uids, Object.fromEntries(g.uids.map((u) => [u, person(u)])), cls.endsAt - now, now));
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
    const next = d.kind === 'next' ? nextStep(cur, step, now)
      : d.kind === 'ask' ? chooseAsk(cur, uid, step, d.how === 'own' ? 'own' : 'read', Number(d.k), now)
      : d.kind === 'stickers' ? giveStickers(cur, uid, to, d.stickers)
      : null;
    return next ?? undefined;
  });
  return { ok: result.committed };
});

/**
 * Sit down at a picture table (or stand up with table = null). The server
 * keeps the seats, so a table can't be overfilled when ten children tap at
 * once, and nobody can listen in without being visible at that table.
 */
export const takeSeat = onCall({ region: REGION }, async (req) => {
  if (!req.auth) throw new HttpsError('unauthenticated', 'Sign in first.');
  const uid = req.auth.uid;
  const { code, table } = req.data as { code?: string; table?: number | null };
  if (!code || !SESSION_RE.test(code)) throw new HttpsError('invalid-argument', 'Bad code.');
  const session = (await getFirestore().doc(`sessions/${code}`).get()).data();
  const cls = session?.class as ClassState | undefined;
  if (session?.active !== true || cls?.phase !== 'zones' || Date.now() >= cls.endsAt) {
    throw new HttpsError('failed-precondition', 'Picture tables are not open.');
  }
  if (cls.locked) return { ok: false, reason: 'locked' };
  const room = getDatabase().ref(`rooms/${code}`);
  if (table === null || table === undefined) {
    await room.child(`seats/${uid}`).remove();
    return { ok: true };
  }
  if (!Number.isInteger(table) || table < 0 || table >= cls.tables) throw new HttpsError('invalid-argument', 'Bad table.');

  const online = ((await room.child('members').get()).val() ?? {}) as Record<string, unknown>;
  if (!online[uid]) throw new HttpsError('failed-precondition', 'Join the class first.');
  const result = await room.child('seats').transaction((cur: Record<string, number> | null) => {
    const seats = { ...(cur ?? {}) };
    const taken = Object.entries(seats).filter(([u, t]) => u !== uid && t === table && online[u]).length;
    if (taken >= cls.cap) return; // full: leave everything as it is
    seats[uid] = table;
    return seats;
  });
  return result.committed ? { ok: true } : { ok: false, reason: 'full' };
});

/* ─────────────────────────  AI help for a stuck pair  ───────────────────────── */

/** The talk room this pupil is really in right now. */
async function myRoom(code: string, cls: ClassState, uid: string) {
  if (Date.now() >= cls.endsAt) return null;
  if (cls.phase === 'pairs') {
    const g = cls.groups.find((x) => x.uids.includes(uid));
    return g ? { id: g.id, uids: g.uids, table: null } : null;
  }
  if (cls.phase !== 'zones') return null;
  const seats = ((await getDatabase().ref(`rooms/${code}/seats`).get()).val() ?? {}) as Record<string, number>;
  const table = seats[uid];
  if (table === undefined) return null;
  return { id: `zone-${cls.round}-${table}`, uids: Object.keys(seats).filter((u) => seats[u] === table), table };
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
  const room = await myRoom(code, cls, uid);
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
    const { i, card } = cardNow(cls, room.table, Date.now());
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
 * Turns a teacher's sentence into proposed steps, or a picture into question
 * cards. Pupils never talk to it, and it is told counts, never names.
 */
export const teacherAi = onCall(
  { secrets: [TEACHER_PASSCODE, OPENAI_API_KEY], region: REGION, timeoutSeconds: 60 },
  async (req) => {
    if (!req.auth) throw new HttpsError('unauthenticated', 'Sign in first.');
    const d = req.data as { code?: string; passcode?: string; kind?: string; text?: string; url?: string; uid?: string };
    checkTeacher(d.passcode);
    if (!d.code || !SESSION_RE.test(d.code)) throw new HttpsError('invalid-argument', 'Bad code.');

    if (d.kind === 'picture') {
      const url = String(d.url ?? '');
      if (!isPictureUrl(url) || url.startsWith('builtin:')) throw new HttpsError('invalid-argument', 'Bad picture.');
      const img = await fetch(url, { signal: AbortSignal.timeout(15_000) });
      const bytes = Buffer.from(await img.arrayBuffer());
      if (!img.ok || bytes.length > 4 * 1024 * 1024) throw new HttpsError('invalid-argument', 'Bad picture.');
      const raw = await aiChat(
        'You write picture-talk cards for pupils aged 10-13 learning English (A1-A2). Reply with ONE JSON object and nothing else: {"title": short English title, "cards": [5 of {"q": easy question about what is in the picture, moving from "What do you see?" to the pupil\'s own life, "starter": sentence starter with ___, "ko": short Korean explanation}]}.',
        'Write the cards for this picture.',
        [`data:image/jpeg;base64,${bytes.toString('base64')}`],
      );
      const j = parseJson(raw);
      const cards = parseCards(j?.cards);
      if (!cards.length) throw new HttpsError('internal', 'The AI gave no questions. Try again.');
      return { title: String(j?.title ?? '').slice(0, 60), cards };
    }

    if (d.kind === 'deck') return readDeck((await deckPages(d.code, d.uid)).urls);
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

/** One pupil's slides that passed the safety check, in order. */
async function deckPages(code: string, uid?: string) {
  if (!uid || !UID_RE.test(uid)) throw new HttpsError('invalid-argument', 'Bad pupil.');
  const objects = getFirestore().collection(`sessions/${code}/objects`);
  const ids = [`stage-${uid}`, ...Array.from({ length: 10 }, (_, i) => `stage-${uid}-p${i}`)];
  const all = (await getFirestore().getAll(...ids.map((id) => objects.doc(id)))).map((s) => s.data());
  const pages = all
    .filter((p) => p?.status === 'approved' && isPictureUrl(String(p.imageUrl ?? '')) && !String(p.imageUrl).startsWith('builtin:'))
    .sort((a, b) => (Number(a!.order) || 0) - (Number(b!.order) || 0));
  return { urls: pages.map((p) => String(p!.imageUrl)), pending: all.some((p) => p?.status === 'pending') };
}

/** Questions about one pupil's slides. */
async function readDeck(urls: string[]) {
  if (!urls.length) throw new HttpsError('failed-precondition', 'No approved slides.');
  const images = await Promise.all(urls.map(async (url) => {
    const img = await fetch(url, { signal: AbortSignal.timeout(15_000) });
    const bytes = Buffer.from(await img.arrayBuffer());
    if (!img.ok || bytes.length > 4 * 1024 * 1024) throw new HttpsError('invalid-argument', 'Bad picture.');
    return `data:image/jpeg;base64,${bytes.toString('base64')}`;
  }));
  const deck = parseDeck(await aiChat(DECK_PROMPT, `These are the ${images.length} slides, in order.`, images));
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
    const { about, asks } = await readDeck(urls);
    // Meanwhile the pupil may have swapped a page, or the teacher written questions.
    const [now, cards] = await Promise.all([lock.get(), room.child(`cards/${uid}/key`).get()]);
    if (now.val()?.key === key && cards.val() !== key) {
      await room.update({ [`cards/${uid}`]: { cards: asks, key }, [`notes/${uid}/about`]: about });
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
  room: { members?: Record<string, { country?: string; hand?: number; talkAt?: number }>; seats?: Record<string, number> } | null,
) {
  const members = Object.entries(room?.members ?? {}).filter(([uid]) => uid !== cls.teacherUid);
  const now = Date.now();
  const running = (cls.phase === 'pairs' || cls.phase === 'zones' || cls.phase === 'show') && now < cls.endsAt;
  const roomOf = (uid: string) => {
    if (cls.phase === 'zones') return room?.seats?.[uid] === undefined ? null : room.seats[uid] + 1;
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
    activity: running || cls.phase === 'present' ? cls.phase : 'lobby',
    secondsLeft: running ? Math.round((cls.endsAt - now) / 1000) : 0,
    roundsDone: cls.round,
    pupilsOnStage: cls.presenters.length,
    picturesReady: cls.pictures.length,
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

/* ─────────────────────────  Auto matchmaker  ─────────────────────────
 *
 * Trigger on every new queue entry. Inside a transaction we look at the
 * other waiting entry from the opposite country group and (if found)
 * mark both as `paired` with a shared pairId. The client listener on the
 * queue doc kicks the student into the LiveKit pair room as soon as the
 * status flips.
 *
 * Why server-side: makes the "first KR pairs with first INTL" guarantee
 * race-free, prevents two students stealing the same partner.
 */
export const matchPlayers = onDocumentCreated(
  { document: 'sessions/{code}/queue/{uid}', region: REGION },
  async (event) => {
    const code = event.params.code as string;
    const newUid = event.params.uid as string;
    const newSnap = event.data;
    if (!newSnap) return;
    const newData = newSnap.data();
    if (newData.status !== 'waiting') return;

    const db = getFirestore();
    const myCountry = newData.country as 'KR' | 'INTL';
    const otherCountry = myCountry === 'KR' ? 'INTL' : 'KR';

    const otherQuery = await db
      .collection(`sessions/${code}/queue`)
      .where('country', '==', otherCountry)
      .where('status', '==', 'waiting')
      .orderBy('joinedAt', 'asc')
      .limit(5)
      .get();

    if (otherQuery.empty) return;

    // Prefer the partner whose topic matches mine; otherwise oldest waiter.
    const mine = newData.topic ?? '';
    const sorted = otherQuery.docs.sort((a, b) => {
      const at = (a.data().topic ?? '') === mine ? 0 : 1;
      const bt = (b.data().topic ?? '') === mine ? 0 : 1;
      return at - bt;
    });
    const partner = sorted[0];
    const partnerUid = partner.id;

    const pairId = db.collection('_ids').doc().id.slice(0, 10).toLowerCase();
    const pairRoomId = `pair-${pairId}`;
    const pairRef = db.doc(`sessions/${code}/pairs/${pairId}`);
    const myRef = db.doc(`sessions/${code}/queue/${newUid}`);
    const partnerRef = db.doc(`sessions/${code}/queue/${partnerUid}`);

    await db.runTransaction(async (tx) => {
      const mySnap = await tx.get(myRef);
      const pSnap = await tx.get(partnerRef);
      if (!mySnap.exists || !pSnap.exists) return;
      if (mySnap.data()?.status !== 'waiting' || pSnap.data()?.status !== 'waiting') return;

      tx.set(pairRef, {
        roomId: pairRoomId,
        members: [
          { uid: newUid, name: newData.name, country: myCountry, topic: newData.topic ?? null },
          {
            uid: partnerUid,
            name: partner.data().name,
            country: otherCountry,
            topic: partner.data().topic ?? null,
          },
        ],
        topic: newData.topic ?? partner.data().topic ?? null,
        status: 'active',
        createdAt: FieldValue.serverTimestamp(),
      });
      tx.update(myRef, { status: 'paired', pairId, pairRoomId });
      tx.update(partnerRef, { status: 'paired', pairId, pairRoomId });
    });
  },
);

/* ─────────────────────────  AI tutor (shared)  ─────────────────────────
 *
 * One AI "teacher" (see ai.ts for which model) used by both the 1:1 match rooms and the desk
 * pods of the school map. Actions:
 *   - "start"     greet a new pair with a first question
 *   - "next"      a fresh follow-up question
 *   - "help"      a student is stuck → one sentence they can copy
 *   - "feedback"  a student gave a short talk (browser speech-to-text):
 *                 praise, fix 1–2 mistakes, ask the partner a follow-up
 * lang = 'ko' adds a short Korean hint to help/feedback so beginners follow.
 */
type TutorAction = 'start' | 'next' | 'help' | 'feedback';
const TUTOR_ACTIONS: TutorAction[] = ['start', 'next', 'help', 'feedback'];

interface TutorInput {
  action: TutorAction;
  names: string;
  context: string;
  theme: string;
  lastUtterance?: string;
  transcript?: string;
  speaker?: string;
  lang: 'ko' | 'en';
  history?: string;
}

async function askTutor(input: TutorInput): Promise<string> {
  const system = [
    'You are a warm English-conversation teacher for elementary-school students (ages 10–13, A1–A2 level).',
    input.context,
    `Practice focus: ${input.theme}.`,
    'Use simple words and short sentences. Never reveal you are an AI; speak as a kind classroom teacher.',
    'Address the students by name and make them take turns.',
    input.action === 'feedback'
      ? 'For feedback: at most 70 English words.'
      : 'Keep every response under 40 English words and end with one clear, easy question.',
    input.lang === 'ko' && (input.action === 'help' || input.action === 'feedback')
      ? 'After the English, add ONE short line starting with "💡" in Korean that explains the key point for a Korean child.'
      : 'Reply in English only.',
  ].join(' ');

  let user: string;
  switch (input.action) {
    case 'start':
      user = `Greet ${input.names} in one short sentence, then ask a first easy question about the practice focus. Say who answers first.`;
      break;
    case 'next':
      user = 'Keep the conversation going with a fresh follow-up question. Let the other student answer first this time.';
      break;
    case 'help': {
      const stuck = (input.lastUtterance ?? '').slice(0, 200);
      user = stuck
        ? `A student is stuck. They were trying to say: "${stuck}". Give one short sentence they can copy, then ask them to say it.`
        : 'A student is stuck on the last question. Give one short example answer they can copy, then ask them to try.';
      break;
    }
    case 'feedback': {
      const talk = (input.transcript ?? '').slice(0, 1500);
      user = [
        `${input.speaker ?? 'A student'} just gave a short talk in English. Speech-to-text heard:`,
        `"""${talk}"""`,
        'Reply in this shape (plain text, no markdown headings):',
        '⭐ one specific praise about the content.',
        '✏️ up to two corrections as: "wrong" → "better" (skip if there are none; ignore speech-to-text noise).',
        `❓ one follow-up question for the OTHER student to ask or answer about the talk.`,
      ].join('\n');
      break;
    }
  }
  if (input.history) user += `\n\nYour previous lines to them (do not repeat):\n${input.history}`;

  return aiChat(system, user);
}

interface TutorRequest {
  action?: string;
  lastUtterance?: string;
  transcript?: string;
  lang?: string;
}

function parseTutorRequest(d: TutorRequest) {
  const action = d.action as TutorAction;
  if (!TUTOR_ACTIONS.includes(action)) throw new HttpsError('invalid-argument', 'Bad action.');
  const transcript = typeof d.transcript === 'string' ? d.transcript.trim().slice(0, 1500) : '';
  if (action === 'feedback' && transcript.length < 3) throw new HttpsError('invalid-argument', 'Nothing to give feedback on.');
  return {
    action,
    transcript,
    lastUtterance: typeof d.lastUtterance === 'string' ? d.lastUtterance.slice(0, 200) : '',
    lang: (d.lang === 'ko' ? 'ko' : 'en') as 'ko' | 'en',
  };
}

/* ─────────────────────────  AI tutor: match mode  ───────────────────────── */

export const facilitatorTurn = onCall(
  { secrets: [OPENAI_API_KEY], region: REGION, timeoutSeconds: 60 },
  async (req) => {
    if (!req.auth) throw new HttpsError('unauthenticated', 'Sign in first.');
    const data = req.data as TutorRequest & { code?: string; pairId?: string };
    const { code, pairId } = data;
    if (!code || !pairId) throw new HttpsError('invalid-argument', 'Bad input.');
    if (!SESSION_RE.test(code)) throw new HttpsError('invalid-argument', 'Bad code.');
    const { action, transcript, lastUtterance, lang } = parseTutorRequest(data);

    const db = getFirestore();
    const pairSnap = await db.doc(`sessions/${code}/pairs/${pairId}`).get();
    if (!pairSnap.exists) throw new HttpsError('not-found', 'Pair not found.');
    const pair = pairSnap.data()!;
    const members = pair.members as Array<{ uid: string; name: string; country: string; topic?: string | null }>;
    const me = members.find((m) => m.uid === req.auth!.uid);
    if (!me) throw new HttpsError('permission-denied', 'You are not in this pair.');

    const names = members
      .map((m) => `${m.name} (${m.country === 'KR' ? 'Korean student' : 'international student'})`)
      .join(' and ');
    const topic = pair.topic ?? members.map((m) => m.topic).find(Boolean) ?? 'school life';

    const text = await askTutor({
      action,
      names,
      context: 'A Korean student is paired 1:1 with an overseas student on video.',
      theme: String(topic),
      lastUtterance,
      transcript,
      speaker: me.name,
      lang,
    });

    await db.collection(`sessions/${code}/pairs/${pairId}/facilitatorMessages`).add({
      role: 'facilitator',
      text,
      action,
      ...(action === 'feedback' ? { heard: transcript, speaker: me.name } : {}),
      ts: FieldValue.serverTimestamp(),
    });
    return { ok: true, text };
  },
);

/* ─────────────────────  AI tutor: school-map desk pods  ─────────────────────
 *
 * When EXACTLY two students sit at the same desk pod, the tutor leads their
 * talk. Who is there is read from RTDB presence on the server (never trusted
 * from the client), and the caller must be one of the two. Messages go to
 * sessions/{code}/rooms/{paId}/facilitatorMessages tagged with a pairKey
 * (sorted uids) so a new duo at the same desk starts fresh. A per-desk state
 * doc throttles calls so both clients can't make the tutor talk twice.
 */
const PA_RE = /^pa-[a-z0-9-]+$/;
const MIN_TURN_GAP_MS = 8_000;
const MIN_FEEDBACK_GAP_MS = 3_000;

// Each classroom has a theme; its desk pods (pa-polite-1 …) inherit it.
const ROOM_THEMES: Record<string, { name: string; theme: string }> = {
  'pa-polite': { name: 'Polite Room', theme: 'polite expressions (please, thank you, excuse me, may I…)' },
  'pa-leading': { name: 'Leading Room', theme: 'taking turns leading: asking and answering questions' },
  'pa-useful': { name: 'Useful Room', theme: 'useful everyday expressions (school, food, hobbies, weather)' },
  'pa-smart': { name: 'Smart Room', theme: 'fun thinking questions (would you rather, favourite things, why)' },
};

export const roomFacilitatorTurn = onCall(
  { secrets: [OPENAI_API_KEY], region: REGION, timeoutSeconds: 60 },
  async (req) => {
    if (!req.auth) throw new HttpsError('unauthenticated', 'Sign in first.');
    const data = req.data as TutorRequest & { code?: string; paId?: string };
    const { code, paId } = data;
    if (!code || !SESSION_RE.test(code)) throw new HttpsError('invalid-argument', 'Bad code.');
    if (!paId || !PA_RE.test(paId)) throw new HttpsError('invalid-argument', 'Bad paId.');
    const { action, transcript, lastUtterance, lang } = parseTutorRequest(data);

    const db = getFirestore();
    const sessionSnap = await db.doc(`sessions/${code}`).get();
    if (!sessionSnap.exists || sessionSnap.data()?.active !== true) {
      throw new HttpsError('failed-precondition', 'Session is not open.');
    }

    // Who is actually sitting at this desk right now?
    const playersSnap = await getDatabase().ref(`rooms/${code}/players`).get();
    const players = (playersSnap.val() ?? {}) as Record<string, { name?: string; paId?: string | null }>;
    const inRoom = Object.entries(players)
      .filter(([, p]) => p?.paId === paId)
      .map(([uid, p]) => ({ uid, name: String(p.name ?? 'Student').slice(0, 16) }))
      .sort((a, b) => (a.uid < b.uid ? -1 : 1));
    const me = inRoom.find((p) => p.uid === req.auth!.uid);
    if (!me) throw new HttpsError('permission-denied', 'You are not at this desk.');
    if (inRoom.length !== 2) return { ok: false, skipped: 'not-a-pair' };
    const pairKey = inRoom.map((p) => p.uid).join('_');

    // Throttle + de-dupe inside a transaction so two clients can't both fire.
    const stateRef = db.doc(`sessions/${code}/rooms/${paId}`);
    const allowed = await db.runTransaction(async (tx) => {
      const s = (await tx.get(stateRef)).data() ?? {};
      const last = s.lastTurnAt?.toMillis?.() ?? 0;
      const samePair = s.pairKey === pairKey;
      const since = Date.now() - last;
      // A duo gets one greeting per minute (a failed greeting can be retried).
      if (action === 'start' && samePair && since < 60_000) return false;
      const gap = action === 'feedback' ? MIN_FEEDBACK_GAP_MS : MIN_TURN_GAP_MS;
      if (samePair && since < gap) return false;
      tx.set(stateRef, { pairKey, lastTurnAt: FieldValue.serverTimestamp() }, { merge: true });
      return true;
    });
    if (!allowed) return { ok: false, skipped: 'throttled' };

    const msgCol = db.collection(`sessions/${code}/rooms/${paId}/facilitatorMessages`);
    // Recent lines for THIS duo so the tutor doesn't repeat itself.
    const recent = await msgCol.orderBy('ts', 'desc').limit(10).get();
    const history = recent.docs
      .map((d) => d.data())
      .filter((m) => m.pairKey === pairKey)
      .slice(0, 4)
      .reverse()
      .map((m) => `- ${String(m.text ?? '')}`)
      .join('\n');

    const room = ROOM_THEMES[paId.replace(/-\d+$/, '')] ?? { name: 'classroom', theme: 'daily life' };
    const names = inRoom.map((p) => p.name).join(' and ');

    const text = await askTutor({
      action,
      names,
      context: `Two students, ${names}, sit face to face at a desk in the ${room.name} of a virtual school. One may be Korean and one from another country.`,
      theme: room.theme,
      lastUtterance,
      transcript,
      speaker: me.name,
      lang,
      history,
    });

    await msgCol.add({
      role: 'facilitator',
      text,
      action,
      pairKey,
      ...(action === 'feedback' ? { heard: transcript, speaker: me.name } : {}),
      ts: FieldValue.serverTimestamp(),
    });
    return { ok: true, text };
  },
);

/* ─────────────────────────  Pair lifecycle  ───────────────────────── */

export const endPair = onCall({ region: REGION }, async (req) => {
  if (!req.auth) throw new HttpsError('unauthenticated', 'Sign in first.');
  const { code, pairId, requeue } = req.data as {
    code?: string;
    pairId?: string;
    requeue?: boolean;
  };
  if (!code || !pairId) throw new HttpsError('invalid-argument', 'Bad input.');
  if (!SESSION_RE.test(code)) throw new HttpsError('invalid-argument', 'Bad code.');

  const db = getFirestore();
  const pairRef = db.doc(`sessions/${code}/pairs/${pairId}`);
  const pairSnap = await pairRef.get();
  if (!pairSnap.exists) return { ok: true };
  const members = (pairSnap.data()?.members ?? []) as Array<{ uid: string; name: string; country: string; topic?: string | null }>;

  await pairRef.update({ status: 'ended', endedAt: FieldValue.serverTimestamp() });

  if (requeue) {
    // Put both students back in the queue so the matchmaker pairs them with
    // someone new on the next pass.
    for (const m of members) {
      await db.doc(`sessions/${code}/queue/${m.uid}`).set(
        {
          name: m.name,
          country: m.country,
          topic: m.topic ?? null,
          status: 'waiting',
          pairId: FieldValue.delete(),
          pairRoomId: FieldValue.delete(),
          joinedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
    }
  } else {
    for (const m of members) {
      await db.doc(`sessions/${code}/queue/${m.uid}`).delete();
    }
  }
  return { ok: true };
});
