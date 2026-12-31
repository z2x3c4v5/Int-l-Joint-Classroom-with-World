import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { ClassViewProps } from './ClassView';
import { CountryTag, Face } from './People';
import { STICKER_ICON } from './ShowRoom';
import Icon from '../Icon';
import { clock, type ClassPhase } from '../../lib/classMode';
import { deckKey } from '../../lib/deck';
import { useI18n } from '../../lib/i18n';
import { ASKS_MAX, BASIC_ASKS, CHECKS, STICKERS, type AskCard, type Checks, type Line, type ReportRow } from '../../../functions/src/show';

const PLAIN = 'min-h-11 px-4 py-2 rounded-xl font-bold bg-ink/8 hover:bg-ink/15 disabled:opacity-40';
const BLUE = 'min-h-11 px-4 py-2 rounded-xl font-extrabold bg-board text-white hover:bg-board-deep disabled:opacity-40';

interface Draft { cards: AskCard[]; about: string; key: string }
interface Saved { drafts: Record<string, Draft>; texts: Record<string, string>; sent: Record<string, string> }

/**
 * The teacher's side of pair presentations: questions before, notes during,
 * feedback after. Questions are written by the AI as soon as slides are up; the
 * teacher only changes what they want to. Feedback is always sent by the teacher.
 */
export default function ShowTeacher(p: ClassViewProps & { phase: ClassPhase }) {
  const { t } = useI18n();
  const store = `gc.show.${p.code}`;
  // A reload must not cost another round of AI drafts.
  const [saved, setSaved] = useState<Saved>(() => {
    try {
      return JSON.parse(sessionStorage.getItem(store) ?? '') as Saved;
    } catch {
      return { drafts: {}, texts: {}, sent: {} };
    }
  });
  useEffect(() => {
    try {
      sessionStorage.setItem(store, JSON.stringify(saved));
    } catch {
      /* storage blocked */
    }
  }, [store, saved]);
  const [open, setOpen] = useState<string | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [checks, setChecks] = useState<Record<string, Checks>>({});

  const people = p.members.map((m) => {
    const pages = (p.decks[m.uid] ?? []).filter((x) => x.status !== 'rejected');
    const pending = pages.filter((x) => x.status === 'pending').map((x) => x.id);
    const ok = p.asks[m.uid];
    const state = !pages.length ? 'none' : pending.length ? 'check' : ok?.key === deckKey(pages) ? 'ready' : p.reads?.[m.uid]?.key === deckKey(pages) && p.reads[m.uid].state === 'failed' ? 'basic' : 'todo';
    return { m, pages, pending, state } as const;
  });
  const withDeck = people.filter((x) => x.pages.length);
  const without = people.length - withDeck.length;
  const current = withDeck.find((x) => x.m.uid === open);
  const after = withDeck.slice(withDeck.findIndex((x) => x.m.uid === open) + 1).find((x) => x.pages.length);
  const tone = { check: 'bg-intl text-white', ready: 'bg-floor', basic: 'bg-ink/10', todo: 'bg-ink/10', none: '' };
  const visited = p.phase === 'show' ? p.state.groups.find((g) => g.id === p.visiting)?.uids ?? [] : [];

  function check(uid: string, c: Checks) {
    setChecks((all) => ({ ...all, [uid]: c }));
    void p.onControl?.({ action: 'check', uid, checks: c });
  }

  return (
    <div className="space-y-5">
      {visited.length > 0 && (
        <section>
          <h2 className="font-extrabold mb-1.5">{t('sh.checkTitle')}</h2>
          {visited.map((u) => {
            const m = p.members.find((x) => x.uid === u);
            return m && (
              <div key={u} className="rounded-2xl bg-ink/6 p-3 mb-2">
                <p className="font-bold mb-1.5">{m.name}</p>
                <CheckRow value={checks[u] ?? {}} onChange={(c) => check(u, c)} />
              </div>
            );
          })}
        </section>
      )}
      <section>
        <h2 className="font-extrabold">{t('sh.asks')}</h2>
        <p className="text-sm text-ink/75 mb-2">{t('sh.asksSub')}</p>
        {!withDeck.length && <p className="rounded-xl bg-ink/6 p-3 text-sm">{t('sh.noDecks')}</p>}
        <ul className="space-y-1.5">
          {withDeck.map(({ m, pages, state }) => (
            <li key={m.uid}>
              <button onClick={() => setOpen(m.uid)} className="w-full min-h-14 p-1.5 pr-3 rounded-xl bg-ink/6 hover:bg-ink/12 flex items-center gap-2.5 text-left">
                <img src={pages[0].url} alt="" className="w-18 h-11 rounded-lg object-cover bg-white" />
                <span className="flex-1 min-w-0">
                  <span className="flex items-center gap-1.5"><b className="truncate">{m.name}</b> <CountryTag m={m} /></span>
                  <span className="text-xs text-ink/75">{t('tc.pages', { n: pages.length })}</span>
                </span>
                <span className={`rounded-full px-2.5 py-0.5 text-sm font-bold whitespace-nowrap ${tone[state]}`}>{t(`sh.s.${state as 'todo'}`)}</span>
              </button>
            </li>
          ))}
        </ul>
        {without > 0 && withDeck.length > 0 && <p className="mt-1.5 text-sm text-ink/75">{t('sh.without', { n: without })} {people.filter((x) => !x.pages.length).map((x) => x.m.name).join(', ')}</p>}
      </section>
      <section>
        <h2 className="font-extrabold">{t('sh.reports')}</h2>
        <p className="text-sm text-ink/75 mb-2">{t('sh.reportsSub')}</p>
        <button className={`${BLUE} w-full`} onClick={() => setReportOpen(true)}>{t('sh.openReports')}</button>
      </section>

      {current && (
        <AsksDialog
          key={current.m.uid}
          name={current.m.name}
          urls={current.pages.map((x) => x.url)}
          state={current.state}
          draft={saved.drafts[current.m.uid] ?? (p.asks[current.m.uid] && { ...p.asks[current.m.uid], about: '' })}
          sum={current.state === 'ready' ? p.asks[current.m.uid]?.sum : null}
          busy={!!p.busy}
          onSafe={async () => {
            if (current.pending.length) await p.onApprove?.(current.pending);
          }}
          onAnalyze={async () => {
            const d = await p.onAnalyze!(current.m.uid);
            const key = deckKey(current.pages);
            setSaved((s) => ({ ...s, drafts: { ...s.drafts, [current.m.uid]: { cards: d.asks, about: d.about, key } } }));
          }}
          onDraft={(cards) => setSaved((s) => ({ ...s, drafts: { ...s.drafts, [current.m.uid]: { about: s.drafts[current.m.uid]?.about ?? '', cards, key: deckKey(current.pages) } } }))}
          onApprove={async (cards, about) => {
            if (!(await p.onControl?.({ action: 'cards', uid: current.m.uid, cards, about, key: deckKey(current.pages) }))) return false;
            setSaved(({ drafts: { [current.m.uid]: _done, ...drafts }, ...s }) => ({ ...s, drafts }));
            setOpen(after?.m.uid ?? null);
            return true;
          }}
          more={!!after}
          onClose={() => setOpen(null)}
        />
      )}
      {reportOpen && (
        <ReportDialog
          {...p}
          texts={saved.texts}
          sent={saved.sent}
          checks={checks}
          onCheck={check}
          onTexts={(texts) => setSaved((s) => ({ ...s, texts: { ...s.texts, ...texts } }))}
          onSent={(uid, text) => setSaved((s) => ({ ...s, sent: { ...s.sent, [uid]: text } }))}
          onClose={() => setReportOpen(false)}
        />
      )}
    </div>
  );
}

