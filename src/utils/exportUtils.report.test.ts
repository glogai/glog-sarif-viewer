import { describe, it, expect, vi, beforeEach } from 'vitest';

// exportToMarkdown builds the report then hands it to file-saver's saveAs (a browser download),
// returning only a success boolean. To assert report CONTENT we capture the Blob it saves.
const saved: Blob[] = [];
const savedNames: string[] = [];
vi.mock('file-saver', () => ({ saveAs: (blob: Blob, name: string) => { saved.push(blob); savedNames.push(name); } }));

// jsPDF defines text/save per instance, so wrap the constructor: record every string drawn and
// keep save() from trying to download in node.
const pdfText: string[] = [];
vi.mock('jspdf', async (importOriginal) => {
  const mod = await importOriginal<typeof import('jspdf')>();
  class RecordingPdf extends mod.jsPDF {
    constructor(...args: ConstructorParameters<typeof mod.jsPDF>) {
      super(...args);
      const draw = this.text.bind(this) as (text: string | string[], ...rest: unknown[]) => RecordingPdf;
      this.text = ((text: string | string[], ...rest: unknown[]) => {
        pdfText.push(Array.isArray(text) ? text.join('\n') : String(text));
        return draw(text, ...rest);
      }) as RecordingPdf['text'];
      this.save = (() => this) as unknown as RecordingPdf['save'];
    }
  }
  return { ...mod, jsPDF: RecordingPdf };
});

import { exportToMarkdown, exportToPdf } from './exportUtils';
import type { SarifFinding } from './sarifParser';
import type { ReportLevel } from './reportTypes';

// Test findings: the fields the reports read, with an id the parser would have given them.
const asFinding = (fields: Record<string, unknown>) => ({ id: `${fields.ruleId}:${fields.line}`, ...fields }) as unknown as SarifFinding;

const finding = asFinding({
  ruleId: 'SQLI-1', message: 'SQL injection via string interpolation', level: 'critical',
  severityScale: 'security', filePath: 'app/users.py', line: 42,
  description: 'User input flows into a raw SQL string.', occurrenceCount: 1,
  tags: ['security'], helpUri: 'https://example.com/sqli',
});

// Shape of a Glog.AI finding: high level, CWE tag, markdown write-up with section headings.
const glogFinding = (overrides: Record<string, unknown> = {}) => asFinding({
  ruleId: 'GL-SEC-617FD044ACCD-CWE-89', message: 'SQL Injection via JWT Kid Header', level: 'high',
  severityScale: 'security', filePath: 'src/main/java/JWTHeaderKIDEndpoint.java', line: 73, occurrenceCount: 1,
  tags: ['CWE-89'], isMarkdownDescription: true,
  description: [
    '## Vulnerability Description', '',
    'The application constructs a SQL query by concatenating the kid header value.', '',
    '## Recommended Code Fix', '',
    '~~~java', 'PreparedStatement ps = connection.prepareStatement(sql);', '~~~', '',
    '## References', '', '- [OWASP SQL Injection](https://owasp.org/www-community/attacks/SQL_Injection)',
  ].join('\n'),
  ...overrides,
});

const markdownFor = async (findings: SarifFinding[], level: ReportLevel) => {
  saved.length = 0;
  expect(exportToMarkdown(findings, false, level)).toBe(true);
  return saved[0].text();
};

beforeEach(() => { saved.length = 0; });

