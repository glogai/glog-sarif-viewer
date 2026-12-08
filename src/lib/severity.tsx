import React from 'react';
import { AlertOctagon, AlertTriangle, Circle, Info, ShieldAlert, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { severityTone, TONE_CLASSES, SeverityTone } from '@/lib/severityTone';

// No "safe" shield for low: every icon reads as a problem of falling weight.
const TONE_ICONS: Record<SeverityTone, LucideIcon> = {
  critical: AlertOctagon,
  high: ShieldAlert,
  medium: AlertTriangle,
  low: Circle,
  info: Info,
};

export const SeverityIcon: React.FC<{ level: string; size?: 'sm' | 'md'; className?: string }> = ({ level, size = 'sm', className }) => {
  const tone = severityTone(level);
  const Icon = TONE_ICONS[tone];
  return <Icon aria-hidden className={cn(size === 'md' ? 'w-5 h-5' : 'w-4 h-4', 'shrink-0', TONE_CLASSES[tone].icon, className)} />;
};

/** Level name on its severity colour. A span, so it can sit inside buttons and list options. */
export const SeverityBadge: React.FC<{ level: string; className?: string }> = ({ level, className }) => (
  <span
    className={cn(
      'inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide leading-4',
      TONE_CLASSES[severityTone(level)].badge,
      className,
    )}
  >
    {level}
  </span>
);
