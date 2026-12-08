import { severityRank, severityTone, SeverityTone } from '@/lib/severityTone';
import { findingTitle } from './findingView';
import { levelCounts, levelName, sectionSummary, summarizeDescription } from './reportMappings';
import { riskCategory } from './frameworkMappings';
import { plural } from './reportText';

// The executive summary, built once from the findings and rendered by both the Markdown and the
// PDF exporter, so the two always say the same thing. Everything in it comes from the scan:
// counts, categories, the issues that matter most, their write-ups and the actions they call for.

export interface ExecutiveFinding {
  level: string;
  message: string;
  filePath?: string;
  line?: number;
  tags?: string[];
  ruleId?: string;
  description?: string;
  /** Exact duplicates merged into this finding by the parser (1 when unique). */
  occurrenceCount?: number;
}

export interface ExecutiveIssue {
  title: string;
  level: string;
  levelLabel: string;
  tone: SeverityTone;
  category: string;
  /** "2 High, 11 Medium" when the locations differ in severity, else ''. */
  breakdown: string;
  /** "path:line" of every finding of this issue. */
  locations: string[];
  /** Files those locations are in. */
  files: number;
  /** First paragraph of the write-up: what is wrong and why it matters. */
  risk: string;
  /** The write-up's mitigation advice, or its fix section, cut at a sentence end. */
  fix: string;
  /**
   * "path:line" whose write-up the risk and fix come from, when the issue's locations have
   * different write-ups (so the text may not fit the others in detail); '' when they agree.
   */
  writtenFor: string;
  /** Titles of other issues reported by the same rule at the same lines: one weakness, reported twice. */
  alsoReportedAs: string[];
}

export interface ExecutiveCategory {
  name: string;
  count: number;
  /** "12 High, 3 Medium", most severe first. */
  breakdown: string;
  tone: SeverityTone;
}

export interface ExecutiveModel {
  total: number;
  /** SARIF results, counting exact duplicates the parser merged. */
  occurrences: number;
  files: number;
  severity: { level: string; label: string; count: number; tone: SeverityTone }[];
  headline: string;
  categories: ExecutiveCategory[];
  /** Categories past the table, folded into one "Other" line. */
  otherCategories: { categories: number; count: number; breakdown: string; names: string[] };
  issues: ExecutiveIssue[];
  /** Distinct issues not among the top ones (all are still in the appendix); repeats do not count. */
  moreIssues: number;
  actions: string[];
  appendix: { levelLabel: string; tone: SeverityTone; title: string; location: string; category: string }[];
}

export const TOP_ISSUES = 10;
export const TOP_CATEGORIES = 8;
/** Findings with no OWASP category and no CWE: the same name the framework reports use. */
export const NOT_MAPPED = 'Not mapped';
const URGENT: SeverityTone[] = ['critical', 'high'];
const SECURITY_LEVELS = ['critical', 'high', 'medium', 'low', 'informational'];

const location = (f: ExecutiveFinding) => `${f.filePath || 'Unknown file'}${f.line ? `:${f.line}` : ''}`;
const categoryOf = (f: ExecutiveFinding) => riskCategory(f) || NOT_MAPPED;
const rankOf = (tone: SeverityTone) => severityRank(tone);

/** "A, B and C". */
export const joinList = (items: string[]) =>
  items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;

/** Counts per level as "12 High, 3 Medium", most severe first. */
const breakdownOf = (findings: ExecutiveFinding[]) =>
  levelCounts(findings).map(({ label, count }) => `${count} ${label}`).join(', ');

const worstTone = (findings: ExecutiveFinding[]) =>
  findings.reduce<SeverityTone>((worst, f) => (severityRank(f.level) < rankOf(worst) ? severityTone(f.level) : worst), 'info');

// One line of guidance per OWASP Top 10:2021 category, picked by the categories the scan hits.
const CATEGORY_ACTIONS: Record<string, string> = {
  A01: 'enforce authorization on the server for every request, deny by default and check that the user owns the object they ask for',
  A02: 'replace weak algorithms, keep keys and secrets out of the code and encrypt sensitive data in transit and at rest',
  A03: 'use parameterized queries and safe APIs instead of building commands from input, and encode output for its context',
  A04: 'add the missing security controls at design level, starting with a threat model of the affected features',
  A05: 'harden insecure defaults (parsers, headers, framework options) once, in shared configuration',
  A06: 'update or replace the affected dependencies',
  A07: 'remove hard-coded credentials and rely on the framework for authentication and session handling',
  A08: 'stop deserializing untrusted data and verify the integrity of code and data the application loads',
  A09: 'log security events without sensitive data, and neutralize user input before it reaches a log',
  A10: 'validate outbound URLs against an allowlist of hosts',
};

const WIDESPREAD = 5;
const HOTSPOT_MIN = 3;

