/**
 * Versioned, failure-tolerant localStorage wrapper. Never throws: corrupt JSON,
 * quota errors, private-mode Safari and SSR all fall back to defaults.
 */
export const STORAGE_NAMESPACE = "tcg-goldfish";
export const STORAGE_VERSION = 1;

export interface KVStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function storageKey(scope: string, name: string, version = STORAGE_VERSION): string {
  return `${STORAGE_NAMESPACE}:v${version}:${scope}:${name}`;
}

export function safeJsonParse<T>(raw: string | null | undefined, fallback: T, validate?: (v: unknown) => v is T): T {
  if (raw == null || raw === "") return fallback;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (validate && !validate(parsed)) return fallback;
    return (parsed as T) ?? fallback;
  } catch {
    return fallback;
  }
}

export function getDefaultStore(): KVStore | null {
  try {
    if (typeof window === "undefined" || !window.localStorage) return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

export function loadJson<T>(
  key: string,
  fallback: T,
  validate?: (v: unknown) => v is T,
  store: KVStore | null = getDefaultStore(),
): T {
  if (!store) return fallback;
  try {
    return safeJsonParse(store.getItem(key), fallback, validate);
  } catch {
    return fallback;
  }
}

export function saveJson(key: string, value: unknown, store: KVStore | null = getDefaultStore()): boolean {
  if (!store) return false;
  try {
    store.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function removeKey(key: string, store: KVStore | null = getDefaultStore()): void {
  try {
    store?.removeItem(key);
  } catch {
    /* ignore */
  }
}

/** In-memory store (tests, SSR fallback). */
export function memoryStore(initial: Record<string, string> = {}): KVStore & { data: Record<string, string> } {
  const data: Record<string, string> = { ...initial };
  return {
    data,
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => {
      data[k] = v;
    },
    removeItem: (k) => {
      delete data[k];
    },
  };
}
