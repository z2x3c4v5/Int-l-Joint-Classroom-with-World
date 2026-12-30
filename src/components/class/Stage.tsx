import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Member } from '../../lib/classMode';
import { MAX_PAGES, visiblePages, type DeckPage, type DeckStep } from '../../lib/deck';
import { useI18n, type StringKey } from '../../lib/i18n';
import Icon from '../Icon';
import { Crowd, PersonTile, Video, type PersonMedia } from './People';
import type { DeckAi } from '../../hooks/useShow';

/**
 * Show time, the same picture for everybody: the slides take the room, faces
 * stand to the right of them (below on an upright phone) and never on top.
 */
export default function Stage({
  presenters, members, myUid, now, media, teacherUid, share, decks, onPage,
}: {
  presenters: string[];
  members: Member[];
  myUid: string;
  now: number;
  media: Record<string, PersonMedia>;
  teacherUid: string;
  share: { name: string; videoEl: HTMLVideoElement } | null;
  decks: Record<string, DeckPage[]>;
  onPage: (page: number) => void;
}) {
  const { t } = useI18n();
  const [big, setBig] = useState(false);
  const byId = (uid: string) => members.find((m) => m.uid === uid);
  const owner = presenters.find((u) => visiblePages(decks[u]).length);
  const pages = owner ? visiblePages(decks[owner]) : [];
  const page = Math.min(pages.length - 1, Math.max(0, byId(owner ?? '')?.page ?? 0));
  const mine = !!owner && owner === myUid && !share;
  const hasSlides = !!share || pages.length > 0;

  const tile = (uid: string, className = '') => (
    <PersonTile key={uid} member={byId(uid)} name={byId(uid)?.name ?? t('class.away')} media={media[uid]} isMe={uid === myUid} className={className} />
  );
  const teacher = teacherUid && media[teacherUid] ? <PersonTile key="teacher" name={t('class.teacher')} media={media[teacherUid]} /> : null;
  const audience = members.filter((m) => !presenters.includes(m.uid));

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-2 px-2 sm:px-4 pb-1">
      <div className={`flex-1 min-h-0 ${hasSlides || (presenters.length && teacher) ? `gc-split ${big ? 'gc-split-big' : ''}` : 'grid'}`}>
        {hasSlides ? (
          <SlideView pages={pages} page={page} mine={mine} onPage={onPage} share={share?.videoEl}>
            <button hidden={mine} onClick={() => setBig(!big)} aria-pressed={big} aria-label={t(big ? 'deck.small' : 'deck.big')} title={t(big ? 'deck.small' : 'deck.big')} className="absolute right-2 bottom-2 w-11 h-11 rounded-full bg-ink/80 text-white grid place-items-center">
              <Icon name={big ? 'shrink' : 'grow'} size={20} />
            </button>
          </SlideView>
        ) : presenters.length ? (
          <div className={`min-h-0 min-w-0 grid gap-2 sm:gap-3 auto-rows-fr ${presenters.length > 1 ? 'grid-cols-2' : ''}`} style={{ gridArea: 'main' }}>
            {presenters.map((u) => tile(u, 'gc-rise'))}
          </div>
        ) : (
          <div className="relative grid min-h-0">
            {teacher ?? <div className="rounded-2xl bg-board-deep" />}
            <div className="absolute inset-x-0 top-0 p-4 sm:p-6 text-center text-white bg-linear-to-b from-ink/80 to-transparent rounded-t-2xl">
              <p className="text-2xl sm:text-4xl font-extrabold text-balance">{t('class.nextUp')}</p>
              <p className="sm:text-lg">{t('class.wantStage')}</p>
            </div>
          </div>
        )}
        {(hasSlides || (presenters.length > 0 && teacher)) && (
          <div className="gc-cams" style={{ gridArea: 'cams' }}>
            {hasSlides && presenters.map((u) => tile(u))}
            {teacher}
          </div>
        )}
      </div>
      {!big && (
        <div className="shrink-0 short:hidden">
          <Crowd members={audience} myUid={myUid} now={now} line />
        </div>
      )}
    </div>
  );
}

