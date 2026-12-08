import { parseSarifData, SarifFinding, SarifLog } from './sarifParser';

// Loading a SARIF file and keeping the last one for the next visit. Pure apart from the Storage
// passed in, so the rules are testable without a browser.

// One flat shape (the app compiles without strictNullChecks, where a union on `ok` does not narrow).
export type LoadResult = { ok: boolean; data?: unknown; findings?: SarifFinding[]; error?: string };

/** Parse file text into findings, or explain in one sentence why it is not a SARIF log. */
export const loadSarifText = (text: string): LoadResult => {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, error: 'it is not valid JSON' };
  }
  if (!data || typeof data !== 'object' || !Array.isArray((data as SarifLog).runs)) {
    return { ok: false, error: 'it has no "runs" array, so it is not a SARIF log' };
  }
  try {
    return { ok: true, data, findings: parseSarifData(data as SarifLog) };
  } catch {
    return { ok: false, error: 'its runs or results are not in SARIF format' };
  }
};

/** window.localStorage, or undefined where reading it throws (site data blocked, sandboxed frame). */
export const safeLocalStorage = (): Storage | undefined => {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
};

/** Bundled sample scan (a deliberately vulnerable bookstore), precached by the service worker so it opens offline. */
export const DEMO_SCAN_URL = `${import.meta.env.BASE_URL}demo.sarif`;
export const DEMO_SCAN_NAME = 'demo-bookstore.sarif';

export const STORAGE_KEY = 'lastSarifFile';
export const STORAGE_NAME_KEY = 'lastSarifFileName';

export type PersistOutcome = 'saved' | 'too-large' | 'unavailable';

/**
 * Keep the file for the next visit. When it cannot be stored (quota or no storage) the previously
 * saved file is removed too, so a reload never brings back an older, different scan.
 */
export const persistSarif = (storage: Storage | undefined, name: string, text: string): PersistOutcome => {
  if (!storage) return 'unavailable';
  try {
    storage.setItem(STORAGE_KEY, text);
    storage.setItem(STORAGE_NAME_KEY, name);
    return 'saved';
  } catch (err) {
    try {
      storage.removeItem(STORAGE_KEY);
      storage.removeItem(STORAGE_NAME_KEY);
    } catch { /* storage is unusable; nothing left to clean */ }
    const quota = err instanceof DOMException && (err.name === 'QuotaExceededError' || err.name === 'NS_ERROR_DOM_QUOTA_REACHED');
    return quota ? 'too-large' : 'unavailable';
  }
};

/** The file kept by persistSarif, or null when there is none or it no longer parses. */
// name is null for an entry saved before file names were stored.
export const restoreSarif = (storage: Storage | undefined): { name: string | null; findings: SarifFinding[]; data: unknown } | null => {
  try {
    const text = storage?.getItem(STORAGE_KEY);
    if (!text) return null;
    const result = loadSarifText(text);
    if (!result.ok) {
      storage!.removeItem(STORAGE_KEY);
      storage!.removeItem(STORAGE_NAME_KEY);
      return null;
    }
    return { name: storage!.getItem(STORAGE_NAME_KEY) || null, findings: result.findings, data: result.data };
  } catch {
    return null;
  }
};
