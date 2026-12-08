import { severityTone, SeverityTone } from '@/lib/severityTone';

export type StandardLevel = 'error' | 'warning' | 'info' | 'note';
export type SecurityLevel = 'critical' | 'high' | 'medium' | 'low' | 'informational';
export type AnyLevel = StandardLevel | SecurityLevel;

export const STANDARD_LEVELS: StandardLevel[] = ['error', 'warning', 'info', 'note'];
export const SECURITY_LEVELS: SecurityLevel[] = ['critical', 'high', 'medium', 'low', 'informational'];
export const ALL_LEVELS: AnyLevel[] = [...STANDARD_LEVELS, ...SECURITY_LEVELS];

// Report grouping for both scales (the on-screen tones are in lib/severityTone.ts)
export type SeverityGroup = 'critical' | 'warning' | 'info' | 'note';

export const getSeverityGroup = (level: string): SeverityGroup => {
  switch (level?.toLowerCase()) {
    case 'error':
    case 'critical':
    case 'high':
      return 'critical';
    case 'warning':
    case 'medium':
      return 'warning';
    case 'note':
    case 'low':
      return 'note';
    case 'info':
    case 'informational':
    default:
      return 'info';
  }
};

// One marker per tone in the Markdown reports, after the app's colours, so no two tones look alike:
// Critical ⛔ (there is no dark red circle), High red, Medium orange, Low yellow, Info blue.
const TONE_EMOJI: Record<SeverityTone, string> = { critical: '⛔', high: '🔴', medium: '🟠', low: '🟡', info: '🔵' };

export const getSeverityEmoji = (level: string) => TONE_EMOJI[severityTone(level)];

export interface SarifFinding {
  id: string;
  ruleId: string;
  message: string;
  level: AnyLevel;
  severityScale: 'standard' | 'security';
  filePath?: string;
  line?: number;
  column?: number;
  snippet?: string;
  description?: string;
  isMarkdownDescription?: boolean;
  helpUri?: string;
  tags?: string[];
  occurrenceCount?: number;
}

// The parts of a SARIF 2.1.0 log the parser reads. Every field is optional: files are untrusted
// input, so the parser still checks what it finds instead of relying on these types.
interface SarifMessage { text?: string; markdown?: string; id?: string; arguments?: unknown[] }
interface SarifPropertyBag { tags?: string[]; 'security-severity'?: unknown }
interface SarifRule {
  id?: string;
  helpUri?: string;
  shortDescription?: { text?: string };
  fullDescription?: { text?: string };
  properties?: SarifPropertyBag;
  defaultConfiguration?: { level?: string; properties?: SarifPropertyBag };
}
interface SarifLocation {
  physicalLocation?: {
    artifactLocation?: { uri?: string; uriBaseId?: string };
    region?: { startLine?: number; startColumn?: number; snippet?: { text?: string } };
  };
  logicalLocations?: { fullyQualifiedName?: string; decoratedName?: string; name?: string }[];
}
interface SarifResult { ruleId?: string; level?: unknown; message?: SarifMessage; locations?: SarifLocation[] }
interface SarifRun { tool?: { driver?: { name?: string; rules?: SarifRule[] } }; results?: SarifResult[] }
export interface SarifLog { runs?: SarifRun[] }

// Whitespace is collapsed in messages only; everything else is compared verbatim and case-sensitively
// (src/X.ts and src/x.ts are different files).
const collapseWhitespace = (value: unknown) => String(value ?? '').replace(/\s+/g, ' ').trim();

// Only exact duplicates (same rule, level, location and message) share a key, so merging never hides
// a distinct location or a different severity. Fingerprints are not used on their own: results with
// the same primaryLocationLineHash can sit on different lines or files. JSON encoding keeps field
// boundaries unambiguous even when values contain separators.
const getStableFindingKey = (result: SarifResult, ruleId: string, level: string, filePath?: string, line?: number, column?: number) => {
  const location = result.locations?.[0];
  const logicalLocation = location?.logicalLocations?.[0];
  const logicalName = logicalLocation?.fullyQualifiedName ?? logicalLocation?.decoratedName ?? logicalLocation?.name;
  const message: SarifMessage = result.message ?? {};
  const hasText = message.text != null || message.markdown != null;

  return JSON.stringify([
    ruleId,
    level,
    filePath ?? null,
    location?.physicalLocation?.artifactLocation?.uriBaseId ?? null,
    line ?? null,
    column ?? null,
    logicalName ?? null,
    collapseWhitespace(message.text),
    collapseWhitespace(message.markdown),
    hasText ? null : [message.id ?? null, message.arguments ?? null],
  ]);
};

