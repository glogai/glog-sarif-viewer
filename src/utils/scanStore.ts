import { loadSarifText, persistSarif, PersistOutcome, restoreSarif, STORAGE_KEY, STORAGE_NAME_KEY } from './sarifLoad';
import type { SarifFinding } from './sarifParser';

// Keeps the last opened scan for the next visit in IndexedDB, which holds files far larger than
// localStorage's few megabytes. localStorage stays as the fallback where IndexedDB cannot be
// used, and a scan an older version kept there moves to IndexedDB the first time it is restored.

export interface StoredScan {
  name: string | null;
  text: string;
  /** ISO time the scan was saved; '' when unknown (moved over from localStorage). */
  savedAt: string;
}

/** Where the last scan is kept. IndexedDB in the browser; an in-memory fake in tests. */
export interface ScanBackend {
  get(): Promise<StoredScan | undefined>;
  set(scan: StoredScan): Promise<void>;
  clear(): Promise<void>;
}

const DB_NAME = 'glog-sarif';
const STORE = 'scans';
const KEY = 'last';
const OPEN_TIMEOUT_MS = 3000;

const done = <T>(request: IDBRequest<T>) => new Promise<T>((resolve, reject) => {
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});

/** The IndexedDB backend, or null where the browser has no IndexedDB. */
export const indexedDbBackend = (factory: IDBFactory | undefined = globalThis.indexedDB): ScanBackend | null => {
  if (!factory) return null;
  let db: Promise<IDBDatabase> | null = null;
  const open = () => {
    if (!db) {
      db = new Promise<IDBDatabase>((resolve, reject) => {
        const request = factory.open(DB_NAME, 1);
        // Another tab holding an older version open would leave this pending for ever.
        const timer = setTimeout(() => reject(new Error('IndexedDB open timed out')), OPEN_TIMEOUT_MS);
        request.onupgradeneeded = () => request.result.createObjectStore(STORE);
        request.onsuccess = () => { clearTimeout(timer); resolve(request.result); };
        request.onerror = () => { clearTimeout(timer); reject(request.error); };
        request.onblocked = () => { clearTimeout(timer); reject(new Error('IndexedDB open blocked')); };
      });
      db.catch(() => { db = null; });
    }
    return db;
  };
  const run = async <T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>) => {
    const tx = (await open()).transaction(STORE, mode);
    // A write is only kept once its transaction commits (quota errors surface here).
    const committed = new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error('IndexedDB transaction aborted'));
    });
    const result = await done(work(tx.objectStore(STORE)));
    if (mode === 'readwrite') await committed;
    else committed.catch(() => undefined);
    return result;
  };
  return {
    get: () => run('readonly', store => store.get(KEY) as IDBRequest<StoredScan | undefined>),
    set: async scan => { await run('readwrite', store => store.put(scan, KEY)); },
    clear: async () => { await run('readwrite', store => store.delete(KEY)); },
  };
};

const isQuota = (err: unknown) => {
  const name = (err as { name?: string } | null)?.name;
  return name === 'QuotaExceededError' || name === 'NS_ERROR_DOM_QUOTA_REACHED';
};

const clearLegacy = (storage: Storage | undefined) => {
  try {
    storage?.removeItem(STORAGE_KEY);
    storage?.removeItem(STORAGE_NAME_KEY);
  } catch { /* nothing to clean */ }
};

/**
 * Keep the scan for the next visit. Whatever cannot be kept is cleared everywhere, so a reload
 * never brings back an older, different scan.
 */
export const saveLastScan = async (
  backend: ScanBackend | null,
  legacy: Storage | undefined,
  name: string,
  text: string,
  now: Date = new Date(),
): Promise<PersistOutcome> => {
  if (backend) {
    try {
      await backend.set({ name, text, savedAt: now.toISOString() });
      clearLegacy(legacy);
      return 'saved';
    } catch (err) {
      try { await backend.clear(); } catch { /* unusable; nothing to clean */ }
      if (isQuota(err)) {
        clearLegacy(legacy);
        return 'too-large';
      }
      // IndexedDB refused for another reason (private mode in some browsers): try localStorage.
    }
  }
  return persistSarif(legacy, name, text);
};

/** Forget the kept scan everywhere, so the next visit opens on the welcome card (Close scan). */
export const clearLastScan = async (backend: ScanBackend | null, legacy: Storage | undefined): Promise<void> => {
  try { await backend?.clear(); } catch { /* unusable; nothing kept there anyway */ }
  clearLegacy(legacy);
};

export interface RestoredScan {
  name: string | null;
  findings: SarifFinding[];
  data: unknown;
  /** When it was saved; null for a scan an older version kept in localStorage. */
  savedAt: Date | null;
}

/** The scan kept by saveLastScan, or null when there is none or it no longer parses. */
export const loadLastScan = async (backend: ScanBackend | null, legacy: Storage | undefined): Promise<RestoredScan | null> => {
  if (backend) {
    try {
      const stored = await backend.get();
      if (stored?.text) {
        const result = loadSarifText(stored.text);
        if (!result.ok) {
          await backend.clear().catch(() => undefined);
          return null;
        }
        const savedAt = new Date(stored.savedAt);
        return {
          name: stored.name || null,
          findings: result.findings,
          data: result.data,
          savedAt: Number.isNaN(savedAt.getTime()) ? null : savedAt,
        };
      }
    } catch {
      // Unreadable IndexedDB: fall back to whatever localStorage holds.
    }
  }
  const old = restoreSarif(legacy);
  if (!old) return null;
  if (backend) {
    // Move it over, so localStorage's few megabytes are free and the next save starts clean.
    const text = legacy?.getItem(STORAGE_KEY);
    if (text) {
      try {
        // When it was saved is unknown; '' keeps "saved <time>" off the restored notice.
        await backend.set({ name: old.name, text, savedAt: '' });
        clearLegacy(legacy);
      } catch { /* keep it where it is */ }
    }
  }
  return { ...old, savedAt: null };
};
