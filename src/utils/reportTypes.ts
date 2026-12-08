// The reports the exporters can build, in the order the export menu lists them.

export type ReportLevel = 'executive' | 'technical' | 'mitre-attack' | 'owasp-top10' | 'cwe-top25';

export const REPORT_TYPES: { value: ReportLevel; label: string; description: string }[] = [
  { value: 'executive', label: 'Executive summary', description: 'Counts and the main risks, for decision makers' },
  { value: 'technical', label: 'Technical details', description: 'Every finding with its write-up and fix' },
  { value: 'owasp-top10', label: 'OWASP Top 10:2021', description: 'Findings grouped by OWASP category' },
  { value: 'cwe-top25', label: 'CWE Top 25 (2024)', description: 'Findings on the most dangerous weaknesses list' },
  { value: 'mitre-attack', label: 'MITRE ATT&CK', description: 'Likely attack techniques, inferred from CWE' },
];
