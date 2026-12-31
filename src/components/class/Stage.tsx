import { useEffect, useRef, useState, type ReactNode } from 'react';
import { MAX_PAGES, type DeckPage, type DeckStep } from '../../lib/deck';
import { useI18n, type StringKey } from '../../lib/i18n';
import { sayOn } from '../../../functions/src/show';
import Icon from '../Icon';
import { Video } from './People';
import type { ApprovedAsks, DeckAi } from '../../hooks/useShow';
import { Listen } from './Speak';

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
  const [big, setBig] = useState(false);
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
      {!share && (
        <button onClick={() => setBig(true)} aria-label={t('deck.big')} title={t('deck.big')} className="absolute bottom-2 right-2 w-11 h-11 max-sm:w-9 max-sm:h-9 short:w-9 short:h-9 rounded-full bg-white/90 text-ink grid place-items-center shadow-md active:scale-95"><Icon name="zoom" size={20} /></button>
      )}
      {big && !share && <Big url={pages[page].url} onClose={() => setBig(false)} />}
      {children}
    </figure>
  );
}

/** One slide can hold a lot of small writing: as large as the screen, to be moved with a finger. */
function Big({ url, onClose }: { url: string; onClose: () => void }) {
  const { t } = useI18n();
  const ref = useRef<HTMLDialogElement>(null);
  const [width, setWidth] = useState('100%');
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog ref={ref} aria-label={t('deck.big')} onCancel={(e) => { e.preventDefault(); onClose(); }} className="m-0 w-screen h-dvh max-w-none max-h-none bg-white overflow-auto backdrop:bg-ink/60">
      {/* Fills the screen both ways; what does not fit is a swipe away. */}
      <img
        src={url}
        alt=""
        onLoad={({ currentTarget: i }) => setWidth(`max(100vw, min(250vw, ${(100 * i.naturalWidth) / Math.max(1, i.naturalHeight)}dvh))`)}
        onClick={onClose}
        className="block max-w-none h-auto"
        style={{ width }}
      />
      <button onClick={onClose} className="fixed right-3 bottom-3 min-h-12 px-5 rounded-xl font-extrabold bg-sun shadow-lg">{t('common.close')}</button>
    </dialog>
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

export function DeckDialog({ pages, ai, made, onAdd, onRemove, onClose }: {
  pages: DeckPage[];
  ai?: DeckAi;
  /** What the AI made of these slides: what to say, and what the partner may ask. */
  made?: ApprovedAsks;
  onAdd: (files: File[], onStep: (s: DeckStep) => void) => Promise<void>;
  onRemove: (id: string) => Promise<void>;
  onClose: () => void;
}) {
  const { t, lang } = useI18n();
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
    : t(pages.length > 1 ? 'deck.ready' : 'deck.ready1', { n: pages.length });

  return (
    <dialog
      ref={ref}
      aria-label={t('deck.title')}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="m-auto w-[min(64rem,calc(100vw-1.5rem))] max-w-none max-h-[92dvh] rounded-3xl p-4 sm:p-6 bg-white text-ink backdrop:bg-ink/60 open:flex flex-col"
    >
      <div className="flex items-center gap-3">
        <h2 className="flex-1 text-2xl font-extrabold">{t('deck.title')}</h2>
        <button onClick={onClose} className="h-12 px-4 rounded-xl font-bold bg-ink/8 hover:bg-ink/15">{t('common.close')}</button>
      </div>
      <p role="status" className={`mt-3 rounded-xl px-4 py-2.5 font-bold ${error || refused ? 'bg-intl text-white' : step || busy || waiting ? 'bg-sun' : 'bg-floor'}`}>{status}</p>
      {ai && !step && !error && (
        <p role="status" className="mt-2 rounded-xl bg-floor px-4 py-2.5 font-bold flex items-center gap-2"><Icon name="spark" size={20} /> {t(`deck.ai.${ai}`)}</p>
      )}
      {ai === 'ready' && !step && !!made?.cards.length && (
        <ol aria-label={t('deck.asks')} className="shrink-0 mt-2 grid gap-2 wide:grid-cols-2 order-last">
          <li className="font-extrabold text-lg wide:col-span-2">{t('deck.asks')}</li>
          {made.cards.map((c) => (
            <li key={c.q} className="rounded-xl bg-sun/35 px-3 py-2 leading-snug">
              <div className="flex items-start gap-2"><b lang="en" className="flex-1">{c.q}</b><Listen en={c.q} small /></div>
              {lang === 'ko' && <span className="block text-sm text-ink/75">{c.ko}</span>}
              {c.answer && <span lang="en" className="block mt-1 text-sm font-bold text-board">→ {c.answer}</span>}
            </li>
          ))}
        </ol>
      )}
      {step && (
        <div className="mt-2 h-2.5 rounded-full bg-ink/12 overflow-hidden">
          <div className="h-full bg-board rounded-full transition-[width]" style={{ width: `${(step.n / step.total) * 100}%` }} />
        </div>
      )}
      <div className="shrink-0 mt-4 grid gap-4 wide:grid-cols-[minmax(0,1fr)_15rem]">
        {page ? (
          <figure className="min-w-0">
            <div className="relative bg-board rounded-2xl p-2">
              <img key={page.id} src={page.url} alt={t('deck.preview', { n: at + 1 })} className="gc-slide w-full h-[38dvh] object-contain bg-white rounded-xl pb-16 wide:pb-0 wide:px-18" />
              {at > 0 && <Turn label={t('deck.seePrev')} side="left" onClick={() => setShown(pages[at - 1].id)} />}
              {at < pages.length - 1 && <Turn label={t('deck.seeNext')} side="right" onClick={() => setShown(pages[at + 1].id)} />}
            </div>
            {ai === 'ready' && !!made?.say?.length && (
              <ol aria-label={t('deck.say')} className="mt-2 rounded-xl bg-floor px-3 py-2 grid gap-1.5">
                <li className="text-sm font-extrabold">{t('deck.say')}</li>
                {sayOn(made.say, at, pages.length).map((x) => (
                  <li key={x.en} className="leading-snug flex items-center gap-2">
                    <p className="flex-1"><b lang="en">{x.en}</b>{lang === 'ko' && <span className="block text-sm text-ink/75">{x.ko}</span>}</p>
                    <Listen en={x.en} small />
                  </li>
                ))}
              </ol>
            )}
            <figcaption className="mt-2 flex items-center gap-3 text-sm">
              <span className="flex-1">{t('deck.seen')}</span>
              <button disabled={busy} onClick={() => void run(() => onRemove(page.id))} className="min-h-11 px-3 rounded-lg font-bold bg-ink/8 hover:bg-ink/15 disabled:opacity-50">{t(pages.length > 1 ? 'deck.remove' : 'deck.remove1', { n: at + 1 })}</button>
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
