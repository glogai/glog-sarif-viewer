// Shapes a finding's write-up and code snippet for the detail pane.

import { FENCE as FENCE_LINE, repairFences } from './reportText';

const FENCE = /^ {0,3}(`{3,}|~{3,})(.*)$/;

export interface WriteUpSection {
  /** Heading text, '' for text before the first heading. */
  title: string;
  /** Short name for the section links ("Fix" for "Recommended Code Fix"). */
  label: string;
  /** Unique within the write-up, for element ids. */
  slug: string;
  body: string;
  /** Example code that is not the scanned project's ("Standalone Example (not your code)"). */
  example: boolean;
}

const LABELS: [RegExp, string][] = [
  [/standalone example|not your code/i, 'Example'],
  [/vulnerab.*description|^description|explanation|overview/i, 'Description'],
  [/dependenc/i, 'Dependencies'],
  [/mitigation|remediation/i, 'Mitigation'],
  [/code fix|^fix|recommend/i, 'Fix'],
  [/reference/i, 'References'],
];

const labelFor = (title: string) => {
  const known = LABELS.find(([pattern]) => pattern.test(title));
  if (known) return known[1];
  const words = title.replace(/\(.*?\)/g, '').replace(/[`*_]/g, '').trim().split(/\s+/);
  return words.slice(0, 2).join(' ') || 'Section';
};

/**
 * Splits a markdown write-up into sections. Sections start at the level of the first heading with
 * a known name (Description, Fix, Mitigation, ...), or at the shallowest level when none is known,
 * so a stray "# file.js" inside an example does not take over. Other headings, and headings
 * inside code blocks, stay in their section; after the standalone example, so do headings that
 * are not a new known section.
 */
