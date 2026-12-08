import { saveAs } from 'file-saver';
import { jsPDF } from 'jspdf';
import { severityTone } from '@/lib/severityTone';
import { getSeverityEmoji } from './sarifParser';
import { levelCounts } from './reportMappings';
import { ReportMeta, metaRows } from './reportMeta';
import { BRAND_BLUE, BRAND_CYAN, BRAND_NAME, MUTED, RULE } from './pdfStyle';
import { heading, paragraph, PdfCursor, severityCards } from './pdfKit';
import { buildExecutiveModel } from './executiveModel';
import { drawExecutivePdf, executiveMarkdown } from './executiveReport';
import { buildMappingModel, drawMappingPdf, mappingMarkdown } from './mappingReport';
import { drawTechnicalPdf, technicalMarkdown } from './technicalReport';
import { reportTimestamp } from './reportText';
import type { ReportLevel } from './reportTypes';
import type { SarifFinding } from './sarifParser';

// Builds and downloads the five report types as Markdown or PDF. The content of each type comes
// from its own module (executive*, mappingReport, technicalReport); this file adds the shared
// title, scan details and severity summary, and the PDF cover, footers and properties.

const REPORT_TITLES: Record<ReportLevel, string> = {
    'executive': 'Executive Security Summary',
    'technical': 'Technical SARIF Analysis Report',
    'mitre-attack': 'MITRE ATT&CK Mapping Report',
    'owasp-top10': 'OWASP Top 10:2021 Mapping Report',
    'cwe-top25': 'CWE Top 25 (2024) Mapping Report',
};

const FILE_NAMES: Record<ReportLevel, string> = {
    'executive': 'executive-summary',
    'technical': 'technical-details',
    'mitre-attack': 'mitre-attack-mapping',
    'owasp-top10': 'owasp-top10-mapping',
    'cwe-top25': 'cwe-top25-mapping',
};

const titleOf = (level: ReportLevel, isFiltered: boolean) => `${REPORT_TITLES[level]}${isFiltered ? ' (Filtered Results)' : ''}`;

// The file name carries the reader's local date, like the stamp inside the report.
const localDateStamp = (date = new Date()) =>
    `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

const occurrencesOf = (findings: SarifFinding[]) => findings.reduce((sum, f) => sum + (f.occurrenceCount || 1), 0);

const duplicatesLine = (findings: SarifFinding[]) => {
    const occurrences = occurrencesOf(findings);
    return occurrences !== findings.length
        ? `${occurrences} SARIF results, of which ${occurrences - findings.length} exact duplicates are merged into the findings above.`
        : '';
};

export const exportToMarkdown = (findings: SarifFinding[], isFiltered: boolean = false, reportLevel: ReportLevel = 'technical', meta: ReportMeta = {}) => {
    try {
        let markdown = `# ${titleOf(reportLevel, isFiltered)}\n\n*${BRAND_NAME}*\n\n`;
        // Source, tool, scan time, scope and generation time, one per line.
        markdown += metaRows(meta, findings.length, isFiltered, reportTimestamp())
            .map(([label, value]) => `**${label}:** ${value}`).join('  \n') + '\n\n';

        if (findings.length === 0) {
            markdown += `No findings to display.\n\n`;
        } else if (reportLevel === 'executive') {
            // The executive report opens with its own "At a glance" section.
            markdown += executiveMarkdown(buildExecutiveModel(findings));
        } else {
            const counts = levelCounts(findings);
            markdown += `## Summary\n\n`;
            markdown += `| ${counts.map(c => `${getSeverityEmoji(c.level)} ${c.label}`).join(' | ')} |\n`;
            markdown += `|${counts.map(() => ':---:').join('|')}|\n`;
            markdown += `| ${counts.map(c => String(c.count)).join(' | ')} |\n\n`;
            const duplicates = duplicatesLine(findings);
            if (duplicates) markdown += `${duplicates}\n\n`;
            markdown += reportLevel === 'technical'
                ? technicalMarkdown(findings)
                : mappingMarkdown(buildMappingModel(reportLevel, findings));
        }

        const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
        saveAs(blob, `sarif-${FILE_NAMES[reportLevel]}-${localDateStamp()}.md`);
        return true;
    } catch (error) {
        console.error('Error exporting to Markdown:', error);
        return false;
    }
};

const COVER_BAND_MM = 30;
const MARGIN = 20;

const LOGO_PX = 192;
// The G tile from the app header, as a data URL. Null where it cannot be fetched (tests, offline
// without the service worker cache): the report is then built without it.
let logoData: Promise<string | null> | null = null;
const loadLogo = () => {
    if (!logoData) {
        logoData = (async () => {
            try {
                const response = await fetch(`${import.meta.env.BASE_URL}Glog-tile.png`);
                if (!response.ok) return null;
                // The tile is 512 px; at its 16 mm print size about 190 px is already 300 dpi. Drawn
                // at full size and stored uncompressed it added 768 kB to every PDF.
                const bitmap = await createImageBitmap(await response.blob());
                const canvas = document.createElement('canvas');
                canvas.width = canvas.height = LOGO_PX;
                const context = canvas.getContext('2d');
                if (!context) return null;
                context.imageSmoothingQuality = 'high';
                context.drawImage(bitmap, 0, 0, LOGO_PX, LOGO_PX);
                return canvas.toDataURL('image/png');
            } catch {
                return null;
            }
        })().then(data => { if (!data) logoData = null; return data; });
    }
    return logoData;
};

