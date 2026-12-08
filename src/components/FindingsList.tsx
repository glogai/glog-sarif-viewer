import React, { useState, useMemo, useRef, useEffect, useLayoutEffect, useCallback } from 'react';
import { useVirtualizer, defaultRangeExtractor, Range } from '@tanstack/react-virtual';
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { File, Search, Filter, X, Check } from "lucide-react";
import { SarifFinding, ALL_LEVELS } from "@/utils/sarifParser";
import { SeverityBadge } from "@/lib/severity";
import { severityTone, TONE_CLASSES } from "@/lib/severityTone";
import { FINDING_TITLE_ID, locationParts } from "@/utils/findingView";
import { levelCounts } from "@/utils/reportMappings";
import { cn } from "@/lib/utils";

const SEARCH_DEBOUNCE_MS = 150;
/** Rough height of a row before it is measured: two message lines and the file line. */
const ROW_ESTIMATE_PX = 76;
const ROW_GAP_PX = 6;

/** The nearest ancestor that scrolls vertically (the phone layout scrolls the whole pane). */
function scrollParent(el: HTMLElement | null): HTMLElement | null {
  for (let p = el?.parentElement; p; p = p.parentElement) {
    if (/(auto|scroll)/.test(getComputedStyle(p).overflowY)) return p;
  }
  return null;
}

interface FindingsListProps {
  findings: SarifFinding[];
  filteredFindings: SarifFinding[];
  /** Select a finding (arrow keys). */
  onFindingClick: (finding: SarifFinding) => void;
  /** Open a finding (click, Enter). On a phone this shows it full screen; defaults to onFindingClick. */
  onFindingOpen?: (finding: SarifFinding) => void;
  selectedFindingId?: string;
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  selectedLevels: string[];
  setSelectedLevels: (levels: string[]) => void;
  selectedTags: string[];
  setSelectedTags: (tags: string[]) => void;
  allTags: string[];
  /** The page scrolls (phone layout) instead of the list scrolling inside a fixed-height pane. */
  pageScroll?: boolean;
}

