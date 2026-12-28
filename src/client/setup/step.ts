import type { ReactNode } from 'react';
import type { Checked, Draft } from './draft';

/** What every step after the first choice gets. */
export type StepProps = {
  draft: Draft;
  checked: Checked;
  update: (change: Partial<Draft>) => void;
  /** What the bill can be in; with only one there is nothing to choose. */
  currencies: string[];
  onCurrency: (currency: string) => void;
  steps: number;
  busy: boolean;
  /** Goes on, with one last change if there is any. */
  onNext: (change?: Partial<Draft>) => void;
  /** The delete button, for a bon that is not shared yet. */
  footer: ReactNode;
};
