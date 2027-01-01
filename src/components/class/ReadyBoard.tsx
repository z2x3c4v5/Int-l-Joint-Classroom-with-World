import type { ClassViewProps } from './ClassView';
import { Emote, Face, shortName } from './People';
import Icon from '../Icon';
import { isWaiting } from '../../lib/classMode';
import { wordCount } from '../../lib/drill';
import { deckKey, visiblePages } from '../../lib/deck';
import { useI18n } from '../../lib/i18n';

/** Who is here and who is ready: what a teacher wants to know before the start. */
export default function ReadyBoard(p: ClassViewProps) {
  const { t } = useI18n();
  const { members } = p;
  const waiting = isWaiting(p.state);
  const has = (uid: string) => visiblePages(p.decks[uid]).length > 0;
  const read = (uid: string) => has(uid) && p.asks[uid]?.key === deckKey(visiblePages(p.decks[uid]));
  const said = (n = 0) => n >= wordCount(p.state.lesson);
  const sum = [
    { icon: 'picture', label: t('ready.slides'), n: members.filter((m) => has(m.uid)).length },
    { icon: 'spark', label: t('ready.ai'), n: members.filter((m) => read(m.uid)).length },
    { icon: 'talk', label: t('ready.drill'), n: members.filter((m) => said(m.drill)).length },
  ] as const;
  return (
    <section className="flex-1 min-h-0 min-w-0 rounded-2xl bg-white p-3 sm:p-5 flex flex-col gap-2 sm:gap-3 max-sm:overflow-y-auto" aria-label={t('ready.title')}>
      <div className="flex flex-wrap items-center gap-x-4 max-sm:gap-x-1.5 gap-y-2">
        <h2 className="flex-1 max-sm:basis-full min-w-max text-xl sm:text-2xl xl:text-3xl font-extrabold">{waiting ? t('lounge.t.title', { n: members.length }) : p.state.round ? t('class.roundDone', { n: p.state.round }) : t('class.lobbyTitle')}</h2>
        {members.length > 0 && sum.map((x) => (
          <p key={x.icon} className="rounded-full bg-floor px-3 py-1.5 max-sm:px-2 max-sm:py-1 max-sm:text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"><Icon name={x.icon} size={18} /> {x.label} <b className="tabular-nums">{x.n} / {members.length}</b></p>
        ))}
      </div>
      <p className="text-ink/80 max-sm:hidden">{waiting ? t('lounge.t.sub') : t('class.t.lobbySub')}</p>
      {!members.length && <p className="m-auto text-lg font-bold">{t('tc.nobody')}</p>}
      <div className="sm:flex-1 sm:min-h-0 sm:overflow-y-auto grid sm:grid-cols-2 gap-3 content-start">
        {members.length > 0 && (['KR', 'INTL'] as const).map((c) => {
          const here = members.filter((m) => m.country === c);
          return (
            <div key={c} className={`rounded-2xl p-3 ${c === 'KR' ? 'bg-[#a8d0ff]' : 'bg-[#ffc4b3]'}`}>
              <p className="font-extrabold flex justify-between"><span>{t(`class.country.${c}`)}</span><span className="tabular-nums">{t('lounge.count', { n: here.length })}</span></p>
              <ul className="mt-2 grid grid-cols-[repeat(auto-fill,minmax(5.25rem,1fr))] gap-1.5">
                {here.map((m) => {
                  const marks = [has(m.uid) && t('ready.slides'), read(m.uid) && t('ready.ai'), said(m.drill) && t('ready.drill')].filter(Boolean).join(', ');
                  return (
                    <li key={m.uid} title={marks || t('ready.none')} className="relative rounded-xl bg-white/80 px-1.5 py-1 flex items-center gap-1.5">
                      <Emote m={m} now={p.now} />
                      <Face m={m} size={28} />
                      <span className="min-w-0 leading-tight">
                        <b className="block truncate text-sm">{shortName(m)}</b>
                        <span className="flex gap-1" role="img" aria-label={marks || t('ready.none')}>
                          <span className={has(m.uid) ? 'text-board' : 'text-ink/20'}><Icon name="picture" size={15} /></span>
                          <span className={read(m.uid) ? 'text-board' : 'text-ink/20'}><Icon name="spark" size={15} /></span>
                          <span className={said(m.drill) ? 'text-board' : 'text-ink/20'}><Icon name="talk" size={15} /></span>
                        </span>
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </div>
    </section>
  );
}
