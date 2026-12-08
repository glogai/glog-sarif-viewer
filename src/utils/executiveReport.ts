import { getSeverityEmoji } from './sarifParser';
import { ExecutiveIssue, ExecutiveModel, joinList } from './executiveModel';
import { MUTED } from './pdfStyle';
import { heading, labelled, paragraph, pill, PILL_WIDTH, PdfCursor, severityCards, table, leading } from './pdfKit';
import { markdownText, plural, tableCell } from './reportText';

// Renders the executive model (executiveModel.ts) as Markdown and into a jsPDF document.

const WHERE_SHOWN = 3;

// "Where" names files, not full paths: short enough to read, and the appendix has the paths.
const fileAndLine = (location: string) => location.slice(location.lastIndexOf('/') + 1);

const wherePhrase = (locations: string[], code: (s: string) => string) => {
  const shown = locations.slice(0, WHERE_SHOWN).map(l => code(fileAndLine(l)));
  const more = locations.length - shown.length;
  return more > 0 ? `${shown.join(', ')} and ${more} more` : joinList(shown);
};

const factsOf = (issue: ExecutiveIssue) => [
  issue.category,
  `${plural(issue.locations.length, 'location')}${issue.breakdown ? ` (${issue.breakdown})` : ''}`,
].filter(Boolean).join(' · ');

const alsoReported = (issue: ExecutiveIssue) =>
  `${joinList(issue.alsoReportedAs.map(t => `"${t}"`))}, by the same rule at the same lines: one weakness, reported twice.`;

// Where an issue's locations have different write-ups, its risk and fix come from one of them.
const writtenForNote = (issue: ExecutiveIssue, code: (s: string) => string) =>
  `Risk and fix as written for ${code(fileAndLine(issue.writtenFor))}; the other locations may differ in detail.`;

// Action text marks paths with backticks: code in Markdown, plain in the PDF.
const plainAction = (action: string) => action.replace(/`/g, '');

const otherLabel = (m: ExecutiveModel) => {
  const { categories, names } = m.otherCategories;
  return names.length <= 3 ? `Other: ${names.join(', ')}` : `Other (${categories} categories)`;
};

const moreIssuesLine = (m: ExecutiveModel) =>
  `${plural(m.moreIssues, 'more distinct issue')} ${m.moreIssues === 1 ? 'is' : 'are'} listed in the appendix.`;

export const executiveMarkdown = (m: ExecutiveModel): string => {
  let md = `## At a glance\n\n${m.headline}\n\n`;
  md += `| ${m.severity.map(s => `${getSeverityEmoji(s.level)} ${s.label}`).join(' | ')} |\n`;
  md += `|${m.severity.map(() => ':---:').join('|')}|\n`;
  md += `| ${m.severity.map(s => String(s.count)).join(' | ')} |\n\n`;

  md += `## Top risk categories\n\n| Category | Findings | Severity |\n|---|---:|---|\n`;
  for (const c of m.categories) md += `| ${tableCell(c.name)} | ${c.count} | ${c.breakdown} |\n`;
  if (m.otherCategories.categories) {
    md += `| ${tableCell(otherLabel(m))} | ${m.otherCategories.count} | ${m.otherCategories.breakdown} |\n`;
  }
  md += `\n`;

  md += `## Top issues\n\n`;
  m.issues.forEach((issue, i) => {
    md += `### ${i + 1}. ${getSeverityEmoji(issue.level)} ${markdownText(issue.title)}\n\n`;
    md += `**${issue.levelLabel}** · ${factsOf(issue)}\n\n`;
    md += `- **Where:** ${wherePhrase(issue.locations, s => `\`${s}\``)}\n`;
    if (issue.alsoReportedAs.length) md += `- **Also reported as:** ${markdownText(alsoReported(issue))}\n`;
    if (issue.writtenFor && (issue.risk || issue.fix)) md += `- *${writtenForNote(issue, s => `\`${s}\``)}*\n`;
    if (issue.risk) md += `- **Risk:** ${markdownText(issue.risk)}\n`;
    if (issue.fix) md += `- **How to fix:** ${markdownText(issue.fix)}\n`;
    md += `\n`;
  });
  if (m.moreIssues > 0) md += `*${moreIssuesLine(m)}*\n\n`;

  md += `## Recommended actions\n\n`;
  // Actions are built from known strings, category names and paths (already in backticks).
  m.actions.forEach((action, i) => { md += `${i + 1}. ${action}\n`; });
  md += `\n`;

  md += `## Appendix: all findings\n\n| # | Severity | Finding | Location | Category |\n|---:|---|---|---|---|\n`;
  m.appendix.forEach((row, i) => {
    md += `| ${i + 1} | ${row.levelLabel} | ${tableCell(row.title)} | \`${tableCell(row.location)}\` | ${tableCell(row.category)} |\n`;
  });
  return `${md}\n`;
};

