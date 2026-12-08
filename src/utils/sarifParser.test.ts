import { describe, it, expect } from 'vitest';
import { parseSarifData, getSeverityGroup, type SarifLog } from './sarifParser';

const sarif = (results: object[], rules: object[] = []) => ({
  version: '2.1.0',
  runs: [{ tool: { driver: { name: 'test', rules } }, results }],
}) as SarifLog;

const result = (over: Record<string, unknown> = {}) => ({
  ruleId: 'R1',
  level: 'error',
  message: { text: 'boom' },
  locations: [{ physicalLocation: { artifactLocation: { uri: 'src/a.py' }, region: { startLine: 7 } } }],
  ...over,
});

describe('parseSarifData', () => {
  it('returns [] when there are no runs', () => {
    expect(parseSarifData({})).toEqual([]);
    expect(parseSarifData({ runs: [] })).toEqual([]);
  });

  it('maps a result to a finding with rule, message, level and location', () => {
    const [f] = parseSarifData(sarif([result()]));
    expect(f.ruleId).toBe('R1');
    expect(f.message).toBe('boom');
    expect(f.level).toBe('error');
    expect(f.severityScale).toBe('standard');
    expect(f.filePath).toBe('src/a.py');
    expect(f.line).toBe(7);
    expect(f.occurrenceCount).toBe(1);
  });

  it('collapses exact duplicates and counts occurrences', () => {
    const findings = parseSarifData(sarif([result(), result()]));
    expect(findings).toHaveLength(1);
    expect(findings[0].occurrenceCount).toBe(2);
  });

  it('keeps results that differ by line as distinct findings', () => {
    const other = result({ locations: [{ physicalLocation: { artifactLocation: { uri: 'src/a.py' }, region: { startLine: 9 } } }] });
    expect(parseSarifData(sarif([result(), other]))).toHaveLength(2);
  });

  it('normalizes a security level and falls back to the rule security-severity', () => {
    const crit = parseSarifData(sarif([result({ level: 'critical' })]));
    expect(crit[0].level).toBe('critical');
    expect(crit[0].severityScale).toBe('security');

    const rules = [{ id: 'R1', properties: { 'security-severity': 'high' } }];
    const viaRule = parseSarifData(sarif([result({ level: undefined })], rules));
    expect(viaRule[0].level).toBe('high');
  });

  it('shows SARIF level none as Info', () => {
    expect(parseSarifData(sarif([result({ level: 'none' })]))[0].level).toBe('info');
  });

  it('maps a numeric security-severity score as GitHub does', () => {
    const levelFor = (score: string) =>
      parseSarifData(sarif([result({ level: undefined })], [{ id: 'R1', properties: { 'security-severity': score } }]))[0].level;
    expect(['9.8', '9.0', '8.8', '7.0', '6.5', '4.0', '3.9', '0.1', '0', '0.0'].map(levelFor))
      .toEqual(['critical', 'critical', 'high', 'high', 'medium', 'medium', 'low', 'low', 'informational', 'informational']);
    // Not a score: falls through to the default.
    expect(levelFor('11')).toBe('warning');
    expect(levelFor('high-ish')).toBe('warning');
  });

  it("uses the rule's default level when the result and security-severity give none", () => {
    const rules = [{ id: 'R1', defaultConfiguration: { level: 'error' } }];
    expect(parseSarifData(sarif([result({ level: undefined })], rules))[0].level).toBe('error');
    // A result's own level still wins.
    expect(parseSarifData(sarif([result({ level: 'note' })], rules))[0].level).toBe('note');
  });

  it('defaults an unknown level to warning (standard)', () => {
    const [f] = parseSarifData(sarif([result({ level: 'bogus' })]));
    expect(f.level).toBe('warning');
    expect(f.severityScale).toBe('standard');
  });
});

describe('getSeverityGroup', () => {
  it('groups standard and security levels', () => {
    expect(getSeverityGroup('error')).toBe('critical');
    expect(getSeverityGroup('critical')).toBe('critical');
    expect(getSeverityGroup('warning')).toBe('warning');
    expect(getSeverityGroup('note')).toBe('note');
  });
});
