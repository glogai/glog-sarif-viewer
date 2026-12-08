import { describe, it, expect } from 'vitest';
import { compareFindings, filterFindings, findingFromSearch, findingHash, findingTitle, locationParts, searchWithFinding, sortBySeverity, tagsOf, visibleTags } from './findingView';
import { severityTone, TONE_CLASSES } from '@/lib/severityTone';
import type { SarifFinding } from './sarifParser';

const f = (level: string, message: string, filePath = 'a.java', line = 1) => ({ level, message, filePath, line }) as unknown as SarifFinding;

describe('severity tones', () => {
  it('maps every level of both scales, standard levels to their security counterpart', () => {
    expect(['critical', 'high', 'error', 'medium', 'warning', 'low', 'note', 'informational', 'info'].map(severityTone))
      .toEqual(['critical', 'high', 'high', 'medium', 'medium', 'low', 'low', 'info', 'info']);
    expect(severityTone('HIGH')).toBe('high');
    expect(severityTone(undefined)).toBe('info');
  });

  it('every tone has badge, icon and bar classes from the severity tokens', () => {
    for (const cls of Object.values(TONE_CLASSES)) {
      expect(cls.badge).toMatch(/^bg-sev-\S+ text-sev-\S+-fg$/);
      expect(cls.icon).toMatch(/^text-sev-\S+-text$/);
      expect(cls.bar).toMatch(/^border-l-sev-/);
    }
  });
});

describe('severity-first order', () => {
  it('puts higher severities first across both scales', () => {
    const sorted = sortBySeverity([f('low', 'a'), f('medium', 'b'), f('high', 'c'), f('note', 'd'), f('error', 'e'), f('critical', 'f')]);
    expect(sorted.map(x => x.level)).toEqual(['critical', 'high', 'error', 'medium', 'low', 'note']);
  });

  it('keeps one issue in several places together, ordered by file and line', () => {
    const sorted = sortBySeverity([
      f('high', 'SQL injection', 'b.java', 80), f('high', 'Command injection', 'c.java', 5),
      f('high', 'SQL injection', 'b.java', 67), f('high', 'SQL injection', 'a.java', 90),
    ]);
    expect(sorted.map(x => `${x.message}@${x.filePath}:${x.line}`)).toEqual([
      'Command injection@c.java:5', 'SQL injection@a.java:90', 'SQL injection@b.java:67', 'SQL injection@b.java:80',
    ]);
  });

  it('does not reorder the input array', () => {
    const input = [f('low', 'a'), f('high', 'b')];
    sortBySeverity(input);
    expect(input.map(x => x.level)).toEqual(['low', 'high']);
    expect(compareFindings(input[0], input[0])).toBe(0);
  });
});

describe('findingTitle', () => {
  it('uses a short one-line message as is', () => {
    expect(findingTitle('SQL Injection via JWT Kid Header')).toEqual({ title: 'SQL Injection via JWT Kid Header', full: false });
  });

  it('takes the first line of a multi-line message and asks for the full text', () => {
    expect(findingTitle('Tainted data reaches a sink.\nPath: a -> b -> c')).toEqual({ title: 'Tainted data reaches a sink.', full: true });
  });

  it('cuts a long line at a sentence, or at a word with an ellipsis', () => {
    const sentence = `${'This value flows into a query without escaping. '.repeat(2)}${'More detail follows here. '.repeat(6)}`;
    const t = findingTitle(sentence);
    expect(t.full).toBe(true);
    expect(t.title.endsWith('.')).toBe(true);
    expect(t.title.length).toBeLessThanOrEqual(160);
    const words = findingTitle('word '.repeat(60)).title;
    expect(words.endsWith('...')).toBe(true);
    expect(words).not.toMatch(/\s\.\.\.$/);
  });
});

describe('locationParts', () => {
  it('splits the file name from its directory and builds path:line to copy', () => {
    expect(locationParts({ filePath: 'src/main/Endpoint.java', line: 73, column: 31 }))
      .toEqual({ label: 'Endpoint.java:73:31', dir: 'src/main', copyText: 'src/main/Endpoint.java:73' });
    expect(locationParts({ filePath: 'pom.xml' })).toEqual({ label: 'pom.xml', dir: '', copyText: 'pom.xml' });
    expect(locationParts({})).toBeNull();
  });
});

