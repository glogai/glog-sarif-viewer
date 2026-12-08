import type { jsPDF } from 'jspdf';
import type { SeverityTone } from '@/lib/severityTone';
import { MUTED, RULE, SEVERITY_RGB, sectionHeading } from './pdfStyle';

// Drawing blocks shared by every PDF report: a cursor that breaks pages before a block would run
// into the footer, headings, severity tiles and pills, label/value lines, tables and code.

const PT_TO_MM = 0.3528;
/** Line advance for body text at a font size: 1.4 times the size, in mm. */
export const leading = (fontSize: number) => fontSize * PT_TO_MM * 1.4;

export class PdfCursor {
  constructor(
    public pdf: jsPDF,
    public y: number,
    public margin: number,
    public contentWidth: number,
    /** Lowest y the body may reach (keeps clear of the footer). */
    public bottom: number,
  ) {}

  /** Starts a new page when `height` more does not fit. True when it did. */
  ensure(height: number) {
    if (this.y + height <= this.bottom) return false;
    this.newPage();
    return true;
  }

  newPage() {
    this.pdf.addPage();
    this.y = this.margin;
  }
}

export const bodyText = (pdf: jsPDF, size = 10) => {
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(size);
  pdf.setTextColor(0, 0, 0);
};

/** A report section heading, kept with at least `keep` mm of what follows. */
export const heading = (c: PdfCursor, text: string, keep = 22) => {
  c.ensure(keep);
  sectionHeading(c.pdf, text, c.margin, c.y);
  c.y += 8;
  bodyText(c.pdf);
};

/** A bold sub-heading with a muted count, kept with the first lines below it. */
export const subheading = (c: PdfCursor, text: string, count?: string, keep = 18) => {
  const { pdf } = c;
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(11);
  const lines = pdf.splitTextToSize(text, c.contentWidth - 30) as string[];
  c.ensure(lines.length * leading(11) + keep);
  pdf.setTextColor(0, 0, 0);
  pdf.text(lines, c.margin, c.y);
  if (count) {
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(9);
    pdf.setTextColor(...MUTED);
    pdf.text(count, c.margin + c.contentWidth, c.y, { align: 'right' });
  }
  c.y += lines.length * leading(11) + 1.5;
  bodyText(pdf);
};

/** Wrapped text, page-breaking line by line. */
export const paragraph = (c: PdfCursor, text: string, opts: { size?: number; x?: number; width?: number; color?: [number, number, number]; bold?: boolean } = {}) => {
  const { pdf } = c;
  const size = opts.size ?? 10;
  const x = opts.x ?? c.margin;
  const width = opts.width ?? c.contentWidth - (x - c.margin);
  pdf.setFont('helvetica', opts.bold ? 'bold' : 'normal');
  pdf.setFontSize(size);
  pdf.setTextColor(...(opts.color || [0, 0, 0]));
  for (const line of pdf.splitTextToSize(text, width) as string[]) {
    c.ensure(leading(size));
    pdf.text(line, x, c.y);
    c.y += leading(size);
  }
  bodyText(pdf);
};

/** "Label: value" with the value wrapped and hung under itself. */
export const labelled = (c: PdfCursor, label: string, text: string, opts: { x?: number; width?: number; size?: number; labelWidth?: number; path?: boolean } = {}) => {
  const { pdf } = c;
  const size = opts.size ?? 9.5;
  const x = opts.x ?? c.margin;
  const width = opts.width ?? c.contentWidth - (x - c.margin);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(size);
  const labelWidth = opts.labelWidth ?? pdf.getTextWidth(`${label} `);
  pdf.setFont('helvetica', 'normal');
  const lines = opts.path ? wrapPath(pdf, text, width - labelWidth) : pdf.splitTextToSize(text, width - labelWidth) as string[];
  const step = leading(size);
  c.ensure(Math.min(lines.length, 3) * step);
  pdf.setTextColor(...MUTED);
  pdf.setFont('helvetica', 'bold');
  pdf.text(label, x, c.y);
  pdf.setFont('helvetica', 'normal');
  pdf.setTextColor(0, 0, 0);
  lines.forEach((line, i) => {
    if (i > 0 && c.ensure(step)) { /* continues on the next page */ }
    pdf.text(line, x + labelWidth, c.y);
    c.y += step;
  });
  c.y += 0.8;
};

/** One coloured tile per severity, count above label. */
export const severityCards = (c: PdfCursor, severity: { label: string; count: number; tone: SeverityTone }[]) => {
  const { pdf } = c;
  const gap = 4;
  const width = Math.min(40, (c.contentWidth - gap * (severity.length - 1)) / Math.max(1, severity.length));
  c.ensure(22);
  severity.forEach((s, i) => {
    const colour = SEVERITY_RGB[s.tone];
    const x = c.margin + i * (width + gap);
    pdf.setFillColor(...colour.fill);
    pdf.roundedRect(x, c.y, width, 18, 2, 2, 'F');
    pdf.setTextColor(...colour.fg);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(16);
    pdf.text(String(s.count), x + 4, c.y + 9);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(9);
    pdf.text(s.label, x + 4, c.y + 14.5);
  });
  c.y += 18 + 8;
  bodyText(pdf);
};

export const PILL_WIDTH = 18;

/** A small filled severity badge with the level in capitals; baseline at y. */
export const pill = (pdf: jsPDF, x: number, y: number, label: string, tone: SeverityTone, width = PILL_WIDTH) => {
  const colour = SEVERITY_RGB[tone];
  pdf.setFillColor(...colour.fill);
  pdf.roundedRect(x, y - 3.6, width, 5, 1.5, 1.5, 'F');
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(label.length > 9 ? 6 : 7.5);
  pdf.setTextColor(...colour.fg);
  pdf.text(label.toUpperCase(), x + width / 2, y, { align: 'center' });
  bodyText(pdf);
};

