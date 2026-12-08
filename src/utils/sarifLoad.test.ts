import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import { DEMO_SCAN_URL, loadSarifText, persistSarif, restoreSarif, safeLocalStorage, STORAGE_KEY, STORAGE_NAME_KEY } from './sarifLoad';

// In-memory Storage whose setItem can be made to fail like a full browser quota.
const fakeStorage = (opts: { quotaBytes?: number; broken?: boolean } = {}) => {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k: string) => (data.has(k) ? data.get(k)! : null),
    removeItem: (k: string) => { data.delete(k); },
    setItem: (k: string, v: string) => {
      if (opts.broken) throw new Error('SecurityError');
      if (opts.quotaBytes !== undefined && v.length > opts.quotaBytes) {
        throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
      }
      data.set(k, v);
    },
    clear: () => data.clear(), key: () => null, length: 0,
  } as unknown as Storage & { data: Map<string, string> };
};

const sarif = (message: string) => JSON.stringify({
  version: '2.1.0',
  runs: [{ tool: { driver: { name: 't', rules: [] } }, results: [{ ruleId: 'R1', level: 'error', message: { text: message } }] }],
});

describe('loadSarifText', () => {
  it('parses a SARIF log into findings', () => {
    const r = loadSarifText(sarif('hello'));
    expect(r.ok && r.findings.map(f => f.message)).toEqual(['hello']);
  });

  it('rejects text that is not JSON', () => {
    expect(loadSarifText('{nope')).toEqual({ ok: false, error: 'it is not valid JSON' });
  });

  it('rejects JSON without a runs array instead of showing an empty scan', () => {
    const r = loadSarifText('{"version":"2.1.0"}');
    expect(r.ok).toBe(false);
    expect(!r.ok && r.error).toMatch(/runs/);
    expect(loadSarifText('[]').ok).toBe(false);
    expect(loadSarifText('null').ok).toBe(false);
  });

  it('rejects runs or results of the wrong shape instead of throwing', () => {
    for (const bad of ['{"runs":[null]}', '{"runs":[{"results":{}}]}', '{"runs":[{"results":[null]}]}']) {
      const r = loadSarifText(bad);
      expect(r.ok, bad).toBe(false);
      expect(r.error).toMatch(/not in SARIF format/);
    }
  });

  it('accepts a valid log with no results', () => {
    const r = loadSarifText('{"runs":[]}');
    expect(r.ok && r.findings).toEqual([]);
  });
});

describe('safeLocalStorage', () => {
  it('returns undefined when reading localStorage throws', () => {
    const original = Object.getOwnPropertyDescriptor(globalThis, 'window');
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: { get localStorage() { throw new DOMException('Access is denied', 'SecurityError'); } },
    });
    try {
      expect(safeLocalStorage()).toBeUndefined();
      expect(restoreSarif(safeLocalStorage())).toBeNull();
      expect(persistSarif(safeLocalStorage(), 'a.sarif', sarif('a'))).toBe('unavailable');
    } finally {
      if (original) Object.defineProperty(globalThis, 'window', original); else delete (globalThis as { window?: unknown }).window;
    }
  });
});

describe('persistSarif / restoreSarif', () => {
  it('round-trips the file and its name', () => {
    const storage = fakeStorage();
    expect(persistSarif(storage, 'a.sarif', sarif('one'))).toBe('saved');
    const restored = restoreSarif(storage);
    expect(restored?.name).toBe('a.sarif');
    expect(restored?.findings.map(f => f.message)).toEqual(['one']);
  });

  it('a file too large to keep removes the older one, so reload cannot show a different scan', () => {
    const storage = fakeStorage({ quotaBytes: 400 });
    expect(persistSarif(storage, 'small.sarif', sarif('small'))).toBe('saved');
    expect(persistSarif(storage, 'big.sarif', sarif('x'.repeat(1000)))).toBe('too-large');
    expect(storage.data.has(STORAGE_KEY)).toBe(false);
    expect(storage.data.has(STORAGE_NAME_KEY)).toBe(false);
    expect(restoreSarif(storage)).toBeNull();
  });

  it('reports unavailable storage', () => {
    expect(persistSarif(fakeStorage({ broken: true }), 'a.sarif', sarif('a'))).toBe('unavailable');
    expect(persistSarif(undefined, 'a.sarif', sarif('a'))).toBe('unavailable');
  });

  it('drops a stored file that no longer parses', () => {
    const storage = fakeStorage();
    storage.setItem(STORAGE_KEY, '{broken');
    expect(restoreSarif(storage)).toBeNull();
    expect(storage.data.has(STORAGE_KEY)).toBe(false);
  });

  it('names an entry saved before file names were stored', () => {
    const storage = fakeStorage();
    storage.setItem(STORAGE_KEY, sarif('legacy'));
    expect(restoreSarif(storage)?.name).toBeNull();
  });
});

describe('bundled demo scan', () => {
  const read = (p: string) => fs.readFileSync(path.resolve(__dirname, '../..', 'public', p.replace(/^\//, '')), 'utf8');

  it('parses into findings', () => {
    const r = loadSarifText(read(DEMO_SCAN_URL));
    expect(r.ok).toBe(true);
    expect(r.findings.length).toBeGreaterThan(0);
  });

  it('is precached so "Open demo scan" works offline', () => {
    // The worker lists files relative to its scope (the app's base URL).
    expect(read('sw.js')).toContain(`'${DEMO_SCAN_URL.replace(/^\//, '')}'`);
  });

  it('carries no local paths from the machine that produced it', () => {
    const text = read(DEMO_SCAN_URL);
    expect(text).not.toMatch(/\/home\/|\/Users\//);
    // Every location is relative to the scanned project. (Write-ups may show a Windows path in
    // their example code, so the drive letter check is on the locations only.)
    const uris = [...text.matchAll(/"uri":\s*"([^"]*)"/g)].map(m => m[1]);
    expect(uris.length).toBeGreaterThan(0);
    for (const uri of uris) expect(uri).not.toMatch(/^(\/|file:|[A-Za-z]:)/);
  });
});
