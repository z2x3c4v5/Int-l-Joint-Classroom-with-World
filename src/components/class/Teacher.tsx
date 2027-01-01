import { AWAY_CITIES, HOME_CITIES, WORLD_TALK } from '../../../functions/src/world';
import { useEffect, useRef, useState } from 'react';
import AiPanel from './AiPanel';
import ShowTeacher from './ShowTeacher';
import type { ClassViewProps, Room } from './ClassView';
import { CountryTag, Face } from './People';
import { deckKey, visiblePages } from '../../lib/deck';
import Icon from '../Icon';
import PhrasesField from '../PhrasesField';
import { wordCount } from '../../lib/drill';
import { TOPICS, cardNow, chatFrom, clock, isWaiting, type ClassAction, type ClassPhase, type ClassState } from '../../lib/classMode';
import { useI18n } from '../../lib/i18n';
import { findLonely } from '../../../functions/src/grouping';
import { askedCount, chatting, lastStep, liveStep, MIN_ASKS, planOf, turnOf, type ShowRecord } from '../../../functions/src/show';
import { HINTS_PER_ROUND, NO_HELP, VOICES_PER_ROUND, VOICE_ENABLED } from '../../../functions/src/help';

const PRIMARY = 'w-full min-h-13 px-3 py-2 rounded-xl text-lg font-extrabold bg-sun hover:brightness-95 disabled:opacity-40';
const PLAIN = 'w-full min-h-11 px-3 py-2 rounded-xl font-bold bg-ink/8 hover:bg-ink/15 disabled:opacity-40';
const pick = (on: boolean) => (on ? 'bg-board text-white' : 'bg-ink/8 hover:bg-ink/15');

/** The code to read out, and an invitation to paste into a mail to the other school. */
export function InviteCard({ code }: { code: string }) {
  const { t } = useI18n();
  const [done, setDone] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(`Join our class! / 수업에 들어오세요!\n${location.origin}\nClass code / 반 코드: ${code}`);
      setDone(true);
      setTimeout(() => setDone(false), 2500);
    } catch (err) {
      console.error(err);
    }
  }
  return (
    <div className="rounded-2xl bg-floor p-4 tight:p-3 max-sm:flex max-sm:items-center max-sm:gap-3">
      <div className="flex-1 min-w-0"><p className="font-bold text-sm">{t('tc.code')}</p>
      <p className="text-2xl max-sm:text-xl 2xl:text-4xl font-extrabold break-all text-board">{code}</p></div>
      <button onClick={() => void copy()} className="mt-2 max-sm:mt-0 min-h-11 px-4 rounded-xl font-bold bg-white hover:bg-white/70 flex items-center gap-2">
        <Icon name="copy" size={18} /> <span role="status" className={done ? '' : 'max-sm:sr-only'}>{t(done ? 'tc.copied' : 'tc.copy')}</span>
      </button>
    </div>
  );
}

/* ─────────────  all rooms at a glance  ───────────── */

