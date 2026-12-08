
import React, { useState, useEffect, useEffectEvent, useMemo, useRef } from 'react';
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { FileUp, PlayCircle } from "lucide-react";
import { PUBLIC_REPO_URL } from "@/lib/repoLink";
import { useToast } from "@/hooks/use-toast";
import { SarifFinding, ALL_LEVELS } from "@/utils/sarifParser";
import { FINDING_PARAM, FINDING_TITLE_ID, filterFindings, findingFromSearch, findingHash, searchWithFinding, tagsOf } from "@/utils/findingView";
import { useIsMobile } from "@/hooks/use-mobile";
import { useFileDrop } from "@/hooks/use-file-drop";
import { useAppStatus } from "@/hooks/use-app-status";
import { DEMO_SCAN_NAME, DEMO_SCAN_URL, loadSarifText, safeLocalStorage } from "@/utils/sarifLoad";
import { clearLastScan, indexedDbBackend, loadLastScan, saveLastScan } from "@/utils/scanStore";
import { SidebarProvider } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/AppSidebar";
import FindingsList from "@/components/FindingsList";
import FindingDetail from "@/components/FindingDetail";
import GlobalHeader from "@/components/GlobalHeader";
import ScanOverview from "@/components/ScanOverview";
import ExportMenu from "@/components/ExportMenu";
import { mappedCounts } from "@/utils/frameworkMappings";
import { describeFilters, scanMeta } from "@/utils/reportMeta";
import { levelCounts, levelName } from "@/utils/reportMappings";
import { REPORT_TYPES, ReportLevel } from "@/utils/reportTypes";
import SplitLayout from "@/components/SplitLayout";

// The report builders and jsPDF load on demand, as their own chunk: they are about a third of the
// app's JavaScript and only needed for a download. Opening the export menu starts the load.
const loadExports = () => import("@/utils/exportUtils");

/** The first run's tool name, for the scan overview. */
const toolNameOf = (sarif: unknown): string | undefined => {
  const name = (sarif as { runs?: { tool?: { driver?: { name?: unknown } } }[] } | null)?.runs?.[0]?.tool?.driver?.name;
  return typeof name === 'string' ? name : undefined;
};

