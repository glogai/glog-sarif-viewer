
import React, { useMemo, useRef } from 'react';
import ReactMarkdown from 'react-markdown';
import type { Components } from 'react-markdown';
import type { Element, ElementContent } from 'hast';
import CodeBlock from "@/components/CodeBlock";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ArrowLeft, ChevronLeft, ChevronRight, ChevronRight as Disclosure, Copy, ExternalLink, LayoutGrid, MapPin } from "lucide-react";
import { SarifFinding } from "@/utils/sarifParser";
import { SeverityBadge } from "@/lib/severity";
import { FINDING_TITLE_ID, findingTitle, locationParts, visibleTags } from "@/utils/findingView";
import { useToast } from "@/hooks/use-toast";
import { languageFor } from "@/utils/reportText";
import { dedentSnippet, splitWriteUp, WriteUpSection } from "@/utils/writeUp";

interface FindingDetailProps {
  finding: SarifFinding;
  /** 0-based position in the visible list, or -1 when filters hide the finding. */
  index: number;
  total: number;
  onPrevious: () => void;
  onNext: () => void;
  /** Close the finding and show the scan overview. */
  onOverview: () => void;
  /** Phone layout: return to the list. Replaces the Overview button. */
  onBack?: () => void;
}

// Type scale of the write-up: 15px body on a 28px line, headings in 600 weight. Section headings
// (h3) are drawn by the pane; headings inside a section become h4. Text and code share one width:
// the pane's, up to COLUMN's cap on very wide screens, where the header and the write-up are
// centred together so their edges still line up.
const BODY = 'text-[15px] leading-7 text-foreground/90';
// About 155 characters of body text at 15px: wider than that, lines get hard to follow.
const COLUMN = 'mx-auto w-full max-w-[1100px]';

const Inner = ({ children }: { children?: React.ReactNode }) => (
  <h4 className="mt-5 mb-2 text-[15px] font-semibold text-foreground">{children}</h4>
);

/** The text of a syntax-tree node, as the code block shows it. */
const textOf = (node: Element | ElementContent): string =>
  node.type === 'text' ? node.value : 'children' in node ? node.children.map(textOf).join('') : '';

const MARKDOWN: Components = {
  p: ({ children }) => <p className={`${BODY} mb-4`}>{children}</p>,
  h1: Inner, h2: Inner, h3: Inner, h4: Inner, h5: Inner, h6: Inner,
  a: ({ children, href }) => (
    <a href={href} target="_blank" rel="noopener noreferrer" className="text-primary underline underline-offset-2 hover:text-primary-hover">
      {children}
    </a>
  ),
  // Inline code only: code blocks arrive through pre, below.
  // leading-none keeps the code font from making its line taller than the others.
  code: ({ children }) => <code className="rounded bg-muted px-1 py-0.5 font-mono text-[0.85em] leading-none text-foreground">{children}</code>,
  // A fenced or indented block is <pre><code class="language-x">. CodeBlock draws its own container.
  pre: ({ node }) => {
    const code = node?.children.find((child): child is Element => child.type === 'element' && child.tagName === 'code');
    if (!code) return null;
    const classes = code.properties.className;
    const language = /language-([\w-]+)/.exec(Array.isArray(classes) ? classes.join(' ') : String(classes ?? ''))?.[1] || '';
    const text = textOf(code).replace(/\n$/, '');
    return <CodeBlock code={text} language={language} label={language ? `${language} code example` : 'Code example'} />;
  },
  ul: ({ children }) => <ul className={`${BODY} mb-4 ml-5 list-disc space-y-1`}>{children}</ul>,
  ol: ({ children }) => <ol className={`${BODY} mb-4 ml-5 list-decimal space-y-1`}>{children}</ol>,
  li: ({ children }) => <li className="pl-1">{children}</li>,
  blockquote: ({ children }) => <blockquote className="my-4 border-l-4 border-primary/30 pl-4 text-foreground/80">{children}</blockquote>,
  strong: ({ children }) => <strong className="font-semibold text-foreground">{children}</strong>,
  hr: () => <hr className="my-6 border-border" />,
};

