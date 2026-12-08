// What a report says about the scan it was built from: shown under the title of both exports.

export interface ReportMeta {
  /** Name of the opened SARIF file. */
  fileName?: string | null;
  /** Scanner name and version, from tool.driver of each run. */
  tool?: string;
  /** When the scan ran (invocations[0] end or start time), in the reader's local time. */
  scanTime?: string;
  /** Findings in the whole scan, to state the scope of a filtered report. */
  totalFindings?: number;
  /** The viewer's active filters in words, e.g. 'search "SQL"; severity High'. */
  filter?: string;
}

const formatTime = (iso: unknown): string | undefined => {
  if (typeof iso !== 'string') return undefined;
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? undefined : date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
};

// The parts of a SARIF run the header reads; anything else in the log is ignored.
interface RunLike {
  tool?: { driver?: { name?: unknown; version?: unknown; semanticVersion?: unknown } };
  invocations?: { startTimeUtc?: unknown; endTimeUtc?: unknown }[];
}

/** Report metadata from a parsed SARIF log. Missing fields are left out, never guessed. */
export const scanMeta = (sarif: unknown, fileName?: string | null, totalFindings?: number): ReportMeta => {
  const logRuns = (sarif as { runs?: unknown } | null)?.runs;
  const runs: RunLike[] = Array.isArray(logRuns) ? logRuns : [];
  const tools = [...new Set(runs.map(run => {
    const driver = run?.tool?.driver || {};
    const name = typeof driver.name === 'string' ? driver.name.trim() : '';
    const version = [driver.semanticVersion, driver.version].find(v => typeof v === 'string' && v);
    return name ? `${name}${version ? ` ${version}` : ''}` : '';
  }).filter(Boolean))];
  const invocation = runs.find(run => Array.isArray(run?.invocations) && run.invocations.length)?.invocations[0];
  return {
    fileName: fileName || undefined,
    tool: tools.length ? tools.join(', ') : undefined,
    scanTime: formatTime(invocation?.endTimeUtc) || formatTime(invocation?.startTimeUtc),
    totalFindings,
  };
};

/**
 * The active filters in words for the report header: 'search "SQL"; severity High, Medium; tags
 * CWE-89'. Only filters that remove findings are named; '' when none do.
 */
export const describeFilters = (
  search: string,
  shownLevels: string[] | null,
  tags: string[],
  levelLabel: (level: string) => string,
): string => {
  const parts: string[] = [];
  if (search.trim()) parts.push(`search "${search.trim()}"`);
  if (shownLevels) parts.push(`severity ${shownLevels.map(levelLabel).join(', ') || 'none'}`);
  if (tags.length) parts.push(`${tags.length === 1 ? 'tag' : 'tags'} ${tags.join(', ')}`);
  return parts.join('; ');
};

/** Label and value pairs for the report header, in display order. */
export const metaRows = (meta: ReportMeta, shown: number, isFiltered: boolean, generated: string): [string, string][] => {
  const rows: [string, string][] = [];
  if (meta.fileName) rows.push(['Source file', meta.fileName]);
  if (meta.tool) rows.push(['Tool', meta.tool]);
  if (meta.scanTime) rows.push(['Scan time', meta.scanTime]);
  const total = meta.totalFindings ?? shown;
  rows.push(['Scope', isFiltered
    ? `${shown} of ${total} findings, ${meta.filter ? `filtered by ${meta.filter}` : 'as filtered in the viewer'}`
    : `All ${shown} finding${shown === 1 ? '' : 's'}`]);
  rows.push(['Generated', generated]);
  return rows;
};
