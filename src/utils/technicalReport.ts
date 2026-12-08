import { severityTone } from '@/lib/severityTone';
import { getSeverityEmoji } from './sarifParser';
import { findingTitle, visibleTags } from './findingView';
import { levelName } from './reportMappings';
import { codeBlock as pdfCodeBlock, labelled, leading, paragraph, pill, PILL_WIDTH, PdfCursor, heading } from './pdfKit';
import { MUTED, RULE } from './pdfStyle';
import { codeBlock, languageFor, markdownText, repairFences } from './reportText';
import { dedentSnippet, embedWriteUp } from './writeUp';

// The technical report: every finding with its rule, location, code and the scanner's write-up.

export interface TechnicalFinding {
  level: string;
  message: string;
  ruleId?: string;
  filePath?: string;
  line?: number;
  column?: number;
  tags?: string[];
  snippet?: string;
  description?: string;
  isMarkdownDescription?: boolean;
  helpUri?: string;
  occurrenceCount?: number;
}

// The tags the app shows: confidence and the generic "security" tag add nothing.
const shownTags = (f: TechnicalFinding) => visibleTags(f.tags);

const position = (f: TechnicalFinding) =>
  `${f.filePath || 'Unknown file'}${f.line ? `:${f.line}` : ''}${f.line && f.column ? `:${f.column}` : ''}`;