describe('exportToMarkdown (report accuracy)', () => {
  it('writes markdown containing the finding rule, location and message', async () => {
    exportToMarkdown([finding], false, 'technical');
    expect(saved).toHaveLength(1);
    const md = await saved[0].text();
    expect(md).toMatch(/# Technical SARIF Analysis Report/);
    expect(md).toMatch(/SQLI-1/);
    expect(md).toMatch(/app\/users\.py/);
    expect(md).toMatch(/SQL injection/i);
  });

  it('the executive report has a different title than the technical one', async () => {
    exportToMarkdown([finding], false, 'executive');
    const md = await saved[0].text();
    expect(md).toMatch(/# Executive Security Summary/);
  });

  it('marks a filtered report as filtered', async () => {
    exportToMarkdown([finding], true, 'technical');
    const md = await saved[0].text();
    expect(md).toMatch(/Filtered Results/);
  });
});

describe('executive summary content', () => {
  it('the Risk line carries the write-up text, not its section heading', async () => {
    const md = await markdownFor([glogFinding()], 'executive');
    expect(md).toMatch(/\*\*Risk:\*\* The application constructs a SQL query/);
    expect(md).not.toMatch(/Risk:\*\* Vulnerability Description/);
  });

  it('labels High findings as High, not Critical, and Low findings as Low', async () => {
    const md = await markdownFor([glogFinding(), glogFinding({ level: 'low', line: 9, message: 'Verbose error' })], 'executive');
    expect(md).toMatch(/^\*\*High\*\* · A03:2021 Injection · 1 location$/m);
    expect(md).toMatch(/\| 2 \| Low \| Verbose error \|/);
    expect(md).not.toMatch(/Critical|Notes? \(/);
  });

  it('the severity row lists only severities that occur', async () => {
    const md = await markdownFor([glogFinding()], 'executive');
    expect(md).toMatch(/\| 🔴 High \|\n\|:---:\|\n\| 1 \|/);
    expect(md).not.toMatch(/Errors|Warnings|Info|Notes/);
  });

  it('keeps every finding: all severities in the appendix, none cut', async () => {
    const many = [
      ...Array.from({ length: 8 }, (_, i) => glogFinding({ level: 'medium', message: `Medium issue ${i}`, line: i + 1 })),
      ...Array.from({ length: 7 }, (_, i) => glogFinding({ level: 'low', message: `Low issue ${i}`, line: i + 20 })),
    ];
    const md = await markdownFor(many, 'executive');
    const appendix = md.slice(md.indexOf('## Appendix: all findings'));
    expect(appendix.match(/^\| \d+ \|/gm)).toHaveLength(15);
    expect(md).not.toMatch(/and \d+ more (warning|finding)/);
    expect(md).toMatch(/5 more distinct issues are listed in the appendix/);
  });

  it('groups one issue found in several places, with every location counted', async () => {
    const md = await markdownFor([1, 2, 3, 4].map(line => glogFinding({ line })), 'executive');
    expect(md).toMatch(/### 1\. 🔴 SQL Injection via JWT Kid Header/);
    expect(md).toMatch(/4 locations/);
    expect(md).toMatch(/JWTHeaderKIDEndpoint\.java:3` and 1 more/);
    expect(md).not.toMatch(/### 2\./);
  });

  it('says how to fix it, from the write-up', async () => {
    const md = await markdownFor([glogFinding({
      description: `${glogFinding().description}\n\n## Additional Mitigation Advice\n\nBind every value with PreparedStatement parameters.`,
    })], 'executive');
    expect(md).toMatch(/\*\*How to fix:\*\* Bind every value with PreparedStatement parameters\./);
  });

  it('builds its actions from the data, not a fixed list', async () => {
    const md = await markdownFor([glogFinding(), glogFinding({ level: 'medium', message: 'Weak hash', tags: ['CWE-327'], ruleId: 'R2' })], 'executive');
    const actions = md.slice(md.indexOf('## Recommended actions'), md.indexOf('## Appendix'));
    expect(actions).toMatch(/1\. Fix the 1 High finding first, starting with A03:2021 Injection\./);
    expect(actions).toMatch(/A03:2021 Injection \(1 finding\): Use parameterized queries/);
    expect(actions).toMatch(/Plan the 1 Medium finding into regular development work/);
    expect(md).not.toMatch(/Reputation|Team Enablement/);
  });
});

describe('locations and file names', () => {
  it('executive lines carry path:line so same-file findings stay distinct', async () => {
    const md = await markdownFor([glogFinding({ line: 67 }), glogFinding({ line: 80 })], 'executive');
    expect(md).toMatch(/JWTHeaderKIDEndpoint\.java:67/);
    expect(md).toMatch(/JWTHeaderKIDEndpoint\.java:80/);
  });

  it('names the file with the local date', async () => {
    exportToMarkdown([glogFinding()], false, 'executive');
    const d = new Date();
    const local = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    expect(savedNames.at(-1)).toBe(`sarif-executive-summary-${local}.md`);
  });
});

describe('report header', () => {
  it('the Markdown header lists the source file, tool and scope', async () => {
    saved.length = 0;
    exportToMarkdown([glogFinding()], false, 'executive', { fileName: 'bookstore.sarif', tool: 'Glog.AI 1.0.0' });
    const md = await saved[0].text();
    expect(md).toMatch(/\*\*Source file:\*\* bookstore\.sarif/);
    expect(md).toMatch(/\*\*Tool:\*\* Glog\.AI 1\.0\.0/);
    expect(md).toMatch(/\*\*Scope:\*\* All 1 finding/);
    expect(md).not.toMatch(/Scan time/);
  });
});

describe('mapping reports', () => {
  it('CWE Top 25 includes only listed weaknesses and lists the rest as not mapped, with their CWE', async () => {
    const md = await markdownFor([glogFinding(), glogFinding({ tags: ['CWE-755'], ruleId: 'GL-SEC-CC6871E3DDF4-CWE-755', message: 'Swallowed exception', line: 5 })], 'cwe-top25');
    expect(md).toMatch(/1 of 2 findings maps to a weakness on the 2024 CWE Top 25 list\./);
    expect(md).toMatch(/\| #3 CWE-89: SQL Injection \| 1 \| 1 High \|/);
    expect(md).toMatch(/### #3 CWE-89: SQL Injection \(1\)/);
    expect(md).not.toMatch(/### .*CWE-755/);
    expect(md).toMatch(/### Not mapped \(1\)/);
    expect(md).toMatch(/\*\*CWE not on the 2024 Top 25 list \(1\)\.\*\*/);
    expect(md).toMatch(/Swallowed exception\*\* · `[^`]+:5` · CWE-755/);
  });

  it('findings with no CWE or tag are not called "outside" the framework', async () => {
    const md = await markdownFor([glogFinding({ tags: [], ruleId: 'SQLI-1', message: 'SQL injection in user lookup' })], 'cwe-top25');
    expect(md).toMatch(/None of the 1 finding map to a weakness on the 2024 CWE Top 25 list/);
    expect(md).toMatch(/\*\*No CWE or framework tag \(1\)\.\*\* The scanner did not classify these findings/);
    expect(md).not.toMatch(/outside|not on the 2024 Top 25/);
  });

  it('OWASP Top 10 maps CWE-tagged findings to their 2021 category', async () => {
    const md = await markdownFor([glogFinding()], 'owasp-top10');
    expect(md).toMatch(/### A03:2021 Injection \(1\)/);
    expect(md).toMatch(/- 🔴 High · \*\*SQL Injection via JWT Kid Header\*\* · `src\/main\/java\/JWTHeaderKIDEndpoint\.java:73`/);
    expect(md).not.toMatch(/Not mapped/);
  });

  it('ATT&CK maps a CWE-only Glog finding and says the mapping is indicative', async () => {
    const md = await markdownFor([glogFinding(), glogFinding({ tags: ['CWE-327'], ruleId: 'GL-SEC-X-CWE-327', message: 'Weak hash' })], 'mitre-attack');
    expect(md).toMatch(/### T1190 Exploit Public-Facing Application \(1\)/);
    expect(md).toMatch(/1 of 2 findings maps to an ATT&CK technique\./);
    expect(md).toMatch(/\*\*CWE with no clear ATT&CK technique \(1\)\.\*\*/);
    expect(md).toMatch(/no official CWE to ATT&CK mapping/);
  });

  it('says so when a finding maps to more than one technique', async () => {
    const md = await markdownFor([glogFinding({ tags: ['CWE-78'], ruleId: 'GL-SEC-X-CWE-78', message: 'Command injection' })], 'mitre-attack');
    expect(md).toMatch(/A finding can map to more than one technique, so the counts below add up to 2\./);
  });

  it('ATT&CK ignores tags that merely contain the word attack', async () => {
    const md = await markdownFor([glogFinding({ tags: ['attack-surface'], ruleId: 'R1' })], 'mitre-attack');
    expect(md).toMatch(/None of the 1 finding map to an ATT&CK technique/);
    expect(md).not.toMatch(/attack-surface/);
  });

  it('the executive report names the OWASP category, not a raw tag', async () => {
    const md = await markdownFor([glogFinding()], 'executive');
    expect(md).toMatch(/\| A03:2021 Injection \| 1 \| 1 High \|/);
    expect(md).toMatch(/· A03:2021 Injection ·/);
  });
});

describe('exportToPdf content', () => {
  beforeEach(() => { pdfText.length = 0; });

  it('opens with the brand header and scan metadata, and numbers every page', async () => {
    const many = Array.from({ length: 12 }, (_, i) => glogFinding({ line: i + 1 }));
    const meta = { fileName: 'bookstore.sarif', tool: 'Glog.AI 1.0.0', scanTime: '30 Nov 2026, 11:15', totalFindings: 40 };
    expect(await exportToPdf(many, true, 'technical', meta)).toBe(true);
    const out = pdfText.join('\n');
    expect(out).toMatch(/Glog\.AI SARIF Viewer/);
    expect(out).toMatch(/Technical SARIF Analysis Report/);
    for (const text of ['Source file', 'bookstore.sarif', 'Glog.AI 1.0.0', '30 Nov 2026, 11:15', '12 of 40 findings, as filtered in the viewer']) {
      expect(out).toContain(text);
    }
    const pages = pdfText.filter(t => /^Page \d+ of \d+$/.test(t));
    expect(pages.length).toBeGreaterThan(1);
    expect(pages[0]).toBe(`Page 1 of ${pages.length}`);
    expect(pages[pages.length - 1]).toBe(`Page ${pages.length} of ${pages.length}`);
  });

  it('renders the markdown write-up in the technical PDF', async () => {
    expect(await exportToPdf([glogFinding()], false, 'technical')).toBe(true);
    const out = pdfText.join('\n');
    expect(out).toMatch(/Vulnerability Description/);
    expect(out).toMatch(/constructs a SQL query/);
    expect(out).toMatch(/PreparedStatement ps = connection\.prepareStatement/);
    expect(out).toMatch(/OWASP SQL Injection \(https:\/\/owasp\.org/);
    expect(out).not.toMatch(/~~~|##/);
  });

  it('uses the corrected labels in the executive PDF', async () => {
    expect(await exportToPdf([glogFinding()], false, 'executive')).toBe(true);
    const out = pdfText.join('\n');
    for (const text of ['At a glance', 'Top risk categories', 'Top issues', 'Recommended actions', 'Appendix: all findings']) {
      expect(out).toContain(text);
    }
    expect(out).toMatch(/Risk:\nThe application constructs/);
    expect(out).toContain('HIGH');
    expect(out).not.toMatch(/Critical|Errors: 0|Warnings: 0/);
  });

  it('the OWASP PDF has the same structure as the Markdown: summary, groups, not mapped', async () => {
    const weak = glogFinding({ tags: ['CWE-755'], ruleId: 'GL-SEC-X-CWE-755', message: 'Swallowed exception', line: 5 });
    expect(await exportToPdf([glogFinding(), weak], false, 'owasp-top10')).toBe(true);
    const out = pdfText.join('\n');
    expect(out).toContain('1 of 2 findings maps to an OWASP Top 10:2021 category.');
    expect(out).toContain('A03:2021 Injection');
    expect(out).toContain('Not mapped (1)');
    expect(out).toContain('CWE outside the OWASP Top 10:2021 mapping (1)');
    expect(out).toContain('CWE-755');
  });

  it('maps CWE-tagged findings in the ATT&CK PDF, with the indicative note', async () => {
    expect(await exportToPdf([glogFinding()], false, 'mitre-attack')).toBe(true);
    const out = pdfText.join('\n');
    expect(out).toContain('T1190 Exploit Public-Facing Application');
    expect(out).toMatch(/indicative/);
  });
});

describe('technical report', () => {
  it('a write-up that leaves a code fence open cannot swallow the next finding', async () => {
    const broken = glogFinding({ description: '## Vulnerability Description\n\nBad.\n\n~~~java\nint x = 1;\n```\nstill code' });
    const md = await markdownFor([broken, glogFinding({ message: 'Second finding', line: 99 })], 'technical');
    const second = md.indexOf('### 2. 🔴 Second finding');
    expect(second).toBeGreaterThan(0);
    // Every fence before the second finding is closed: an even number of ~~~ lines.
    expect((md.slice(0, second).match(/^~~~/gm) || []).length % 2).toBe(0);
  });

  it('write-up headings nest under the finding instead of competing with the report sections', async () => {
    const md = await markdownFor([glogFinding()], 'technical');
    expect(md).toMatch(/^### 1\. 🔴 SQL Injection via JWT Kid Header$/m);
    expect(md).toMatch(/^#### Vulnerability Description$/m);
    expect(md).not.toMatch(/^## Vulnerability Description$/m);
    expect(md.match(/^## /gm)).toEqual(['## ', '## ']); // Summary and Findings only
  });

  it('nests an example\'s own headings under the example and escapes tags in prose', async () => {
    const description = [
      '## Vulnerability Description', '', 'Rendered inside a <p> tag, `List<String>` stays code.', '',
      '## Standalone Example (not your code)', '', '## pom.xml', '```xml', '<a/>', '```', '', '### Run', 'mvn test',
    ].join('\n');
    const md = await markdownFor([glogFinding({ description })], 'technical');
    expect(md).toMatch(/^#### Standalone Example \(not your code\)$/m);
    expect(md).toMatch(/^##### pom\.xml$/m);
    expect(md).toMatch(/^###### Run$/m);
    expect(md).toContain('inside a \\<p> tag, `List<String>` stays code.');
    expect(md).toContain('```xml\n<a/>\n```');
  });

  it('removes the snippet\'s shared indentation', async () => {
    const md = await markdownFor([glogFinding({ snippet: '        if (a) {\n            run();\n        }' })], 'technical');
    expect(md).toMatch(/```java\nif \(a\) \{\n {4}run\(\);\n\}\n```/);
  });

  it('the code block carries the file language and a fence the code cannot close', async () => {
    const md = await markdownFor([glogFinding({ snippet: 'String s = ```;' })], 'technical');
    expect(md).toMatch(/````java\nString s = ```;\n````/);
  });

  it('shows merged exact duplicates', async () => {
    const md = await markdownFor([glogFinding({ occurrenceCount: 3 })], 'technical');
    expect(md).toMatch(/3 identical results/);
    expect(md).toMatch(/3 SARIF results, of which 2 exact duplicates are merged/);
  });

  it('the technical PDF headlines each finding with its title', async () => {
    pdfText.length = 0;
    expect(await exportToPdf([glogFinding({ snippet: 'int a = 1;' })], false, 'technical')).toBe(true);
    const out = pdfText.join('\n');
    expect(out).toContain('1. SQL Injection via JWT Kid Header');
    expect(out).toContain('int a = 1;');
  });
});

describe('report scope', () => {
  it('names the filter that selected the findings', async () => {
    saved.length = 0;
    exportToMarkdown([glogFinding()], true, 'executive', { totalFindings: 96, filter: 'search "SQL"' });
    expect(await saved[0].text()).toMatch(/\*\*Scope:\*\* 1 of 96 findings, filtered by search "SQL"/);
  });

  it('the generated time is unambiguous: a month name, not 12/4', async () => {
    const md = await markdownFor([glogFinding()], 'executive');
    expect(md).toMatch(/\*\*Generated:\*\* .*(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)/);
  });
});