const sectionId = (section: WriteUpSection) => `writeup-${section.slug}`;
// The light primary tint of selected rows, not the cyan accent of the ghost button.
const SECTION_LINK = 'h-7 rounded-full px-2.5 text-xs hover:bg-primary/10 hover:text-foreground';

const FindingDetail: React.FC<FindingDetailProps> = ({ finding, index, total, onPrevious, onNext, onOverview, onBack }) => {
  const { toast } = useToast();
  const { title, full } = findingTitle(finding.message);
  const where = locationParts(finding);
  const scroller = useRef<HTMLDivElement>(null);
  const sections = useMemo(
    () => (finding.description && finding.isMarkdownDescription ? splitWriteUp(finding.description) : []),
    [finding.description, finding.isMarkdownDescription],
  );
  const linked = sections.filter(sec => sec.title);
  const snippet = useMemo(
    () => (finding.snippet ? dedentSnippet(finding.snippet, finding.column) : ''),
    [finding.snippet, finding.column],
  );

  // Section links scroll the write-up, not the page, and move focus to the heading. A collapsed
  // example opens first. Buttons rather than #anchors, so no history entries are added.
  const goTo = (section: WriteUpSection) => {
    const target = document.getElementById(sectionId(section));
    if (!target) return;
    const details = target.closest('details');
    if (details) details.open = true;
    target.scrollIntoView({ block: 'start' });
    target.focus({ preventScroll: true });
  };

  const copyLocation = async () => {
    if (!where) return;
    try {
      await navigator.clipboard.writeText(where.copyText);
      toast({ title: 'Location copied', description: where.copyText });
    } catch {
      toast({ title: 'Could not copy', description: where.copyText, variant: 'destructive' });
    }
  };

  return (
    <Card className="h-full min-h-0 flex flex-col overflow-hidden">
      {/* Stays put while the write-up below scrolls. */}
      <div className="shrink-0 overflow-hidden border-b px-4 py-3 sm:px-6 sm:py-4 sm:scrollbar-gutter-both">
        <div className={`${COLUMN} space-y-2`}>
        {onBack && (
          <Button variant="ghost" size="sm" className="-ml-2 h-8 px-2" onClick={onBack}>
            <ArrowLeft aria-hidden className="w-4 h-4 mr-1" />
            Back to findings
          </Button>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <SeverityBadge level={finding.level} />
          {(finding.occurrenceCount || 1) > 1 && (
            <Badge variant="outline">{finding.occurrenceCount} occurrences</Badge>
          )}
          {visibleTags(finding.tags).map(tag => (
            <Badge key={tag} variant="outline" className="text-xs font-medium">{tag}</Badge>
          ))}
          <nav aria-label="Finding navigation" className="ml-auto flex items-center gap-1">
            {!onBack && (
              <Button variant="ghost" size="sm" className="h-8 px-2 mr-1" onClick={onOverview}>
                <LayoutGrid aria-hidden className="w-4 h-4 mr-1" />
                Overview
              </Button>
            )}
            <span className="text-xs text-muted-foreground mr-1" aria-live="polite">
              {index >= 0 ? `${index + 1} of ${total}` : 'Hidden by filters'}
            </span>
            <Button variant="outline" size="icon" className="h-8 w-8" onClick={onPrevious}
              disabled={index <= 0} aria-label="Previous finding">
              <ChevronLeft className="w-4 h-4" />
            </Button>
            <Button variant="outline" size="icon" className="h-8 w-8" onClick={onNext}
              disabled={index < 0 || index >= total - 1} aria-label="Next finding">
              <ChevronRight className="w-4 h-4" />
            </Button>
          </nav>
        </div>

        <h2 id={FINDING_TITLE_ID} tabIndex={-1}
          className="text-xl font-semibold leading-snug text-foreground rounded-sm focus:outline-hidden focus-visible:ring-2 focus-visible:ring-ring">
          {title}
        </h2>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          {where && (
            <span className="flex min-w-0 items-center gap-1">
              <MapPin aria-hidden className="w-4 h-4 shrink-0 text-muted-foreground" />
              <span className="font-mono font-medium text-foreground" title={finding.filePath}>{where.label}</span>
              <Button variant="ghost" size="icon" className="h-7 w-7" onClick={copyLocation}
                aria-label={`Copy location ${where.copyText}`} title="Copy path:line">
                <Copy className="w-3.5 h-3.5" />
              </Button>
              {where.dir && <span className="truncate text-xs text-muted-foreground" title={finding.filePath}>{where.dir}</span>}
            </span>
          )}
          <span className="font-mono text-xs text-muted-foreground break-all">{finding.ruleId}</span>
        </div>

        {linked.length > 1 && (
          <nav aria-label="Write-up sections" className="-mx-1 flex flex-wrap gap-1 pt-1">
            {snippet && (
              <Button variant="ghost" size="sm" className={SECTION_LINK} onClick={() => {
                scroller.current?.scrollTo({ top: 0 });
                document.getElementById('finding-snippet-title')?.focus({ preventScroll: true });
              }}>Code</Button>
            )}
            {linked.map(section => (
              <Button key={section.slug} variant="ghost" size="sm" className={SECTION_LINK} onClick={() => goTo(section)}>
                {section.label}
              </Button>
            ))}
          </nav>
        )}
        </div>
      </div>

      {/* The header and the write-up both reserve scrollbar space on each edge, so their columns
          line up whether or not the write-up scrolls, centred or not. */}
      <div ref={scroller} className="flex-1 min-h-0 overflow-auto px-4 py-5 sm:px-6 sm:scrollbar-gutter-both focus:outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
        tabIndex={0} role="region" aria-label="Finding details">
        <div className={COLUMN}>
          {full && <p className={`${BODY} mb-5 whitespace-pre-wrap`}>{finding.message}</p>}

          {snippet && (
            <section aria-labelledby="finding-snippet-title" className="mb-2">
              <h3 id="finding-snippet-title" tabIndex={-1} className="mb-2 text-lg font-semibold text-foreground focus:outline-hidden">Code snippet</h3>
              <CodeBlock
                code={snippet}
                language={languageFor(finding.filePath)}
                startLine={finding.line}
                label={`Code snippet${where ? `, ${where.copyText}` : ''}`}
              />
            </section>
          )}

          {finding.description && !finding.isMarkdownDescription && (
            <section aria-labelledby="finding-description-title">
              <h3 id="finding-description-title" className="mb-2 mt-6 border-t pt-6 text-lg font-semibold text-foreground first:mt-0 first:border-t-0 first:pt-0">Description</h3>
              <p className={`${BODY} whitespace-pre-wrap`}>{finding.description}</p>
            </section>
          )}

          {sections.map(section => {
            const headingClass = 'text-lg font-semibold text-foreground focus:outline-hidden';
            const body = <ReactMarkdown components={MARKDOWN}>{section.body}</ReactMarkdown>;
            if (!section.title) return <div key={section.slug}>{body}</div>;
            const wrapper = 'mt-8 border-t pt-6 first:mt-0 first:border-t-0 first:pt-0';
            // Example code that is not from the scanned project starts collapsed.
            if (section.example) {
              return (
                <details key={section.slug} className={`group ${wrapper}`}>
                  <summary className="flex cursor-pointer list-none items-center gap-2 rounded-sm focus:outline-hidden focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
                    <Disclosure aria-hidden className="h-4 w-4 shrink-0 transition-transform group-open:rotate-90" />
                    <h3 id={sectionId(section)} tabIndex={-1} className={headingClass}>{section.title}</h3>
                  </summary>
                  <div className="mt-3">{body}</div>
                </details>
              );
            }
            return (
              <section key={section.slug} aria-labelledby={sectionId(section)} className={wrapper}>
                <h3 id={sectionId(section)} tabIndex={-1} className={`mb-3 ${headingClass}`}>{section.title}</h3>
                {body}
              </section>
            );
          })}
        </div>

        {finding.helpUri && !finding.isMarkdownDescription && (
          <div className={`${COLUMN} mt-6`}>
            <Button variant="outline" size="sm" asChild>
              <a 
                href={finding.helpUri} 
                target="_blank" 
                rel="noopener noreferrer"
                className="flex items-center gap-2"
              >
                <ExternalLink className="w-4 h-4" />
                View Documentation
              </a>
            </Button>
          </div>
        )}
      </div>
    </Card>
  );
};

export default FindingDetail;
