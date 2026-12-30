import type { ReactNode } from 'react';
import { CountryTag, Face } from './People';
import type { Member } from '../../lib/classMode';
import { useI18n } from '../../lib/i18n';

/** The whole screen for a few seconds: whom I meet, or who starts now. */
export default function Meet({ title, sub, people, star }: {
  title: string;
  sub?: ReactNode;
  people: { uid: string; member?: Member }[];
  /** The one it is about; the others step back. */
  star?: string;
}) {
  const { t } = useI18n();
  return (
    <div role="status" className="absolute -inset-1 z-20 bg-board text-white flex flex-col items-center justify-center gap-4 tight:gap-2 text-center p-4 overflow-hidden">
      <p key={title} className="gc-rise text-2xl sm:text-4xl tight:text-xl font-extrabold text-balance">{title}</p>
      <div className="flex justify-center gap-4 sm:gap-8">
        {people.map(({ uid, member: m }, k) => (
          <div key={uid} className={`flex flex-col items-center transition duration-500 ${star && star !== uid ? 'opacity-35 scale-75' : ''} ${k % 2 ? 'gc-from-right' : 'gc-from-left'}`}>
            {m && <span className="tight:hidden"><Face m={m} size={people.length > 2 ? 100 : 150} /></span>}
            {m && <span className="hidden tight:block"><Face m={m} size={84} /></span>}
            <p className="mt-2 text-2xl sm:text-3xl tight:text-xl font-extrabold truncate max-w-32 sm:max-w-60">{m?.name ?? t('class.away')}</p>
            {m && <CountryTag m={m} />}
          </div>
        ))}
      </div>
      {sub && <p className="gc-pop rounded-full bg-sun text-ink px-6 py-2.5 tight:py-1.5 text-xl sm:text-3xl tight:text-lg font-extrabold">{sub}</p>}
    </div>
  );
}
