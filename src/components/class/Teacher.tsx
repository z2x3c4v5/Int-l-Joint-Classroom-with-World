import { useState } from 'react';
import AiPanel from './AiPanel';
import ShowTeacher from './ShowTeacher';
import type { ClassViewProps, Room } from './ClassView';
import { CountryTag, Face } from './People';
import { PictureSetup } from './PictureTables';
import Icon from '../Icon';
import { TOPICS, cardNow, clock, isWaiting, tableGroups, type ClassAction, type ClassPhase } from '../../lib/classMode';
import { pictureSrc } from '../../lib/pictures';
import { useI18n } from '../../lib/i18n';
import { findLonely } from '../../../functions/src/grouping';
import { liveStep, turnOf, type ShowRecord } from '../../../functions/src/show';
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
    <div className="rounded-2xl bg-floor p-4 tight:p-3">
      <p className="font-bold text-sm">{t('tc.code')}</p>
      <p className="text-2xl 2xl:text-4xl font-extrabold break-all text-board">{code}</p>
      <button onClick={() => void copy()} className="mt-2 min-h-11 px-4 rounded-xl font-bold bg-white hover:bg-white/70 flex items-center gap-2">
        <Icon name="copy" size={18} /> <span role="status">{t(done ? 'tc.copied' : 'tc.copy')}</span>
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
    return { g, n: (g.table ?? n) + 1, people, aid, mood } as const;
  });
  const order = { help: 0, quiet: 1, voice: 2, ok: 3 };
  rooms.sort((a, b) => order[a.mood] - order[b.mood] || a.n - b.n);
  const count = (m: keyof typeof order) => rooms.filter((r) => r.mood === m).length;
  const badge = { help: 'bg-intl text-white', quiet: 'bg-sun', voice: 'bg-board text-white', ok: 'bg-ink/8' };
  const words = { help: 'class.t.needsHelp', quiet: 'class.t.quiet', voice: 'tc.voice', ok: 'tc.ok' } as const;

  return (
    <div className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-5">
      <div className="text-white mb-3 flex flex-wrap items-baseline gap-x-4">
        <h2 className="font-extrabold text-2xl">{t('class.t.rooms', { n: rooms.length })}</h2>
        <p className="font-bold">{t(VOICE_ENABLED ? 'tc.sum' : 'tc.sumHints', { help: count('help'), quiet: count('quiet'), voice: count('voice') })}</p>
      </div>
      <ul className="grid gap-3 grid-cols-[repeat(auto-fill,minmax(230px,1fr))]">
        {rooms.map(({ g, n, people, aid, mood }) => (
          <li key={g.id} className={`bg-white rounded-2xl overflow-hidden flex flex-col ${mood === 'help' ? 'ring-4 ring-intl' : mood === 'quiet' ? 'ring-4 ring-sun' : ''}`}>
            <div className="flex items-center gap-2 px-3 pt-3">
              <b className="flex-1 text-lg">{g.table === undefined ? t('tc.room', { n }) : t('zone.table', { n })}</b>
              <span className={`rounded-full px-2.5 py-0.5 text-sm font-bold ${badge[mood]}`}>{t(words[mood])}</span>
            </div>
            <div className="relative mx-3 mt-2 rounded-xl overflow-hidden bg-floor h-27 flex justify-around items-end">
              {g.table !== undefined && state.pictures.length > 0 && (
                <img src={pictureSrc(state.pictures[g.table % state.pictures.length].url)} alt="" className="absolute inset-0 w-full h-full object-cover opacity-40" />
              )}
              {people.map((m, i) => (
                <div key={g.uids[i]} className="relative flex flex-col items-center min-w-0 pb-1.5">
                  {m && <Face m={m} size={people.length > 3 ? 44 : 56} />}
                  <span className={`max-w-24 truncate rounded-full px-2 text-xs leading-5 font-bold bg-white ${!m ? 'text-ink/60' : m.country === 'KR' ? 'text-kr' : 'text-intl'}`}>{m?.name ?? t('class.away')}</span>
                </div>
              ))}
            </div>
            <p lang="en" className="px-3 pt-2 text-sm font-bold leading-snug line-clamp-2 flex-1">{state.phase === 'show' ? <ShowLine rec={p.talks[g.id]} now={now} /> : cardNow(state, g.table ?? null, now).card.q}</p>
            <div className="p-3 pt-2 flex items-center gap-2">
              <span className="flex-1 text-xs text-ink/70 tabular-nums">{state.phase !== 'show' && state.aiHint && t(VOICE_ENABLED ? 'tc.used' : 'tc.usedHints', { h: aid.hints, hm: HINTS_PER_ROUND, v: aid.voices, vm: VOICES_PER_ROUND })}</span>
              <button onClick={() => p.onVisit?.(g.id)} className="h-11 px-4 rounded-xl font-bold bg-board text-white hover:bg-board-deep whitespace-nowrap">{t('class.t.visit')}</button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function ShowLine({ rec, now }: { rec?: ShowRecord; now: number }) {
  const { t } = useI18n();
  if (!rec) return null;
  const turn = turnOf(rec, liveStep(rec, now).step);
  if (turn.kind === 'stickers') return <>{t('show.st')}</>;
  const name = (u: string) => rec.people[u]?.name ?? '';
  return <>{turn.kind === 'talk' ? t('show.whose', { name: turn.team.map(name).join(' & ') }) : t('show.asking', { name: name(turn.asker) })}</>;
}

/* ─────────────  the side panel: one job per tab  ───────────── */

const MINUTES = [3, 5, 7, 10];
/** Pair presentations need time for two talks and four question stops. */
const SHOW_MINUTES = [8, 12, 16, 20];
const TABS = ['tabRun', 'tabPupils', 'tabShow', 'tabAi'] as const;

export function TeacherRail(p: ClassViewProps & { phase: ClassPhase }) {
  const { t, lang } = useI18n();
  const { state, phase, members, busy } = p;
  const [tab, setTab] = useState<(typeof TABS)[number]>('tabRun');
  const [topicId, setTopicId] = useState(TOPICS[0].id);
  const [minutes, setMinutes] = useState(5);
  const [showMinutes, setShowMinutes] = useState(12);
  const [team, setTeam] = useState(false);
  const need = team ? 4 : 2;
  const unchecked = members.filter((m) => p.decks[m.uid]?.some((x) => x.status === 'pending')).length;
  const [notice, setNotice] = useState('');
  const [activity, setActivity] = useState<'pairs' | 'zones' | 'show'>('pairs');
  const waiting = isWaiting(state);
  const send = (a: ClassAction) => void p.onControl?.(a);
  const kr = members.filter((m) => m.country === 'KR').length;
  const online = new Set(members.map((m) => m.uid));
  const running = phase === 'pairs' || phase === 'show' ? state.groups : phase === 'zones' ? tableGroups(state, p.seats, members).filter((g) => g.uids.length) : null;
  const lonelyUids = running && members.length > 1 ? findLonely(running, online) : [];
  const lonely = lonelyUids.length;
  const hands = members.filter((m) => m.hand).length;
  const byHand = [...members].sort((a, b) => (a.hand || Infinity) - (b.hand || Infinity) || 0);
  const left = state.endsAt - p.now;

  return (
    <aside className="shrink-0 lg:w-88 max-h-[48%] lg:max-h-none flex flex-col bg-white border-t-4 lg:border-t-0 border-ink/15">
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
                <button className="min-h-11 rounded-xl font-bold bg-white text-board disabled:opacity-40" disabled={busy} onClick={() => send({ action: 'lobby' })}>{t(phase === 'zones' ? 'zone.t.stop' : 'class.t.stop')}</button>
              </div>
            </div>
            {p.visiting && <button className={PRIMARY} onClick={() => p.onVisit?.(null)}>{t('class.t.leaveRoom')}</button>}
            {lonely > 0 && (
              <button className={PRIMARY} disabled={busy} onClick={() => send({ action: 'repair' })}>
                {t(phase === 'zones' ? 'zone.t.repair' : 'class.t.repair', { n: lonely })}
              </button>
            )}
            {phase === 'zones' && (
              <div className="grid grid-cols-2 gap-2">
                <button className={PLAIN} disabled={busy || members.length < 2} onClick={() => send({ action: 'autoseat' })}>{t('zone.t.auto')}</button>
                <button className={`${PLAIN} ${state.locked ? 'bg-sun!' : ''}`} aria-pressed={state.locked} disabled={busy} onClick={() => send({ action: 'lock', locked: !state.locked })}>
                  {t(state.locked ? 'zone.t.unlock' : 'zone.t.lock')}
                </button>
              </div>
            )}
          </>
        )}

        {phase === 'lobby' && (
          <>
            <fieldset>
              <legend className="font-bold mb-1.5">{t('zone.t.activity')}</legend>
              <div className="grid grid-cols-2 gap-2">
                {(['pairs', 'zones', 'show'] as const).map((x) => (
                  <button key={x} aria-pressed={x === activity} onClick={() => setActivity(x)} className={`p-3 rounded-2xl text-left ${x === 'show' ? 'col-span-2' : ''} ${pick(x === activity)}`}>
                    <Icon name={x === 'pairs' ? 'talk' : x === 'zones' ? 'table' : 'picture'} size={28} />
                    <b className="block mt-1.5">{t(x === 'pairs' ? 'zone.t.pairs' : x === 'zones' ? 'class.phase.zones' : 'class.phase.show')}</b>
                    <span className="block text-xs leading-snug">{t(`tc.sub.${x}`)}</span>
                  </button>
                ))}
              </div>
            </fieldset>
            {activity === 'pairs' && (
              <fieldset>
                <legend className="font-bold mb-1.5">{t('class.t.topic')}</legend>
                <div className="grid grid-cols-2 gap-1.5">
                  {TOPICS.map((x) => (
                    <button key={x.id} aria-pressed={x.id === topicId} onClick={() => setTopicId(x.id)} className={`min-h-11 px-2 rounded-xl text-sm font-bold text-left ${pick(x.id === topicId)}`}>
                      {x.icon} {x[lang]}
                    </button>
                  ))}
                </div>
              </fieldset>
            )}
            {activity === 'show' && (
              <fieldset>
                <legend className="font-bold mb-1.5">{t('sh.size')}</legend>
                <div className="grid grid-cols-2 gap-2">
                  {[false, true].map((x) => (
                    <button key={String(x)} aria-pressed={x === team} onClick={() => setTeam(x)} className={`p-3 rounded-2xl text-left ${pick(x === team)}`}>
                      <b className="block">{x ? '2:2' : '1:1'}</b>
                      <span className="block text-xs leading-snug">{t(x ? 'sh.size2' : 'sh.size1')}</span>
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
            </fieldset>
            {activity === 'zones' && <PictureSetup state={state} pupils={members.length} minutes={minutes} busy={!!busy} onControl={send} onAddPicture={p.onAddPicture} />}
          </>
        )}

        {phase === 'present' ? (
          <div>
            <p className="font-bold mb-1.5">{t('class.t.pick')}</p>
            <ul className="space-y-1.5">
              {byHand.map((m) => {
                const on = state.presenters.includes(m.uid);
                const deck = p.decks[m.uid] ?? [];
                const waiting = deck.filter((x) => x.status === 'pending').map((x) => x.id);
                return (
                  <li key={m.uid} className={`rounded-xl ${on ? 'bg-sun' : 'bg-ink/6'}`}>
                    <button
                      disabled={busy || (!on && state.presenters.length >= 4)}
                      aria-pressed={on}
                      onClick={() => send({ action: 'present', presenters: on ? state.presenters.filter((u) => u !== m.uid) : [...state.presenters, m.uid] })}
                      className="w-full min-h-14 p-1.5 pr-3 rounded-xl flex items-center gap-2.5 text-left disabled:opacity-50 hover:bg-ink/6"
                    >
                      {deck[0] ? <img src={deck[0].url} alt="" className="w-18 h-11 rounded-lg object-cover bg-white" /> : <span className="w-18 h-11 grid place-items-center overflow-hidden"><Face m={m} size={36} /></span>}
                      <span className="flex-1 min-w-0">
                        <span className="flex items-center gap-1.5"><b className="truncate">{m.name}</b> <CountryTag m={m} /></span>
                        <span className="text-xs text-ink/75">{deck.length ? t('tc.pages', { n: deck.length }) : t('tc.noPages')}</span>
                      </span>
                      {!!m.hand && <Icon name="hand" size={22} />}
                    </button>
                    {waiting.length > 0 && p.onApprove && (
                      <div className="flex items-center gap-2 px-2 pb-2 text-sm">
                        <span className="flex-1">{t('tc.waiting', { n: waiting.length })}</span>
                        <button onClick={() => p.onApprove?.(waiting)} className="min-h-10 px-3 rounded-lg font-bold bg-board text-white">{t('deck.approve', { name: m.name, n: waiting.length })}</button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        ) : phase === 'show' ? null : (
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

      {tab === 'tabRun' && (phase === 'present' || phase === 'lobby') && (
        <div className="shrink-0 p-3 border-t border-ink/10 space-y-2">
          {waiting && <button className={PRIMARY} disabled={busy} onClick={() => send({ action: 'lobby' })}>{t('lounge.t.open')}</button>}
          {phase === 'lobby' && activity === 'pairs' && (
            <>
              <button className={waiting ? PLAIN : PRIMARY} disabled={busy || members.length < 2} onClick={() => send({ action: 'round', topicId, minutes })}>
                {state.round ? t('class.t.startNext', { n: state.round + 1 }) : t('class.t.start')}
              </button>
              {members.length < 2 && <p className="text-sm text-center">{t('class.t.need2')}</p>}
            </>
          )}
          {phase === 'lobby' && activity === 'show' && (
            <>
              <button className={waiting ? PLAIN : PRIMARY} disabled={busy || members.length < need} onClick={() => send({ action: 'show', minutes: showMinutes, team })}>{t(team ? 'sh.startTeam' : 'sh.start')}</button>
              <p className="text-sm text-center">{members.length < need ? t(team ? 'sh.need4' : 'class.t.need2') : t('sh.readyN', { n: members.filter((m) => p.asks[m.uid]).length, total: members.length })}</p>
              {unchecked > 0 && <button className={`${PLAIN} text-intl`} onClick={() => setTab('tabShow')}>{t('sh.unchecked', { n: unchecked })}</button>}
            </>
          )}
          {waiting ? null : phase === 'lobby' ? (
            <button className={PLAIN} disabled={busy} onClick={() => send({ action: 'present', presenters: [] })}>{t('class.t.toStage')}</button>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <button className={PLAIN} disabled={busy || !state.presenters.length} onClick={() => send({ action: 'present', presenters: [] })}>{t('class.t.clearStage')}</button>
              <button className={PLAIN} disabled={busy} onClick={() => send({ action: 'lobby' })}>{t('class.t.toLobby')}</button>
            </div>
          )}
        </div>
      )}
      {tab === 'tabRun' && running && (
        <div className="shrink-0 p-3 border-t border-ink/10">
          <button className={PLAIN} disabled={busy} onClick={() => send({ action: 'present', presenters: [] })}>{t('class.t.toStage')}</button>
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
              const table = room && 'table' in room ? (room.table as number) : undefined;
              const where = room ? (table === undefined ? t('tc.room', { n: i + 1 }) : t('zone.table', { n: table + 1 }))
                : running ? t('tc.away')
                : state.presenters.includes(m.uid) && phase === 'present' ? t('tc.stage')
                : t('tc.here');
              return (
                <li key={m.uid} className="flex items-center gap-2.5 py-1.5">
                  <Face m={m} size={36} />
                  <span className="flex-1 min-w-0">
                    <span className="flex items-center gap-1.5"><b className="truncate">{m.name}</b> <CountryTag m={m} /></span>
                    <span className="text-xs text-ink/75">{where}{!!p.decks[m.uid]?.length && ` · ${t('tc.pages', { n: p.decks[m.uid].length })}`}</span>
                  </span>
                  {!!m.hand && <span className="rounded-full bg-intl text-white p-1.5"><Icon name="hand" size={18} /></span>}
                  {room && <button onClick={() => p.onVisit?.(room.id)} className="min-h-10 px-3 rounded-lg text-sm font-bold bg-ink/8 hover:bg-ink/15 whitespace-nowrap">{t('class.t.visit')}</button>}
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
            pupils={members.length}
            lonelyKey={lonelyUids.join()}
            busy={!!busy}
            onAsk={p.onAsk}
            onControl={p.onControl}
          />
        </div>
      )}
    </aside>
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