/** One slide, as large as there is room; its owner also gets the arrows. */
export function SlideView({ pages, page, mine, onPage, share, low, children }: {
  pages: DeckPage[];
  page: number;
  mine: boolean;
  onPage: (page: number) => void;
  share?: HTMLVideoElement;
  /** A low, wide box: arrows always beside the slide. */
  low?: boolean;
  children?: ReactNode;
}) {
  const { t } = useI18n();
  const turn = (d: number) => {
    const next = Math.min(pages.length - 1, Math.max(0, page + d));
    if (next !== page) onPage(next);
  };
  useEffect(() => {
    if (!mine) return;
    const key = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      if (e.key === 'ArrowRight') turn(1);
      if (e.key === 'ArrowLeft') turn(-1);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });
  // Load the next page early, so turning it is instant on slow lines too.
  const next = pages[page + 1]?.url;
  useEffect(() => {
    if (next) new Image().src = next;
  }, [next]);
  return (
    <figure data-slide className="relative min-w-0 min-h-0 bg-white rounded-2xl overflow-hidden" style={{ gridArea: 'main' }}>
      {share ? (
        <Video el={share} fit="contain" />
      ) : (
        <img key={pages[page].id} src={pages[page].url} alt={t('deck.page', { n: page + 1, total: pages.length })} className={`gc-slide absolute inset-0 w-full h-full object-contain ${mine && pages.length > 1 ? (low ? 'px-14 wide:px-18' : 'pb-18 wide:pb-0 wide:px-18') : ''}`} />
      )}
      {mine && page > 0 && <Turn label={t('deck.prev')} side="left" low={low} onClick={() => turn(-1)} />}
      {mine && page < pages.length - 1 && <Turn label={t('deck.next')} side="right" low={low} onClick={() => turn(1)} />}
      {!share && pages.length > 1 && (
        <span className={`absolute ${low ? 'left-2 bottom-2' : 'left-1/2 -translate-x-1/2 wide:left-2 wide:translate-x-0 bottom-3'} bg-ink/80 text-white rounded-full px-3 py-1 text-sm font-bold tabular-nums`}>{page + 1} / {pages.length}</span>
      )}
      {children}
    </figure>
  );
}

function Turn({ label, side, low, onClick }: { label: string; side: 'left' | 'right'; low?: boolean; onClick: () => void }) {
  return (
    <button onClick={onClick} aria-label={label} title={label} className={`absolute ${low ? 'bottom-1/2 translate-y-1/2 w-11 h-11 wide:w-14 wide:h-14' : 'bottom-2 wide:bottom-1/2 wide:translate-y-1/2 w-14 h-14'} ${side === 'left' ? 'left-2 rotate-180' : 'right-2'} rounded-full bg-sun text-ink grid place-items-center shadow-lg active:scale-95`}>
      <Icon name="next" size={28} />
    </button>
  );
}

/* ─────────────  my presentation  ───────────── */

