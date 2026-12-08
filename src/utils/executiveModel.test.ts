import { describe, it, expect } from 'vitest';
import { buildExecutiveModel, fixAdvice, joinList, TOP_CATEGORIES, TOP_ISSUES } from './executiveModel';

const f = (level: string, message: string, cwe: number, filePath = 'src/App.java', line = 1, description?: string) =>
  ({ level, message, tags: [`CWE-${cwe}`], ruleId: `R-${cwe}`, filePath, line, description });

describe('buildExecutiveModel', () => {
  it('leads with the urgent count and the largest category', () => {
    const m = buildExecutiveModel([f('high', 'SQLi', 89), f('high', 'SQLi', 89, 'b.java'), f('medium', 'Weak hash', 327)]);
    expect(m.headline).toBe('3 findings in 2 files. 2 High findings need attention first. The largest group is A03:2021 Injection (2 findings).');
    expect(m.severity.map(s => `${s.label}:${s.count}`)).toEqual(['High:2', 'Medium:1']);
  });

  it('says so when nothing is Critical or High', () => {
    const m = buildExecutiveModel([f('medium', 'Weak hash', 327), f('low', 'Verbose', 209)]);
    expect(m.headline).toBe('2 findings in 1 file, none of them Critical or High. 1 Medium and 1 Low.');
    expect(m.actions[0]).not.toMatch(/^Fix the/);
  });

  it('orders categories by worst severity, then size, and folds the rest into Other', () => {
    const findings = [
      ...Array.from({ length: 5 }, (_, i) => f('medium', `Path ${i}`, 22)),
      f('high', 'SSRF', 918),
      ...[79, 89, 287, 327, 502, 611, 117, 400, 1004, 798].map(c => f('low', `CWE ${c}`, c)),
    ];
    const m = buildExecutiveModel(findings);
    expect(m.categories[0].name).toBe('A10:2021 Server-Side Request Forgery');
    expect(m.categories[1]).toMatchObject({ name: 'A01:2021 Broken Access Control', count: 5, breakdown: '5 Medium' });
    expect(m.categories).toHaveLength(TOP_CATEGORIES);
    const shown = m.categories.reduce((n, c) => n + c.count, 0);
    expect(shown + m.otherCategories.count).toBe(findings.length);
  });

  it('caps the top issues but keeps every finding in the appendix', () => {
    const findings = Array.from({ length: 14 }, (_, i) => f('medium', `Issue ${i}`, 89, `f${i}.js`));
    const m = buildExecutiveModel(findings);
    expect(m.issues).toHaveLength(TOP_ISSUES);
    expect(m.moreIssues).toBe(4);
    expect(m.appendix).toHaveLength(14);
  });

  it('names mixed severities within one issue and points at hotspot files', () => {
    const m = buildExecutiveModel([
      f('high', 'XSS', 79, 'a.js', 1), f('medium', 'XSS', 79, 'a.js', 2), f('medium', 'XSS', 79, 'a.js', 3),
    ]);
    expect(m.issues[0]).toMatchObject({ levelLabel: 'High', breakdown: '1 High, 2 Medium', locations: ['a.js:1', 'a.js:2', 'a.js:3'] });
    expect(m.actions).toContain('Review `a.js` (1 High, 2 Medium) as a whole: it has 3 or more findings.');
  });

});

