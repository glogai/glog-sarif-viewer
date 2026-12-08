import type { jsPDF } from 'jspdf';
import type { SeverityTone } from '@/lib/severityTone';

// Colours and text styles the PDF reports share, taken from the viewer's theme (src/index.css).

type Rgb = [number, number, number];

export const BRAND_NAME = 'Glog.AI SARIF Viewer';
// --primary (hsl 207 90% 42%) and --accent (hsl 186 100% 42%).
export const BRAND_BLUE: Rgb = [11, 117, 204];
export const BRAND_CYAN: Rgb = [0, 193, 214];
export const MUTED: Rgb = [100, 116, 139];
export const RULE: Rgb = [226, 232, 240];

/**
 * --sev-<tone> fill, its foreground, and a text shade for words on white (index.css). The text
 * shades keep 4.5:1 or more on white and stay apart from each other (Critical dark red, High red,
 * Medium orange-brown, Low ochre).
 */
export const SEVERITY_RGB: Record<SeverityTone, { fill: Rgb; fg: Rgb; text: Rgb }> = {
  critical: { fill: [127, 29, 29], fg: [255, 255, 255], text: [127, 29, 29] },
  high: { fill: [220, 38, 38], fg: [255, 255, 255], text: [185, 28, 28] },
  medium: { fill: [249, 115, 22], fg: [23, 38, 54], text: [194, 65, 12] },
  low: { fill: [234, 179, 8], fg: [23, 38, 54], text: [133, 77, 14] },
  info: { fill: [225, 243, 254], fg: [7, 87, 131], text: [7, 87, 131] },
};

/** A section heading in the brand blue; resets to body text afterwards. */
export const sectionHeading = (pdf: jsPDF, text: string, x: number, y: number) => {
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(14);
  pdf.setTextColor(...BRAND_BLUE);
  pdf.text(text, x, y);
  pdf.setTextColor(0, 0, 0);
  pdf.setFont('helvetica', 'normal');
};
