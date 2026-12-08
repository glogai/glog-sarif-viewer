import { describe, it, expect, beforeEach, vi } from 'vitest';
import { parseListSize, readListSize, saveListSize, LIST_SIZE, SPLIT_STORAGE_KEY } from './splitLayoutStorage';

const legacy = (layout: number[], expandToSizes: Record<string, number> = {}) =>
  JSON.stringify({ 'detail-pane,findings-pane': { expandToSizes, layout } });

describe('parseListSize', () => {
  it('opens at the saved width', () => {
    expect(parseListSize('42')).toBe(42);
    expect(parseListSize('41.5')).toBe(41.5);
  });

  it('uses the default for a missing, unreadable or out-of-range width', () => {
    expect(parseListSize(null)).toBe(LIST_SIZE.initial);
    expect(parseListSize('wide')).toBe(LIST_SIZE.initial);
    expect(parseListSize('0')).toBe(LIST_SIZE.initial);
    expect(parseListSize('80')).toBe(LIST_SIZE.initial);
  });

  it('reads the width an earlier version saved, open or collapsed', () => {
    expect(parseListSize(null, legacy([40, 60]))).toBe(40);
    expect(parseListSize(null, legacy([0, 100], { 'findings-pane': 42 }))).toBe(42);
    expect(parseListSize(null, legacy([0, 100]))).toBe(LIST_SIZE.initial);
    expect(parseListSize(null, 'not json')).toBe(LIST_SIZE.initial);
    expect(parseListSize('35', legacy([40, 60]))).toBe(35);
  });
});

describe('saveListSize', () => {
  const store = new Map<string, string>();
  beforeEach(() => {
    store.clear();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => { store.set(k, v); },
    });
  });

  it('keeps the width of an open list and ignores a collapse', () => {
    saveListSize(41.2345);
    expect(store.get(SPLIT_STORAGE_KEY)).toBe('41.23');
    saveListSize(0);
    expect(readListSize()).toBe(41.23);
  });

  it('falls back to the default when storage is blocked', () => {
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } });
    expect(() => saveListSize(40)).not.toThrow();
    expect(readListSize()).toBe(LIST_SIZE.initial);
  });
});
