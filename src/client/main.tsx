import '@fontsource-variable/bricolage-grotesque';
import '@fontsource/dm-mono/400.css';
import '@fontsource/dm-mono/500.css';
import './styles.css';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MotionConfig } from 'motion/react';
import { lazy, Suspense, useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import { ApiError } from './api';
import { ErrorBoundary } from './ErrorBoundary';
import { GuestPage } from './guest/GuestPage';
import { path as address } from './route';
import { Toasts } from './toasts';

const client = new QueryClient({
  defaultOptions: {
    queries: {
      retry: (n, e) => n < 1 && !(e instanceof ApiError && ['gone', 'auth'].includes(e.code)),
      staleTime: 1000,
    },
  },
});
// Guests are most of the visitors, and never need the owner's pages.
const OwnerPage = lazy(() =>
  import('./owner/OwnerPage').then((page) => ({ default: page.OwnerPage })),
);

function App() {
  const path = useSyncExternalStore(address.subscribe, address.get);
  const token = /^\/b\/([\w-]+)/.exec(path)?.[1];
  return token ? (
    <GuestPage key={token} token={token} />
  ) : (
    <Suspense fallback={<div className="table" aria-busy />}>
      <OwnerPage path={path} />
    </Suspense>
  );
}
createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={client}>
    <MotionConfig reducedMotion="user">
      <Toasts>
        <ErrorBoundary>
          <App />
        </ErrorBoundary>
      </Toasts>
    </MotionConfig>
  </QueryClientProvider>,
);
