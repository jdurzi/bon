import type { ReactNode } from 'react';
import type { Checked, Draft } from './draft';

/** What every step after the first choice gets. */
export type StepProps = {
  draft: Draft;
  checked: Checked;
  update: (change: Partial<Draft>) => void;
  onCurrency: (currency: string) => void;
  busy: boolean;
  /** Goes on, with one last change if there is any. */
  onNext: (change?: Partial<Draft>) => void;
  /** The delete button, for a bon that is not shared yet. */
  footer: ReactNode;
};
