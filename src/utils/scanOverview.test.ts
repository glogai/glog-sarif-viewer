import { describe, it, expect } from 'vitest';
import { scanOverview } from './scanOverview';

const f = (level: string, tags: string[] = [], filePath = 'src/A.java') => ({ level, tags, filePath });

describe('scanOverview', () => {
  it('counts severities most severe first and only lists those present', () => {
    const o = scanOverview([f('low'), f('high'), f('high'), f('error'), f('note')]);
    expect(o.total).toBe(5);
    expect(o.tones).toEqual([
      { tone: 'high', count: 3, levels: ['error', 'high'] },
      { tone: 'low', count: 2, levels: ['low', 'note'] },
    ]);
  });

  it('ranks CWEs by count, counting a finding once per CWE', () => {
    const o = scanOverview([f('high', ['CWE-89', 'cwe-89']), f('high', ['CWE-89']), f('low', ['CWE-79', 'security'])]);
    expect(o.topCwes).toEqual([{ key: 'CWE-89', count: 2 }, { key: 'CWE-79', count: 1 }]);
  });

  it('breaks ties numerically and caps the lists', () => {
    const o = scanOverview([f('low', ['CWE-200']), f('low', ['CWE-22']), f('low', ['CWE-1004'])], 2);
    expect(o.topCwes.map(c => c.key)).toEqual(['CWE-22', 'CWE-200']);
  });

  it('ranks files and skips findings without a location', () => {
    const o = scanOverview([f('low', [], 'b.js'), f('low', [], 'a.js'), f('low', [], 'b.js'), f('low', [], '')]);
    expect(o.topFiles).toEqual([{ key: 'b.js', count: 2 }, { key: 'a.js', count: 1 }]);
  });
});
