import React, { useMemo } from 'react';
import { FileCode, Tag } from 'lucide-react';
import { SarifFinding } from '@/utils/sarifParser';
import { scanOverview } from '@/utils/scanOverview';
import { CWE_TOP25_2024 } from '@/utils/frameworkMappings';
import { TONE_CLASSES } from '@/lib/severityTone';
import { SeverityIcon } from '@/lib/severity';
import { cn } from '@/lib/utils';

interface ScanOverviewProps {
  findings: SarifFinding[];
  fileName: string | null;
  toolName?: string;
  /** Show only these raw levels. */
  onSeverity: (levels: string[]) => void;
  onCwe: (cwe: string) => void;
  onFile: (path: string) => void;
}

const TONE_LABEL = { critical: 'Critical', high: 'High', medium: 'Medium', low: 'Low', info: 'Info' };
const CWE_NAMES = new Map(CWE_TOP25_2024.map(c => [`CWE-${c.id}`, c.name]));

const plural = (n: number) => `${n} finding${n === 1 ? '' : 's'}`;

// What the scan holds, shown while no finding is selected. Every count filters the list.
const ScanOverview: React.FC<ScanOverviewProps> = ({ findings, fileName, toolName, onSeverity, onCwe, onFile }) => {
  const o = useMemo(() => scanOverview(findings), [findings]);
  const row = 'flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring';

  return (
    <section aria-labelledby="scan-overview-title" className="h-full overflow-y-auto rounded-lg border bg-card p-4 sm:p-6">
      <h2 id="scan-overview-title" tabIndex={-1} className="text-xl font-semibold focus:outline-hidden">Scan overview</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        {fileName ? <span className="font-medium text-foreground">{fileName}</span> : 'Open scan'}
        {toolName && <> · {toolName}</>} · {plural(o.total)}. Select a count to filter the list.
      </p>

      <ul className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5" aria-label="Findings by severity">
        {o.tones.map(({ tone, count, levels }) => (
          <li key={tone}>
            <button
              type="button"
              onClick={() => onSeverity(levels)}
              aria-label={`${TONE_LABEL[tone]}: ${plural(count)}. Show only ${TONE_LABEL[tone]}`}
              className={cn('w-full rounded-lg border border-l-4 bg-background p-3 text-left hover:bg-muted/60 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring', TONE_CLASSES[tone].bar)}
            >
              <span className="flex items-center gap-1.5 text-sm font-medium">
                <SeverityIcon level={tone} />
                {TONE_LABEL[tone]}
              </span>
              <span className="mt-1 block text-2xl font-semibold tabular-nums">{count}</span>
            </button>
          </li>
        ))}
      </ul>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        {o.topCwes.length > 0 && (
          <div>
            <h3 className="mb-2 flex items-center gap-1.5 text-sm font-semibold"><Tag aria-hidden className="h-4 w-4" />Top weaknesses</h3>
            <ul>
              {o.topCwes.map(({ key, count }) => (
                <li key={key}>
                  <button type="button" className={row} onClick={() => onCwe(key)} aria-label={`${key}${CWE_NAMES.has(key) ? ` ${CWE_NAMES.get(key)}` : ''}: ${plural(count)}`}>
                    <span className="shrink-0 whitespace-nowrap font-mono text-xs font-medium">{key}</span>
                    {CWE_NAMES.has(key) && <span className="min-w-0 truncate text-muted-foreground">{CWE_NAMES.get(key)}</span>}
                    <span className="ml-auto shrink-0 tabular-nums font-medium">{count}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
        {o.topFiles.length > 0 && (
          <div>
            <h3 className="mb-2 flex items-center gap-1.5 text-sm font-semibold"><FileCode aria-hidden className="h-4 w-4" />Files with the most findings</h3>
            <ul>
              {o.topFiles.map(({ key, count }) => {
                const slash = key.lastIndexOf('/');
                return (
                  <li key={key}>
                    <button type="button" className={row} onClick={() => onFile(key)} title={key} aria-label={`${key}: ${plural(count)}`}>
                      <span className="shrink-0 font-medium">{key.slice(slash + 1)}</span>
                      {slash > 0 && <span className="min-w-0 truncate text-xs text-muted-foreground">{key.slice(0, slash)}</span>}
                      <span className="ml-auto shrink-0 tabular-nums font-medium">{count}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
};

export default ScanOverview;
