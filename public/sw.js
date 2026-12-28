/**
 * Keeps the app itself on the phone, so it opens quickly and also without a connection.
 * Bills are never kept: they always come from the server.
 */
const CACHE = 'bon';
const PAGE = '/'; // every page of the owner is the same file

self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const { origin, pathname } = new URL(request.url);
  if (request.method !== 'GET' || origin !== location.origin) return;
  if (pathname.startsWith('/assets/')) event.respondWith(asset(request));
  else if (request.mode === 'navigate' && !/^\/(api|b)\//.test(pathname))
    event.respondWith(page(request));
});

/** The name of an asset changes with its contents, so a copy is always right. */
async function asset(request) {
  const cache = await caches.open(CACHE);
  const kept = await cache.match(request);
  if (kept) return kept;
  const response = await fetch(request);
  if (response.ok) await cache.put(request, response.clone());
  return response;
}

async function page(request) {
  const cache = await caches.open(CACHE);
  const kept = await cache.match(PAGE);
  try {
    const response = await fetch(request, kept && { signal: AbortSignal.timeout(4000) });
    const isPage = response.ok && response.headers.get('content-type')?.startsWith('text/html');
    if (isPage && !response.redirected) await keep(cache, kept, response.clone());
    return response;
  } catch (error) {
    if (kept) return kept;
    throw error;
  }
}

/** A different page is a new version, which has no use for the assets of the old one. */
async function keep(cache, kept, response) {
  const isNew = !kept || (await kept.clone().text()) !== (await response.clone().text());
  if (!isNew) return;
  for (const old of await cache.keys()) await cache.delete(old);
  await cache.put(PAGE, response);
}
