import { useEffect } from 'react';
import { Listen, speak } from './Speak';
import Icon from '../Icon';
import { useI18n } from '../../lib/i18n';

/** Says the line once, when it has become quiet: no AI, the device's own voice. */
function useLead(on: boolean, en: string) {
  const { lang } = useI18n();
  useEffect(() => {
    if (on && lang === 'ko') void speak(en);
  }, [on, en, lang]);
}

/** A sentence to say. In a long silence it steps forward and is read out. */
export function Say({ label, en, lead = false }: { label: string; en: string; lead?: boolean }) {
  const { t } = useI18n();
  useLead(lead, en);
  return (
    <div className={`rounded-xl px-3 py-2 tight:py-1 sm:text-lg tight:text-sm flex items-center gap-2 transition-colors ${lead ? 'bg-sun ring-4 ring-sun/40' : 'bg-floor'}`}>
      <p className="flex-1">
        <span role={lead ? 'status' : undefined} className={`block text-xs sm:text-sm font-bold ${lead ? '' : 'tight:hidden text-ink/70'}`}>{lead ? t('lead.say') : label}</span>
        <b lang="en">{en}</b>
      </p>
      <Listen en={en} small />
    </div>
  );
}

/** The same for a sentence that is already on the screen. */
export function LeadNote({ on, en }: { on: boolean; en: string }) {
  const { t } = useI18n();
  useLead(on, en);
  return on ? <p role="status" className="gc-pop self-start rounded-full bg-sun px-3 py-1 tight:py-0.5 text-sm font-extrabold flex items-center gap-1.5"><Icon name="mic" size={16} /> {t('lead.say')}</p> : null;
}