export const buildExecutiveModel = (findings: ExecutiveFinding[]): ExecutiveModel => {
  const total = findings.length;
  const occurrences = findings.reduce((sum, f) => sum + (f.occurrenceCount || 1), 0);
  const files = new Set(findings.map(f => f.filePath || '')).size;
  const severity = levelCounts(findings).map(c => ({ ...c, tone: severityTone(c.level) }));
  const urgent = findings.filter(f => URGENT.includes(severityTone(f.level)));

  // Categories: OWASP category where there is one, else the CWE.
  const byCategory = new Map<string, ExecutiveFinding[]>();
  for (const f of findings) {
    const name = categoryOf(f);
    if (!byCategory.has(name)) byCategory.set(name, []);
    byCategory.get(name)!.push(f);
  }
  const ranked = [...byCategory.entries()]
    .map(([name, list]) => ({ name, list, count: list.length, breakdown: breakdownOf(list), tone: worstTone(list) }))
    .sort((a, b) => rankOf(a.tone) - rankOf(b.tone) || b.count - a.count || a.name.localeCompare(b.name));
  const categories: ExecutiveCategory[] = ranked.slice(0, TOP_CATEGORIES)
    .map(({ name, count, breakdown, tone }) => ({ name, count, breakdown, tone }));
  const rest = ranked.slice(TOP_CATEGORIES);

  // Issues: findings with the same title and category are one issue found in several places.
  const byIssue = new Map<string, ExecutiveFinding[]>();
  for (const f of findings) {
    const key = `${findingTitle(f.message).title}\u0000${riskCategory(f)}`;
    if (!byIssue.has(key)) byIssue.set(key, []);
    byIssue.get(key)!.push(f);
  }
  const allIssues = [...byIssue.values()].map(list => {
    const worst = [...list].sort((a, b) => severityRank(a.level) - severityRank(b.level))[0];
    const tone = severityTone(worst.level);
    const written = list.find(f => f.description) || worst;
    const writeUps = new Set(list.map(f => f.description || '').filter(Boolean));
    const issue: ExecutiveIssue = {
      title: findingTitle(worst.message).title,
      level: worst.level,
      levelLabel: levelName(worst.level),
      tone,
      category: riskCategory(worst),
      breakdown: levelCounts(list).length > 1 ? breakdownOf(list) : '',
      locations: list.map(location),
      files: new Set(list.map(f => f.filePath || '')).size,
      risk: summarizeDescription(written.description),
      fix: fixAdvice(written.description),
      writtenFor: writeUps.size > 1 ? location(written) : '',
      alsoReportedAs: [],
    };
    return {
      issue,
      // Ranked by how many locations carry the worst severity, so an issue that is High in 2 of
      // 13 places does not outrank one that is High everywhere.
      atWorst: list.filter(f => severityTone(f.level) === tone).length,
      keys: new Set(list.map(f => `${f.ruleId || ''}\u0000${location(f)}`)),
    };
  }).sort((a, b) => rankOf(a.issue.tone) - rankOf(b.issue.tone) || b.atWorst - a.atWorst
    || b.issue.locations.length - a.issue.locations.length || a.issue.title.localeCompare(b.issue.title));

  // A scanner can report one weakness twice under different titles (same rule, same lines). The
  // repeat is folded into the issue it repeats, so it takes no top-issue slot and is not counted
  // as another distinct issue. Its findings stay in the appendix.
  const distinct: typeof allIssues = [];
  for (const entry of allIssues) {
    const earlier = distinct.find(other => [...entry.keys].every(k => other.keys.has(k)));
    if (earlier) earlier.issue.alsoReportedAs.push(entry.issue.title);
    else distinct.push(entry);
  }
  const issues = distinct.slice(0, TOP_ISSUES).map(e => e.issue);

  return {
    total,
    occurrences,
    files,
    severity,
    headline: headlineFor(findings, total, occurrences, files, severity, urgent.length, categories),
    categories,
    otherCategories: {
      categories: rest.length,
      count: rest.reduce((sum, c) => sum + c.count, 0),
      breakdown: breakdownOf(rest.flatMap(c => c.list)),
      names: rest.map(c => c.name),
    },
    issues,
    moreIssues: distinct.length - issues.length,
    actions: actionsFor(findings, urgent, categories, distinct.map(e => e.issue)),
    appendix: findings.map(f => ({
      levelLabel: levelName(f.level),
      tone: severityTone(f.level),
      title: findingTitle(f.message).title,
      location: location(f),
      category: categoryOf(f),
    })),
  };
};

/** "How to fix": the write-up's mitigation advice, else the prose of its fix section. */
export const fixAdvice = (description: string | undefined, maxLength = 320): string =>
  sectionSummary(description, [/mitigation|remediation|how to fix/i, /recommend|\bfix\b|solution/i], maxLength);

/** "Critical or High", "Error" or both, after the severity scales the scan uses. */
const urgentNames = (findings: ExecutiveFinding[]) => {
  const security = findings.some(f => SECURITY_LEVELS.includes(f.level));
  const standard = findings.some(f => !SECURITY_LEVELS.includes(f.level));
  if (security && standard) return 'Critical, High or Error';
  return standard ? 'Error' : 'Critical or High';
};

