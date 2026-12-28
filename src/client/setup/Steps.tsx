import { Check } from 'lucide-react';
import { useCopy } from '../i18n';

export function Steps({ step }: { step: number }) {
  const { t } = useCopy();
  return (
    <ol className="steps">
      {[t.stepBon, t.stepPeople, t.stepLink].map((name, i) => (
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
