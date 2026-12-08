// Security framework mappings for the OWASP, CWE Top 25 and ATT&CK reports, the export menu
// counts and the executive "Risk Category" line. Each finding is mapped from explicit framework
// tags in the scan and from the CWE ids in its tags or rule id.

type Mappable = { tags?: string[]; ruleId?: string };

/** CWE numbers referenced by a finding's tags or rule id: "CWE-89", "cwe-089", "external/cwe/cwe-79". */
export const cweIds = (finding: { tags?: string[]; ruleId?: string }): number[] => {
  const ids = new Set<number>();
  for (const source of [...(finding.tags || []), finding.ruleId || '']) {
    for (const m of source.matchAll(/cwe[-_/ ]?0*(\d{1,4})\b/gi)) ids.add(Number(m[1]));
  }
  return [...ids];
};

/** 2024 CWE Top 25 Most Dangerous Software Weaknesses, in rank order. */
export const CWE_TOP25_2024: { id: number; name: string }[] = [
  { id: 79, name: 'Cross-site Scripting' },
  { id: 787, name: 'Out-of-bounds Write' },
  { id: 89, name: 'SQL Injection' },
  { id: 352, name: 'Cross-Site Request Forgery' },
  { id: 22, name: 'Path Traversal' },
  { id: 125, name: 'Out-of-bounds Read' },
  { id: 78, name: 'OS Command Injection' },
  { id: 416, name: 'Use After Free' },
  { id: 862, name: 'Missing Authorization' },
  { id: 434, name: 'Unrestricted Upload of File with Dangerous Type' },
  { id: 94, name: 'Code Injection' },
  { id: 20, name: 'Improper Input Validation' },
  { id: 77, name: 'Command Injection' },
  { id: 287, name: 'Improper Authentication' },
  { id: 269, name: 'Improper Privilege Management' },
  { id: 502, name: 'Deserialization of Untrusted Data' },
  { id: 200, name: 'Exposure of Sensitive Information to an Unauthorized Actor' },
  { id: 863, name: 'Incorrect Authorization' },
  { id: 918, name: 'Server-Side Request Forgery' },
  { id: 119, name: 'Improper Restriction of Operations within the Bounds of a Memory Buffer' },
  { id: 476, name: 'NULL Pointer Dereference' },
  { id: 798, name: 'Use of Hard-coded Credentials' },
  { id: 190, name: 'Integer Overflow or Wraparound' },
  { id: 400, name: 'Uncontrolled Resource Consumption' },
  { id: 306, name: 'Missing Authentication for Critical Function' },
];

/** OWASP Top 10:2021 categories with the CWEs OWASP maps to each. */
export const OWASP_TOP10_2021: { id: string; name: string; cwes: number[] }[] = [
  { id: 'A01:2021', name: 'Broken Access Control', cwes: [22, 23, 35, 59, 200, 201, 219, 264, 275, 276, 284, 285, 352, 359, 377, 402, 425, 441, 497, 538, 540, 548, 552, 566, 601, 639, 651, 668, 706, 862, 863, 913, 922, 1275] },
  { id: 'A02:2021', name: 'Cryptographic Failures', cwes: [261, 296, 310, 319, 321, 322, 323, 324, 325, 326, 327, 328, 329, 330, 331, 335, 336, 337, 338, 340, 347, 523, 720, 757, 759, 760, 780, 818, 916] },
  { id: 'A03:2021', name: 'Injection', cwes: [20, 74, 75, 77, 78, 79, 80, 83, 87, 88, 89, 90, 91, 93, 94, 95, 96, 97, 98, 99, 100, 113, 116, 138, 184, 470, 471, 564, 610, 643, 644, 652, 917] },
  { id: 'A04:2021', name: 'Insecure Design', cwes: [73, 183, 209, 213, 235, 256, 257, 266, 269, 280, 311, 312, 313, 316, 419, 430, 434, 444, 451, 472, 501, 522, 525, 539, 579, 598, 602, 642, 646, 650, 653, 656, 657, 799, 807, 840, 841, 927, 1021, 1173] },
  { id: 'A05:2021', name: 'Security Misconfiguration', cwes: [2, 11, 13, 15, 16, 260, 315, 520, 526, 537, 541, 547, 611, 614, 756, 776, 942, 1004, 1032, 1174] },
  { id: 'A06:2021', name: 'Vulnerable and Outdated Components', cwes: [937, 1035, 1104] },
  { id: 'A07:2021', name: 'Identification and Authentication Failures', cwes: [255, 259, 287, 288, 290, 294, 295, 297, 300, 302, 304, 306, 307, 346, 384, 521, 613, 620, 640, 798, 940, 1216] },
  { id: 'A08:2021', name: 'Software and Data Integrity Failures', cwes: [345, 353, 426, 494, 502, 565, 784, 829, 830, 915] },
  { id: 'A09:2021', name: 'Security Logging and Monitoring Failures', cwes: [117, 223, 532, 778] },
  { id: 'A10:2021', name: 'Server-Side Request Forgery', cwes: [918] },
];

