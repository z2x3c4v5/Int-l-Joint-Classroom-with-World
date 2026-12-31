import { useI18n } from '../lib/i18n';
import { UNITS, unitById } from '../../functions/src/units';

export interface LessonInput { unit: string; ko: string; en: string; keys: string }
export const NO_LESSON: LessonInput = { unit: '', ko: '', en: '', keys: '' };

/** Pick a unit and everything is filled in; or type a topic and its key expressions. */
export default function LessonFields({ value, onChange }: { value: LessonInput; onChange: (v: LessonInput) => void }) {
  const { t, lang } = useI18n();
  const field = 'w-full h-11 px-3 rounded-xl bg-white border-2 border-ink/20 focus:border-board outline-none text-base';
  return (
    <>
      <select
        aria-label={t('unit.pick')}
        value={value.unit}
        onChange={(e) => {
          const u = unitById(e.target.value);
          onChange(u ? { unit: u.id, ko: u.ko, en: u.en, keys: u.keys.join('\n') } : NO_LESSON);
        }}
        className={`${field} font-bold`}
      >
        <option value="">{t('unit.own')}</option>
        {UNITS.map((u) => <option key={u.id} value={u.id}>{u[lang]}</option>)}
      </select>
      <div className="grid sm:max-lg:grid-cols-2 gap-2">
      <input type="text" aria-label={t('lesson.ko')} placeholder={t('lesson.koPh')} value={value.ko} maxLength={60} onChange={(e) => onChange({ ...value, ko: e.target.value })} className={field} />
      <input type="text" aria-label={t('lesson.en')} placeholder={t(value.unit ? 'lesson.en' : 'lesson.enPh')} value={value.en} maxLength={60} onChange={(e) => onChange({ ...value, en: e.target.value })} className={field} />
      </div>
      <label className="block text-sm font-bold">
        {t('unit.keys')}
        <textarea lang="en" rows={3} value={value.keys} maxLength={400} placeholder={'What do you want to be? I want to be ___.'} onChange={(e) => onChange({ ...value, keys: e.target.value })} className={`${field} mt-1 h-auto! py-2 font-normal leading-snug resize-none`} />
        <span className="block font-normal text-xs text-ink/75">{t('unit.keysSub')}</span>
      </label>
    </>
  );
}