export function RoomGrid(p: ClassViewProps & { rooms: Room[] }) {
  const { t } = useI18n();
  const { state, now } = p;
  const rooms = p.rooms.map((g, n) => {
    const people = g.uids.map((uid) => p.members.find((m) => m.uid === uid));
    const aid = p.helps[g.id] ?? NO_HELP;
    // Silence is only worth a look once they have had a minute to begin.
    const heard = Math.max(state.startedAt, ...people.map((m) => m?.talkAt ?? 0));
    const mood = people.some((m) => m?.hand) ? 'help'
      : aid.voiceUntil > now ? 'voice'
      : g.uids.length > 1 && now - heard > 60_000 ? 'quiet'
      : 'ok';
    return { g, n: n + 1, people, aid, mood } as const;
  });
  const order = { help: 0, quiet: 1, voice: 2, ok: 3 };
  rooms.sort((a, b) => order[a.mood] - order[b.mood] || a.n - b.n);
  const count = (m: keyof typeof order) => rooms.filter((r) => r.mood === m).length;
  /** Thirty rooms have to fit without much scrolling. */
  const compact = rooms.length > 12;
  const badge = { help: 'bg-intl text-white', quiet: 'bg-sun', voice: 'bg-board text-white', ok: 'bg-ink/8' };
  const words = { help: 'class.t.needsHelp', quiet: 'class.t.quiet', voice: 'tc.voice', ok: 'tc.ok' } as const;

  return (
    <div className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-5">
      <div className="text-white mb-3 flex flex-wrap items-baseline gap-x-4">
        <h2 className="font-extrabold text-2xl">{t('class.t.rooms', { n: rooms.length })}</h2>
        {state.phase === 'pairs' && <p className="font-bold order-last w-full">{now >= chatFrom(state) ? t('small.on') : <span lang="en">{cardNow(state, now).card.q}</span>}</p>}
        <p className="font-bold">{t(VOICE_ENABLED ? 'tc.sum' : 'tc.sumHints', { help: count('help'), quiet: count('quiet'), voice: count('voice') })}</p>
      </div>
      <ul className={`grid gap-3 ${compact ? 'grid-cols-[repeat(auto-fill,minmax(180px,1fr))]' : 'grid-cols-[repeat(auto-fill,minmax(210px,1fr))]'}`}>
        {rooms.map(({ g, n, people, aid, mood }) => {
          const slide = slideOf(p, g.id);
          return (
          <li key={g.id} className={`bg-white rounded-2xl overflow-hidden flex flex-col ${mood === 'help' ? 'ring-4 ring-intl' : mood === 'quiet' ? 'ring-4 ring-sun' : ''}`}>
            <div className={`flex items-center gap-2 px-3 ${compact ? 'pt-2' : 'pt-3'}`}>
              <b className="flex-1 text-lg">{t('tc.room', { n })}</b>
              {(mood !== 'ok' || state.phase !== 'show') && <span className={`rounded-full px-2.5 py-0.5 text-sm font-bold whitespace-nowrap ${badge[mood]}`}>{t(words[mood])}</span>}
              {compact && <button onClick={() => p.onVisit?.(g.id)} aria-label={`${t('tc.room', { n })} ${t('class.t.visit')}`} title={t('class.t.visit')} className="w-10 h-10 -mr-1 rounded-xl bg-board text-white hover:bg-board-deep grid place-items-center"><Icon name="next" size={18} /></button>}
            </div>
            {compact ? (
              <p className="px-3 mt-0.5 text-sm font-bold flex gap-2 min-w-0">
                {people.map((m, i) => <span key={g.uids[i]} className={`truncate ${!m ? 'text-ink/60' : m.country === 'KR' ? 'text-kr' : 'text-intl'}`}>{m?.name ?? t('class.away')}</span>)}
              </p>
            ) : <div className="relative mx-3 mt-2 rounded-xl overflow-hidden bg-floor h-21 flex justify-around items-end">
              {people.map((m, i) => (
                <div key={g.uids[i]} className="relative flex flex-col items-center min-w-0 pb-1.5">
                  {m && <Face m={m} size={46} />}
                  <span className={`max-w-24 truncate rounded-full px-2 text-xs leading-5 font-bold bg-white ${!m ? 'text-ink/60' : m.country === 'KR' ? 'text-kr' : 'text-intl'}`}>{m?.name ?? t('class.away')}</span>
                </div>
              ))}
              {slide && <img src={slide} alt="" className="order-first self-center w-20 h-15 rounded-lg object-contain bg-white" />}
            </div>}
            <div className={`p-3 flex items-center gap-2 ${compact ? 'pt-0.5' : 'pt-2'}`}>
              <span className="flex-1 min-w-0 text-sm font-bold leading-snug tabular-nums">{state.phase === 'show' ? <ShowLine rec={p.talks[g.id]} now={now} /> : state.aiHint && t(VOICE_ENABLED ? 'tc.used' : 'tc.usedHints', { h: aid.hints, hm: HINTS_PER_ROUND, v: aid.voices, vm: VOICES_PER_ROUND })}</span>
              {!compact && <button onClick={() => p.onVisit?.(g.id)} className="h-11 px-3 rounded-xl font-bold bg-board text-white hover:bg-board-deep whitespace-nowrap">{t('class.t.visit')}</button>}
            </div>
          </li>
          );
        })}
      </ul>
    </div>
  );
}

