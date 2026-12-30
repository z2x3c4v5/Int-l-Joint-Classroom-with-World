import { useEffect, useRef, useState } from 'react';
import { basicPlan, type AiReply, type Step } from '../../../functions/src/copilot';
import { isTimed, stepAction, topicById, type ClassAction, type ClassPhase, type ClassState } from '../../lib/classMode';
import { BUILTIN_PICTURES } from '../../lib/pictures';
import { useI18n, type StringKey } from '../../lib/i18n';
import Icon from '../Icon';

interface Plan {
  steps: Step[];
  /** Step running now; -1 = not started. */
  at: number;
  /** When that step's planned time is over. */
  until: number;
}
interface Saved {
  say: string;
  plan: Plan | null;
  auto: boolean;
}

/**
 * The teacher's assistant. The AI only proposes; a step runs when the teacher
 * presses it, or by the clock once the teacher has switched that on. The clock
 * runs in this tab, so the plan pauses if the teacher closes it.
 */
export default function AiPanel(p: {
  code: string;
  state: ClassState;
  phase: ClassPhase;
  now: number;
  pupils: number;
  /** Who has no partner right now, joined into one string. */
  lonelyKey: string;
  busy: boolean;
  onAsk: (text: string) => Promise<AiReply>;
  onControl: (a: ClassAction) => Promise<boolean>;
}) {
  const { t, lang } = useI18n();
  const key = `gc.plan.${p.code}`;
  const [{ say, plan, auto }, setSaved] = useState<Saved>(() => {
    try {
      return JSON.parse(sessionStorage.getItem(key) ?? '') as Saved;
    } catch {
      return { say: '', plan: null, auto: false };
    }
  });
  const [text, setText] = useState('');
  const [asking, setAsking] = useState(false);
  const [failed, setFailed] = useState(false);
  const running = useRef(false);
  const patch = (x: Partial<Saved>) => setSaved((s) => ({ ...s, ...x }));

  // A reload in the middle of class must not lose the plan.
  useEffect(() => {
    try {
      sessionStorage.setItem(key, JSON.stringify({ say, plan, auto }));
    } catch {
      /* storage blocked */
    }
  }, [key, say, plan, auto]);

  async function ask(q: string) {
    if (!q.trim() || asking) return;
    setAsking(true);
    setFailed(false);
    try {
      const r = await p.onAsk(q.trim());
      // An answer without steps leaves a running plan alone.
      patch(r.steps.length ? { say: r.say, plan: { steps: r.steps, at: -1, until: 0 } } : { say: r.say });
      setText('');
    } catch (err) {
      console.error(err);
      setFailed(true);
    } finally {
      setAsking(false);
    }
  }

  async function run(i: number) {
    const step = plan?.steps[i];
    if (!plan || !step || running.current) return;
    running.current = true;
    try {
      const ok = await p.onControl(stepAction(step, p.state, p.pupils, BUILTIN_PICTURES));
      if (ok) patch({ plan: { ...plan, at: i, until: p.now + ('minutes' in step ? step.minutes * 60_000 : 0) } });
      else patch({ auto: false }); // the reason is shown by the panel around us
    } finally {
      running.current = false;
    }
  }

  // Extra minutes given by hand are respected: a live round is never cut short.
  const due = !!plan && auto && plan.at >= 0 && plan.at < plan.steps.length - 1 && p.now >= plan.until && !isTimed(p.phase);
  useEffect(() => {
    if (due && plan) void run(plan.at + 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [due, plan?.at]);

  // Tried once per situation; choosing a picture table takes a little longer.
  useEffect(() => {
    if (!auto || !p.lonelyKey) return;
    const id = setTimeout(() => void p.onControl({ action: 'repair' }), p.phase === 'zones' ? 40_000 : 12_000);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auto, p.lonelyKey, p.phase]);

  const label = (s: Step) => {
    const min = 'minutes' in s ? ` · ${t('ai.min', { n: s.minutes })}` : '';
    if (s.type === 'notice') return `“${s.text}”`;
    if (s.type === 'pairs') {
      const topic = s.custom ?? topicById(s.topicId);
      return `${t('zone.t.pairs')}: ${topic[lang]}${min}`;
    }
    return t(`ai.step.${s.type}` as StringKey) + min;
  };
  const finished = !!plan && plan.at >= plan.steps.length - 1;
  const chip = 'min-h-9 px-3 rounded-full text-sm font-bold bg-white hover:bg-white/80 disabled:opacity-50';

  return (
    <section className="rounded-xl bg-board/10 p-3 space-y-2.5">
      <h2 className="font-extrabold flex items-center gap-1.5"><Icon name="spark" size={20} /> {t('ai.title')}</h2>
      <form
        className="flex gap-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          void ask(text);
        }}
      >
        <input
          aria-label={t('ai.title')}
          value={text}
          maxLength={500}
          placeholder={t('ai.ph')}
          onChange={(e) => setText(e.target.value)}
          className="flex-1 min-w-0 h-11 px-3 rounded-lg bg-white border-2 border-ink/20 focus:border-board outline-none text-base"
        />
        <button disabled={asking || !text.trim()} className="h-11 px-3 rounded-lg font-bold bg-board text-white disabled:opacity-40 whitespace-nowrap">{t('ai.ask')}</button>
      </form>
      <div className="flex flex-wrap gap-1.5">
        {(['ai.chipPlan', 'ai.chipStatus'] as const).map((k) => (
          <button key={k} className={chip} disabled={asking} onClick={() => void ask(t(k))}>{t(k)}</button>
        ))}
        <button className={chip} onClick={() => patch({ say: '', plan: { steps: basicPlan(40), at: -1, until: 0 } })}>{t('ai.basic')}</button>
      </div>
      <div role="status" className="text-sm empty:hidden">
        {asking ? t('ai.thinking') : failed ? <b className="text-intl">{t('ai.failed')}</b> : say}
      </div>

      {plan && (
        <>
          <ol className="space-y-1">
            {plan.steps.map((s, i) => (
              <li key={i} className={`rounded-lg px-2.5 py-1.5 text-sm ${i === plan.at ? 'bg-sun' : i < plan.at ? 'bg-white/50 opacity-60' : 'bg-white'}`}>
                <div className="flex items-center gap-2">
                  <b className="tabular-nums">{i + 1}</b>
                  <span className="flex-1 font-bold">{label(s)}</span>
                  <button disabled={p.busy} onClick={() => void run(i)} aria-label={`${i + 1} ${t('ai.run')}`} className="h-9 px-3 rounded-md font-bold bg-board text-white disabled:opacity-40">{t('ai.run')}</button>
                </div>
                {s.type === 'pairs' && s.custom && (
                  <details>
                    <summary className="cursor-pointer py-1 underline">{t('ai.cards')}</summary>
                    <ol lang="en" className="list-decimal pl-5 space-y-0.5">{s.custom.cards.map((c) => <li key={c.q}>{c.q}</li>)}</ol>
                  </details>
                )}
              </li>
            ))}
          </ol>
          {plan.steps.length > 1 && (
            <>
              <button disabled={p.busy || finished} onClick={() => void run(plan.at + 1)} className="w-full min-h-11 rounded-xl font-extrabold bg-sun disabled:opacity-50">
                {t(finished ? 'ai.done' : plan.at < 0 ? 'ai.start' : 'ai.next')}
              </button>
              <label className="flex items-start gap-2 text-sm font-bold py-1">
                <input type="checkbox" checked={auto} onChange={(e) => patch({ auto: e.target.checked })} className="mt-0.5 w-5 h-5 shrink-0 accent-[#1d4b40]" />
                {t('ai.auto')}
              </label>
            </>
          )}
          <button className="text-sm underline min-h-9" onClick={() => patch({ plan: null, say: '', auto: false })}>{t('ai.clear')}</button>
        </>
      )}
    </section>
  );
}
