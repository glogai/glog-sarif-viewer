import { severityTone, SeverityTone } from '@/lib/severityTone';

// Counts behind the scan overview shown when no finding is selected.

const TONES: SeverityTone[] = ['critical', 'high', 'medium', 'low', 'info'];
const CWE_TAG = /^CWE-(\d+)$/i;

export type ToneCount = { tone: SeverityTone; count: number; levels: string[] };
export type Ranked = { key: string; count: number };

type Countable = { level: string; tags?: string[]; filePath?: string };

const rank = (counts: Map<string, number>, limit: number): Ranked[] =>
  [...counts].map(([key, count]) => ({ key, count }))
    .sort((a, b) => b.count - a.count || a.key.localeCompare(b.key, undefined, { numeric: true }))
    .slice(0, limit);

/**
 * Severity tiles (most severe first, only tones that occur, with the raw levels each covers so a
 * tile can filter on them), the most common CWEs and the files with the most findings.
 */
export const scanOverview = (findings: Countable[], limit = 8) => {
  const byTone = new Map<SeverityTone, { count: number; levels: Set<string> }>();
  const cwes = new Map<string, number>();
  const files = new Map<string, number>();
  for (const f of findings) {
    const tone = severityTone(f.level);
    const entry = byTone.get(tone) || { count: 0, levels: new Set<string>() };
    entry.count++;
    entry.levels.add(f.level);
    byTone.set(tone, entry);
    // A finding counts once per CWE even if the tag repeats.
    for (const tag of new Set((f.tags || []).filter(t => CWE_TAG.test(t)).map(t => t.toUpperCase()))) {
      cwes.set(tag, (cwes.get(tag) || 0) + 1);
    }
    if (f.filePath) files.set(f.filePath, (files.get(f.filePath) || 0) + 1);
  }
  const tones: ToneCount[] = TONES.filter(t => byTone.has(t))
    .map(tone => ({ tone, count: byTone.get(tone)!.count, levels: [...byTone.get(tone)!.levels].sort() }));
  return { total: findings.length, tones, topCwes: rank(cwes, limit), topFiles: rank(files, limit) };
};
