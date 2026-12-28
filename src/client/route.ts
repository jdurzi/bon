const listeners = new Set<() => void>();
const ping = () => {
  for (const l of listeners) l();
};
window.addEventListener('popstate', ping);
export const path = {
  get: () => location.pathname,
  subscribe: (cb: () => void) => {
    listeners.add(cb);
    return () => void listeners.delete(cb);
  },
};
export function go(path: string, replace = false) {
  // Every entry remembers the page before it.
  if (replace) history.replaceState(history.state, '', path);
  else history.pushState(location.pathname, '', path);
  scrollTo(0, 0);
  ping();
}
/** Really goes back when that leads there, so swiping back never returns to a page you left. */
export function back(path: string) {
  if (history.state === path) history.back();
  else go(path, true);
}
