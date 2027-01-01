import { useI18n } from '../lib/i18n';

/** The expressions of the lesson, one per line. */
export default function PhrasesField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { t } = useI18n();
  return (
    <label className="block">
      <span className="block text-sm font-bold mb-1">{t('lesson.phrases')} <span className="font-normal text-ink/75">{t('lesson.phrasesSub')}</span></span>
      <textarea
        lang="en"
        rows={3}
        maxLength={450}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={"What's your favorite ___?\nMy favorite ___ is ___."}
        className="block w-full px-3 py-2 rounded-xl bg-white border-2 border-ink/20 focus:border-board outline-none text-base leading-snug resize-y"
      />
    </label>
  );
}