const Index = () => {
  // The parsed SARIF log, kept for the report metadata; null until a scan is open.
  const [sarifData, setSarifData] = useState<unknown>(null);
  const [findings, setFindings] = useState<SarifFinding[]>([]);
  // Name of the open scan; null for one restored from an entry saved without its name.
  const [fileName, setFileName] = useState<string | null>(null);
  const hasScan = sarifData !== null;
  const [selectedFinding, setSelectedFinding] = useState<SarifFinding | null>(null);
  // Below 768px one pane shows at a time: the list, or the selected finding when this is true.
  const isMobile = useIsMobile();
  const [detailOpen, setDetailOpen] = useState(false);
  const [error, setError] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  // The last scan is read back from IndexedDB on load; until then the empty state stays hidden.
  const [restoring, setRestoring] = useState(true);
  // Set when the open scan came back from the last visit (savedAt is null for an old entry).
  const [restored, setRestored] = useState<{ savedAt: Date | null } | null>(null);
  // A file opened while the restore is still reading wins over the restored one.
  const openedByUser = useRef(false);
  const scanStore = useMemo(() => indexedDbBackend(), []);
  const { isOffline, isInstalled, canInstall, install } = useAppStatus();

  // Filtering state
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedLevels, setSelectedLevels] = useState<string[]>([...ALL_LEVELS]);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [reportLevel, setReportLevel] = useState<ReportLevel>('technical');
  const { toast } = useToast();

  const allTags = useMemo(() => tagsOf(findings), [findings]);
  // Most severe first; the reports export them in this order.
  const filteredFindings = useMemo(
    () => filterFindings(findings, { query: searchQuery, levels: selectedLevels, tags: selectedTags }),
    [findings, searchQuery, selectedLevels, selectedTags],
  );
  // How many of the shown findings each framework report maps, for the export menu.
  const mapped = useMemo(() => mappedCounts(filteredFindings), [filteredFindings]);

  const selectedIndex = selectedFinding ? filteredFindings.findIndex(f => f.id === selectedFinding.id) : -1;
  const selectRelative = (step: number) => {
    const next = filteredFindings[selectedIndex + step];
    if (selectedIndex >= 0 && next) setSelectedFinding(next);
  };

  const stillShowing = () => {
    if (!hasScan) return '';
    return fileName ? ` Still showing "${fileName}".` : ' Still showing the previously opened scan.';
  };

  /** Open file text as the current scan; false (and an error shown) when it is not SARIF. */
  const openSarifText = (name: string, text: string, opts: { quiet?: boolean } = {}) => {
    const result = loadSarifText(text);
    if (!result.ok) {
      // Keep whatever scan is open; say which file failed and what is still shown.
      setError(`"${name}" could not be opened: ${result.error}.${stillShowing()}`);
      return false;
    }

    openedByUser.current = true;
    setSarifData(result.data);
    setFindings(result.findings);
    setFileName(name);
    setSelectedFinding(null);
    setError('');
    setRestored(null);

    saveLastScan(scanStore, safeLocalStorage(), name, text).then(kept => {
      // The bundled demo can be opened again with one click, so a failure to keep it is not news.
      if (kept === 'saved' || opts.quiet) return;
      toast({
        title: kept === 'too-large' ? "File too large to keep" : "File not kept",
        description: kept === 'too-large'
          ? `"${name}" is open, but it is too large for browser storage. Reloading the page will not restore it.`
          : `"${name}" is open, but browser storage is unavailable. Reloading the page will not restore it.`,
      });
    });
    return true;
  };

  /** Return to the welcome card: close the open scan and forget it for future visits. */
  const closeScan = () => {
    // An in-flight restore must not win over an explicit close.
    openedByUser.current = true;
    setSarifData(null);
    setFindings([]);
    setFileName(null);
    setSelectedFinding(null);
    setDetailOpen(false);
    setError('');
    setRestored(null);
    setRestoring(false);
    // The address may still name a finding of the scan just closed.
    const { pathname, search, hash } = window.location;
    window.history.replaceState(window.history.state, '', `${pathname}${searchWithFinding(search, null)}${hash}`);
    void clearLastScan(scanStore, safeLocalStorage());
  };

  /** Read a chosen or dropped file and open it; errors keep the current scan. */
  const openSarifFile = async (file: globalThis.File) => {
    setIsLoading(true);
    try {
      openSarifText(file.name, await file.text());
    } catch {
      setError(`"${file.name}" could not be read.${stillShowing()}`);
    } finally {
      setIsLoading(false);
    }
  };

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const input = event.target;
    const file = input.files?.[0];
    if (!file) return;
    await openSarifFile(file);
    // Allow choosing the same file again after fixing it.
    input.value = '';
  };

  const dragging = useFileDrop(files => {
    if (isLoading) return;
    if (files.length > 1) {
      toast({ title: "One file at a time", description: `Opening "${files[0].name}". The other ${files.length - 1} were not opened.` });
    }
    openSarifFile(files[0]);
  });

  const openDemoScan = async () => {
    setIsLoading(true);
    try {
      const response = await fetch(DEMO_SCAN_URL);
      if (!response.ok) throw new Error(String(response.status));
      if (openSarifText(DEMO_SCAN_NAME, await response.text(), { quiet: true })) focusOverview();
    } catch {
      setError(`The demo scan could not be loaded.${stillShowing()}`);
    } finally {
      setIsLoading(false);
    }
  };

  // The control that opened the overview goes away; put focus on the overview heading instead.
  const focusOverview = () => setTimeout(() => document.getElementById('scan-overview-title')?.focus(), 0);

  // Scan overview shortcuts: each narrows the list to what was clicked.
  const showOnlyLevels = (levels: string[]) => setSelectedLevels(levels);
  const showOnlyCwe = (cwe: string) => {
    const matching = allTags.filter(tag => tag.toUpperCase() === cwe);
    setSelectedTags(matching.length ? matching : [cwe]);
  };
  const showOnlyFile = (path: string) => setSearchQuery(path);

  // One path for both formats. The menu only offers downloads when the filters show findings.
  const exportReport = async (format: 'PDF' | 'Markdown') => {
    if (filteredFindings.length === 0) return;
    const filtered = findings.length !== filteredFindings.length;
    // Severities are named only when the filter hides some that the scan has.
    const present = levelCounts(findings).map(l => l.level);
    const shownLevels = present.every(l => selectedLevels.includes(l)) ? null : present.filter(l => selectedLevels.includes(l));
    const meta = {
      ...scanMeta(sarifData, fileName, findings.length),
      filter: describeFilters(searchQuery, shownLevels, selectedTags, levelName),
    };
    // A failed load (offline before the chunk was ever cached) reports as a failed export.
    const ok = await loadExports().then(
      ({ exportToMarkdown, exportToPdf }) => format === 'PDF'
        ? exportToPdf(filteredFindings, filtered, reportLevel, meta)
        : exportToMarkdown(filteredFindings, filtered, reportLevel, meta),
      () => false,
    );
    const report = REPORT_TYPES.find(t => t.value === reportLevel)?.label || 'Report';
    toast(ok
      ? {
          title: "Report downloaded",
          description: `${report} as ${format}, ${filtered ? `${filteredFindings.length} of ${findings.length}` : `all ${findings.length}`} findings.`,
        }
      : { title: "Export failed", description: `The ${format} report could not be built. Please try again.`, variant: "destructive" });
  };

  const later = (fn: () => void) => setTimeout(fn, 0);
  const focusTitle = () => later(() => document.getElementById(FINDING_TITLE_ID)?.focus());
  // Back on the list: the row that was open gets focus, so reading resumes where it left off.
  const focusRow = (id: string) => later(() => {
    const row = document.querySelector<HTMLElement>(`[data-finding-id="${CSS.escape(id)}"]`);
    row?.focus();
    row?.scrollIntoView?.({ block: 'center' });
  });

  const handleFindingOpen = (finding: SarifFinding) => {
    setSelectedFinding(finding);
    if (isMobile) {
      setDetailOpen(true);
      focusTitle();
    }
  };

  // The open finding lives in the URL (?f=<hash>). On a phone, opening one adds a history entry,
  // so the browser or Android back button returns to the list.
  const pushedDetail = useRef(false);

  const backToList = () => {
    if (pushedDetail.current) {
      window.history.back(); // popstate closes the pane
    } else {
      setDetailOpen(false);
      if (selectedFinding) focusRow(selectedFinding.id);
    }
  };

  useEffect(() => {
    // Until the restore below has applied a shared link's ?f=, syncing would drop it. (A
    // skip-the-first-run ref is not enough: React runs effects twice on mount in development.)
    if (restoring) return;
    const open = selectedFinding && (!isMobile || detailOpen);
    const want = open ? findingHash(selectedFinding.id) : null;
    const { pathname, search, hash } = window.location;
    const have = new URLSearchParams(search).get(FINDING_PARAM);
    if (want === have) return;
    const url = `${pathname}${searchWithFinding(search, want)}${hash}`;
    if (isMobile && want && !have) {
      window.history.pushState(null, '', url);
      pushedDetail.current = true;
    } else {
      window.history.replaceState(window.history.state, '', url);
    }
  }, [selectedFinding, detailOpen, isMobile, restoring]);

  // An effect event: the listener is added once and reads the current findings and layout.
  const onPopState = useEffectEvent(() => {
    const phone = isMobile;
    const linked = findingFromSearch(window.location.search, findings);
    if (linked) {
      setSelectedFinding(linked);
      setDetailOpen(true);
      return;
    }
    pushedDetail.current = false;
    setDetailOpen(false);
    setSelectedFinding(prev => {
      if (prev && phone) focusRow(prev.id);
      return phone ? prev : null;
    });
  });
  useEffect(() => {
    const listener = () => onPopState();
    window.addEventListener('popstate', listener);
    return () => window.removeEventListener('popstate', listener);
  }, []);

  // Restore the last opened file once, on first load, and the finding a shared link names.
  useEffect(() => {
    let live = true;
    loadLastScan(scanStore, safeLocalStorage()).then(last => {
      if (!live) return;
      setRestoring(false);
      if (openedByUser.current) return;
      if (last) {
        setSarifData(last.data);
        setFindings(last.findings);
        setFileName(last.name);
        setRestored({ savedAt: last.savedAt });
      }
      const linked = last && findingFromSearch(window.location.search, last.findings);
      if (linked) {
        setSelectedFinding(linked);
        setDetailOpen(true);
      } else if (new URLSearchParams(window.location.search).has(FINDING_PARAM)) {
        const { pathname, search, hash } = window.location;
        window.history.replaceState(window.history.state, '', `${pathname}${searchWithFinding(search, null)}${hash}`);
      }
    });
    return () => { live = false; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const notices = (
    <>
      {error && (
        <Alert variant="destructive" className="shrink-0">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      {isLoading && (
        <div role="status" className="shrink-0 bg-card p-8 rounded-lg border flex items-center justify-center">
          <p>Loading SARIF data...</p>
        </div>
      )}
    </>
  );

  // What shows while there are no findings: an empty scan, or the welcome card.
  const emptyContent = hasScan ? (
    <div className="bg-card p-8 rounded-lg border flex items-center justify-center flex-col gap-2">
      <h2 className="text-lg font-semibold">No findings</h2>
      <p className="text-muted-foreground text-center max-w-md">
        {fileName ? `"${fileName}"` : 'The open scan'} contains no results.
      </p>
    </div>
  ) : (
    <div className="bg-card p-6 sm:p-8 rounded-lg border flex items-center justify-center flex-col gap-4">
      <img src={`${import.meta.env.BASE_URL}Glog-tile.png`} alt="Glog.AI" className="h-16 w-auto rounded-md" />
      <h2 className="text-lg font-semibold text-center">Welcome to the Glog.AI SARIF Viewer</h2>
      <p className="text-muted-foreground text-center max-w-md">
        {isMobile ? 'Choose a SARIF file' : 'Drop a SARIF file anywhere on this page or choose one'} to
        start analyzing security findings, or open the demo scan of a sample bookstore. Files are parsed
        in your browser and never uploaded.
      </p>
      <Button onClick={openDemoScan} disabled={isLoading}>
        <PlayCircle aria-hidden className="mr-2 h-4 w-4" />
        Open demo scan
      </Button>
      <p className="text-xs text-muted-foreground text-center">
        Open source under the{' '}
        <a className="underline underline-offset-2 hover:text-foreground" href="https://www.apache.org/licenses/LICENSE-2.0" target="_blank" rel="noopener noreferrer">Apache License 2.0</a>
        {' · '}
        <a className="underline underline-offset-2 hover:text-foreground" href={PUBLIC_REPO_URL} target="_blank" rel="noopener noreferrer">View on GitHub</a>
        {' · '}
        <a className="underline underline-offset-2 hover:text-foreground" href={`${import.meta.env.BASE_URL}third-party-notices.txt`} target="_blank" rel="noopener noreferrer">Third-party notices</a>
      </p>
    </div>
  );

  const detail = selectedFinding && (
    <FindingDetail
      finding={selectedFinding}
      index={selectedIndex}
      total={filteredFindings.length}
      onPrevious={() => selectRelative(-1)}
      onNext={() => selectRelative(1)}
      onOverview={() => { setSelectedFinding(null); focusOverview(); }}
      onBack={isMobile ? backToList : undefined}
    />
  );

  const listPane = (phone: boolean) => (
    <AppSidebar
      onFileUpload={handleFileUpload}
      isLoading={isLoading}
      fileName={hasScan ? fileName || 'restored scan' : null}
      onCloseScan={closeScan}
      restoredAt={restored ? restored.savedAt || true : null}
      top={phone && notices}
      pageScroll={phone}
    >
      {/* On a phone the list pane is the whole page, so the welcome card shows here. */}
      {phone && findings.length === 0 && !isLoading && !restoring ? emptyContent : (
        <FindingsList
          findings={findings}
          filteredFindings={filteredFindings}
          onFindingClick={setSelectedFinding}
          onFindingOpen={handleFindingOpen}
          selectedFindingId={selectedFinding?.id}
          searchQuery={searchQuery}
          setSearchQuery={setSearchQuery}
          selectedLevels={selectedLevels}
          setSelectedLevels={setSelectedLevels}
          selectedTags={selectedTags}
          setSelectedTags={setSelectedTags}
          allTags={allTags}
          pageScroll={phone}
        />
      )}
    </AppSidebar>
  );

  return (
    <SidebarProvider>
      {dragging && (
        // Pointer-only feedback; the Choose file button is the keyboard path.
        <div aria-hidden className="pointer-events-none fixed inset-0 z-100 flex items-center justify-center bg-primary/15 p-6 backdrop-blur-[1px]">
          <div className="flex flex-col items-center gap-2 rounded-xl border-2 border-dashed border-primary bg-background/95 px-10 py-8 text-center shadow-lg">
            <FileUp className="h-10 w-10 text-primary" />
            <p className="text-lg font-semibold">Drop to open the SARIF file</p>
            <p className="text-sm text-muted-foreground">It is parsed in your browser and never uploaded.</p>
          </div>
        </div>
      )}
      {/* One fixed-height chain from the viewport down, so only the list and the write-up scroll. */}
      <div className="h-screen w-full bg-background flex flex-col overflow-hidden">
        <GlobalHeader
          isInstalled={isInstalled}
          canInstall={canInstall}
          onInstallClick={install}
          isOffline={isOffline}
          showListToggle={!isMobile}
          actions={
            <ExportMenu
              reportLevel={reportLevel}
              onReportLevel={setReportLevel}
              onPdf={() => exportReport('PDF')}
              onMarkdown={() => exportReport('Markdown')}
              onOpen={() => { loadExports().catch(() => { /* reported when a download is picked */ }); }}
              total={findings.length}
              shown={filteredFindings.length}
              mapped={mapped}
            />
          }
        />

        {isMobile ? (
          detailOpen && detail ? (
            <main className="flex-1 min-h-0 p-2 flex flex-col gap-2 overflow-hidden">
              {notices}
              <div className="flex-1 min-h-0">{detail}</div>
            </main>
          ) : (
            <main className="flex-1 min-h-0 overflow-hidden">{listPane(true)}</main>
          )
        ) : (
          <SplitLayout list={listPane(false)}>
            <main className="h-full min-w-0 min-h-0 p-2 flex flex-col gap-2 overflow-hidden">
              {notices}
              {!isLoading && (
                <div className="flex-1 min-h-0">
                  {findings.length === 0 ? (restoring ? null : emptyContent) : detail || (
                    // Findings exist, but nothing selected
                    <ScanOverview
                      findings={findings}
                      fileName={fileName}
                      toolName={toolNameOf(sarifData)}
                      onSeverity={showOnlyLevels}
                      onCwe={showOnlyCwe}
                      onFile={showOnlyFile}
                    />
                  )}
                </div>
              )}
            </main>
          </SplitLayout>
        )}
      </div>
    </SidebarProvider>
  );
};

export default Index;