const headlineFor = (
  findings: ExecutiveFinding[],
  total: number,
  occurrences: number,
  files: number,
  severity: ExecutiveModel['severity'],
  urgentCount: number,
  categories: ExecutiveCategory[],
) => {
  const duplicates = occurrences !== total ? ` (${occurrences} SARIF results, exact duplicates merged)` : '';
  const scope = `${plural(total, 'finding')} in ${plural(files, 'file')}${duplicates}`;
  if (urgentCount === 0) {
    return `${scope}, none of them ${urgentNames(findings)}. ${joinList(severity.map(s => `${s.count} ${s.label}`))}.`;
  }
  const urgentLabels = joinList(severity.filter(s => URGENT.includes(s.tone)).map(s => `${s.count} ${s.label}`));
  const lead = categories[0];
  const leadText = lead && lead.name !== NOT_MAPPED && categories.length > 1 && lead.count < total
    ? ` The largest group is ${lead.name} (${plural(lead.count, 'finding')}).`
    : '';
  return `${scope}. ${urgentLabels} ${urgentCount === 1 ? 'finding needs' : 'findings need'} attention first.${leadText}`;
};

const actionsFor = (
  findings: ExecutiveFinding[],
  urgent: ExecutiveFinding[],
  categories: ExecutiveCategory[],
  issues: ExecutiveIssue[],
): string[] => {
  const actions: string[] = [];

  if (urgent.length) {
    const urgentCategories = categories.filter(c => URGENT.includes(c.tone) && c.name !== NOT_MAPPED).slice(0, 3);
    const where = urgentCategories.length && categories.length > 1 ? `, starting with ${joinList(urgentCategories.map(c => c.name))}` : '';
    const levels = levelCounts(urgent);
    // "the 61 High findings", or "the Critical and High findings (1 Critical, 1 High)": a joined
    // count such as "2 Critical and High findings" would read as findings that are both.
    const what = levels.length === 1
      ? `the ${plural(urgent.length, `${levels[0].label} finding`)}`
      : `the ${joinList(levels.map(l => l.label))} findings (${levels.map(l => `${l.count} ${l.label}`).join(', ')})`;
    actions.push(`Fix ${what} first${where}.`);
  }

  // Guidance for the OWASP categories the scan hits most, in table order.
  const guided = categories
    .map(c => ({ c, key: /^(A\d\d):2021/.exec(c.name)?.[1] }))
    .filter(({ key }) => key && CATEGORY_ACTIONS[key])
    .slice(0, 3);
  for (const { c, key } of guided) {
    const text = CATEGORY_ACTIONS[key!];
    actions.push(`${c.name} (${plural(c.count, 'finding')}): ${text.charAt(0).toUpperCase()}${text.slice(1)}.`);
  }

  // The most widespread issues, urgent ones first, then by number of places: one shared fix when
  // the locations cluster in a few files, else the same fix pattern applied to each place.
  const widespread = issues
    .filter(i => i.locations.length >= WIDESPREAD)
    .sort((a, b) => Number(URGENT.includes(b.tone)) - Number(URGENT.includes(a.tone)) || b.locations.length - a.locations.length)
    .slice(0, 2);
  for (const issue of widespread) {
    const n = issue.locations.length;
    actions.push(issue.files <= Math.ceil(n / 2)
      ? `"${issue.title}" appears ${n} times in ${plural(issue.files, 'file')}: fix it once in shared code and reuse that fix.`
      : `"${issue.title}" appears in ${n} places across ${plural(issue.files, 'file')}: apply the same fix pattern to each of them.`);
  }

  // Files with several findings, counted as the appendix lists them, worst severity first. Paths
  // are in backticks: the Markdown shows them as code, the PDF drops the marks.
  const perFile = new Map<string, ExecutiveFinding[]>();
  for (const f of findings) {
    if (!f.filePath) continue;
    perFile.set(f.filePath, [...(perFile.get(f.filePath) || []), f]);
  }
  const hotspots = [...perFile.entries()]
    .filter(([, list]) => list.length >= HOTSPOT_MIN)
    .map(([file, list]) => ({ file, list, tone: worstTone(list) }))
    .sort((a, b) => rankOf(a.tone) - rankOf(b.tone) || b.list.length - a.list.length || a.file.localeCompare(b.file))
    .slice(0, 3);
  if (hotspots.length) {
    const named = joinList(hotspots.map(h => `\`${h.file}\` (${breakdownOf(h.list)})`));
    actions.push(`Review ${named} as a whole: ${hotspots.length === 1 ? 'it has' : 'each has'} ${HOTSPOT_MIN} or more findings.`);
  }

  const later = levelCounts(findings).filter(l => !URGENT.includes(severityTone(l.level)));
  if (later.length) {
    const count = later.reduce((sum, l) => sum + l.count, 0);
    const labels = joinList(later.map(l => `${l.count} ${l.label}`));
    actions.push(`Plan the ${labels} ${count === 1 ? 'finding' : 'findings'} into regular development work, and scan again after each fix.`);
  }
  return actions;
};