/** The slide a room is looking at right now. */
function slideOf(p: ClassViewProps, id: string): string | undefined {
  const rec = p.state.phase === 'show' ? p.talks[id] : undefined;
  const turn = rec && turnOf(rec, liveStep(rec, p.now).step);
  if (!turn || turn.kind === 'stickers') return;
  const pages = visiblePages(p.decks[turn.presenter]);
  return pages[Math.min(pages.length - 1, Math.max(0, p.members.find((m) => m.uid === turn.presenter)?.page ?? 0))]?.url;
}

/** Where a pair is: who presents, how many questions, how far along. */
function ShowLine({ rec, now }: { rec?: ShowRecord; now: number }) {
  const { t } = useI18n();
  if (!rec) return null;
  const { step, until } = liveStep(rec, now);
  const turn = turnOf(rec, step);
  const name = turn.kind === 'stickers' ? '' : rec.people[turn.presenter]?.name ?? '';
  return (
    <>
      <span className="block truncate">
        {turn.kind === 'stickers' ? t(chatting(rec, now) ? 'small.on' : 'show.st')
          : turn.kind === 'talk' ? t('tc.stTalk', { name })
          : t('tc.stAsk', { name, n: askedCount(rec, step), total: MIN_ASKS })}
      </span>
      <span className="mt-1.5 flex gap-1" aria-hidden>
        {Array.from({ length: lastStep(rec) }, (_, i) => <span key={i} className={`h-1.5 flex-1 rounded-full ${i < step ? 'bg-board' : i === step ? (now >= until ? 'bg-intl' : 'bg-sun') : 'bg-ink/12'}`} />)}
      </span>
    </>
  );
}

/** Ends something for the whole class, so one slip of the finger is not enough. */
function Sure({ label, ask, className, disabled, onSure }: { label: string; ask: boolean; className: string; disabled?: boolean; onSure: () => void }) {
  const { t } = useI18n();
  const [at, setAt] = useState(0);
  useEffect(() => {
    if (!at) return;
    const id = setTimeout(() => setAt(0), 5000);
    return () => clearTimeout(id);
  }, [at]);
  return (
    <button
      className={`${className} ${at ? 'bg-intl! text-white!' : ''}`}
      disabled={disabled}
      onClick={() => {
        if (ask && !at) return setAt(Date.now());
        // A double tap is still one slip.
        if (ask && Date.now() - at < 500) return;
        setAt(0);
        onSure();
      }}
    >
      {at ? t('class.t.sure') : label}
    </button>
  );
}

/* ─────────────  the side panel: one job per tab  ───────────── */

const MINUTES = [3, 5, 7, 10];
/** Pair presentations need time for two talks and four question stops. */
const SHOW_MINUTES = [6, 8, 12, 16];
const TABS = ['tabRun', 'tabPupils', 'tabShow', 'tabAi'] as const;

