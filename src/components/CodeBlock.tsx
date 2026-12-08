import React, { useState } from 'react';
import { highlightLanguage, SyntaxHighlighter } from '@/lib/highlighter';
// Every token colour reaches 7:1 on its #2b2b2b background (vscDarkPlus's red tokens fall below 4.5:1).
import a11yDark from 'react-syntax-highlighter/dist/esm/styles/prism/a11y-dark';
import { Check, Copy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface CodeBlockProps {
  code: string;
  /** Prism language name; '' shows plain text. */
  language?: string;
  /** Number shown on the first line; no line numbers when left out. */
  startLine?: number;
  /** Accessible name of the scrollable block, e.g. "Code snippet, Endpoint.java line 73". */
  label: string;
  className?: string;
}

// The one code style of the detail pane: the finding's snippet and the write-up's code blocks.
// Dark, so code stands apart from the full-width text around it; 13px on a 1.6 line height, scrolls sideways (so it takes keyboard focus), with a copy
// button that appears on hover or focus.
const CodeBlock: React.FC<CodeBlockProps> = ({ code, language = '', startLine, label, className }) => {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch { /* clipboard blocked: the code can still be selected */ }
  };

  return (
    <div className={cn('group relative mb-4 rounded-md border border-[#2b2b2b] bg-[#2b2b2b] text-[#e5e7eb]', className)}>
      <SyntaxHighlighter
        language={highlightLanguage(language)}
        style={a11yDark}
        PreTag="div"
        showLineNumbers={startLine !== undefined}
        startingLineNumber={startLine}
        lineNumberStyle={{ minWidth: '2.75em', paddingRight: '1em', color: '#9ca3af', userSelect: 'none' }}
        // Right padding keeps the first line clear of the copy button.
        customStyle={{ margin: 0, padding: '0.75rem 2.75rem 0.75rem 1rem', background: 'transparent', fontSize: '13px', lineHeight: 1.6 }}
        codeTagProps={{ style: { fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace' } }}
        tabIndex={0}
        // A named group, not a region: a write-up can hold several blocks with the same name, and
        // regions are landmarks that must be unique.
        role="group"
        aria-label={label}
        className="overflow-x-auto rounded-md focus:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
      >
        {code.replace(/\n$/, '')}
      </SyntaxHighlighter>
      <Button
        type="button"
        variant="outline"
        size="icon"
        onClick={copy}
        aria-label={copied ? 'Copied' : `Copy ${label}`}
        // Always shown on touch screens, which have no hover.
        className="absolute right-2 top-2 h-7 w-7 border-white/20 bg-[#2b2b2b] text-[#e5e7eb] transition-opacity hover:bg-white/10 hover:text-white sm:opacity-0 sm:focus-visible:opacity-100 sm:group-hover:opacity-100"
      >
        {copied ? <Check aria-hidden className="h-3.5 w-3.5 text-[#4ade80]" /> : <Copy aria-hidden className="h-3.5 w-3.5" />}
      </Button>
    </div>
  );
};

export default CodeBlock;