const FindingsList: React.FC<FindingsListProps> = ({
  findings,
  filteredFindings,
  onFindingClick,
  onFindingOpen = onFindingClick,
  selectedFindingId,
  searchQuery,
  setSearchQuery,
  selectedLevels,
  setSelectedLevels,
  selectedTags,
  setSelectedTags,
  allTags,
  pageScroll = false,
}) => {
  const [showFilters, setShowFilters] = useState(false);
  const optionRefs = useRef(new Map<string, HTMLDivElement>());
  const listRef = useRef<HTMLDivElement>(null);
  const rowsRef = useRef<HTMLDivElement>(null);
  const pendingFocus = useRef<string | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  // The box updates at once; the list filters once typing pauses, so long scans stay responsive.
  const [query, setQuery] = useState(searchQuery);
  const sent = useRef(searchQuery);
  useEffect(() => {
    if (query === sent.current) return;
    const timer = setTimeout(() => { sent.current = query; setSearchQuery(query); }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [query]); // eslint-disable-line react-hooks/exhaustive-deps
  // Follow changes made elsewhere (Clear, the scan overview), never our own echo: copying our own
  // value back could land after a newer keystroke and drop it.
  useEffect(() => {
    if (searchQuery === sent.current) return;
    sent.current = searchQuery;
    setQuery(searchQuery);
  }, [searchQuery]);

  // "/" focuses the search from anywhere except a text field.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.altKey || e.ctrlKey || e.metaKey) return;
      const t = e.target as HTMLElement;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      e.preventDefault();
      searchRef.current?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const handleLevelToggle = (level: string) => {
    setSelectedLevels(
      selectedLevels.includes(level)
        ? selectedLevels.filter(l => l !== level)
        : [...selectedLevels, level]
    );
  };

  const handleTagToggle = (tag: string) => {
    setSelectedTags(
      selectedTags.includes(tag)
        ? selectedTags.filter(t => t !== tag)
        : [...selectedTags, tag]
    );
  };

  const clearFilters = () => {
    sent.current = '';
    setQuery('');
    setSearchQuery('');
    setSelectedLevels([...ALL_LEVELS]);
    setSelectedTags([]);
  };

  // One chip per level in the scan, most severe first, counted over the whole scan.
  const presentLevels = useMemo(() => levelCounts(findings), [findings]);
  const hasActiveFilters = !!searchQuery || presentLevels.some(l => !selectedLevels.includes(l.level)) || selectedTags.length > 0;

  // Raw SARIF result counts, including exact duplicates merged into one finding
  const countResults = (list: SarifFinding[]) => list.reduce((sum, f) => sum + (f.occurrenceCount || 1), 0);
  const totalResults = countResults(findings);
  const filteredResults = countResults(filteredFindings);

  const selectedIndex = useMemo(
    () => filteredFindings.findIndex(f => f.id === selectedFindingId),
    [filteredFindings, selectedFindingId],
  );
  // One tab stop for the whole list: the selected row, or the first when none is.
  const tabbableIndex = selectedIndex < 0 ? 0 : selectedIndex;

  // Only the rows near the viewport are in the DOM, so a scan with thousands of findings stays
  // fast. The tab-stop row is always rendered too, so keyboard focus has somewhere to land and
  // is never lost when the row scrolls away. On a phone the whole pane scrolls, so the list
  // follows that scroller and offsets itself by the controls above it (scrollMargin).
  const [scrollMargin, setScrollMargin] = useState(0);
  const keepIndex = useRef(tabbableIndex);
  keepIndex.current = tabbableIndex;
  const rangeExtractor = useCallback((range: Range) => {
    const rows = defaultRangeExtractor(range);
    const keep = keepIndex.current;
    if (keep < range.count && !rows.includes(keep)) {
      rows.push(keep);
      rows.sort((a, b) => a - b);
    }
    return rows;
  }, []);
  // TanStack Virtual returns functions the React Compiler cannot memoize; the app does not use
  // the compiler, so this only marks the component as skipped by it.
  // eslint-disable-next-line react-hooks/incompatible-library
  const virtualizer = useVirtualizer({
    count: filteredFindings.length,
    getScrollElement: () => (pageScroll ? scrollParent(listRef.current) : listRef.current),
    estimateSize: () => ROW_ESTIMATE_PX,
    getItemKey: index => filteredFindings[index]?.id ?? index,
    gap: ROW_GAP_PX,
    paddingStart: 2,
    paddingEnd: 2,
    overscan: 8,
    scrollMargin,
    rangeExtractor,
  });

  // Runs after every render: anything above the list (filters, notices) can move it. It only sets
  // state when the offset changed, so it settles after one pass.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    if (!pageScroll) { if (scrollMargin) setScrollMargin(0); return; }
    const scroller = scrollParent(listRef.current);
    const rows = rowsRef.current;
    if (!scroller || !rows) return;
    const margin = Math.round(rows.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop);
    if (margin !== scrollMargin) setScrollMargin(margin);
  });

  // Keep the selected row in view when it changes from elsewhere (Previous/Next in the detail pane).
  useEffect(() => {
    if (selectedIndex >= 0) virtualizer.scrollToIndex(selectedIndex, { align: 'auto' });
  }, [selectedFindingId]); // eslint-disable-line react-hooks/exhaustive-deps

  const selectAt = (index: number) => {
    const finding = filteredFindings[index];
    if (!finding) return;
    onFindingClick(finding);
    virtualizer.scrollToIndex(index, { align: 'auto' });
    // A row far away is rendered on the next pass; its ref callback takes the focus then.
    const el = optionRefs.current.get(finding.id);
    if (el?.isConnected) el.focus({ preventScroll: true });
    else pendingFocus.current = finding.id;
  };

  // Listbox keys: arrows or j/k move the selection, Home/End jump, Enter opens the detail pane.
  const handleListKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const focusedId = (e.target as HTMLElement).dataset?.findingId;
    const current = focusedId ? filteredFindings.findIndex(f => f.id === focusedId) : selectedIndex;
    const last = filteredFindings.length - 1;
    switch (e.key) {
      case 'ArrowDown': case 'j': selectAt(current < 0 ? 0 : Math.min(current + 1, last)); break;
      case 'ArrowUp': case 'k': selectAt(current < 0 ? 0 : Math.max(current - 1, 0)); break;
      case 'Home': selectAt(0); break;
      case 'End': selectAt(last); break;
      case 'Enter': case ' ':
        if (current < 0) return;
        onFindingOpen(filteredFindings[current]);
        // The pane renders after this event when nothing was selected before.
        setTimeout(() => document.getElementById(FINDING_TITLE_ID)?.focus(), 0);
        break;
      default: return;
    }
    e.preventDefault();
  };

  if (findings.length === 0) {
    return (
      <div className="text-center py-8 text-muted-foreground">
        <File className="w-12 h-12 mx-auto mb-4 opacity-50" />
        <p>No findings to display</p>
      </div>
    );
  }

  return (
    <div className={cn('flex flex-col gap-3', !pageScroll && 'h-full min-h-0')}>
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-semibold">
          Findings ({filteredFindings.length}{findings.length !== filteredFindings.length && ` of ${findings.length}`})
          {totalResults !== findings.length && (
            <span
              className="ml-2 text-sm font-normal text-muted-foreground"
              title="Exact duplicate results (same rule, location, message and level) are merged into one finding"
            >
              · {filteredResults !== totalResults ? `${filteredResults} of ${totalResults}` : totalResults} SARIF results
            </span>
          )}
        </h2>
        <div className="flex items-center gap-2">
          {hasActiveFilters && (
            <Button variant="ghost" size="sm" onClick={clearFilters} className="h-8">
              <X className="w-4 h-4 mr-1" />
              Clear
            </Button>
          )}
          {allTags.length > 0 && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowFilters(!showFilters)}
              className="h-8"
              aria-expanded={showFilters}
              aria-controls="findings-filters"
            >
              <Filter className="w-4 h-4 mr-1" />
              Tags{selectedTags.length > 0 && ` (${selectedTags.length})`}
            </Button>
          )}
        </div>
      </div>

      <p role="status" className="sr-only">
        {hasActiveFilters ? `${filteredFindings.length} of ${findings.length} findings shown` : ''}
      </p>

      <div className="relative shrink-0">
        <label htmlFor="findings-search" className="sr-only">Search findings</label>
        <Search aria-hidden className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
        <Input
          id="findings-search"
          ref={searchRef}
          type="search"
          placeholder="Search messages, rules, files"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Escape' && query) { e.preventDefault(); setQuery(''); } }}
          className="pl-9 pr-9"
          aria-keyshortcuts="/"
        />
        {!query && (
          <kbd aria-hidden className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 rounded border bg-muted px-1.5 font-mono text-[11px] text-muted-foreground">/</kbd>
        )}
      </div>

      {presentLevels.length > 1 && (
        <div role="group" aria-label="Severity" className="flex shrink-0 flex-wrap gap-1.5">
          {presentLevels.map(({ level, label, count }) => {
            const on = selectedLevels.includes(level);
            return (
              <button
                key={level}
                type="button"
                aria-pressed={on}
                onClick={() => handleLevelToggle(level)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors',
                  'focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1',
                  on ? cn(TONE_CLASSES[severityTone(level)].badge, 'border-transparent') : 'bg-background text-muted-foreground line-through decoration-1 hover:bg-muted',
                )}
              >
                {label}
                <span className="tabular-nums">{count}</span>
              </button>
            );
          })}
        </div>
      )}

      {selectedTags.length > 0 && !(showFilters && allTags.length > 0) && (
        <ul aria-label="Active tag filters" className="flex shrink-0 flex-wrap gap-1.5">
          {selectedTags.map(tag => (
            <li key={tag}>
              <button type="button" onClick={() => handleTagToggle(tag)} aria-label={`Remove tag filter ${tag}`}
                className="inline-flex items-center gap-1 rounded-full border border-primary/40 bg-primary/10 px-2.5 py-0.5 text-xs font-medium hover:bg-primary/20 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring">
                {tag}
                <X aria-hidden className="h-3 w-3" />
              </button>
            </li>
          ))}
        </ul>
      )}

      {/* Filters Panel */}
      {showFilters && allTags.length > 0 && (
        <Card id="findings-filters" className="p-3 shrink-0 max-h-48 overflow-y-auto">
          {/* Tag Filters */}
          {allTags.length > 0 && (
            <fieldset>
              <legend className="sr-only">Tags</legend>
              <div className="flex flex-wrap gap-2">
                {allTags.map(tag => {
                  const on = selectedTags.includes(tag);
                  return (
                    <Button
                      key={tag}
                      variant={on ? "default" : "outline"}
                      size="sm"
                      aria-pressed={on}
                      onClick={() => handleTagToggle(tag)}
                      className="h-7 text-xs"
                    >
                      {on && <Check aria-hidden className="w-3 h-3 mr-1" />}
                      {tag}
                    </Button>
                  );
                })}
              </div>
            </fieldset>
          )}
        </Card>
      )}

      {/* Results */}
      {filteredFindings.length === 0 ? (
        <div className={cn(!pageScroll && 'flex-1 min-h-0 overflow-auto')}>
          <div className="text-center py-8 text-muted-foreground">
            <File className="w-12 h-12 mx-auto mb-4 opacity-50" />
            <p>No findings match your filters</p>
            <Button variant="outline" size="sm" className="mt-3" onClick={clearFilters}>Clear filters</Button>
          </div>
        </div>
      ) : (
        <div
          ref={listRef}
          role="listbox"
          aria-label="Findings, most severe first"
          className={cn(!pageScroll && 'flex-1 min-h-0 overflow-y-auto')}
          onKeyDown={handleListKeyDown}
        >
          <div ref={rowsRef} className="relative w-full" style={{ height: virtualizer.getTotalSize() }}>
            {virtualizer.getVirtualItems().map(item => {
              const finding = filteredFindings[item.index];
              if (!finding) return null;
              const selected = finding.id === selectedFindingId;
              const where = locationParts(finding);
              return (
                <div
                  key={finding.id}
                  data-index={item.index}
                  ref={el => {
                    if (el) {
                      optionRefs.current.set(finding.id, el);
                      virtualizer.measureElement(el);
                      if (pendingFocus.current === finding.id) {
                        pendingFocus.current = null;
                        el.focus({ preventScroll: true });
                      }
                    } else {
                      optionRefs.current.delete(finding.id);
                    }
                  }}
                  role="option"
                  aria-selected={selected}
                  aria-setsize={filteredFindings.length}
                  aria-posinset={item.index + 1}
                  tabIndex={item.index === tabbableIndex ? 0 : -1}
                  data-finding-id={finding.id}
                  title={finding.ruleId}
                  onClick={() => onFindingOpen(finding)}
                  style={{ transform: `translateY(${item.start - virtualizer.options.scrollMargin}px)` }}
                  className={cn(
                    'absolute inset-x-0.5 top-0 cursor-pointer rounded-md border border-l-4 bg-card px-3 py-2 transition-colors',
                    'hover:bg-muted/60 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring',
                    selected && 'bg-primary/10 hover:bg-primary/10 border-primary/40',
                    TONE_CLASSES[severityTone(finding.level)].bar,
                  )}
                >
                  <div className="flex items-start gap-2">
                    <SeverityBadge level={finding.level} className="mt-0.5" />
                    {(finding.occurrenceCount || 1) > 1 && (
                      <span className={cn('mt-0.5 shrink-0 rounded-full border px-1.5 text-[11px] font-semibold leading-4', selected ? 'text-foreground/75' : 'text-muted-foreground')}
                        aria-label={`${finding.occurrenceCount} occurrences`}>
                        ×{finding.occurrenceCount}
                      </span>
                    )}
                    <p className={cn('text-sm line-clamp-2', selected ? 'font-semibold' : 'font-medium')}>
                      {finding.message}
                    </p>
                  </div>
                  {where && (
                    <p className={cn('mt-1 truncate text-xs', selected ? 'text-foreground/75' : 'text-muted-foreground')} title={finding.filePath}>
                      {/* File name first so a long directory never hides it. */}
                      <span className="font-medium text-foreground/80">{where.label}</span>
                      {where.dir && <span> · {where.dir}</span>}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

export default FindingsList;