/**
 * Wraps a path at its slashes rather than inside a name. A single segment wider than the column
 * still falls back to jsPDF's character wrap.
 */
export const wrapPath = (pdf: jsPDF, path: string, width: number): string[] => {
  const lines: string[] = [];
  let line = '';
  // Break at "/" first; a file name too long for the column breaks before its extension or line
  // number ("LongFileName" / ".java:43"), and only then wherever it must.
  const parts = path.split(/(?<=\/)/).flatMap(part =>
    pdf.getTextWidth(part) > width ? part.split(/(?=\.[a-z0-9]+(?::\d+)*$)/i) : [part]);
  for (const part of parts) {
    if (line && pdf.getTextWidth(line + part) > width) { lines.push(line); line = ''; }
    if (pdf.getTextWidth(part) > width) {
      const pieces = pdf.splitTextToSize(part, width) as string[];
      lines.push(...pieces.slice(0, -1));
      line = pieces[pieces.length - 1];
    } else {
      line += part;
    }
  }
  if (line) lines.push(line);
  return lines;
};

export interface TableColumn { title: string; width: number; align?: 'right'; path?: boolean; bold?: boolean }
export interface TableRow { cells: string[]; tone?: SeverityTone; toneColumn?: number }

/**
 * A table with a shaded header row that repeats after each page break. `continued` names what the
 * rows belong to ("A01:2021 Broken Access Control"); it is repeated above the header on a new page.
 */
export const table = (c: PdfCursor, columns: TableColumn[], rows: TableRow[], size = 9, continued?: string) => {
  const { pdf } = c;
  const step = size * PT_TO_MM * 1.3;
  const draw = (cells: string[], header: boolean, row?: TableRow) => {
    pdf.setFontSize(size);
    const wrapped = cells.map((text, i) => {
      pdf.setFont('helvetica', header || columns[i].bold ? 'bold' : 'normal');
      return !header && columns[i].path
        ? wrapPath(pdf, text, columns[i].width - 3)
        : pdf.splitTextToSize(text, columns[i].width - 3) as string[];
    });
    const height = Math.max(1, ...wrapped.map(w => w.length)) * step + 2.6;
    if (!header && c.ensure(height)) {
      if (continued) {
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(9.5);
        pdf.setTextColor(...MUTED);
        pdf.text(`${continued} (continued)`, c.margin, c.y);
        c.y += leading(9.5) + 1;
      }
      draw(columns.map(col => col.title), true);
    }
    if (header) {
      c.ensure(height + step + 2.6);
      pdf.setFillColor(241, 245, 249);
      pdf.rect(c.margin, c.y - step, c.contentWidth, height, 'F');
    }
    let x = c.margin;
    wrapped.forEach((lines, i) => {
      pdf.setFont('helvetica', header || columns[i].bold ? 'bold' : 'normal');
      if (header) pdf.setTextColor(...MUTED);
      else if (row?.tone && row.toneColumn === i) pdf.setTextColor(...SEVERITY_RGB[row.tone].text);
      else pdf.setTextColor(0, 0, 0);
      if (columns[i].align === 'right') pdf.text(lines, x + columns[i].width - 2, c.y, { align: 'right', lineHeightFactor: 1.3 });
      else pdf.text(lines, x + 1.5, c.y, { lineHeightFactor: 1.3 });
      x += columns[i].width;
    });
    c.y += height;
    pdf.setDrawColor(...RULE);
    pdf.line(c.margin, c.y - step, c.margin + c.contentWidth, c.y - step);
  };
  draw(columns.map(col => col.title), true);
  rows.forEach(row => draw(row.cells, false, row));
  c.y += 2;
  bodyText(pdf);
};

const CODE_SIZE = 8;
const CODE_STEP = CODE_SIZE * PT_TO_MM * 1.35;

/** Code on a light grey background, measured in the code font, wrapped with a hanging indent. */
export const codeBlock = (c: PdfCursor, code: string, opts: { x?: number; width?: number } = {}) => {
  const { pdf } = c;
  const x = opts.x ?? c.margin;
  const width = opts.width ?? c.contentWidth - (x - c.margin);
  pdf.setFont('courier', 'normal');
  pdf.setFontSize(CODE_SIZE);
  const lines: string[] = [];
  for (const raw of code.replace(/\t/g, '    ').replace(/\n+$/, '').split('\n')) {
    if (raw === '') { lines.push(''); continue; }
    const [first, ...rest] = pdf.splitTextToSize(raw, width - 4) as string[];
    lines.push(first);
    // Continuation lines hang 4 columns past their own line's indent, so a wrap reads as a wrap,
    // never as a new statement to the left of the line it continues.
    const hang = ' '.repeat(Math.min(/^ */.exec(raw)![0].length + 4, 24));
    const room = width - 4 - pdf.getTextWidth(hang);
    for (const more of rest.length ? pdf.splitTextToSize(rest.join(' '), room) as string[] : []) lines.push(`${hang}${more}`);
  }
  c.ensure(Math.min(lines.length, 4) * CODE_STEP + 2);
  c.y += 1;
  for (const line of lines) {
    if (c.ensure(CODE_STEP)) c.y += 1;
    pdf.setFillColor(245, 247, 250);
    pdf.rect(x, c.y - CODE_STEP * 0.75, width, CODE_STEP, 'F');
    pdf.setFont('courier', 'normal');
    pdf.setFontSize(CODE_SIZE);
    pdf.setTextColor(30, 41, 59);
    pdf.text(line, x + 2, c.y);
    c.y += CODE_STEP;
  }
  c.y += 3;
  bodyText(pdf);
};