/**
 * First-page header: a blue band with the logo, product name and report title, a cyan rule, then
 * the scan metadata as label and value rows. Returns the y where the report body starts.
 */
const drawCover = (pdf: jsPDF, { title, logo, rows }: { title: string; logo: string | null; rows: [string, string][] }) => {
    const pageWidth = pdf.internal.pageSize.getWidth();
    pdf.setFillColor(...BRAND_BLUE);
    pdf.rect(0, 0, pageWidth, COVER_BAND_MM, 'F');
    pdf.setFillColor(...BRAND_CYAN);
    pdf.rect(0, COVER_BAND_MM, pageWidth, 1.2, 'F');

    let textX = MARGIN;
    if (logo) {
        pdf.addImage(logo, 'PNG', MARGIN, 7, 16, 16, 'logo', 'FAST');
        textX = MARGIN + 21;
    }
    const available = pageWidth - MARGIN - textX;
    pdf.setTextColor(255, 255, 255);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(9);
    pdf.text(BRAND_NAME, textX, 12);
    pdf.setFont('helvetica', 'bold');
    let size = 17;
    pdf.setFontSize(size);
    while (size > 11 && pdf.getTextWidth(title) > available) pdf.setFontSize(--size);
    pdf.text(pdf.splitTextToSize(title, available)[0], textX, 21);

    let y = COVER_BAND_MM + 11;
    pdf.setFontSize(9.5);
    const labelWidth = 26;
    for (const [label, value] of rows) {
        pdf.setFont('helvetica', 'bold');
        pdf.setTextColor(...MUTED);
        pdf.text(label, MARGIN, y);
        pdf.setFont('helvetica', 'normal');
        pdf.setTextColor(0, 0, 0);
        const lines = pdf.splitTextToSize(value, pageWidth - 2 * MARGIN - labelWidth);
        pdf.text(lines, MARGIN + labelWidth, y);
        y += 5 * lines.length;
    }
    pdf.setDrawColor(...RULE);
    pdf.line(MARGIN, y, pageWidth - MARGIN, y);
    pdf.setFontSize(10);
    return y + 10;
};

/** After the body is laid out: a thin brand bar on later pages and "Page i of N" footers on all. */
const drawPageChrome = (pdf: jsPDF, reportTitle: string) => {
    const pages = pdf.getNumberOfPages();
    const width = pdf.internal.pageSize.getWidth();
    const height = pdf.internal.pageSize.getHeight();
    for (let page = 1; page <= pages; page++) {
        pdf.setPage(page);
        if (page > 1) {
            pdf.setFillColor(...BRAND_BLUE);
            pdf.rect(0, 0, width, 3, 'F');
        }
        pdf.setDrawColor(...RULE);
        pdf.line(MARGIN, height - 13, width - MARGIN, height - 13);
        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(8);
        pdf.setTextColor(...MUTED);
        pdf.text(`${BRAND_NAME} · ${reportTitle}`, MARGIN, height - 8);
        pdf.text(`Page ${page} of ${pages}`, width - MARGIN, height - 8, { align: 'right' });
    }
    pdf.setTextColor(0, 0, 0);
};

export const exportToPdf = async (findings: SarifFinding[], isFiltered: boolean = false, reportLevel: ReportLevel = 'technical', meta: ReportMeta = {}) => {
    try {
        if (!findings || findings.length === 0) {
            console.error('No findings to export');
            return false;
        }
        const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
        const pageWidth = pdf.internal.pageSize.getWidth();
        const title = titleOf(reportLevel, isFiltered);

        const startY = drawCover(pdf, {
            title,
            logo: await loadLogo(),
            rows: metaRows(meta, findings.length, isFiltered, reportTimestamp()),
        });
        const c = new PdfCursor(pdf, startY, MARGIN, pageWidth - 2 * MARGIN, pdf.internal.pageSize.getHeight() - 22);

        if (reportLevel === 'executive') {
            // The executive report opens with its own "At a glance" section.
            drawExecutivePdf(c, buildExecutiveModel(findings));
        } else {
            heading(c, 'Summary');
            severityCards(c, levelCounts(findings).map(s => ({ ...s, tone: severityTone(s.level) })));
            const duplicates = duplicatesLine(findings);
            if (duplicates) paragraph(c, duplicates, { size: 9, color: MUTED });
            c.y += 6;
            if (reportLevel === 'technical') drawTechnicalPdf(c, findings);
            else drawMappingPdf(c, buildMappingModel(reportLevel, findings));
        }

        // The footer carries "(Filtered Results)" too, so a page printed on its own says so.
        drawPageChrome(pdf, title);
        pdf.setProperties({
            title: meta.fileName ? `${title}: ${meta.fileName}` : title,
            subject: `${findings.length} finding${findings.length === 1 ? '' : 's'} from a SARIF scan${meta.tool ? ` by ${meta.tool}` : ''}`,
            author: BRAND_NAME,
            creator: BRAND_NAME,
            keywords: `SARIF, security, ${reportLevel}`,
        });
        pdf.save(`sarif-${FILE_NAMES[reportLevel]}-${localDateStamp()}.pdf`);
        return true;
    } catch (error) {
        console.error('Error exporting to PDF:', error);
        return false;
    }
};
