import React, { useState } from 'react';
import { ChevronDown, Download, File, FileText } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { REPORT_TYPES, ReportLevel } from '@/utils/reportTypes';
import { MappingLevel } from '@/utils/frameworkMappings';

interface ExportMenuProps {
  reportLevel: ReportLevel;
  onReportLevel: (level: ReportLevel) => void;
  onPdf: () => Promise<void> | void;
  onMarkdown: () => Promise<void> | void;
  /** Called when the menu opens, to start loading the report code before a download is picked. */
  onOpen?: () => void;
  /** Findings in the scan, and how many the current filters show (what gets exported). */
  total: number;
  shown: number;
  /** Of the findings shown, how many each framework report maps. */
  mapped?: Partial<Record<MappingLevel, number>>;
}

// "Export report" in the header: pick the report type, see what it will cover, download.
const ExportMenu: React.FC<ExportMenuProps> = ({ reportLevel, onReportLevel, onPdf, onMarkdown, onOpen, total, shown, mapped = {} }) => {
  const [busy, setBusy] = useState(false);
  const noScan = total === 0;
  const filtered = shown !== total;

  const pdf = async () => {
    setBusy(true);
    try { await onPdf(); } finally { setBusy(false); }
  };

  if (noScan) {
    // Disabled buttons get no hover events, so the reason sits on a wrapper.
    return (
      <span title="Open a SARIF file to export a report" className="inline-flex">
        <Button variant="secondary" size="sm" disabled className="gap-1.5">
          <Download aria-hidden className="h-4 w-4" />
          <span className="hidden sm:inline">Export report</span>
          <span className="sm:hidden">Export</span>
        </Button>
      </span>
    );
  }

  return (
    // Not modal: a menu should not hide the rest of the page from screen readers.
    <DropdownMenu modal={false} onOpenChange={open => { if (open) onOpen?.(); }}>
      <DropdownMenuTrigger asChild>
        <Button variant="secondary" size="sm" className="gap-1.5" disabled={busy}>
          <Download aria-hidden className="h-4 w-4" />
          <span className="hidden sm:inline">{busy ? 'Preparing PDF...' : 'Export report'}</span>
          <span className="sm:hidden">{busy ? 'Preparing...' : 'Export'}</span>
          <ChevronDown aria-hidden className="h-4 w-4 opacity-70" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80 max-w-[calc(100vw-1rem)]">
        <DropdownMenuLabel>Report type</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={reportLevel} onValueChange={v => onReportLevel(v as ReportLevel)}>
          {REPORT_TYPES.map(t => {
            // Framework reports say how many of the shown findings they map, so an empty one is
            // visible before it is downloaded.
            const count = mapped[t.value as MappingLevel];
            return (
              // Picking a type keeps the menu open so the download can follow.
              <DropdownMenuRadioItem key={t.value} value={t.value} onSelect={e => e.preventDefault()} className="items-start py-2">
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="flex items-baseline gap-2">
                    <span className="font-medium">{t.label}</span>
                    {count !== undefined && (
                      <span className={cn('ml-auto shrink-0 text-xs tabular-nums', count ? 'text-foreground/80' : 'text-muted-foreground')}>
                        {count ? `${count} mapped` : 'none mapped'}
                      </span>
                    )}
                  </span>
                  <span className="text-xs text-muted-foreground">{t.description}</span>
                </span>
              </DropdownMenuRadioItem>
            );
          })}
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <p className="px-2 py-1.5 text-xs text-muted-foreground">
          {shown === 0
            ? 'The filters hide every finding. Clear them to export.'
            : filtered
              ? <>Covers the <span className="font-medium text-foreground">{shown} of {total}</span> findings the filters show.</>
              : <>Covers all <span className="font-medium text-foreground">{total}</span> findings.</>}
        </p>
        <DropdownMenuItem onSelect={pdf} disabled={shown === 0}>
          <File aria-hidden className="mr-2 h-4 w-4" />
          Download PDF
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={onMarkdown} disabled={shown === 0}>
          <FileText aria-hidden className="mr-2 h-4 w-4" />
          Download Markdown
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

export default ExportMenu;
