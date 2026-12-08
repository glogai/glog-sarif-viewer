import { severityTone, SeverityTone } from '@/lib/severityTone';
import { getSeverityEmoji } from './sarifParser';
import { findingTitle } from './findingView';
import { levelCounts, levelName } from './reportMappings';
import { cweIds, groupByMapping, mappingLabels, MappingLevel } from './frameworkMappings';
import { heading, paragraph, PdfCursor, subheading, table, TableColumn } from './pdfKit';
import { MUTED } from './pdfStyle';
import { plural, tableCell } from './reportText';

// The OWASP Top 10, CWE Top 25 and ATT&CK reports: one model, rendered the same way as Markdown
// and as PDF. Findings are grouped by category with a summary table first, and the findings that
// do not map are listed too, split by why: no classification at all, or a CWE outside the list.

export interface MappingFinding {
  level: string;
  message: string;
  filePath?: string;
  line?: number;
  tags?: string[];
  ruleId?: string;
}

export interface MappingItem {
  level: string;
  levelLabel: string;
  tone: SeverityTone;
  title: string;
  location: string;
  /** "CWE-327, CWE-328", or '' when the finding has none. */
  cwes: string;
}

export interface MappingGroup {
  label: string;
  count: number;
  breakdown: string;
  tone: SeverityTone;
  items: MappingItem[];
}

export interface MappingModel {
  level: MappingLevel;
  title: string;
  /** What the report covers, e.g. "89 of 96 findings map to an OWASP Top 10:2021 category." */
  intro: string;
  /** Framework caveat (ATT&CK only), or ''. */
  note: string;
  total: number;
  mapped: number;
  groups: MappingGroup[];
  /** Findings that carry no CWE or framework tag, so nothing can be mapped. */
  unclassified: MappingItem[];
  /** Findings whose CWEs fall outside the framework. */
  outside: MappingItem[];
}

const TEXT: Record<MappingLevel, { title: string; target: string; outside: string; column: string }> = {
  'owasp-top10': {
    title: 'OWASP Top 10:2021 Mapping',
    target: 'an OWASP Top 10:2021 category',
    outside: 'CWE outside the OWASP Top 10:2021 mapping',
    column: 'Category',
  },
  'cwe-top25': {
    title: 'CWE Top 25 (2024) Mapping',
    target: 'a weakness on the 2024 CWE Top 25 list',
    outside: 'CWE not on the 2024 Top 25 list',
    column: 'Weakness',
  },
  'mitre-attack': {
    title: 'MITRE ATT&CK Technique Mapping',
    target: 'an ATT&CK technique',
    outside: 'CWE with no clear ATT&CK technique',
    column: 'Technique',
  },
};

export const ATTACK_NOTE = 'Techniques come from ATT&CK tags in the scan or from each finding\'s CWE. MITRE publishes no official CWE to ATT&CK mapping, so CWE-based techniques show the likely route of attack and are indicative.';

const UNCLASSIFIED_HEADING = 'No CWE or framework tag';
const UNCLASSIFIED_TEXT = 'The scanner did not classify these findings, so they cannot be mapped. This says nothing about whether they belong in the framework: review them on their own.';

const location = (f: MappingFinding) => `${f.filePath || 'Unknown file'}${f.line ? `:${f.line}` : ''}`;

const itemOf = (f: MappingFinding): MappingItem => ({
  level: f.level,
  levelLabel: levelName(f.level),
  tone: severityTone(f.level),
  title: findingTitle(f.message).title,
  location: location(f),
  cwes: cweIds(f).map(id => `CWE-${id}`).join(', '),
});

const breakdownOf = (findings: { level: string }[]) =>
  levelCounts(findings).map(({ label, count }) => `${count} ${label}`).join(', ');

export const buildMappingModel = (level: MappingLevel, findings: MappingFinding[]): MappingModel => {
  const text = TEXT[level];
  const groups = groupByMapping(level, findings).map(([label, list]) => ({
    label,
    count: list.length,
    breakdown: breakdownOf(list),
    tone: severityTone(levelCounts(list)[0]?.level),
    items: list.map(itemOf),
  }));
  const unmapped = findings.filter(f => mappingLabels(level, f).length === 0);
  const mapped = findings.length - unmapped.length;
  const sum = groups.reduce((n, g) => n + g.count, 0);
  const multi = sum > mapped
    ? ` A finding can map to more than one ${text.column.toLowerCase()}, so the counts below add up to ${sum}.`
    : '';
  return {
    level,
    title: text.title,
    intro: mapped
      ? `${mapped} of ${plural(findings.length, 'finding')} ${mapped === 1 ? 'maps' : 'map'} to ${text.target}.${multi}`
      : `None of the ${plural(findings.length, 'finding')} map to ${text.target}.`,
    note: level === 'mitre-attack' ? ATTACK_NOTE : '',
    total: findings.length,
    mapped,
    groups,
    unclassified: unmapped.filter(f => cweIds(f).length === 0).map(itemOf),
    outside: unmapped.filter(f => cweIds(f).length > 0).map(itemOf),
  };
};

