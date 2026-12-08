import { describe, it, expect } from 'vitest';
import {
  attackTechniqueIds, cweIds, groupByMapping, mappedCounts, mappingLabels, riskCategory, CWE_TOP25_2024,
} from './frameworkMappings';

describe('CWE ids', () => {
  it('reads CWE ids from tags and rule ids in common spellings', () => {
    expect(cweIds({ tags: ['CWE-89', 'external/cwe/cwe-079'], ruleId: 'GL-SEC-ABC-CWE-352' }).sort((a, b) => a - b)).toEqual([79, 89, 352]);
  });

  it('the CWE Top 25 list has 25 distinct entries', () => {
    expect(new Set(CWE_TOP25_2024.map(c => c.id)).size).toBe(25);
  });
});

describe('CWE Top 25 and OWASP', () => {
  it('CWE Top 25 keeps only weaknesses on the 2024 list, labelled by rank', () => {
    expect(mappingLabels('cwe-top25', { tags: ['CWE-89'] })).toEqual(['#3 CWE-89: SQL Injection']);
    expect(mappingLabels('cwe-top25', { tags: ['CWE-755'] })).toEqual([]);
  });

  it('OWASP Top 10 maps CWEs to 2021 categories and honours explicit OWASP tags', () => {
    expect(mappingLabels('owasp-top10', { tags: ['CWE-89'] })).toEqual(['A03:2021 Injection']);
    expect(mappingLabels('owasp-top10', { tags: ['CWE-918'] })).toEqual(['A10:2021 Server-Side Request Forgery']);
    expect(mappingLabels('owasp-top10', { tags: ['owasp-a05'] })).toEqual(['A05:2021 Security Misconfiguration']);
    expect(mappingLabels('owasp-top10', { tags: ['A03'] })).toEqual([]);
  });

  it('groups CWE Top 25 findings in rank order', () => {
    const groups = groupByMapping('cwe-top25', [{ tags: ['CWE-918'] }, { tags: ['CWE-79'] }, { tags: ['CWE-89'] }]);
    expect(groups.map(([label]) => label.split(' ')[0])).toEqual(['#1', '#3', '#19']);
  });
});

describe('ATT&CK', () => {
  it('reads technique ids only where they stand alone', () => {
    expect(attackTechniqueIds({ tags: ['T1190', 'attack.t1059.001', 'mitre-T1110'] })).toEqual(['T1190', 'T1059.001', 'T1110']);
    // The old match took any tag containing "attack"; none of these name a technique.
    expect(attackTechniqueIds({ tags: ['attack-surface', 'xss-attack', 'mitre', 'cwe-1004', 'test1190', 'T11900'] })).toEqual([]);
  });

  it('maps CWE-only findings, as Glog scans carry no ATT&CK tags', () => {
    expect(mappingLabels('mitre-attack', { tags: ['CWE-89'] })).toEqual(['T1190 Exploit Public-Facing Application']);
    expect(mappingLabels('mitre-attack', { tags: ['CWE-798'] })).toEqual(['T1552.001 Unsecured Credentials: Credentials In Files']);
    expect(mappingLabels('mitre-attack', { ruleId: 'GL-SEC-X-CWE-79' })).toEqual(['T1189 Drive-by Compromise']);
  });

  it('merges explicit techniques with CWE ones, once each, unknown ids unnamed', () => {
    expect(mappingLabels('mitre-attack', { tags: ['CWE-78', 'T1190', 'T1609'] })).toEqual([
      'T1059 Command and Scripting Interpreter', 'T1190 Exploit Public-Facing Application', 'T1609',
    ]);
  });

  it('leaves weaknesses with no clear technique unmapped', () => {
    expect(mappingLabels('mitre-attack', { tags: ['CWE-327', 'CWE-352', 'CWE-200'] })).toEqual([]);
  });
});

describe('counts and risk category', () => {
  it('counts the findings each mapping report covers', () => {
    expect(mappedCounts([{ tags: ['CWE-89'] }, { tags: ['CWE-327'] }, { tags: ['CWE-755'] }, { tags: [] }])).toEqual({
      'owasp-top10': 2, 'cwe-top25': 1, 'mitre-attack': 1,
    });
  });

  it('names the OWASP category first, then the CWE, then an explicit OWASP tag', () => {
    expect(riskCategory({ tags: ['CWE-89'] })).toBe('A03:2021 Injection');
    expect(riskCategory({ tags: ['CWE-755'] })).toBe('CWE-755');
    expect(riskCategory({ tags: ['OWASP Mobile M4'] })).toBe('OWASP Mobile M4');
    expect(riskCategory({ tags: ['security'] })).toBe('');
  });
});
