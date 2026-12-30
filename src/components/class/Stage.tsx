import { useEffect, useRef, useState } from 'react';
import type { Member } from '../../lib/classMode';
import { MAX_PAGES, visiblePages, type DeckPage } from '../../lib/deck';
import { useI18n, type StringKey } from '../../lib/i18n';
import Icon from '../Icon';
import { Crowd, PersonTile, Video, type PersonMedia } from './People';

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

  const tile = (uid: string, className = '') => (
    <PersonTile key={uid} member={byId(uid)} name={byId(uid)?.name ?? t('class.away')} media={media[uid]} isMe={uid === myUid} className={className} />
  );
  const teacher = teacherUid && media[teacherUid] ? <PersonTile key="teacher" name={t('class.teacher')} media={media[teacherUid]} /> : null;
  const audience = members.filter((m) => !presenters.includes(m.uid));

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-2 px-2 sm:px-4 pb-1">
      <div className={`flex-1 min-h-0 ${hasSlides || (presenters.length && teacher) ? `gc-split ${big ? 'gc-split-big' : ''}` : 'grid'}`}>
        {hasSlides ? (
          <figure data-slide className="relative min-w-0 min-h-0 bg-white rounded-2xl overflow-hidden" style={{ gridArea: 'main' }}>
            {share ? (
              <Video el={share.videoEl} fit="contain" />
            ) : (
              <img key={pages[page].id} src={pages[page].url} alt={t('deck.page', { n: page + 1, total: pages.length })} className="gc-slide absolute inset-0 w-full h-full object-contain" />
            )}
            {mine && page > 0 && <Turn label={t('deck.prev')} side="left" onClick={() => turn(-1)} />}
            {mine && page < pages.length - 1 && <Turn label={t('deck.next')} side="right" onClick={() => turn(1)} />}
            {!share && pages.length > 1 && (
              <span className="absolute left-2 bottom-2 bg-ink/80 text-white rounded-full px-3 py-1 text-sm font-bold tabular-nums">{page + 1} / {pages.length}</span>
            )}
            <button onClick={() => setBig(!big)} aria-pressed={big} aria-label={t(big ? 'deck.small' : 'deck.big')} title={t(big ? 'deck.small' : 'deck.big')} className="absolute right-2 bottom-2 w-11 h-11 rounded-full bg-ink/80 text-white grid place-items-center">
              <Icon name={big ? 'shrink' : 'grow'} size={20} />
            </button>
          </figure>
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

function Turn({ label, side, onClick }: { label: string; side: 'left' | 'right'; onClick: () => void }) {
  return (
    <button onClick={onClick} aria-label={label} title={label} className={`absolute top-1/2 -translate-y-1/2 ${side === 'left' ? 'left-2 rotate-180' : 'right-2'} w-14 h-14 rounded-full bg-sun text-ink grid place-items-center shadow-lg active:scale-95`}>
      <Icon name="next" size={28} />
    </button>
  );
}

/* ─────────────  my presentation  ───────────── */

export function DeckDialog({ pages, onAdd, onRemove, onClose }: {
  pages: DeckPage[];
  onAdd: (files: File[]) => Promise<void>;
  onRemove: (id: string) => Promise<void>;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const ref = useRef<HTMLDialogElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<StringKey | null>(null);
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
    }
  }

  return (
    <dialog
      ref={ref}
      aria-label={t('deck.title')}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="m-auto w-[min(44rem,calc(100vw-1.5rem))] max-h-[88dvh] rounded-3xl p-5 sm:p-7 bg-white text-ink backdrop:bg-ink/60"
    >
      <div className="flex items-start gap-3">
        <div className="flex-1">
          <h2 className="text-2xl font-extrabold">{t('deck.title')}</h2>
          <p className="mt-1 text-ink/80">{t('deck.how')}</p>
        </div>
        <button onClick={onClose} className="h-12 px-4 rounded-xl font-bold bg-ink/8 hover:bg-ink/15">{t('common.close')}</button>
      </div>
      <ul className="mt-5 grid grid-cols-2 sm:grid-cols-3 gap-3">
        {pages.map((p, i) => (
          <li key={p.id} className="relative">
            <img src={p.url} alt={t('deck.page', { n: i + 1, total: pages.length })} className={`w-full aspect-video object-contain rounded-xl bg-floor ${p.status === 'rejected' ? 'opacity-40' : ''}`} />
            <span className={`absolute left-2 top-2 rounded-full px-2 py-0.5 text-xs font-bold ${p.status === 'approved' ? 'bg-ink text-white' : p.status === 'rejected' ? 'bg-intl text-white' : 'bg-sun'}`}>
              {i + 1}{p.status !== 'approved' && ` · ${t(p.status === 'pending' ? 'class.posterWait' : 'class.posterNo')}`}
            </span>
            <button disabled={busy} onClick={() => void run(() => onRemove(p.id))} aria-label={t('deck.remove', { n: i + 1 })} className="absolute right-1 top-1 w-10 h-10 rounded-full bg-white text-ink text-xl font-bold shadow">×</button>
          </li>
        ))}
        {pages.length < MAX_PAGES && (
          <li>
            <button disabled={busy} onClick={() => file.current?.click()} className="w-full aspect-video rounded-xl border-3 border-dashed border-board text-board font-extrabold flex flex-col items-center justify-center gap-1 hover:bg-floor/40 disabled:opacity-60">
              <Icon name="picture" size={30} /> {t(busy ? 'class.uploading' : 'deck.add')}
            </button>
          </li>
        )}
      </ul>
      <input
        ref={file}
        type="file"
        accept="image/*,application/pdf"
        multiple
        hidden
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = '';
          if (files.length) void run(() => onAdd(files));
        }}
      />
      <p role="status" className={`mt-4 text-sm ${error ? 'text-intl font-bold' : 'text-ink/75'}`}>{t(error ?? 'deck.note')}</p>
    </dialog>
  );
}