export const splitWriteUp = (markdown: string): WriteUpSection[] => {
  const lines = repairFences(markdown).split('\n');
  // Pass 1: which lines are headings outside code, and the shallowest level among them.
  const headingAt = new Map<number, { level: number; text: string }>();
  let open: { char: string; length: number } | null = null;
  lines.forEach((line, i) => {
    const fence = FENCE.exec(line);
    if (fence) {
      if (!open) open = { char: fence[1][0], length: fence[1].length };
      else if (fence[1][0] === open.char && fence[1].length >= open.length && !fence[2].trim()) open = null;
      return;
    }
    if (open) return;
    const heading = /^ {0,3}(#{1,6})\s+(.*?)\s*#*\s*$/.exec(line);
    if (heading) headingAt.set(i, { level: heading[1].length, text: heading[2] });
  });
  const headings = [...headingAt.values()];
  const known = headings.find(h => LABELS.some(([pattern]) => pattern.test(h.text)));
  const top = known ? known.level : Math.min(...headings.map(h => h.level));

  const sections: WriteUpSection[] = [];
  const used = new Map<string, number>();
  let current = { title: '', body: [] as string[] };
  const push = () => {
    const body = current.body.join('\n').trim();
    if (!current.title && !body) return;
    const label = current.title ? labelFor(current.title) : '';
    const base = (current.title || 'intro').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'section';
    const n = (used.get(base) || 0) + 1;
    used.set(base, n);
    sections.push({
      title: current.title,
      label,
      slug: n === 1 ? base : `${base}-${n}`,
      body,
      example: /standalone example|not your code/i.test(current.title),
    });
  };
  // The example's files often carry headings of their own ("## pom.xml", "## Dependencies"), so
  // after the example only a known section not seen yet (say "## References") starts a new one.
  let inExample = false;
  const seen = new Set<string>();
  const knownLabel = (text: string) => LABELS.find(([pattern]) => pattern.test(text))?.[1];
  lines.forEach((line, i) => {
    const heading = headingAt.get(i);
    const starts = heading && heading.level === top
      && (!inExample || (knownLabel(heading.text) !== undefined && !seen.has(knownLabel(heading.text)!)));
    if (starts) {
      seen.add(labelFor(heading.text));
      inExample = inExample || /standalone example|not your code/i.test(heading.text);
      push();
      current = { title: heading.text.replace(/[`*_]/g, ''), body: [] };
    } else {
      current.body.push(line);
    }
  });
  push();
  return sections;
};

/**
 * A snippet ready to show with line numbers: tabs expanded, the common indentation removed. A
 * snippet that starts mid-line (its first line has no indentation but the region starts at a later
 * column) is first padded to that column, so its first line lines up with the rest.
 */
export const dedentSnippet = (snippet: string, column?: number): string => {
  let lines = snippet.replace(/\r\n/g, '\n').replace(/\t/g, '    ').replace(/\n+$/, '').split('\n');
  if (column && column > 1 && lines.length > 1 && /^\S/.test(lines[0])) {
    lines = [`${' '.repeat(column - 1)}${lines[0]}`, ...lines.slice(1)];
  }
  const indents = lines.filter(l => l.trim()).map(l => /^ */.exec(l)![0].length);
  const common = indents.length ? Math.min(...indents) : 0;
  return lines.map(l => l.slice(Math.min(common, /^ */.exec(l)![0].length))).join('\n');
};

// "<p>" or "<script>" in prose would be HTML to a Markdown renderer and vanish; autolinks stay.
const escapeTags = (line: string) => line
  .split(/(`+[^`]*?`+)/)
  .map((part, i) => (i % 2 ? part : part.replace(/<(?=[A-Za-z!/?])(?!https?:|mailto:)/g, '\\<')))
  .join('');

/**
 * A section body made safe to place in a report: its headings move to start at `level` (capped at
 * h6), tag-like text in prose is escaped, and a code fence it leaves open is closed, so it cannot
 * swallow what follows. Fences follow CommonMark: a block closes only on the same character, at
 * least as long, with no info string.
 */
const embedBody = (body: string, level: number): string => {
  const lines = body.split('\n');
  const isFence = (line: string) => FENCE_LINE.exec(line);
  // Pass 1: the shallowest heading level outside code.
  let open: { char: string; length: number } | null = null;
  let shallowest = 7;
  for (const line of lines) {
    const fence = isFence(line);
    if (fence) {
      if (!open) open = { char: fence[1][0], length: fence[1].length };
      else if (fence[1][0] === open.char && fence[1].length >= open.length && !fence[2].trim()) open = null;
      continue;
    }
    const heading = !open && /^ {0,3}(#{1,6})\s/.exec(line);
    if (heading) shallowest = Math.min(shallowest, heading[1].length);
  }
  const shift = shallowest < 7 ? level - shallowest : 0;
  // Pass 2: rewrite.
  const out: string[] = [];
  open = null;
  for (const line of lines) {
    const fence = isFence(line);
    if (fence) {
      if (!open) {
        if (!(fence[1][0] === '`' && fence[2].includes('`'))) open = { char: fence[1][0], length: fence[1].length };
      } else if (fence[1][0] === open.char && fence[1].length >= open.length && !fence[2].trim()) {
        open = null;
      }
      out.push(line);
      continue;
    }
    if (open) { out.push(line); continue; }
    const heading = /^ {0,3}(#{1,6})(\s.*)?$/.exec(line);
    if (heading) { out.push(`${'#'.repeat(Math.min(6, heading[1].length + shift))}${escapeTags(heading[2] || '')}`); continue; }
    // Four-space indented lines may be code: leave them as they are.
    out.push(/^ {4}/.test(line) ? line : escapeTags(line));
  }
  if (open) out.push(open.char.repeat(open.length));
  return out.join('\n');
};

/**
 * A write-up from the scan, placed inside a report under a heading of level `top - 1`: split into
 * the same sections the detail pane shows (broken example markup repaired), each section an h`top`
 * and the headings inside it one level below, so an example's "## pom.xml" nests under
 * "Standalone Example" instead of outranking the write-up's own sections.
 */
export const embedWriteUp = (markdown: string, top = 4): string =>
  splitWriteUp(markdown).map(section => {
    const level = Math.min(6, top);
    const body = embedBody(section.body, Math.min(6, top + 1));
    return section.title ? `${'#'.repeat(level)} ${escapeTags(section.title)}\n\n${body}` : body;
  }).join('\n\n');
