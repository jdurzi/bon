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
  history[replace ? 'replaceState' : 'pushState'](null, '', path);
  scrollTo(0, 0);
  ping();
}
