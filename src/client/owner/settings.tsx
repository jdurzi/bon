import { type ComponentProps, lazy, Suspense } from 'react';

/** It knows every phone number format, which nobody needs until they open it. */
const Sheet = lazy(() => import('./SettingsSheet').then((m) => ({ default: m.SettingsSheet })));

export const SettingsSheet = (props: ComponentProps<typeof Sheet>) => (
  <Suspense>
    <Sheet {...props} />
  </Suspense>
);