type Level = { level: AnyLevel; scale: 'standard' | 'security' };

/** A level name on either scale, with SARIF's "none" shown as Info; null when not a level. */
const namedLevel = (value: unknown): Level | null => {
  const r = String(value ?? '').trim().toLowerCase();
  if (r === 'none') return { level: 'info', scale: 'standard' };
  if (STANDARD_LEVELS.includes(r as StandardLevel)) return { level: r as StandardLevel, scale: 'standard' };
  if (SECURITY_LEVELS.includes(r as SecurityLevel)) return { level: r as SecurityLevel, scale: 'security' };
  return null;
};

/**
 * A security-severity score ("8.8") on GitHub's scale: 9.0 and up Critical, 7.0 High, 4.0 Medium,
 * above 0 Low, 0 Informational. Named levels ("high") are accepted too.
 */
const securitySeverity = (value: unknown): Level | null => {
  const named = namedLevel(value);
  if (named?.scale === 'security') return named;
  const text = String(value ?? '').trim();
  if (!/^\d+(\.\d+)?$/.test(text)) return null;
  const score = Number(text);
  if (score > 10) return null;
  const level: SecurityLevel = score >= 9 ? 'critical' : score >= 7 ? 'high' : score >= 4 ? 'medium' : score > 0 ? 'low' : 'informational';
  return { level, scale: 'security' };
};

/**
 * The result's own level when it has one; else the rule's security-severity; else the rule's
 * default level; else Warning, the SARIF default.
 */
const normalizeLevel = (raw: unknown, ruleSecuritySeverity?: unknown, ruleDefaultLevel?: unknown): Level =>
  namedLevel(raw) ?? securitySeverity(ruleSecuritySeverity) ?? namedLevel(ruleDefaultLevel) ?? { level: 'warning', scale: 'standard' };

export const parseSarifData = (sarifData: SarifLog | null | undefined): SarifFinding[] => {
  const findings: SarifFinding[] = [];
  const findingMap = new Map<string, SarifFinding>();

  if (!sarifData?.runs) {
    return findings;
  }

  sarifData.runs.forEach(run => {
    const rules = run.tool?.driver?.rules || [];
    const ruleMap = new Map(rules.map(rule => [rule.id, rule]));

    run.results?.forEach(result => {
      const ruleId = result.ruleId || 'unknown';
      const rule = ruleMap.get(ruleId);

      const location = result.locations?.[0];
      const physicalLocation = location?.physicalLocation;
      const artifactLocation = physicalLocation?.artifactLocation;

      const ruleSecuritySeverity =
        rule?.properties?.['security-severity'] ??
        rule?.defaultConfiguration?.properties?.['security-severity'];

      const { level, scale } = normalizeLevel(result.level, ruleSecuritySeverity, rule?.defaultConfiguration?.level);

      const findingKey = getStableFindingKey(result, ruleId, level, artifactLocation?.uri, physicalLocation?.region?.startLine, physicalLocation?.region?.startColumn);
      const existingFinding = findingMap.get(findingKey);

      if (existingFinding) {
        existingFinding.occurrenceCount = (existingFinding.occurrenceCount || 1) + 1;
        existingFinding.tags = Array.from(new Set([...(existingFinding.tags || []), ...(rule?.properties?.tags || rule?.defaultConfiguration?.properties?.tags || [])]));
        existingFinding.snippet ||= physicalLocation?.region?.snippet?.text;
        existingFinding.description ||= result.message?.markdown || rule?.fullDescription?.text || rule?.shortDescription?.text;
        existingFinding.helpUri ||= rule?.helpUri;
        return;
      }

      const finding: SarifFinding = {
        id: findingKey,
        ruleId,
        message: result.message?.text || 'No message',
        level,
        severityScale: scale,
        filePath: artifactLocation?.uri,
        line: physicalLocation?.region?.startLine,
        column: physicalLocation?.region?.startColumn,
        snippet: physicalLocation?.region?.snippet?.text,
        description: result.message?.markdown || rule?.fullDescription?.text || rule?.shortDescription?.text,
        isMarkdownDescription: !!result.message?.markdown,
        helpUri: rule?.helpUri,
        tags: rule?.properties?.tags || rule?.defaultConfiguration?.properties?.tags || [],
        occurrenceCount: 1
      };

      findingMap.set(findingKey, finding);
      findings.push(finding);
    });
  });

  return findings;
};