/** Draws the executive report from the cursor onwards. */
export const drawExecutivePdf = (c: PdfCursor, m: ExecutiveModel) => {
  const { pdf } = c;

  heading(c, 'At a glance');
  paragraph(c, m.headline, { size: 11 });
  c.y += 3;
  severityCards(c, m.severity);
  c.y += 4;

  heading(c, 'Top risk categories', 40);
  const w = c.contentWidth;
  table(c, [
    { title: 'Category', width: w - 78 },
    { title: 'Findings', width: 18, align: 'right' },
    { title: 'Severity', width: 60 },
  ], [
    // The severity mix stays neutral: one colour would claim every count is the worst level.
    ...m.categories.map(cat => ({ cells: [cat.name, String(cat.count), cat.breakdown] })),
    ...(m.otherCategories.categories ? [{ cells: [otherLabel(m), String(m.otherCategories.count), m.otherCategories.breakdown] }] : []),
  ]);
  c.y += 8;

  heading(c, 'Top issues', 45);
  const x = c.margin + PILL_WIDTH + 3;
  const width = c.contentWidth - PILL_WIDTH - 3;
  m.issues.forEach((issue, i) => {
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(11);
    const titleLines = pdf.splitTextToSize(`${i + 1}. ${issue.title}`, width) as string[];
    c.ensure(titleLines.length * leading(11) + 26);
    pill(pdf, c.margin, c.y, issue.levelLabel, issue.tone);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(11);
    pdf.text(titleLines, x, c.y, { lineHeightFactor: 1.4 });
    c.y += titleLines.length * leading(11);
    paragraph(c, factsOf(issue), { size: 9, x, width, color: MUTED });
    c.y += 1;
    // One value column for every label, so wrapped lines share a left edge.
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(9.5);
    const labelWidth = pdf.getTextWidth('Also reported as: ');
    labelled(c, 'Where:', wherePhrase(issue.locations, s => s), { x, width, labelWidth });
    if (issue.alsoReportedAs.length) labelled(c, 'Also reported as:', alsoReported(issue), { x, width, labelWidth });
    if (issue.writtenFor && (issue.risk || issue.fix)) paragraph(c, writtenForNote(issue, s => s), { size: 8.5, x: x + labelWidth, width: width - labelWidth, color: MUTED });
    if (issue.risk) labelled(c, 'Risk:', issue.risk, { x, width, labelWidth });
    if (issue.fix) labelled(c, 'How to fix:', issue.fix, { x, width, labelWidth });
    c.y += 4;
  });
  if (m.moreIssues > 0) {
    paragraph(c, moreIssuesLine(m), { size: 9.5, color: MUTED });
    c.y += 4;
  }
  c.y += 4;

  heading(c, 'Recommended actions', 30);
  m.actions.map(plainAction).forEach((action, i) => {
    pdf.setFontSize(10);
    const lines = pdf.splitTextToSize(action, c.contentWidth - 8) as string[];
    c.ensure(Math.min(lines.length, 3) * leading(10));
    pdf.setFont('helvetica', 'bold');
    pdf.text(`${i + 1}.`, c.margin, c.y);
    paragraph(c, action, { x: c.margin + 7 });
    c.y += 1.5;
  });

  // Appendix: every finding. It starts a new page only when its heading and first rows do not fit.
  c.y += 6;
  heading(c, 'Appendix: all findings', 45);
  table(c, [
    { title: '#', width: 8, align: 'right' },
    { title: 'Severity', width: 16, bold: true },
    { title: 'Finding', width: 48 },
    { title: 'Location', width: w - 8 - 16 - 48 - 34, path: true },
    { title: 'Category', width: 34 },
  ], m.appendix.map((row, i) => ({
    cells: [String(i + 1), row.levelLabel, row.title, row.location, row.category],
    tone: row.tone,
    toneColumn: 1,
  })), 8, 'Appendix: all findings');
};