export function TeacherRail(p: ClassViewProps & { phase: ClassPhase }) {
  const { t, lang } = useI18n();
  const { state, phase, members, busy } = p;
  const [tab, setTab] = useState<(typeof TABS)[number]>('tabRun');
  const [topicId, setTopicId] = useState(TOPICS[0].id);
  /** Another topic than today's, picked by hand. */
  const [other, setOther] = useState(false);
  const useLesson = !!state.lesson && !other;
  const [minutes, setMinutes] = useState(5);
  const [showMinutes, setShowMinutes] = useState(8);
  const unchecked = members.filter((m) => p.decks[m.uid]?.some((x) => x.status === 'pending')).length;
  const [notice, setNotice] = useState('');
  const [activity, setActivity] = useState<'show' | 'pairs'>('show');
  const waiting = isWaiting(state);
  const send = (a: ClassAction) => void p.onControl?.(a);
  const kr = members.filter((m) => m.country === 'KR').length;
  const online = new Set(members.map((m) => m.uid));
  const running = phase === 'pairs' || phase === 'show' ? state.groups : null;
  const lonelyUids = running && members.length > 1 ? findLonely(running, online) : [];
  const lonely = lonelyUids.length;
  const hands = members.filter((m) => m.hand).length;
  const byHand = [...members].sort((a, b) => (a.hand || Infinity) - (b.hand || Infinity) || 0);
  const left = state.endsAt - p.now;
  const plan = planOf(showMinutes * 60_000);
  const tens = (ms: number) => clock(Math.round(ms / 10_000) * 10_000);
  const seen = running?.findIndex((g) => g.id === p.visiting) ?? -1;
  /** The same again with new buddies, straight out of small talk. */
  const nextPair = () => {
    const minutes = Math.max(1, Math.round(state.plannedMs / 60_000));
    send(state.phase === 'show' ? { action: 'show', minutes } : { action: 'round', topicId: state.topicId, minutes, ...(state.topicId === 'custom' && state.custom && { custom: state.custom }) });
  };

  return (
    <aside className={`shrink-0 lg:w-88 max-h-[48%] ${running ? '' : 'max-sm:max-h-[52%]'} lg:max-h-none flex flex-col bg-white border-t-4 lg:border-t-0 border-ink/15`}>
      <div role="tablist" className="shrink-0 grid grid-cols-4 gap-1 p-2">
        {TABS.map((x) => (
          <button key={x} role="tab" aria-selected={x === tab} onClick={() => setTab(x)} className={`min-h-11 rounded-xl font-extrabold flex items-center justify-center gap-1.5 ${x === tab ? 'bg-ink text-white' : 'hover:bg-ink/8'}`}>
            {t(`tc.${x}`)}
            {x === 'tabPupils' && <span className={`rounded-full px-1.5 text-sm leading-6 tabular-nums whitespace-nowrap ${hands ? 'bg-intl text-white' : 'bg-ink/12'} ${x === tab && !hands ? 'bg-white/25' : ''}`}>{hands ? `✋ ${hands}` : members.length}</span>}
          </button>
        ))}
      </div>
      {p.error && <p role="alert" className="mx-4 mb-2 text-intl font-bold text-sm">{p.error}</p>}

      <div className={`flex-1 min-h-0 overflow-y-auto px-4 pb-4 pt-2 space-y-5 ${tab === 'tabRun' ? '' : 'hidden'}`}>
        {running && (
          <>
            <div className="bg-board text-white rounded-2xl p-4">
              <div className="flex items-end justify-between">
                <span className="font-bold">{t('class.timeLeft')}</span>
                <span className="text-5xl font-extrabold tabular-nums leading-none">{clock(left)}</span>
              </div>
              <div className="mt-3 h-2.5 rounded-full bg-white/25 overflow-hidden">
                <div className="h-full bg-sun rounded-full" style={{ width: `${Math.min(100, Math.max(0, (left / Math.max(1, state.endsAt - state.startedAt)) * 100))}%` }} />
              </div>
              <div className="mt-4 grid grid-cols-2 gap-2">
                <button className="min-h-11 rounded-xl font-bold bg-white/20 hover:bg-white/30 disabled:opacity-40" disabled={busy} onClick={() => send({ action: 'extend' })}>{t('class.t.extend')}</button>
                <Sure label={t('class.t.stop')} ask={left > 0} className="min-h-11 rounded-xl font-bold bg-white text-board disabled:opacity-40" disabled={busy} onSure={() => send({ action: 'lobby' })} />
              </div>
            </div>
            {left <= 0 && <p role="status" className="rounded-xl bg-sun/35 px-4 py-3 font-bold">{t('small.t.until')}</p>}
            <Sure label={t('small.t.next')} ask={left > 0} className={left <= 0 ? PRIMARY : PLAIN} disabled={busy} onSure={nextPair} />
            {lonely > 0 && (
              <button className={PRIMARY} disabled={busy} onClick={() => send({ action: 'repair' })}>
                {t('class.t.repair', { n: lonely })}
              </button>
            )}
          </>
        )}

        {phase === 'lobby' && (
          <>
            <LessonCard lesson={state.lesson} busy={busy} onSave={(ko, en, phrases) => p.onControl?.({ action: 'lesson', ko, en, phrases }) ?? Promise.resolve(false)} />
            {WORLD_TALK && <Places world={state.world} busy={busy} onSave={(home, away) => send({ action: 'places', home, away })} />}
            {/* The class is about what the pupils made. Cards are for a day without slides. */}
            {activity === 'show' && <DeckCount {...p} onOpen={() => setTab('tabShow')} />}
            {activity === 'pairs' && (
              <fieldset>
                <legend className="font-bold mb-1.5">{t('class.t.topic')}</legend>
                {state.lesson && (
                  <div className="grid grid-cols-2 gap-1.5 mb-1.5">
                    <button aria-pressed={!other} onClick={() => setOther(false)} className={`min-h-11 px-2 rounded-xl text-sm font-bold ${pick(!other)}`}>{t('lesson.today')}</button>
                    <button aria-pressed={other} onClick={() => setOther(true)} className={`min-h-11 px-2 rounded-xl text-sm font-bold ${pick(other)}`}>{t('lesson.other')}</button>
                  </div>
                )}
                <div className={`grid grid-cols-2 gap-1.5 ${useLesson ? 'hidden' : ''}`}>
                  {TOPICS.map((x) => (
                    <button key={x.id} aria-pressed={x.id === topicId} onClick={() => setTopicId(x.id)} className={`min-h-11 px-2 rounded-xl text-sm font-bold text-left ${pick(x.id === topicId)}`}>
                      {x.icon} {x[lang]}
                    </button>
                  ))}
                </div>
              </fieldset>
            )}
            <fieldset>
              <legend className="font-bold mb-1.5">{t('class.t.minutes')}</legend>
              <div className="grid grid-cols-4 gap-1.5">
                {(activity === 'show' ? SHOW_MINUTES : MINUTES).map((n) => (
                  <button key={n} aria-pressed={n === (activity === 'show' ? showMinutes : minutes)} onClick={() => (activity === 'show' ? setShowMinutes : setMinutes)(n)} className={`h-11 rounded-xl text-sm font-bold ${pick(n === (activity === 'show' ? showMinutes : minutes))}`}>{t('class.t.min', { n })}</button>
                ))}
              </div>
              {activity === 'show' && <p className="mt-1.5 text-sm leading-snug">{t('tc.plan', { talk: tens(plan.talk), ask: tens(plan.ask), chat: tens(plan.chat) })}</p>}
            </fieldset>
            <button aria-pressed={activity === 'pairs'} onClick={() => setActivity(activity === 'pairs' ? 'show' : 'pairs')} className={`w-full min-h-11 px-3 py-1.5 rounded-xl text-sm text-left leading-snug ${pick(activity === 'pairs')}`}>
              <b className="block">{t('class.phase.pairs')}</b>{t('tc.sub.pairs')}
            </button>
          </>
        )}

        {(phase === 'pairs' || (phase === 'lobby' && activity === 'pairs')) && (
          <fieldset>
            <legend className="font-bold mb-1.5">{t('tc.aiHelp')}</legend>
            <div className="rounded-2xl bg-ink/6 divide-y divide-ink/10">
              <Switch on={state.aiHint} disabled={busy} label={t('tc.aiHint')} sub={t('tc.aiHintSub', { n: HINTS_PER_ROUND })} onChange={(aiHint) => send({ action: 'help', aiHint, aiVoice: state.aiVoice })} />
              {VOICE_ENABLED && <Switch on={state.aiVoice} disabled={busy} label={t('tc.aiVoice')} sub={t('tc.aiVoiceSub', { n: VOICES_PER_ROUND })} onChange={(aiVoice) => send({ action: 'help', aiHint: state.aiHint, aiVoice })} />}
            </div>
          </fieldset>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (notice.trim()) send({ action: 'notice', notice: notice.trim() });
            setNotice('');
          }}
        >
          <label htmlFor="class-notice" className="font-bold mb-1.5 block">{t('class.t.notice')}</label>
          <div className="flex gap-1.5">
            <input id="class-notice" value={notice} maxLength={120} onChange={(e) => setNotice(e.target.value)} className="flex-1 min-w-0 h-11 px-3 rounded-xl border-2 border-ink/20 focus:border-board outline-none text-base" />
            {state.notice && !notice.trim() ? (
              <button type="button" className={`${PLAIN} w-auto! whitespace-nowrap`} disabled={busy} onClick={() => send({ action: 'notice', notice: '' })}>{t('class.t.clear')}</button>
            ) : (
              <button className={`${PLAIN} w-auto! whitespace-nowrap`} disabled={busy || !notice.trim()}>{t('class.t.send')}</button>
            )}
          </div>
        </form>
      </div>

      {/* One big button at a time: let everyone in, then start the 1:1. */}
      {tab === 'tabRun' && phase === 'lobby' && (
        <div className="shrink-0 p-3 border-t border-ink/10 space-y-2">
          {waiting ? (
            <>
              <button className={PRIMARY} disabled={busy} onClick={() => send({ action: 'lobby' })}>{t('lounge.t.open')}</button>
            </>
          ) : (
            <>
              <button
                className={PRIMARY}
                disabled={busy || members.length < 2}
                onClick={() => send(activity === 'show' ? { action: 'show', minutes: showMinutes } : { action: 'round', topicId: useLesson ? 'lesson' : topicId, minutes })}
              >
                {state.round ? t('class.t.startNext', { n: state.round + 1 }) : t('class.t.start')}
              </button>
              {members.length < 2 ? (
                <p className="text-sm text-center">{t('class.t.need2')}</p>
              ) : null}
            </>
          )}
          {activity === 'show' && unchecked > 0 && <button className={`${PLAIN} text-intl`} onClick={() => setTab('tabShow')}>{t('sh.unchecked', { n: unchecked })}</button>}
        </div>
      )}

      {tab === 'tabShow' && (
        <div className="flex-1 min-h-0 overflow-y-auto px-4 pb-4 pt-2"><ShowTeacher {...p} /></div>
      )}

      {tab === 'tabPupils' && (
        <div className="flex-1 min-h-0 overflow-y-auto px-4 pb-4 pt-2">
          <p className="font-bold mb-2">{t('class.t.roster', { n: members.length, kr, intl: members.length - kr })}</p>
          {!members.length && <p>{t('tc.nobody')}</p>}
          <ul className="divide-y divide-ink/10">
            {byHand.map((m) => {
              const i = running?.findIndex((g) => g.uids.includes(m.uid)) ?? -1;
              const room = running?.[i];
              const where = room ? t('tc.room', { n: i + 1 })
                : running ? t('tc.away')
                : waiting ? t('drill.t.one', { n: Math.min(wordCount(state.lesson), m.drill ?? 0), total: wordCount(state.lesson) })
                : '';
              return (
                <li key={m.uid} className="flex items-center gap-2.5 py-1.5">
                  <Face m={m} size={36} />
                  <span className="flex-1 min-w-0">
                    <span className="flex items-center gap-1.5"><b className="truncate">{m.name}</b> <CountryTag m={m} /></span>
                    <span className="text-xs text-ink/75">{[where, p.decks[m.uid]?.length ? t('tc.pages', { n: p.decks[m.uid].length }) : ''].filter(Boolean).join(' · ')}</span>
                  </span>
                  {!!m.hand && <span className="rounded-full bg-intl text-white p-1.5"><Icon name="hand" size={18} /></span>}
                  {room && (room.id === p.visiting ? <b className="px-3 text-sm text-board whitespace-nowrap">{t('tc.here')}</b> : <button onClick={() => p.onVisit?.(room.id)} className="min-h-10 px-3 rounded-lg text-sm font-bold bg-ink/8 hover:bg-ink/15 whitespace-nowrap">{t('class.t.visit')}</button>)}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {/* Stays mounted: a running plan moves on from here, whichever tab is open. */}
      {p.onAsk && p.onControl && (
        <div className={`flex-1 min-h-0 overflow-y-auto px-4 pb-4 pt-2 ${tab === 'tabAi' ? '' : 'hidden'}`}>
          <AiPanel
            code={p.code}
            state={state}
            phase={phase}
            now={p.now}
            lonelyKey={lonelyUids.join()}
            busy={!!busy}
            onAsk={p.onAsk}
            onControl={p.onControl}
          />
        </div>
      )}
      {/* The way out of a room, whichever tab is open. */}
      {running && seen >= 0 && (
        <div className="shrink-0 p-3 border-t border-ink/10 grid grid-cols-2 gap-2">
          <button className={PRIMARY} onClick={() => p.onVisit?.(null)}>{t('class.t.leaveRoom')}</button>
          <button className={PLAIN} disabled={running.length < 2} onClick={() => p.onVisit?.(running[(seen + 1) % running.length].id)}>{t('tc.nextRoom')}</button>
        </div>
      )}
    </aside>
  );
}

/** Who still has no slide: the one thing a teacher can do something about before the start. */
function DeckCount({ members, decks, asks, onOpen }: ClassViewProps & { onOpen: () => void }) {
  const { t } = useI18n();
  const without = members.filter((m) => !decks[m.uid]?.length);
  const reading = members.filter((m) => decks[m.uid]?.length && asks[m.uid]?.key !== deckKey(visiblePages(decks[m.uid]))).length;
  return (
    <button onClick={onOpen} className="w-full rounded-2xl bg-floor hover:bg-wall p-3 text-left leading-snug">
      <b className="flex items-center gap-1.5"><Icon name="picture" size={18} /> <span className="flex-1">{t('sh.count')}</span> <Icon name="next" size={16} /></b>
      {!!members.length && <span className="block mt-1 font-bold">{without.length ? t('sh.missing', { n: without.length }) : t('sh.allIn')}</span>}
      {!!without.length && <span className="text-sm text-ink/75 line-clamp-2">{without.map((m) => m.name).join(', ')}</span>}
      {reading > 0 && <span className="block mt-1 text-sm font-bold">{t('sh.reading', { n: reading })}</span>}
    </button>
  );
}

/** Today's topic: a title for the class, and a hint for the AI when it reads the slides. */
function LessonCard({ lesson, busy, onSave }: { lesson: ClassState['lesson']; busy?: boolean; onSave: (ko: string, en: string, phrases: string[]) => Promise<boolean> }) {
  const { t } = useI18n();
  const [edit, setEdit] = useState(false);
  const [ko, setKo] = useState('');
  const [en, setEn] = useState('');
  const [phrases, setPhrases] = useState('');
  const field = 'w-full h-11 px-3 rounded-xl bg-white border-2 border-ink/20 focus:border-board outline-none text-base';
  if (lesson && !edit) {
    return (
      <section className="rounded-2xl bg-sun/35 p-3">
        <div className="flex items-start gap-2">
          <p className="flex-1 min-w-0 leading-tight">
            <span className="block text-sm font-bold">{t('lesson.today')}</span>
            <b className="block text-lg">{lesson.ko}</b>
            {lesson.en !== lesson.ko && <span lang="en" className="block text-sm">{lesson.en}</span>}
          </p>
          <button
            onClick={() => {
              setKo(lesson.ko);
              setEn(lesson.en === lesson.ko ? '' : lesson.en);
              setPhrases(lesson.phrases.map((x) => x.en).join('\n'));
              setEdit(true);
            }}
            className="min-h-10 px-3 rounded-lg text-sm font-bold bg-white hover:bg-white/70"
          >
            {t('lesson.edit')}
          </button>
        </div>
        {lesson.phrases.length > 0 && (
          <div className="mt-2 pt-2 border-t-2 border-white/70">
            <p className="text-sm font-bold">{t('lesson.phrases')}</p>
            <ul lang="en" className="leading-snug">{lesson.phrases.map((x) => <li key={x.en}>{x.en}</li>)}</ul>
          </div>
        )}
      </section>
    );
  }
  return (
    <form
      className="rounded-2xl bg-sun/35 p-3 space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        void onSave(ko.trim(), en.trim(), phrases.split('\n')).then((ok) => ok && setEdit(false));
      }}
    >
      <p className="font-bold">{t(lesson ? 'lesson.today' : 'lesson.ask')}</p>
      <input aria-label={t('lesson.ko')} placeholder={t('lesson.koPh')} value={ko} maxLength={60} onChange={(e) => setKo(e.target.value)} className={field} />
      <input aria-label={t('lesson.en')} placeholder={t('lesson.enPh')} value={en} maxLength={60} onChange={(e) => setEn(e.target.value)} className={field} />
      <PhrasesField value={phrases} onChange={setPhrases} />
      <div className="flex gap-2">
        {lesson && <button type="button" onClick={() => setEdit(false)} className="min-h-11 px-4 rounded-xl font-bold bg-white hover:bg-white/70">{t('lesson.cancel')}</button>}
        <button disabled={busy || !(ko.trim() || en.trim() || phrases.trim())} className="flex-1 min-h-11 rounded-xl font-bold bg-board text-white disabled:opacity-40">{t('lesson.save')}</button>
      </div>
    </form>
  );
}

const PLACES_KEY = 'gc.places';

/** The two schools' cities. Chosen once: this browser remembers them for the next class. */
function Places({ world, busy, onSave }: { world: ClassState['world']; busy?: boolean; onSave: (home: string, away: string) => void }) {
  const { t, lang } = useI18n();
  const [last] = useState(() => {
    try {
      return (localStorage.getItem(PLACES_KEY) ?? '').split(',');
    } catch {
      return [];
    }
  });
  const [home, setHome] = useState(world?.home ?? last[0] ?? '');
  const [away, setAway] = useState(world?.away ?? last[1] ?? '');
  const save = (h: string, a: string) => {
    setHome(h);
    setAway(a);
    if (!h || !a) return;
    onSave(h, a);
    try {
      localStorage.setItem(PLACES_KEY, `${h},${a}`);
    } catch {
      /* storage blocked */
    }
  };
  const tried = useRef(false);
  useEffect(() => {
    if (tried.current || busy || world || !home || !away) return;
    tried.current = true;
    onSave(home, away);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busy]);
  const select = (label: string, value: string, list: typeof HOME_CITIES, onPick: (id: string) => void) => (
    <label className="min-w-0 text-sm font-bold">
      {label}
      <select value={value} disabled={busy} onChange={(e) => onPick(e.target.value)} className="mt-1 w-full h-11 px-2 rounded-xl border-2 border-ink/20 bg-white text-base">
        <option value="" disabled>{t('place.none')}</option>
        {list.map((c) => <option key={c.id} value={c.id}>{c[lang]}</option>)}
      </select>
    </label>
  );
  return (
    <fieldset>
      <legend className="font-bold">{t('place.title')}</legend>
      <p className="text-xs text-ink/75 mb-1.5">{t('place.sub')}</p>
      <div className="grid grid-cols-2 gap-2">
        {select(t('place.home'), world?.home ?? home, HOME_CITIES, (h) => save(h, away))}
        {select(t('place.away'), world?.away ?? away, AWAY_CITIES, (a) => save(home, a))}
      </div>
    </fieldset>
  );
}

function Switch({ on, label, sub, disabled, onChange }: { on: boolean; label: string; sub: string; disabled?: boolean; onChange: (on: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={() => onChange(!on)} className="w-full p-3 flex items-center gap-3 text-left disabled:opacity-60">
      <span className="flex-1">
        <b className="block">{label}</b>
        <span className="block text-xs text-ink/75">{sub}</span>
      </span>
      <span className={`w-12 h-7 rounded-full p-1 transition-colors ${on ? 'bg-board' : 'bg-ink/30'}`}>
        <span className={`block w-5 h-5 rounded-full bg-white transition-transform ${on ? 'translate-x-5' : ''}`} />
      </span>
    </button>
  );
}
