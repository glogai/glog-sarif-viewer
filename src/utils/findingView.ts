import { severityRank } from '@/lib/severityTone';
import type { SarifFinding } from './sarifParser';

// How findings are ordered and labelled in the list and the detail pane.

/** Id of the detail pane heading; Enter on a finding in the list moves focus there. */
export const FINDING_TITLE_ID = 'finding-detail-title';

type Sortable = Pick<SarifFinding, 'level' | 'message'> & Partial<Pick<SarifFinding, 'filePath' | 'line' | 'column'>>;

/**
 * Most severe first. Within a severity, findings with the same title sit together (one issue in
 * several places), then by file and line so the order is stable across loads.
 */
export const compareFindings = (a: Sortable, b: Sortable) =>
  severityRank(a.level) - severityRank(b.level)
  || a.message.localeCompare(b.message)
  || (a.filePath || '').localeCompare(b.filePath || '')
  || (a.line || 0) - (b.line || 0)
  || (a.column || 0) - (b.column || 0);

export const sortBySeverity = <T extends Sortable>(findings: T[]): T[] => [...findings].sort(compareFindings);

const TITLE_MAX = 160;

/**
 * A heading for the finding: its message when that is one short line. A long or multi-line
 * message is cut to its first sentence (or words) and `full` is true, so the pane also shows the
 * whole message below the heading.
 */
export const findingTitle = (message: string): { title: string; full: boolean } => {
  const text = (message || '').trim();
  const firstLine = text.split('\n')[0].trim();
  if (firstLine === text && text.length <= TITLE_MAX) return { title: text, full: false };
  if (firstLine.length <= TITLE_MAX) return { title: firstLine, full: true };
  const cut = firstLine.slice(0, TITLE_MAX);
  const sentenceEnd = cut.lastIndexOf('. ');
  const title = sentenceEnd > 40 ? cut.slice(0, sentenceEnd + 1) : `${cut.replace(/\s+\S*$/, '')}...`;
  return { title, full: true };
};

/** "Endpoint.java:73:31" plus the directory it sits in, and the "path:line" text to copy. */
export const locationParts = (finding: Pick<SarifFinding, 'filePath' | 'line' | 'column'>) => {
  if (!finding.filePath) return null;
  const slash = finding.filePath.lastIndexOf('/');
  const base = finding.filePath.slice(slash + 1);
  const dir = slash > 0 ? finding.filePath.slice(0, slash) : '';
  const pos = finding.line ? `:${finding.line}${finding.column ? `:${finding.column}` : ''}` : '';
  return { label: `${base}${pos}`, dir, copyText: `${finding.filePath}${finding.line ? `:${finding.line}` : ''}` };
};

/**
 * Short, stable name for a finding in the URL (?f=). Finding ids embed the whole message, so they
 * are hashed (cyrb53, 53 bits, base 36). A collision only means the link opens the first match.
 */
export const findingHash = (id: string): string => {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < id.length; i++) {
    const ch = id.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
};

export const FINDING_PARAM = 'f';

/** The open finding named in a URL search string, or null. */
export const findingFromSearch = <T extends { id: string }>(search: string, findings: T[]): T | null => {
  const hash = new URLSearchParams(search).get(FINDING_PARAM);
  return hash ? findings.find(f => findingHash(f.id) === hash) || null : null;
};

/** The URL search string with the open finding set, or removed when hash is null. */
export const searchWithFinding = (search: string, hash: string | null): string => {
  const params = new URLSearchParams(search);
  if (hash) params.set(FINDING_PARAM, hash); else params.delete(FINDING_PARAM);
  const s = params.toString();
  return s ? `?${s}` : '';
};

/** Tags worth showing and filtering on: scanner confidence tags and the generic "security" tag are noise. */
export const visibleTags = (tags?: string[]) =>
  (tags || []).filter(tag => !tag.toLowerCase().includes('confidence') && tag.toLowerCase() !== 'security');

/** Every visible tag in the scan, sorted, for the tag filter. */
export const tagsOf = (findings: { tags?: string[] }[]) =>
  [...new Set(findings.flatMap(f => visibleTags(f.tags)))].sort();

export interface FindingFilters {
  /** Matched, case-insensitively, against the message, rule id, path and file name. */
  query: string;
  levels: string[];
  /** A finding passes with any one of them; no tags means no tag filter. */
  tags: string[];
}

interface Filterable extends Sortable {
  ruleId: string;
  tags?: string[];
}

/** The findings the list shows (and the reports export), most severe first. */
export const filterFindings = <T extends Filterable>(findings: T[], { query, levels, tags }: FindingFilters): T[] => {
  const q = query.toLowerCase();
  return sortBySeverity(findings.filter(f => {
    if (!levels.includes(f.level)) return false;
    if (q && !(f.message.toLowerCase().includes(q)
      || f.ruleId.toLowerCase().includes(q)
      || (f.filePath || '').toLowerCase().includes(q))) return false;
    if (tags.length && !visibleTags(f.tags).some(tag => tags.includes(tag))) return false;
    return true;
  }));
};