export function DeckDialog({ pages, ai, onAdd, onRemove, onClose }: {
  pages: DeckPage[];
  ai?: DeckAi;
  onAdd: (files: File[], onStep: (s: DeckStep) => void) => Promise<void>;
  onRemove: (id: string) => Promise<void>;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const ref = useRef<HTMLDialogElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState<DeckStep | null>(null);
  const [error, setError] = useState<StringKey | null>(null);
  const [shown, setShown] = useState('');
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);

  async function run(job: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await job();
    } catch (err) {
      console.error(err);
      setError(err instanceof Error && err.message === 'type' ? 'deck.errType' : 'deck.errUpload');
    } finally {
      setBusy(false);
      setStep(null);
    }
  }

  const at = Math.max(0, pages.findIndex((p) => p.id === shown));
  const page = pages[at];
  const waiting = pages.filter((p) => p.status === 'pending').length;
  const refused = pages.filter((p) => p.status === 'rejected').length;
  const status = error ? t(error)
    : step ? t(step.kind === 'pdf' ? 'deck.stepPdf' : 'deck.stepUpload', { n: step.n, total: step.total })
    : busy ? t('class.uploading')
    : !pages.length ? t('deck.how')
    : waiting ? t('deck.stepCheck', { n: waiting })
    : refused ? t('deck.refused', { n: refused })
    : t('deck.ready', { n: pages.length });

  return (
    <dialog
      ref={ref}
      aria-label={t('deck.title')}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="m-auto w-[min(64rem,calc(100vw-1.5rem))] max-w-none max-h-[92dvh] rounded-3xl p-4 sm:p-6 bg-white text-ink backdrop:bg-ink/60"
    >
      <div className="flex items-center gap-3">
        <h2 className="flex-1 text-2xl font-extrabold">{t('deck.title')}</h2>
        <button onClick={onClose} className="h-12 px-4 rounded-xl font-bold bg-ink/8 hover:bg-ink/15">{t('common.close')}</button>
      </div>
      <p role="status" className={`mt-3 rounded-xl px-4 py-2.5 font-bold ${error || refused ? 'bg-intl text-white' : step || busy || waiting ? 'bg-sun' : 'bg-floor'}`}>{status}</p>
      {ai && !step && !error && (
        <p role="status" className="mt-2 rounded-xl bg-floor px-4 py-2.5 font-bold flex items-center gap-2"><Icon name="spark" size={20} /> {t(`deck.ai.${ai}`)}</p>
      )}
      {step && (
        <div className="mt-2 h-2.5 rounded-full bg-ink/12 overflow-hidden">
          <div className="h-full bg-board rounded-full transition-[width]" style={{ width: `${(step.n / step.total) * 100}%` }} />
        </div>
      )}
      <div className="mt-4 grid gap-4 wide:grid-cols-[minmax(0,1fr)_15rem]">
        {page ? (
          <figure className="min-w-0">
            <div className="relative bg-board rounded-2xl p-2">
              <img key={page.id} src={page.url} alt={t('deck.preview', { n: at + 1 })} className="gc-slide w-full h-[38dvh] object-contain bg-white rounded-xl pb-16 wide:pb-0 wide:px-18" />
              {at > 0 && <Turn label={t('deck.seePrev')} side="left" onClick={() => setShown(pages[at - 1].id)} />}
              {at < pages.length - 1 && <Turn label={t('deck.seeNext')} side="right" onClick={() => setShown(pages[at + 1].id)} />}
            </div>
            <figcaption className="mt-2 flex items-center gap-3 text-sm">
              <span className="flex-1">{t('deck.seen')}</span>
              <button disabled={busy} onClick={() => void run(() => onRemove(page.id))} className="min-h-11 px-3 rounded-lg font-bold bg-ink/8 hover:bg-ink/15 disabled:opacity-50">{t('deck.remove', { n: at + 1 })}</button>
            </figcaption>
          </figure>
        ) : (
          <ol className="grid sm:grid-cols-3 gap-3">
            {(['deck.go1', 'deck.go2', 'deck.go3'] as const).map((k, i) => (
              <li key={k} className="rounded-2xl bg-floor p-4 font-bold"><span className="block text-3xl font-extrabold text-board">{i + 1}</span>{t(k)}</li>
            ))}
          </ol>
        )}
        <div className="min-w-0 flex flex-col gap-2">
          <p className="font-bold text-sm">{t('deck.private')}</p>
          {pages.length < MAX_PAGES && (
            <button disabled={busy} onClick={() => file.current?.click()} className="min-h-14 shrink-0 rounded-xl bg-board text-white font-extrabold flex items-center justify-center gap-2 hover:bg-board-deep disabled:opacity-60">
              <Icon name="picture" size={24} /> {t('deck.add')}
            </button>
          )}
          <ul className="flex wide:grid wide:grid-cols-2 gap-2 overflow-auto wide:max-h-[34dvh] p-1">
            {pages.map((p, i) => (
              <li key={p.id} className="shrink-0 w-28 wide:w-auto">
                <button onClick={() => setShown(p.id)} aria-pressed={p === page} aria-label={t('deck.page', { n: i + 1, total: pages.length })} className={`relative block w-full rounded-lg overflow-hidden ring-3 ${p === page ? 'ring-board' : 'ring-ink/10'}`}>
                  <img src={p.url} alt="" className={`w-full aspect-video object-cover ${p.status === 'approved' ? '' : 'opacity-50'}`} />
                  <span className={`absolute left-1 bottom-1 rounded-full px-2 text-xs leading-5 font-bold ${p.status === 'approved' ? 'bg-ink text-white' : p.status === 'rejected' ? 'bg-intl text-white' : 'bg-sun'}`}>
                    {i + 1}{p.status !== 'approved' && ` ${t(p.status === 'pending' ? 'deck.wait' : 'deck.no')}`}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <input
        ref={file}
        type="file"
        accept="image/*,application/pdf"
        multiple
        hidden
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = '';
          if (files.length) void run(() => onAdd(files, setStep));
        }}
      />
    </dialog>
  );
}