describe('review fixes', () => {
  it('folds an issue reported again by the same rule at the same lines into the one it repeats', () => {
    const csrf = (message: string, filePath: string, line: number) => ({ level: 'high', message, tags: ['CWE-352'], ruleId: 'R-CSRF', filePath, line });
    const m = buildExecutiveModel([
      csrf('Insufficient CSRF Protection', 'a.java', 80), csrf('Insufficient CSRF Protection', 'b.java', 33),
      csrf('Insufficient CSRF Token Protection', 'b.java', 33),
      { level: 'high', message: 'Open Redirect', tags: ['CWE-601'], ruleId: 'R-OR', filePath: 'c.java', line: 5 },
    ]);
    expect(m.issues.map(i => i.title)).toEqual(['Insufficient CSRF Protection', 'Open Redirect']);
    expect(m.issues[0].alsoReportedAs).toEqual(['Insufficient CSRF Token Protection']);
    expect(m.moreIssues).toBe(0);
    expect(m.appendix).toHaveLength(4);
  });

  it('says which location the risk and fix were written for when write-ups differ', () => {
    const xss = (filePath: string, description: string) => ({ level: 'high', message: 'XSS', tags: ['CWE-79'], ruleId: 'R', filePath, line: 1, description });
    const differ = buildExecutiveModel([xss('a.js', '## Description\n\ninnerHTML copy.'), xss('b.js', '## Description\n\njQuery append.')]);
    expect(differ.issues[0]).toMatchObject({ risk: 'innerHTML copy.', writtenFor: 'a.js:1' });
    const same = buildExecutiveModel([xss('a.js', '## Description\n\nSame.'), xss('b.js', '## Description\n\nSame.')]);
    expect(same.issues[0].writtenFor).toBe('');
  });

  it('lists files with several findings by severity, counting findings as the appendix does', () => {
    const at = (level: string, filePath: string, line: number, ruleId = 'R') => ({ level, message: `M${line}`, tags: ['CWE-89'], ruleId, filePath, line });
    const m = buildExecutiveModel([
      at('medium', 'Hash.java', 37, 'H1'), at('medium', 'Hash.java', 39, 'H2'), at('medium', 'Hash.java', 55, 'H1'),
      // Two findings by one rule on one line still count as two, as the appendix lists them.
      at('high', 'Forged.java', 78), at('high', 'Forged.java', 78), at('high', 'Forged.java', 92),
    ]);
    expect(m.actions).toContain('Review `Forged.java` (3 High) and `Hash.java` (3 Medium) as a whole: each has 3 or more findings.');
  });

  it('picks the most widespread urgent issues for the fix-pattern actions', () => {
    const many = (title: string, level: string, n: number) => Array.from({ length: n }, (_, i) => ({ level, message: title, tags: ['CWE-79'], ruleId: title, filePath: `${title}${i}.js`, line: 1 }));
    const m = buildExecutiveModel([...many('Six', 'high', 6), ...many('Thirteen', 'high', 13), ...many('Seven', 'low', 7), ...many('Five', 'high', 5)]);
    const widespread = m.actions.filter(a => a.includes('apply the same fix pattern'));
    expect(widespread.map(a => a.slice(0, 12))).toEqual(['"Thirteen" a', '"Six" appear']);
  });

  it('names each urgent level once when there are several', () => {
    const m = buildExecutiveModel([f('critical', 'RCE', 78), f('high', 'SQLi', 89)]);
    expect(m.actions[0]).toMatch(/^Fix the Critical and High findings \(1 Critical, 1 High\) first/);
  });

  it('speaks the scale of a standard-level scan, with correct agreement', () => {
    expect(buildExecutiveModel([f('warning', 'W', 327), f('note', 'N', 209)]).headline)
      .toBe('2 findings in 1 file, none of them Error. 1 Warning and 1 Note.');
    expect(buildExecutiveModel([f('error', 'E', 89)]).headline).toBe('1 finding in 1 file. 1 Error finding needs attention first.');
  });

  it('mentions exact duplicates the parser merged', () => {
    const m = buildExecutiveModel([{ ...f('high', 'SQLi', 89), occurrenceCount: 3 }]);
    expect(m.headline).toMatch(/^1 finding in 1 file \(3 SARIF results, exact duplicates merged\)\./);
  });

  it('gives the Other row a severity mix and labels findings without a category as not mapped', () => {
    const findings = [...[79, 89, 287, 327, 502, 611, 117, 400, 918].map(c => f('low', `CWE ${c}`, c)),
      { level: 'medium', message: 'No CWE', filePath: 'x.js', line: 1 }];
    const m = buildExecutiveModel(findings);
    expect(m.otherCategories.count).toBe(findings.length - m.categories.reduce((n, c) => n + c.count, 0));
    expect(m.otherCategories.breakdown).toMatch(/Low/);
    expect(m.appendix.find(r => r.title === 'No CWE')?.category).toBe('Not mapped');
  });

  it('only suggests a shared fix when the locations cluster in few files', () => {
    const scattered = buildExecutiveModel(Array.from({ length: 6 }, (_, i) => f('high', 'XSS', 79, `p${i}.js`)));
    expect(scattered.actions.some(a => a.includes('appears in 6 places across 6 files: apply the same fix pattern'))).toBe(true);
    const clustered = buildExecutiveModel(Array.from({ length: 6 }, (_, i) => f('high', 'XSS', 79, `p${i % 2}.js`, i + 1)));
    expect(clustered.actions.some(a => a.includes('appears 6 times in 2 files: fix it once in shared code'))).toBe(true);
  });
});

describe('fixAdvice', () => {
  const writeUp = (sections: Record<string, string>) =>
    Object.entries(sections).map(([h, body]) => `## ${h}\n\n${body}`).join('\n\n');

  it('prefers mitigation advice over the code fix section', () => {
    expect(fixAdvice(writeUp({
      'Vulnerability Description': 'Bad.',
      'Recommended Code Fix': 'Use the helper below.\n\n~~~java\ncode();\n~~~',
      'Additional Mitigation Advice': 'Validate every input against an allowlist.',
    }))).toBe('Validate every input against an allowlist.');
  });

  it('falls back to the prose of the fix section, never to code', () => {
    expect(fixAdvice(writeUp({ 'Recommended Code Fix': '~~~js\nsafe();\n~~~\n\nCall safe() instead.' }))).toBe('Call safe() instead.');
    expect(fixAdvice(writeUp({ 'Recommended Code Fix': '~~~js\nsafe();\n~~~' }))).toBe('');
    expect(fixAdvice(undefined)).toBe('');
  });
});

it('joinList reads naturally', () => {
  expect(joinList([])).toBe('');
  expect(joinList(['a'])).toBe('a');
  expect(joinList(['a', 'b', 'c'])).toBe('a, b and c');
});
