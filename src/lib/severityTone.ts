// One visual tone per level, shared by badges, icons, row bars and the list order. The standard
// SARIF levels take the tone of their security counterpart: error = high, warning = medium,
// note = low.
export type SeverityTone = 'critical' | 'high' | 'medium' | 'low' | 'info';

const TONE_BY_LEVEL: Record<string, SeverityTone> = {
  critical: 'critical',
  high: 'high', error: 'high',
  medium: 'medium', warning: 'medium',
  low: 'low', note: 'low',
  informational: 'info', info: 'info',
};

export const severityTone = (level: string | undefined): SeverityTone =>
  TONE_BY_LEVEL[(level || '').toLowerCase()] ?? 'info';

/** 0 for the most severe tone; used to sort findings severity-first. */
export const SEVERITY_RANK: Record<SeverityTone, number> = { critical: 0, high: 1, medium: 2, low: 3, info: 4 };

export const severityRank = (level: string | undefined) => SEVERITY_RANK[severityTone(level)];

// Literal class names so Tailwind finds them. Badge: fill + readable text. Icon/text: the darker
// -text shade. Bar: the fill colour on a row's left border.
export const TONE_CLASSES: Record<SeverityTone, { badge: string; icon: string; bar: string }> = {
  critical: { badge: 'bg-sev-critical text-sev-critical-fg', icon: 'text-sev-critical-text', bar: 'border-l-sev-critical' },
  high: { badge: 'bg-sev-high text-sev-high-fg', icon: 'text-sev-high-text', bar: 'border-l-sev-high' },
  medium: { badge: 'bg-sev-medium text-sev-medium-fg', icon: 'text-sev-medium-text', bar: 'border-l-sev-medium' },
  low: { badge: 'bg-sev-low text-sev-low-fg', icon: 'text-sev-low-text', bar: 'border-l-sev-low' },
  info: { badge: 'bg-sev-info text-sev-info-fg', icon: 'text-sev-info-text', bar: 'border-l-sev-info-text' },
};