export const technicalMarkdown = (findings: TechnicalFinding[]): string => {
  let md = `## Findings\n\n`;
  findings.forEach((f, i) => {
    const { title, full } = findingTitle(f.message);
    md += `### ${i + 1}. ${getSeverityEmoji(f.level)} ${markdownText(title)}\n\n`;
    const facts = [`**${levelName(f.level)}**`];
    if (f.ruleId) facts.push(`Rule \`${f.ruleId}\``);
    if ((f.occurrenceCount || 1) > 1) facts.push(`${f.occurrenceCount} identical results`);
    md += `${facts.join(' · ')}  \n**Location:** \`${position(f)}\``;
    const tags = shownTags(f);
    if (tags.length) md += `  \n**Tags:** ${tags.map(t => `\`${t}\``).join(', ')}`;
    md += `\n\n`;
    // A long message is cut for the heading; give it whole.
    if (full) md += `> ${f.message.trim().replace(/\n/g, '\n> ')}\n\n`;
    if (f.snippet) md += `**Code:**\n\n${codeBlock(dedentSnippet(f.snippet, f.column), languageFor(f.filePath))}\n\n`;
    // The write-up's sections nest under this finding (### -> ####), and an unclosed code fence in
    // it is closed, so it cannot swallow the next finding.
    if (f.description) md += `${embedWriteUp(f.description, 4)}\n\n`;
    if (f.helpUri && !f.isMarkdownDescription) md += `**Documentation:** <${f.helpUri}>\n\n`;
    md += `---\n\n`;
  });
  return md;
};

// Inline markdown to plain text for the PDF: links keep their target, emphasis and code ticks go.
const plainInline = (text: string) => text
  .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
  .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_m, label, url) => (label === url ? url : `${label} (${url})`))
  .replace(/(\*\*|__)(.+?)\1/g, '$2')
  .replace(/(^|[\s(])[*_]([^*_\s][^*_]*?)[*_](?=[\s).,:;!?]|$)/g, '$1$2')
  .replace(/`([^`]+)`/g, '$1');

const FENCE = /^ {0,3}(`{3,}|~{3,})(.*)$/;

/** A write-up in the PDF: headings, paragraphs, lists, quotes and code blocks. */
export const drawMarkdown = (c: PdfCursor, markdown: string, x = c.margin, width = c.contentWidth) => {
  const { pdf } = c;
  const lines = repairFences(markdown).split('\n');
  let para: string[] = [];
  const flush = () => {
    if (!para.length) return;
    paragraph(c, plainInline(para.join(' ')), { x, width });
    c.y += 1.6;
    para = [];
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    const fence = FENCE.exec(line);
    if (fence) {
      flush();
      const open = fence[1];
      const code: string[] = [];
      // CommonMark closing rule: same character, at least as long, nothing after it.
      for (i++; i < lines.length; i++) {
        const close = FENCE.exec(lines[i]);
        if (close && close[1][0] === open[0] && close[1].length >= open.length && !close[2].trim()) break;
        code.push(lines[i]);
      }
      pdfCodeBlock(c, code.join('\n'), { x, width });
      continue;
    }
    if (trimmed === '') { flush(); continue; }
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) { flush(); c.y += 1.5; continue; }

    const head = /^(#{1,6})\s+(.*)$/.exec(trimmed);
    if (head) {
      flush();
      c.y += 1.5;
      const size = head[1].length <= 2 ? 11 : 10;
      // Keep a heading with the first lines under it.
      c.ensure(leading(size) + leading(10) * 3);
      paragraph(c, plainInline(head[2]), { x, width, size, bold: true });
      c.y += 0.8;
      continue;
    }

    const item = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/.exec(line);
    if (item) {
      flush();
      const indent = Math.min(Math.floor(item[1].length / 2), 3) * 4;
      const marker = /\d/.test(item[2]) ? item[2] : '•';
      c.ensure(leading(10));
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(10);
      pdf.setTextColor(0, 0, 0);
      pdf.text(marker, x + indent, c.y);
      // Hanging indent: wrapped lines line up with the text, not the marker.
      paragraph(c, plainInline(item[3]), { x: x + indent + 5, width: width - indent - 5 });
      c.y += 0.6;
      continue;
    }

    const quote = /^>\s?(.*)$/.exec(trimmed);
    if (quote) {
      flush();
      paragraph(c, plainInline(quote[1]), { x: x + 4, width: width - 4, color: MUTED });
      continue;
    }

    para.push(trimmed);
  }
  flush();
};

export const drawTechnicalPdf = (c: PdfCursor, findings: TechnicalFinding[]) => {
  const { pdf } = c;
  heading(c, 'Findings');
  const x = c.margin + PILL_WIDTH + 3;
  const width = c.contentWidth - PILL_WIDTH - 3;
  findings.forEach((f, i) => {
    const { title, full } = findingTitle(f.message);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(12);
    const titleLines = pdf.splitTextToSize(`${i + 1}. ${title}`, width) as string[];
    // Header, facts and the first lines of content stay together.
    c.ensure(titleLines.length * leading(12) + 30);
    pill(pdf, c.margin, c.y, levelName(f.level), severityTone(f.level));
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(12);
    pdf.text(titleLines, x, c.y, { lineHeightFactor: 1.4 });
    c.y += titleLines.length * leading(12) + 0.5;

    if (f.ruleId) labelled(c, 'Rule:', f.ruleId, { x, width, size: 9, labelWidth: 20 });
    labelled(c, 'Location:', position(f), { x, width, size: 9, labelWidth: 20, path: true });
    const tags = shownTags(f);
    if (tags.length) labelled(c, 'Tags:', tags.join(', '), { x, width, size: 9, labelWidth: 20 });
    if ((f.occurrenceCount || 1) > 1) labelled(c, 'Results:', `${f.occurrenceCount} identical results merged`, { x, width, size: 9, labelWidth: 20 });
    c.y += 2;

    if (full) {
      paragraph(c, f.message.trim(), { size: 10 });
      c.y += 2;
    }
    if (f.snippet) {
      c.ensure(leading(9) + 14);
      paragraph(c, 'Code', { size: 9, bold: true, color: MUTED });
      pdfCodeBlock(c, dedentSnippet(f.snippet, f.column));
    }
    if (f.description) {
      if (f.isMarkdownDescription) drawMarkdown(c, f.description);
      else { paragraph(c, f.description); c.y += 2; }
    }
    if (f.helpUri && !f.isMarkdownDescription) labelled(c, 'Documentation:', f.helpUri, { size: 9 });

    // Separator before the next finding.
    c.y += 2;
    if (i < findings.length - 1) {
      pdf.setDrawColor(...RULE);
      pdf.line(c.margin, c.y, c.margin + c.contentWidth, c.y);
      c.y += 9;
    }
  });
};
