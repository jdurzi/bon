/** Small things kept on this device. Everything still works when the browser keeps nothing. */
export const storage = {
  get(key: string): string | null {
    try {
      return localStorage.getItem(`bon:${key}`);
    } catch {
      return null;
    }
  },
  set(key: string, value: string) {
    try {
      localStorage.setItem(`bon:${key}`, value);
    } catch {
      /* private mode */
    }
  },
  drop(key: string) {
    try {
      localStorage.removeItem(`bon:${key}`);
    } catch {
      /* private mode */
    }
  },
  /** After signing out, nothing of the owner stays behind on a shared device. */
  dropOwner() {
    try {
      for (const key of Object.keys(localStorage))
        if (key === 'bon:owner' || key.startsWith('bon:draft:')) localStorage.removeItem(key);
    } catch {
      /* private mode */
    }
  },
};