/**
 * ATT&CK techniques an attacker would use to exploit a weakness, keyed from CWE. MITRE publishes
 * no official CWE to ATT&CK mapping, so this list is indicative: it covers weaknesses with one
 * clear exploitation route and leaves the rest (weak crypto, information exposure, CSRF) out.
 */
export const ATTACK_TECHNIQUES: { id: string; name: string; cwes: number[] }[] = [
  { id: 'T1190', name: 'Exploit Public-Facing Application', cwes: [20, 22, 23, 74, 77, 78, 88, 89, 90, 91, 94, 95, 98, 284, 285, 287, 306, 434, 502, 611, 639, 643, 862, 863, 917, 918, 943, 1336] },
  { id: 'T1059', name: 'Command and Scripting Interpreter', cwes: [77, 78, 88, 94, 95] },
  { id: 'T1189', name: 'Drive-by Compromise', cwes: [79, 80] },
  { id: 'T1505.003', name: 'Server Software Component: Web Shell', cwes: [434] },
  { id: 'T1552.001', name: 'Unsecured Credentials: Credentials In Files', cwes: [256, 259, 260, 321, 798] },
  { id: 'T1110', name: 'Brute Force', cwes: [307, 521] },
  { id: 'T1110.002', name: 'Brute Force: Password Cracking', cwes: [328, 759, 760, 916] },
  { id: 'T1539', name: 'Steal Web Session Cookie', cwes: [614, 1004] },
  { id: 'T1557', name: 'Adversary-in-the-Middle', cwes: [295, 297] },
  { id: 'T1040', name: 'Network Sniffing', cwes: [319] },
  { id: 'T1068', name: 'Exploitation for Privilege Escalation', cwes: [250, 269] },
  { id: 'T1499', name: 'Endpoint Denial of Service', cwes: [400, 770, 1333] },
  { id: 'T1566.002', name: 'Phishing: Spearphishing Link', cwes: [601] },
];

const TECHNIQUE_NAMES = new Map(ATTACK_TECHNIQUES.map(t => [t.id, t.name]));

/**
 * ATT&CK technique ids named in a finding's tags: "T1190", "attack.t1059.001", "mitre-T1190".
 * The id must stand alone, so words like "attack" or ids inside longer numbers never match.
 */
export const attackTechniqueIds = (finding: Mappable): string[] => {
  const ids = new Set<string>();
  for (const tag of finding.tags || []) {
    for (const m of tag.matchAll(/(?:^|[^a-z0-9])t(1\d{3})(\.\d{3})?(?![\d.])/gi)) ids.add(`T${m[1]}${m[2] || ''}`);
  }
  return [...ids];
};

