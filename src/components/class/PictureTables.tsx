import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { clock, tablesFor, type ClassAction, type ClassState, type Member, type Picture } from '../../lib/classMode';
import { BUILTIN_PICTURES, pictureSrc } from '../../lib/pictures';
import { useI18n, type StringKey } from '../../lib/i18n';
import Icon from '../Icon';
import { Character, Emote } from './People';

type Spot = { x: number; y: number };

/**
 * Makes a character walk from wherever it stood last to wherever it is drawn
 * now. Positions are relative to the floor, so scrolling is not "walking".
 */
function Walker({ uid, floor, spots, children }: { uid: string; floor: RefObject<HTMLDivElement | null>; spots: Map<string, Spot>; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    const base = floor.current?.getBoundingClientRect();
    // Mid-walk the element is not at its real place yet: keep the old record.
    if (!el || !base || el.getAnimations().length) return;
    const r = el.getBoundingClientRect();
    const to = { x: r.x - base.x, y: r.y - base.y };
    const from = spots.get(uid);
    spots.set(uid, to);
    if (!from || Math.hypot(from.x - to.x, from.y - to.y) < 24) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const dx = from.x - to.x;
    const dy = from.y - to.y;
    const steps = 6;
    el.animate(
      Array.from({ length: steps + 1 }, (_, i) => {
        const k = 1 - i / steps;
        return { transform: `translate(${dx * k}px, ${dy * k - (i % 2 ? 7 : 0)}px)`, zIndex: 30 };
      }),
      { duration: 800, easing: 'linear' },
    );
  });
  return <div ref={ref} className="relative">{children}</div>;
}

/**
 * The part of ZEP worth keeping: walk onto a picture, it opens, and you talk
 * only with whoever is there. Tapping replaces steering, so it works the same
 * on a phone, and there is nowhere to wander off to.
 */
