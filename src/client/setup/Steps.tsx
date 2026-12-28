import { Check } from 'lucide-react';
import { useCopy } from '../i18n';

/** How far along; the last step is only there when Bon does not know yet how to be paid. */
export function Steps({ step, count }: { step: number; count: number }) {
  const { t } = useCopy();
  return (
    <ol className="steps">
      {[t.stepBon, t.stepPeople, t.stepLink].slice(0, count).map((name, i) => (
        <li
          key={name}
          data-state={i < step ? 'done' : i === step ? 'now' : 'next'}
          aria-current={i === step ? 'step' : undefined}
        >
          <i>{i < step ? <Check size={14} strokeWidth={3} aria-hidden /> : i + 1}</i>
          {name}
        </li>
      ))}
    </ol>
  );
}
