import React, { useRef } from 'react';
import { FileUp } from 'lucide-react';
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface AppSidebarProps {
  onFileUpload: (event: React.ChangeEvent<HTMLInputElement>) => void;
  isLoading: boolean;
  /** Name of the open scan, if any. */
  fileName?: string | null;
  /** Close the open scan and return to the welcome card (shown only while a scan is open). */
  onCloseScan?: () => void;
  /** The open scan came back from the last visit: when it was saved, or true if that is unknown. */
  restoredAt?: Date | true | null;
  /** Shown under the upload control (the phone layout puts errors and the report menu here). */
  top?: React.ReactNode;
  /** Phone layout: the whole pane scrolls as one page, and nothing is dragged onto it. */
  pageScroll?: boolean;
  /** The findings list, or what shows instead while there are none. */
  children: React.ReactNode;
}

export function AppSidebar({ onFileUpload, isLoading, fileName, onCloseScan, restoredAt, top, pageScroll = false, children }: AppSidebarProps) {
  // The left pane of the split: upload, then the findings list. Its width is the panel's.
  const inputRef = useRef<HTMLInputElement>(null);
  return (
    <div className={cn('flex h-full min-h-0 flex-col gap-3 bg-background p-3', pageScroll && 'overflow-y-auto')}>
      {/* Files can also be dropped anywhere on the page (Index.tsx); this box says so. */}
      <div className="shrink-0 rounded-lg border border-dashed border-primary/40 bg-primary/5 px-3 py-2.5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <FileUp aria-hidden className="h-5 w-5 shrink-0 text-primary" />
          {/* The minimum width makes the buttons wrap onto their own row in a narrow pane (a phone,
              or a list dragged narrow) instead of squeezing the file name to a few letters. */}
          <div className="min-w-[12rem] flex-1">
            <p className="truncate text-sm font-medium" title={fileName || undefined}>
              {fileName ? <>Open: <span className="font-semibold">{fileName}</span></> : pageScroll ? 'Open a SARIF file' : 'Drop a SARIF file here'}
            </p>
            <p className="text-xs text-muted-foreground">
              {fileName && restoredAt
                ? `Restored from your last visit${restoredAt instanceof Date ? `, saved ${restoredAt.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}` : ''}.`
                : fileName && !pageScroll ? 'Drop another file to replace it.' : 'Parsed in your browser, never uploaded.'}
            </p>
          </div>
          <div className="ml-auto flex shrink-0 items-center gap-1">
            {fileName && onCloseScan && (
              // Quiet on purpose: leaving the scan is a link-styled action, while opening a file
              // stays the loud control. It also forgets the kept copy, so mention that.
              <Button type="button" size="sm" variant="ghost" className="h-8 px-2 text-xs text-muted-foreground"
                onClick={onCloseScan} disabled={isLoading}
                title="Close the open scan and forget it for the next visit">
                Close scan
              </Button>
            )}
            <Button type="button" size="sm" variant={fileName ? 'outline' : 'default'} className="h-8 shrink-0"
              onClick={() => inputRef.current?.click()} disabled={isLoading}>
              {fileName ? 'Open another file' : 'Choose file'}
            </Button>
          </div>
        </div>
        {/* The button above opens it; kept out of the tab order so there is one control. */}
        <input
          ref={inputRef}
          id="sarif-file-input"
          type="file"
          accept=".sarif,.json,application/json"
          onChange={onFileUpload}
          className="sr-only"
          tabIndex={-1}
          aria-label="SARIF file"
          disabled={isLoading}
        />
      </div>

      {top}

      {children}
    </div>
  );
}
