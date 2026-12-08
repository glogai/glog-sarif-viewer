import { ALL_LEVELS, SeverityGroup, getSeverityGroup } from './sarifParser';

// Pure helpers shared by the Markdown and PDF exporters.

const LEVEL_NAMES: Record<string, string> = {
  critical: 'Critical', high: 'High', error: 'Error',
  medium: 'Medium', warning: 'Warning',
  low: 'Low', note: 'Note',
  informational: 'Informational', info: 'Info',
};

export const levelName = (level: string) => LEVEL_NAMES[level] ?? level.charAt(0).toUpperCase() + level.slice(1);

// Report order: most severe first, both scales interleaved by group.
const LEVEL_ORDER = ['critical', 'high', 'error', 'medium', 'warning', 'low', 'note', 'informational', 'info'];

/** Counts per level, most severe first, levels with no findings left out. */
export const levelCounts = (findings: { level: string }[]) =>
  LEVEL_ORDER
    .filter(level => (ALL_LEVELS as string[]).includes(level))
    .map(level => ({ level, label: levelName(level), count: findings.filter(f => f.level === level).length }))
    .filter(({ count }) => count > 0);

/**
 * Heading for a severity group named after the levels it actually holds, so High findings are
 * never announced as "Critical" (the group 'critical' also holds high and error).
 */
export const severityGroupLabel = (group: SeverityGroup, findings: { level: string }[]) => {
  const names = LEVEL_ORDER
    .filter(level => getSeverityGroup(level) === group && findings.some(f => f.level === level))
    .map(levelName);
  if (names.length === 0) return '';
  const joined = names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
  return `${joined} Severity`;
};

/**
 * One-paragraph plain-text summary of a finding's description for executive reports. Markdown
 * write-ups start with a heading such as "## Vulnerability Description"; the summary is the first
 * prose paragraph of the first section, never a heading, code fence or list marker.
 */
export const summarizeDescription = (description: string | undefined, maxLength = 240): string => {
  if (!description) return '';
  const paragraphs: string[] = [];
  let current: string[] = [];
  let inFence = false;
  for (const raw of description.split('\n')) {
    const line = raw.trim();
    if (/^(```|~~~)/.test(line)) { inFence = !inFence; continue; }
    if (inFence) continue;
    if (line === '' || /^#{1,6}\s/.test(line) || /^(-{3,}|\*{3,})$/.test(line)) {
      if (current.length) { paragraphs.push(current.join(' ')); current = []; }
      // Stop at the second heading: later sections are fixes and references, not the risk.
      if (/^#{1,6}\s/.test(line) && paragraphs.length > 0) break;
      continue;
    }
    current.push(line.replace(/^([-*+]|\d+\.)\s+/, ''));
  }
  if (current.length) paragraphs.push(current.join(' '));
  return plainSummary(paragraphs[0] || '', maxLength);
};

/** Markdown inline syntax removed, whitespace collapsed, cut at a sentence end near maxLength. */
const plainSummary = (paragraph: string, maxLength: number) => {
  const text = paragraph
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/(\*\*|__|\*|_|`)/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (text.length <= maxLength) return text;
  // Whole sentences only: the last one that ends within the limit, else the first sentence when
  // it is not much longer. Only a single very long sentence is cut, at a word, with an ellipsis.
  const ends = [...text.matchAll(/[.!?](?=\s|$)/g)].map(m => (m.index as number) + 1);
  const within = ends.filter(end => end <= maxLength).pop();
  if (within && within >= maxLength * 0.3) return text.slice(0, within);
  if (ends.length && ends[0] <= maxLength * 1.6) return text.slice(0, ends[0]);
  let cut = text.slice(0, maxLength).replace(/\s+\S*$/, '');
  // Never leave a parenthesis open.
  if ((cut.match(/\(/g) || []).length > (cut.match(/\)/g) || []).length) cut = cut.slice(0, cut.lastIndexOf('(')).trimEnd();
  return `${cut.replace(/[,;:]$/, '')}…`;
};

/**
 * The first prose paragraph under a write-up heading, as plain text. `headings` are tried in
 * order, so "Additional Mitigation Advice" can win over "Recommended Code Fix" when both exist.
 * Code fences are skipped; a section with only code gives ''.
 */
export const sectionSummary = (description: string | undefined, headings: RegExp[], maxLength = 240): string => {
  if (!description) return '';
  const sections: { heading: string; paragraphs: string[] }[] = [];
  let section: { heading: string; paragraphs: string[] } | null = null;
  let current: string[] = [];
  let inFence = false;
  const flush = () => { if (section && current.length) section.paragraphs.push(current.join(' ')); current = []; };
  for (const raw of description.split('\n')) {
    const line = raw.trim();
    if (/^(```|~~~)/.test(line)) { inFence = !inFence; flush(); continue; }
    if (inFence) continue;
    const heading = /^#{1,6}\s+(.*)$/.exec(line);
    if (heading) {
      flush();
      section = { heading: heading[1], paragraphs: [] };
      sections.push(section);
      continue;
    }
    if (line === '' || /^(-{3,}|\*{3,})$/.test(line)) { flush(); continue; }
    current.push(line.replace(/^([-*+]|\d+\.)\s+/, ''));
  }
  flush();
  for (const pattern of headings) {
    const hit = sections.find(s => pattern.test(s.heading) && s.paragraphs.length);
    if (hit) return plainSummary(hit.paragraphs[0], maxLength);
  }
  return '';
};