export type MappingLevel = 'mitre-attack' | 'owasp-top10' | 'cwe-top25';

export const MAPPING_LEVELS: MappingLevel[] = ['owasp-top10', 'cwe-top25', 'mitre-attack'];

const techniqueLabel = (id: string) => (TECHNIQUE_NAMES.has(id) ? `${id} ${TECHNIQUE_NAMES.get(id)}` : id);

/**
 * The categories a finding belongs to in a mapping report.
 * - OWASP: explicit "A03:2021"-style tags, or the finding's CWEs.
 * - CWE Top 25: only weaknesses on the 2024 list, labelled "#3 CWE-89: SQL Injection" so the
 *   report sorts by rank.
 * - ATT&CK: technique ids in the tags, plus the techniques its CWEs point to.
 */
export const mappingLabels = (level: MappingLevel, finding: Mappable): string[] => {
  const cwes = cweIds(finding);
  if (level === 'mitre-attack') {
    const ids = new Set(attackTechniqueIds(finding));
    for (const t of ATTACK_TECHNIQUES) if (t.cwes.some(id => cwes.includes(id))) ids.add(t.id);
    return [...ids].sort().map(techniqueLabel);
  }
  if (level === 'cwe-top25') {
    return CWE_TOP25_2024
      .map((entry, i) => ({ ...entry, rank: i + 1 }))
      .filter(entry => cwes.includes(entry.id))
      .map(entry => `#${entry.rank} CWE-${entry.id}: ${entry.name}`);
  }
  // Explicit categories: "A03:2021" anywhere, or a bare "A03" only inside a tag that names OWASP.
  const tagged = finding.tags || [];
  const explicit = (cat: { id: string }) => tagged.some(tag =>
    new RegExp(`\\b${cat.id}\\b`, 'i').test(tag) || (/owasp/i.test(tag) && new RegExp(`\\b${cat.id.slice(0, 3)}\\b`, 'i').test(tag)));
  return OWASP_TOP10_2021
    .filter(cat => cat.cwes.some(id => cwes.includes(id)) || explicit(cat))
    .map(cat => `${cat.id} ${cat.name}`);
};

/** How many findings each mapping report would cover. */
export const mappedCounts = (findings: Mappable[]): Record<MappingLevel, number> => {
  const counts = { 'owasp-top10': 0, 'cwe-top25': 0, 'mitre-attack': 0 };
  for (const f of findings) for (const level of MAPPING_LEVELS) if (mappingLabels(level, f).length) counts[level] += 1;
  return counts;
};

/** Findings grouped by mapping label, ordered by label (category or technique id, or CWE rank). */
export const groupByMapping = <T extends Mappable>(level: MappingLevel, findings: T[]) => {
  const groups = new Map<string, T[]>();
  for (const f of findings) {
    for (const label of mappingLabels(level, f)) {
      if (!groups.has(label)) groups.set(label, []);
      groups.get(label)!.push(f);
    }
  }
  const rank = (label: string) => Number(/^#(\d+)/.exec(label)?.[1] ?? NaN);
  return [...groups.entries()].sort(([a], [b]) =>
    Number.isNaN(rank(a)) || Number.isNaN(rank(b)) ? a.localeCompare(b) : rank(a) - rank(b));
};

/**
 * One line for executive reports: the OWASP category when the finding has one, else its first
 * CWE (named when it is on the Top 25), else an explicit OWASP tag as written.
 */
export const riskCategory = (finding: Mappable): string => {
  const owasp = mappingLabels('owasp-top10', finding);
  if (owasp.length) return owasp[0];
  const [cwe] = cweIds(finding);
  if (cwe !== undefined) {
    const top = CWE_TOP25_2024.find(c => c.id === cwe);
    return top ? `CWE-${cwe}: ${top.name}` : `CWE-${cwe}`;
  }
  return (finding.tags || []).find(tag => /owasp/i.test(tag)) || '';
};
