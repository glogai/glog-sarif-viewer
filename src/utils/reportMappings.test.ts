import { describe, it, expect } from 'vitest';
import {
  levelCounts, severityGroupLabel, summarizeDescription,
} from './reportMappings';

const GLOG_MARKDOWN = [
  '## Vulnerability Description',
  '',
  'The application builds a SQL query by **concatenating** the `kid` header.',
  'An attacker controls this value. See [CWE-89](https://cwe.mitre.org/data/definitions/89.html).',
  '',
  '## Recommended Code Fix',
  '',
  '~~~java',
  'PreparedStatement ps = c.prepareStatement("SELECT 1");',
  '~~~',
].join('\n');

describe('summarizeDescription', () => {
  it('returns the first prose paragraph, never the section heading', () => {
    const text = summarizeDescription(GLOG_MARKDOWN);
    expect(text).not.toMatch(/Vulnerability Description/);
    expect(text).toBe('The application builds a SQL query by concatenating the kid header. An attacker controls this value. See CWE-89.');
  });

  it('does not reach into later sections or code fences', () => {
    expect(summarizeDescription(GLOG_MARKDOWN)).not.toMatch(/PreparedStatement|Recommended/);
    expect(summarizeDescription('## Only a heading\n\n## Another')).toBe('');
  });

  it('keeps plain descriptions and shortens long ones to whole sentences', () => {
    expect(summarizeDescription('User input flows into a raw SQL string.')).toBe('User input flows into a raw SQL string.');
    // The last sentence that fits.
    expect(summarizeDescription('First sentence is here. Second one also fits. Third runs well past the limit of the summary.', 50))
      .toBe('First sentence is here. Second one also fits.');
    // A first sentence a little over the limit is kept whole rather than cut mid-clause.
    const first = `${'Word '.repeat(30)}end.`;
    expect(summarizeDescription(`${first} ${'More text here '.repeat(20)}`, 100)).toBe(first);
    // Only one very long sentence is cut, at a word, with no open parenthesis left behind.
    const cut = summarizeDescription(`${'Word '.repeat(20)}(an aside ${'that goes on '.repeat(20)}) end`, 100);
    expect(cut).toMatch(/Word…$/);
    expect(cut).not.toMatch(/\(/);
  });
});

describe('severity labels and counts', () => {
  it('names the critical group after the levels it holds', () => {
    expect(severityGroupLabel('critical', [{ level: 'high' }])).toBe('High Severity');
    expect(severityGroupLabel('critical', [{ level: 'critical' }, { level: 'high' }])).toBe('Critical and High Severity');
    expect(severityGroupLabel('note', [{ level: 'low' }])).toBe('Low Severity');
    expect(severityGroupLabel('critical', [])).toBe('');
  });

  it('counts only levels that occur, most severe first', () => {
    const counts = levelCounts([{ level: 'low' }, { level: 'high' }, { level: 'high' }, { level: 'medium' }]);
    expect(counts.map(c => `${c.label}:${c.count}`)).toEqual(['High:2', 'Medium:1', 'Low:1']);
  });
});