describe('finding links', () => {
  const a = { id: JSON.stringify(['R1', 'high', 'src/A.java', 7, 'a long message '.repeat(50)]) };
  const b = { id: JSON.stringify(['R1', 'high', 'src/A.java', 8, 'a long message '.repeat(50)]) };

  it('hashes ids to short, stable, distinct URL-safe names', () => {
    expect(findingHash(a.id)).toBe(findingHash(a.id));
    expect(findingHash(a.id)).not.toBe(findingHash(b.id));
    expect(findingHash(a.id)).toMatch(/^[0-9a-z]{1,11}$/);
  });

  it('finds the finding a URL names and ignores unknown or missing names', () => {
    expect(findingFromSearch(`?f=${findingHash(b.id)}`, [a, b])).toBe(b);
    expect(findingFromSearch('?f=nope', [a, b])).toBeNull();
    expect(findingFromSearch('', [a, b])).toBeNull();
  });

  it('sets and removes the finding while keeping other parameters', () => {
    expect(searchWithFinding('?x=1', 'abc')).toBe('?x=1&f=abc');
    expect(searchWithFinding('?x=1&f=abc', null)).toBe('?x=1');
    expect(searchWithFinding('?f=abc', null)).toBe('');
  });
});

describe('severity marks in the Markdown reports', () => {
  it('follow the app colours and never repeat', async () => {
    const { getSeverityEmoji } = await import('./sarifParser');
    const marks = ['critical', 'high', 'medium', 'low', 'info'].map(getSeverityEmoji);
    expect(marks).toEqual(['⛔', '🔴', '🟠', '🟡', '🔵']);
    expect(getSeverityEmoji('error')).toBe('🔴');
    expect(getSeverityEmoji('note')).toBe('🟡');
  });
});

describe('filterFindings', () => {
  const all = ['critical', 'high', 'medium', 'low'];
  const findings = [
    { level: 'low', message: 'Verbose logging', ruleId: 'R-LOG', filePath: 'src/Log.java', line: 3, tags: ['CWE-532', 'security'] },
    { level: 'high', message: 'SQL injection', ruleId: 'R-SQL', filePath: 'src/main/Users.java', line: 42, tags: ['CWE-89', 'confidence:high'] },
    { level: 'medium', message: 'Weak hash', ruleId: 'R-HASH', filePath: 'src/Hash.java', line: 10, tags: ['CWE-327'] },
  ] as unknown as SarifFinding[];

  it('sorts most severe first and keeps everything with no filters', () => {
    expect(filterFindings(findings, { query: '', levels: all, tags: [] }).map(f => f.level)).toEqual(['high', 'medium', 'low']);
  });

  it('matches the query against message, rule id and path, ignoring case', () => {
    const titles = (query: string) => filterFindings(findings, { query, levels: all, tags: [] }).map(f => f.message);
    expect(titles('sql')).toEqual(['SQL injection']);
    expect(titles('r-hash')).toEqual(['Weak hash']);
    expect(titles('users.java')).toEqual(['SQL injection']);
    expect(titles('src/')).toHaveLength(3);
  });

  it('filters by level and by any of the chosen tags', () => {
    expect(filterFindings(findings, { query: '', levels: ['low'], tags: [] })).toHaveLength(1);
    expect(filterFindings(findings, { query: '', levels: all, tags: ['CWE-89', 'CWE-532'] }).map(f => f.ruleId)).toEqual(['R-SQL', 'R-LOG']);
    // Hidden tags never match.
    expect(filterFindings(findings, { query: '', levels: all, tags: ['security'] })).toHaveLength(0);
  });

  it('hides confidence and the generic security tag', () => {
    expect(visibleTags(['CWE-89', 'Confidence: High', 'Security', 'owasp'])).toEqual(['CWE-89', 'owasp']);
    expect(tagsOf(findings)).toEqual(['CWE-327', 'CWE-532', 'CWE-89']);
  });
});
