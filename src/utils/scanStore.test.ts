import { describe, it, expect } from 'vitest';
import { clearLastScan, loadLastScan, saveLastScan, ScanBackend, StoredScan } from './scanStore';
import { STORAGE_KEY, STORAGE_NAME_KEY } from './sarifLoad';

const sarif = (message: string) => JSON.stringify({
  version: '2.1.0',
  runs: [{ tool: { driver: { name: 't', rules: [] } }, results: [{ ruleId: 'R1', level: 'error', message: { text: message } }] }],
});

// In-memory stand-ins for IndexedDB and localStorage, each able to fail like the real thing.
const fakeBackend = (opts: { quotaBytes?: number; broken?: boolean } = {}) => {
  let stored: StoredScan | undefined;
  const backend: ScanBackend & { peek: () => StoredScan | undefined; put: (s: StoredScan) => void } = {
    get: async () => { if (opts.broken) throw new Error('UnknownError'); return stored; },
    set: async scan => {
      if (opts.broken) throw new Error('InvalidStateError');
      if (opts.quotaBytes !== undefined && scan.text.length > opts.quotaBytes) throw new DOMException('full', 'QuotaExceededError');
      stored = scan;
    },
    clear: async () => { stored = undefined; },
    peek: () => stored,
    put: s => { stored = s; },
  };
  return backend;
};

const fakeStorage = (opts: { quotaBytes?: number } = {}) => {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k: string) => (data.has(k) ? data.get(k)! : null),
    removeItem: (k: string) => { data.delete(k); },
    setItem: (k: string, v: string) => {
      if (opts.quotaBytes !== undefined && v.length > opts.quotaBytes) throw new DOMException('full', 'QuotaExceededError');
      data.set(k, v);
    },
    clear: () => data.clear(), key: () => null, length: 0,
  } as unknown as Storage & { data: Map<string, string> };
};

describe('saveLastScan / loadLastScan', () => {
  it('keeps the scan in IndexedDB with its name and save time', async () => {
    const backend = fakeBackend();
    const when = new Date('2026-12-04T09:30:00Z');
    expect(await saveLastScan(backend, fakeStorage(), 'a.sarif', sarif('one'), when)).toBe('saved');
    const restored = await loadLastScan(backend, fakeStorage());
    expect(restored?.name).toBe('a.sarif');
    expect(restored?.findings.map(f => f.message)).toEqual(['one']);
    expect(restored?.savedAt?.toISOString()).toBe(when.toISOString());
  });

  it('holds files far larger than localStorage would', async () => {
    const legacy = fakeStorage({ quotaBytes: 1000 });
    const big = sarif('x'.repeat(50_000));
    expect(await saveLastScan(fakeBackend(), legacy, 'big.sarif', big)).toBe('saved');
  });

  it('a file too large even for IndexedDB clears the older scan instead of keeping it', async () => {
    const backend = fakeBackend({ quotaBytes: 500 });
    const legacy = fakeStorage();
    await saveLastScan(backend, legacy, 'small.sarif', sarif('small'));
    expect(await saveLastScan(backend, legacy, 'big.sarif', sarif('x'.repeat(1000)))).toBe('too-large');
    expect(backend.peek()).toBeUndefined();
    expect(await loadLastScan(backend, legacy)).toBeNull();
  });

  it('falls back to localStorage when IndexedDB is unusable', async () => {
    const legacy = fakeStorage();
    expect(await saveLastScan(fakeBackend({ broken: true }), legacy, 'a.sarif', sarif('one'))).toBe('saved');
    expect(legacy.data.get(STORAGE_NAME_KEY)).toBe('a.sarif');
    const restored = await loadLastScan(fakeBackend({ broken: true }), legacy);
    expect(restored?.name).toBe('a.sarif');
    expect(restored?.savedAt).toBeNull();
  });

  it('works with no IndexedDB at all', async () => {
    const legacy = fakeStorage();
    expect(await saveLastScan(null, legacy, 'a.sarif', sarif('one'))).toBe('saved');
    expect((await loadLastScan(null, legacy))?.name).toBe('a.sarif');
  });

  it('moves a scan an older version kept in localStorage over to IndexedDB', async () => {
    const legacy = fakeStorage();
    legacy.setItem(STORAGE_KEY, sarif('old'));
    legacy.setItem(STORAGE_NAME_KEY, 'old.sarif');
    const backend = fakeBackend();
    const restored = await loadLastScan(backend, legacy);
    expect(restored?.name).toBe('old.sarif');
    expect(backend.peek()?.name).toBe('old.sarif');
    expect(legacy.data.size).toBe(0);
    // Its save time is unknown, so the next restore does not invent one.
    expect((await loadLastScan(backend, legacy))?.savedAt).toBeNull();
  });

  it('a save to IndexedDB removes the copy an older version left in localStorage', async () => {
    const legacy = fakeStorage();
    legacy.setItem(STORAGE_KEY, sarif('old'));
    await saveLastScan(fakeBackend(), legacy, 'new.sarif', sarif('new'));
    expect(legacy.data.size).toBe(0);
  });

  it('drops a stored scan that no longer parses', async () => {
    const backend = fakeBackend();
    backend.put({ name: 'bad.sarif', text: '{broken', savedAt: new Date().toISOString() });
    expect(await loadLastScan(backend, fakeStorage())).toBeNull();
    expect(backend.peek()).toBeUndefined();
  });
});

describe('clearLastScan', () => {
  it('forgets the kept scan in both backends', async () => {
    const backend = fakeBackend();
    const storage = fakeStorage();
    await saveLastScan(backend, storage, 'a.sarif', sarif('kept'));
    expect(backend.peek()).toBeDefined();
    await clearLastScan(backend, storage);
    expect(backend.peek()).toBeUndefined();
    expect(await loadLastScan(backend, storage)).toBeNull();
  });

  it('survives a broken backend and clears the legacy keys anyway', async () => {
    const backend = fakeBackend({ broken: true });
    const storage = fakeStorage();
    // An old-style entry: kept in localStorage only.
    storage.setItem(STORAGE_KEY, sarif('legacy'));
    storage.setItem(STORAGE_NAME_KEY, 'legacy.sarif');
    await clearLastScan(backend, storage);
    expect(storage.getItem(STORAGE_KEY)).toBeNull();
    expect(storage.getItem(STORAGE_NAME_KEY)).toBeNull();
  });
});