const notMappedHeading = (m: MappingModel) => `Not mapped (${m.total - m.mapped})`;
const outsideHeading = (m: MappingModel) => TEXT[m.level].outside;

export const mappingMarkdown = (m: MappingModel): string => {
  const column = TEXT[m.level].column;
  let md = `## ${m.title}\n\n${m.intro}\n\n`;
  if (m.note) md += `*${m.note}*\n\n`;

  if (m.groups.length || m.total > m.mapped) {
    md += `| ${column} | Findings | Severity |\n|---|---:|---|\n`;
    for (const g of m.groups) md += `| ${tableCell(g.label)} | ${g.count} | ${g.breakdown} |\n`;
    if (m.total > m.mapped) md += `| *Not mapped* | ${m.total - m.mapped} | ${breakdownOf([...m.unclassified, ...m.outside])} |\n`;
    md += `\n`;
  }

  const line = (item: MappingItem, withCwe = false) =>
    `- ${getSeverityEmoji(item.level)} ${item.levelLabel} · **${item.title}** · \`${item.location}\`${withCwe && item.cwes ? ` · ${item.cwes}` : ''}\n`;

  for (const g of m.groups) {
    md += `### ${g.label} (${g.count})\n\n`;
    for (const item of g.items) md += line(item);
    md += `\n`;
  }

  if (m.total > m.mapped) {
    md += `### ${notMappedHeading(m)}\n\n`;
    if (m.unclassified.length) {
      md += `**${UNCLASSIFIED_HEADING} (${m.unclassified.length}).** ${UNCLASSIFIED_TEXT}\n\n`;
      for (const item of m.unclassified) md += line(item);
      md += `\n`;
    }
    if (m.outside.length) {
      md += `**${outsideHeading(m)} (${m.outside.length}).**\n\n`;
      for (const item of m.outside) md += line(item, true);
      md += `\n`;
    }
  }
  return md;
};

export const drawMappingPdf = (c: PdfCursor, m: MappingModel) => {
  const w = c.contentWidth;
  const column = TEXT[m.level].column;
  heading(c, m.title);
  paragraph(c, m.intro, { size: 10.5 });
  if (m.note) { c.y += 1; paragraph(c, m.note, { size: 9, color: MUTED }); }
  c.y += 4;

  if (m.groups.length || m.total > m.mapped) {
    table(c, [
      { title: column, width: w - 78 },
      { title: 'Findings', width: 18, align: 'right' },
      { title: 'Severity', width: 60 },
    ], [
      ...m.groups.map(g => ({ cells: [g.label, String(g.count), g.breakdown] })),
      ...(m.total > m.mapped ? [{ cells: ['Not mapped', String(m.total - m.mapped), breakdownOf([...m.unclassified, ...m.outside])] }] : []),
    ]);
    c.y += 8;
  }

  const findingColumns = (withCwe: boolean): TableColumn[] => withCwe
    ? [
      { title: 'Severity', width: 18, bold: true },
      { title: 'Finding', width: 56 },
      { title: 'Location', width: w - 18 - 56 - 24, path: true },
      { title: 'CWE', width: 24 },
    ]
    : [
      { title: 'Severity', width: 18, bold: true },
      { title: 'Finding', width: 62 },
      { title: 'Location', width: w - 18 - 62, path: true },
    ];
  const rows = (items: MappingItem[], withCwe: boolean) => items.map(item => ({
    cells: withCwe ? [item.levelLabel, item.title, item.location, item.cwes] : [item.levelLabel, item.title, item.location],
    tone: item.tone,
    toneColumn: 0,
  }));

  for (const g of m.groups) {
    subheading(c, g.label, plural(g.count, 'finding'), 20);
    table(c, findingColumns(false), rows(g.items, false), 8, g.label);
    c.y += 4;
  }

  if (m.total > m.mapped) {
    heading(c, notMappedHeading(m), 30);
    if (m.unclassified.length) {
      subheading(c, `${UNCLASSIFIED_HEADING} (${m.unclassified.length})`, undefined, 26);
      paragraph(c, UNCLASSIFIED_TEXT, { size: 9, color: MUTED });
      c.y += 2;
      table(c, findingColumns(false), rows(m.unclassified, false), 8, UNCLASSIFIED_HEADING);
      c.y += 4;
    }
    if (m.outside.length) {
      subheading(c, `${outsideHeading(m)} (${m.outside.length})`, undefined, 20);
      table(c, findingColumns(true), rows(m.outside, true), 8, outsideHeading(m));
    }
  }
};