export default function PictureTables({
  state, tables, members, myUid, now, onSeat,
}: {
  state: ClassState;
  tables: { id: string; table: number; uids: string[] }[];
  members: Member[];
  myUid: string;
  now: number;
  onSeat: (table: number | null) => Promise<StringKey | null>;
}) {
  const { t } = useI18n();
  const floor = useRef<HTMLDivElement>(null);
  const spots = useRef(new Map<string, Spot>()).current;
  const [error, setError] = useState<StringKey | null>(null);
  const byId = new Map(members.map((m) => [m.uid, m]));
  const seated = new Set(tables.flatMap((g) => g.uids));
  const standing = members.filter((m) => !seated.has(m.uid));
  // Me first, so I find myself at once.
  standing.sort((a, b) => Number(b.uid === myUid) - Number(a.uid === myUid));

  useEffect(() => {
    if (!error) return;
    const id = setTimeout(() => setError(null), 4000);
    return () => clearTimeout(id);
  }, [error]);

  const person = (m: Member) => (
    <Walker key={m.uid} uid={m.uid} floor={floor} spots={spots}>
      <div className="flex flex-col items-center w-14">
        <Emote m={m} now={now} />
        <Character look={m.look} height={48} bob />
        <span className={`max-w-full truncate rounded-full px-2 text-xs leading-5 font-bold ${m.uid === myUid ? 'bg-sun text-ink' : m.country === 'KR' ? 'bg-white text-kr' : 'bg-white text-intl'}`}>
          {m.name}
        </span>
      </div>
    </Walker>
  );

  return (
    <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden gc-floor">
      <div ref={floor} className="relative max-w-6xl mx-auto p-3 sm:p-5">
        <div className="bg-white text-ink rounded-2xl px-4 sm:px-6 py-3 short:py-1 flex items-center gap-4">
          <div className="flex-1 min-w-0">
            <h2 className="text-xl sm:text-2xl short:text-lg font-extrabold text-balance">{t(state.locked ? 'zone.locked' : 'zone.title')}</h2>
            <p role="status" className={error ? 'font-bold text-intl' : 'text-ink/80 text-sm sm:text-base short:hidden'}>{t(error ?? 'zone.sub')}</p>
          </div>
          <span className="font-extrabold tabular-nums rounded-full px-3 py-1 bg-ink text-white">{clock(state.endsAt - now)}</span>
        </div>

        <p className="mt-3 short:hidden text-sm font-bold">{t('zone.standing', { n: standing.length })}</p>
        <div className="mt-1 min-h-20 flex flex-wrap gap-1">{standing.map(person)}</div>

        <ul className="mt-2 grid gap-3 grid-cols-2 sm:grid-cols-[repeat(auto-fill,minmax(210px,1fr))]">
          {tables.map((g) => {
            const pic = state.pictures[g.table % Math.max(1, state.pictures.length)];
            const mine = g.uids.includes(myUid);
            const full = !mine && g.uids.length >= state.cap;
            return (
              <li key={g.id}>
                <button
                  disabled={full || mine || state.locked}
                  onClick={() => void onSeat(g.table).then(setError)}
                  aria-label={`${t('zone.table', { n: g.table + 1 })}, ${pic?.title ?? ''}, ${g.uids.length}/${state.cap}`}
                  className={`w-full text-left bg-white rounded-2xl border-4 p-2 transition-transform enabled:hover:-translate-y-1 enabled:active:scale-95 ${mine ? 'border-sun' : 'border-white'}`}
                >
                  <span className={`relative block aspect-[8/5] rounded-md overflow-hidden bg-wall ${full ? 'opacity-55' : ''}`}>
                    {pic && <img src={pictureSrc(pic.url)} alt="" loading="lazy" className="absolute inset-0 w-full h-full object-cover" />}
                  </span>
                  <span className="mt-1.5 flex items-center justify-between gap-2 text-sm font-bold">
                    <span className="truncate">{pic?.title || t('zone.table', { n: g.table + 1 })}</span>
                    {(full || !state.locked) && !mine && (
                      <span className={`shrink-0 rounded px-2 py-0.5 ${full ? 'bg-ink/10' : 'bg-sun'}`}>{t(full ? 'zone.full' : 'zone.sit')}</span>
                    )}
                  </span>
                  <span className="mt-1 flex justify-center gap-1 h-[4.25rem] bg-floor rounded-xl">
                    {g.uids.map((u) => byId.get(u)).filter((m): m is Member => !!m).map(person)}
                    {Array.from({ length: Math.max(0, state.cap - g.uids.length) }, (_, i) => (
                      <span key={i} aria-hidden className="self-end mb-1 w-12 h-6 mx-1 rounded-[50%] border-2 border-dashed border-board/50" />
                    ))}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

/* ─────────────  teacher: prepare the tables  ───────────── */

export function PictureSetup({
  state, pupils, minutes, busy, onControl, onAddPicture,
}: {
  state: ClassState;
  pupils: number;
  minutes: number;
  busy: boolean;
  onControl: (a: ClassAction) => void;
  onAddPicture?: (f: File) => Promise<{ picture: Picture; aiFailed: boolean }>;
}) {
  const { t } = useI18n();
  const file = useRef<HTMLInputElement>(null);
  const [cap, setCap] = useState(2);
  const [adding, setAdding] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const own = state.pictures.length > 0;
  const pictures = own ? state.pictures : BUILTIN_PICTURES;

  async function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f || !onAddPicture) return;
    if (!f.type.startsWith('image/')) return setMsg(t('board.errImage'));
    if (f.size > 20 * 1024 * 1024) return setMsg(t('board.errSize'));
    setMsg(null);
    setAdding(true);
    try {
      const { picture, aiFailed } = await onAddPicture(f);
      // The first upload replaces the built-in drawings; later ones join it.
      onControl({ action: 'pictures', pictures: [...state.pictures, picture].slice(-12) });
      if (aiFailed) setMsg(t('zone.t.noAi'));
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setAdding(false);
    }
  }

  return (
    <>
      <fieldset>
        <legend className="font-bold text-sm mb-1.5">{t('zone.t.pictures')}</legend>
        <ul className="grid grid-cols-3 gap-1.5">
          {pictures.map((x) => (
            <li key={x.id} className="relative">
              <img src={pictureSrc(x.url)} alt={x.title} title={x.title} className="w-full aspect-[8/5] object-cover rounded-md border border-ink/15" />
              {own && (
                <button
                  type="button"
                  disabled={busy}
                  aria-label={t('zone.t.remove', { title: x.title })}
                  onClick={() => onControl({ action: 'pictures', pictures: state.pictures.filter((y) => y.id !== x.id) })}
                  className="absolute -top-1.5 -right-1.5 w-7 h-7 rounded-full bg-ink text-white font-bold leading-none"
                >
                  ×
                </button>
              )}
            </li>
          ))}
        </ul>
        <div className="mt-1.5 grid grid-cols-2 gap-1.5">
          <button type="button" disabled={busy || adding} onClick={() => file.current?.click()} className="min-h-11 px-2 rounded-lg text-sm font-bold bg-ink/8 hover:bg-ink/15 flex items-center justify-center gap-1.5 disabled:opacity-60">
            <Icon name="picture" size={18} /> {t(adding ? 'zone.t.adding' : 'zone.t.add')}
          </button>
          <button type="button" disabled={busy || !own} onClick={() => onControl({ action: 'pictures', pictures: [] })} className="min-h-11 px-2 rounded-lg text-sm font-bold bg-ink/8 hover:bg-ink/15 disabled:opacity-40">
            {t('zone.t.reset')}
          </button>
          <input ref={file} type="file" accept="image/*" hidden onChange={pick} />
        </div>
        {msg && <p role="status" className="text-sm mt-1.5">{msg}</p>}
      </fieldset>
      <fieldset>
        <legend className="font-bold text-sm mb-1.5">{t('zone.t.cap')}</legend>
        <div className="grid grid-cols-3 gap-1.5">
          {[2, 3, 4].map((n) => (
            <button key={n} type="button" aria-pressed={n === cap} onClick={() => setCap(n)} className={`h-11 rounded-lg text-sm font-bold ${n === cap ? 'bg-board text-white' : 'bg-ink/8 hover:bg-ink/15'}`}>
              {t('zone.t.people', { n })}
            </button>
          ))}
        </div>
      </fieldset>
      <button
        disabled={busy || adding}
        onClick={() => onControl({ action: 'zones', minutes, cap, tables: tablesFor(pictures.length, pupils, cap), pictures })}
        className="w-full min-h-12 px-3 py-2 rounded-xl font-extrabold bg-sun hover:brightness-95 disabled:opacity-40"
      >
        {t('zone.t.start')}
      </button>
    </>
  );
}
