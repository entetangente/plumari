/**
 * Where small values live. The web app uses localStorage; a native companion app can hand in its
 * own store with setKeyValueStore() before anything is read. Nothing else touches localStorage.
 */
export interface KeyValueStore {
  get(key: string): string | null;
  set(key: string, raw: string): void;
  remove(key: string): void;
  keys(): string[];
  /** Changes made elsewhere (another tab). null = everything may have changed. */
  watch(cb: (key: string | null) => void): () => void;
}

const PREFIX = "plumari:";

export const webStore: KeyValueStore = {
  get(key) {
    try {
      return localStorage.getItem(PREFIX + key);
    } catch {
      return null;
    }
  },
  set(key, raw) {
    try {
      localStorage.setItem(PREFIX + key, raw);
    } catch {}
  },
  remove(key) {
    try {
      localStorage.removeItem(PREFIX + key);
    } catch {}
  },
  keys() {
    const out: string[] = [];
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k?.startsWith(PREFIX)) out.push(k.slice(PREFIX.length));
      }
    } catch {}
    return out;
  },
  watch(cb) {
    const h = (e: StorageEvent) => {
      if (e.key === null) cb(null);
      else if (e.key.startsWith(PREFIX)) cb(e.key.slice(PREFIX.length));
    };
    window.addEventListener("storage", h);
    return () => window.removeEventListener("storage", h);
  },
};