function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const { t } = useI18n();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="m-auto w-[min(70rem,calc(100vw-1.5rem))] max-w-none max-h-[92dvh] rounded-3xl p-4 sm:p-6 bg-white text-ink backdrop:bg-ink/60"
    >
      <div className="flex items-center gap-3 mb-4">
        <h2 className="flex-1 text-2xl font-extrabold">{title}</h2>
        <button onClick={onClose} className="h-12 px-4 rounded-xl font-bold bg-ink/8 hover:bg-ink/15">{t('common.close')}</button>
      </div>
      {children}
    </dialog>
  );
}

const EMPTY: AskCard = { q: '', answer: '', ko: '' };

function AsksDialog({ name, urls, state, draft, sum, busy, onSafe, onAnalyze, onDraft, onApprove, more, onClose }: {
  name: string;
  urls: string[];
  state: string;
  draft?: Draft;
  sum?: Line | null;
  busy: boolean;
  /** The teacher has checked the slides: the class may see them. */
  onSafe: () => Promise<void>;
  onAnalyze: () => Promise<void>;
  onDraft: (cards: AskCard[]) => void;
  onApprove: (cards: AskCard[], about: string) => Promise<boolean>;
  more: boolean;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const [asking, setAsking] = useState(false);
  const [failed, setFailed] = useState(false);
  const cards = draft ? Array.from({ length: ASKS_MAX }, (_, i) => draft.cards[i] ?? EMPTY) : null;
  const edit = (i: number, x: Partial<AskCard>) => onDraft(cards!.map((c, k) => (k === i ? { ...c, ...x } : c)));

  async function analyze() {
    setAsking(true);
    setFailed(false);
    try {
      await onAnalyze();
    } catch (err) {
      console.error(err);
      setFailed(true);
    } finally {
      setAsking(false);
    }
  }
  const field = 'w-full min-h-11 px-3 rounded-lg border-2 border-ink/20 focus:border-board outline-none text-base';

  return (
    <Dialog title={t('sh.asksOf', { name })} onClose={onClose}>
      <div className="grid gap-5 md:grid-cols-2">
        <div>
          <ul className="grid grid-cols-2 gap-2">
            {urls.map((u, i) => (
              <li key={u} className={i === 0 ? 'col-span-2' : ''}><img src={u} alt={t('deck.page', { n: i + 1, total: urls.length })} className="w-full aspect-video object-contain rounded-xl bg-floor" /></li>
            ))}
          </ul>
        </div>
        <div className="space-y-3">
          {state === 'check' && (
            <div className="rounded-2xl bg-intl text-white p-4 space-y-3">
              <p className="font-bold">{t('sh.safe')}</p>
              <button className={PLAIN.replace('bg-ink/8 hover:bg-ink/15', 'bg-white text-ink')} disabled={asking} onClick={() => void onSafe()}>{t('sh.safeOk')}</button>
            </div>
          )}
          {state !== 'check' && <div className="rounded-2xl bg-floor p-4 space-y-3">
            <p className="font-bold">{t(state === 'ready' ? 'sh.autoReady' : state === 'basic' ? 'sh.autoFailed' : 'sh.autoWait')}</p>
            <div className="flex flex-wrap gap-2">
              <button className={`${BLUE} flex items-center gap-2`} disabled={asking} onClick={() => void analyze()}>
                <Icon name="spark" size={20} /> {t(asking ? 'sh.analyzing' : cards ? 'sh.again' : 'sh.analyze')}
              </button>
              {!cards && <button className={`${PLAIN} bg-white`} disabled={asking} onClick={() => onDraft(BASIC_ASKS)}>{t('sh.byHand')}</button>}
            </div>
            <p role="status" className="text-sm empty:hidden">{failed ? <b className="text-intl">{t('ai.failed')}</b> : asking ? t('sh.takes') : ''}</p>
          </div>}
          {sum && <p className="rounded-2xl bg-sun/35 p-3 leading-snug"><b className="block text-sm">{t('show.about')}</b>{sum.ko}<span lang="en" className="block text-sm">{sum.en}</span></p>}
          {cards && (
            <>
              <ol className="space-y-3">
                {cards.map((c, i) => (
                  <li key={i} className="rounded-2xl bg-ink/6 p-3 space-y-1.5">
                    <b className="block text-sm">{t('sh.fq', { n: i + 1 })}</b>
                    <input lang="en" aria-label={t('sh.fq', { n: i + 1 })} placeholder="What do you …?" maxLength={140} value={c.q} onChange={(e) => edit(i, { q: e.target.value })} className={`${field} font-bold`} />
                    <input aria-label={t('sh.fko', { n: i + 1 })} placeholder={t('sh.fkoPh')} maxLength={80} value={c.ko} onChange={(e) => edit(i, { ko: e.target.value })} className={field} />
                      <label className="block text-xs font-bold">{t('sh.fanswer')}<input lang="en" maxLength={100} value={c.answer} onChange={(e) => edit(i, { answer: e.target.value })} className={`${field} font-normal`} /></label>
                  </li>
                ))}
              </ol>
              <button className="w-full min-h-13 rounded-xl text-lg font-extrabold bg-sun disabled:opacity-40" disabled={busy || asking || !cards.some((c) => c.q.trim())} onClick={() => void onApprove(cards.filter((c) => c.q.trim()), draft!.about)}>
                {t(more ? 'sh.approveNext' : 'sh.approve')}
              </button>
            </>
          )}
        </div>
      </div>
    </Dialog>
  );
}

function CheckRow({ value, onChange }: { value: Checks; onChange: (c: Checks) => void }) {
  const { t } = useI18n();
  return (
    <div className="space-y-1">
      {CHECKS.map((k) => (
        <div key={k} role="group" aria-label={t(`sh.c.${k}`)} className="flex items-center gap-1">
          <span className="w-14 text-sm font-bold">{t(`sh.c.${k}`)}</span>
          {([1, 2, 3] as const).map((n) => (
            <button
              key={n}
              aria-pressed={value[k] === n}
              onClick={() => {
                const { [k]: old, ...rest } = value;
                onChange(old === n ? rest : { ...value, [k]: n });
              }}
              className={`flex-1 min-h-10 rounded-lg text-sm font-bold ${value[k] === n ? 'bg-board text-white' : 'bg-white hover:bg-floor'}`}
            >
              {t(`sh.v${n}`)}
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}

function ReportDialog(p: ClassViewProps & {
  phase: ClassPhase;
  texts: Record<string, string>;
  sent: Record<string, string>;
  checks: Record<string, Checks>;
  onCheck: (uid: string, c: Checks) => void;
  onTexts: (texts: Record<string, string>) => void;
  onSent: (uid: string, text: string) => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const [rows, setRows] = useState<ReportRow[] | null>(null);
  const [writing, setWriting] = useState(false);
  const [note, setNote] = useState<'ai.failed' | 'sh.someBasic' | null>(null);
  const load = async () => {
    try {
      setRows((await p.onReport!()).rows);
    } catch (err) {
      console.error(err);
      setRows((r) => r ?? []);
      setNote('ai.failed');
    }
  };
  // Drafts for everyone are written without asking, once the talks are over.
  const drafted = useRef(false);
  useEffect(() => {
    if (drafted.current || !rows?.length || p.phase === 'show') return;
    drafted.current = true;
    if (rows.some((r) => !p.texts[r.uid]?.trim())) void write();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows]);
  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function write() {
    setWriting(true);
    setNote(null);
    try {
      const { reviews, aiFailed } = await p.onReviews!();
      // What the teacher has already written or sent stays.
      p.onTexts(Object.fromEntries(Object.entries(reviews).filter(([u]) => !p.texts[u]?.trim())));
      if (aiFailed) setNote('sh.someBasic');
    } catch (err) {
      console.error(err);
      setNote('ai.failed');
    } finally {
      setWriting(false);
    }
  }
  async function send(uid: string) {
    const text = (p.texts[uid] ?? '').trim();
    if (await p.onControl?.({ action: 'review', uid, text })) p.onSent(uid, text);
  }

  const unsent = (rows ?? []).filter((r) => p.texts[r.uid]?.trim() && p.sent[r.uid] !== p.texts[r.uid].trim());

  return (
    <Dialog title={t('sh.reports')} onClose={p.onClose}>
      {!rows ? <p>{t('ai.thinking')}</p> : !rows.length ? <p className="rounded-xl bg-floor p-4 font-bold">{t('sh.noRows')}</p> : (
        <>
          <div className="flex flex-wrap items-center gap-3 mb-4">
            <button className={`${PLAIN} flex items-center gap-2`} disabled={writing} onClick={() => void write()}><Icon name="spark" size={20} /> {t(writing ? 'sh.writing' : 'sh.write')}</button>
            <button className={BLUE} disabled={writing || p.busy || !unsent.length} onClick={() => void Promise.all(unsent.map((r) => send(r.uid)))}>{t('sh.sendAll', { n: unsent.length })}</button>
            <button className={PLAIN} onClick={() => void load()}>{t('sh.reload')}</button>
            <p role="status" className="text-sm flex-1 min-w-48">{note ? <b className="text-intl">{t(note)}</b> : t('sh.limits')}</p>
          </div>
          <ul className="space-y-3">
            {rows.map((r) => {
              const m = p.members.find((x) => x.uid === r.uid);
              const text = p.texts[r.uid] ?? '';
              const sent = !!text.trim() && p.sent[r.uid] === text.trim();
              return (
                <li key={r.uid} className="rounded-2xl bg-ink/6 p-3 sm:p-4 grid gap-3 md:grid-cols-[13rem_15rem_1fr]">
                  <div>
                    <p className="flex items-center gap-2 text-lg">{m && <Face m={m} size={36} />}<b className="truncate">{r.name}</b>{m && <CountryTag m={m} />}</p>
                    <p className="text-sm mt-1">{t('sh.said', { t: clock(r.said * 1000) })}</p>
                    <p className="text-sm">{t('sh.askedN', { own: r.own, read: r.read })}</p>
                    <p className="flex gap-3 mt-1">
                      {STICKERS.map((s) => <span key={s} title={t(`show.st.${s}`)} aria-label={`${t(`show.st.${s}`)} ${r.stickers[s]}`} className="flex items-center gap-1 text-sm font-bold"><Icon name={STICKER_ICON[s]} size={18} /> {r.stickers[s]}</span>)}
                    </p>
                  </div>
                  <CheckRow value={p.checks[r.uid] ?? r.checks} onChange={(c) => p.onCheck(r.uid, c)} />
                  <div className="flex flex-col gap-2">
                    <textarea aria-label={t('sh.textOf', { name: r.name })} placeholder={t('sh.textPh')} rows={3} maxLength={400} value={text} onChange={(e) => p.onTexts({ [r.uid]: e.target.value })} className="flex-1 w-full p-3 rounded-lg border-2 border-ink/20 focus:border-board outline-none text-base bg-white" />
                    <button className={`${sent ? PLAIN : BLUE} self-end`} disabled={!text.trim() || sent || p.busy} onClick={() => void send(r.uid)}>{t(sent ? 'sh.sent' : 'sh.send')}</button>
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </Dialog>
  );
}
