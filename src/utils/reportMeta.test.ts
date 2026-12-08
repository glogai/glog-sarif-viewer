import { describe, it, expect } from 'vitest';
import { describeFilters, metaRows, scanMeta } from './reportMeta';

describe('scanMeta', () => {
  it('reads the file name, tool with version and scan time', () => {
    const meta = scanMeta({
      runs: [{ tool: { driver: { name: 'Glog.AI', version: '1.0.0' } }, invocations: [{ endTimeUtc: '2026-11-30T10:15:00Z' }] }],
    }, 'bookstore.sarif', 96);
    expect(meta.fileName).toBe('bookstore.sarif');
    expect(meta.tool).toBe('Glog.AI 1.0.0');
    expect(meta.scanTime).toMatch(/2026/);
    expect(meta.totalFindings).toBe(96);
  });

  it('prefers semanticVersion, lists each tool once and skips what is missing', () => {
    const meta = scanMeta({
      runs: [
        { tool: { driver: { name: 'CodeQL', version: '2.15', semanticVersion: '2.15.3' } } },
        { tool: { driver: { name: 'CodeQL', semanticVersion: '2.15.3' } } },
        { tool: { driver: { name: 'Semgrep' } }, invocations: [{ startTimeUtc: 'not a date' }] },
      ],
    });
    expect(meta.tool).toBe('CodeQL 2.15.3, Semgrep');
    expect(meta.scanTime).toBeUndefined();
    expect(meta.fileName).toBeUndefined();
  });

  it('copes with a log that has no runs', () => {
    expect(scanMeta(null)).toEqual({ fileName: undefined, tool: undefined, scanTime: undefined, totalFindings: undefined });
  });
});

describe('metaRows', () => {
  it('states the scope of a filtered report against the whole scan', () => {
    const rows = metaRows({ fileName: 'a.sarif', tool: 'X 1', totalFindings: 96 }, 12, true, 'now');
    expect(rows).toEqual([
      ['Source file', 'a.sarif'], ['Tool', 'X 1'],
      ['Scope', '12 of 96 findings, as filtered in the viewer'], ['Generated', 'now'],
    ]);
  });

  it('says "All N findings" when nothing is filtered', () => {
    expect(metaRows({}, 1, false, 'now')).toEqual([['Scope', 'All 1 finding'], ['Generated', 'now']]);
  });
});

describe('describeFilters', () => {
  const label = (l: string) => l.charAt(0).toUpperCase() + l.slice(1);
  it('names only the filters that remove findings', () => {
    expect(describeFilters('  SQL ', null, [], label)).toBe('search "SQL"');
    expect(describeFilters('', ['high', 'medium'], ['CWE-89'], label)).toBe('severity High, Medium; tag CWE-89');
    expect(describeFilters('', null, ['a', 'b'], label)).toBe('tags a, b');
    expect(describeFilters('', null, [], label)).toBe('');
  });

  it('feeds the scope line', () => {
    expect(metaRows({ totalFindings: 96, filter: 'search "SQL"' }, 15, true, 'now')[0])
      .toEqual(['Scope', '15 of 96 findings, filtered by search "SQL"']);
  });
});
