// Text helpers shared by the report exporters.

export const plural = (n: number, word: string, many = `${word}s`) => `${n} ${n === 1 ? word : many}`;

/**
 * The time a report was generated, unambiguous in any locale ("4 Dec 2026, 01:25 GMT+1"), unlike
 * the numeric default where 12/4 reads as 12 April in most of the world.
 */
export const reportTimestamp = (date = new Date()) =>
  // dateStyle cannot be combined with timeZoneName, so the fields are spelled out.
  date.toLocaleString(undefined, { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', timeZoneName: 'short' });

export const FENCE = /^ {0,3}(`{3,}|~{3,})(.*)$/;

/**
 * Repairs a common break in generated write-ups: example files wrapped in a "```markdown" fence
 * that itself holds "```json" or "```javascript" blocks. The first inner closing fence ends the
 * wrapper, so the rest of the example spills out as text and its "# file.js" lines become
 * top-level headings. Such a wrapper is unwrapped, so its file headings and code blocks render as
 * the writer meant. A wrapper with no inner fences whose first line names a file
 * ("# package.json") becomes that heading and a code block in the file's language. Other
 * markdown blocks, and wrappers fenced longer than the blocks inside (valid nesting), are kept.
 */
export const repairFences = (markdown: string): string => {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const out: string[] = [];
  let open: { char: string; length: number } | null = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const fence = FENCE.exec(line);
    if (open) {
      if (fence && fence[1][0] === open.char && fence[1].length >= open.length && !fence[2].trim()) open = null;
      out.push(line);
      continue;
    }
    if (!fence) { out.push(line); continue; }
    const wrapper = { char: fence[1][0], length: fence[1].length };
    if (!/^\s*(markdown|md)\s*$/i.test(fence[2])) {
      open = wrapper;
      out.push(line);
      continue;
    }
    // A markdown wrapper: walk its body, pairing inner fences, until a bare fence with no inner
    // block open, which is where the writer meant the wrapper to end.
    const body: string[] = [];
    let inner = false;
    let broken = false;
    let end = lines.length;
    const breaksAt = (k: number) => {
      const f = FENCE.exec(lines[k]);
      return f && f[1][0] === wrapper.char && f[1].length >= wrapper.length ? f : null;
    };
    // An untagged fence with no inner block open either ends the wrapper or opens a plain block
    // (an example's "### Output" often does). It opens one when the next fence is also untagged
    // and no heading comes between them, so that fence can close it.
    const pairsWithNext = (k: number) => {
      for (let n = k + 1; n < lines.length; n++) {
        if (/^ {0,3}#{1,6}\s/.test(lines[n])) return false;
        const next = breaksAt(n);
        if (next) return !next[2].trim();
      }
      return false;
    };
    for (let j = i + 1; j < lines.length; j++) {
      const f = breaksAt(j);
      if (f && f[2].trim()) { inner = true; broken = true; }
      else if (f && inner) inner = false;
      else if (f && pairsWithNext(j)) { inner = true; broken = true; }
      else if (f) { end = j; break; }
      body.push(lines[j]);
    }
    const file = /^ {0,3}#{1,6}\s+(\S+\.[a-z0-9]+)\s*$/i.exec(body.find(l => l.trim()) || '');
    if (broken) {
      out.push(...body);
    } else if (file && end < lines.length && !body.some(l => FENCE.test(l))) {
      const first = body.findIndex(l => l.trim());
      out.push(body[first], `${'`'.repeat(3)}${languageFor(file[1])}`, ...body.slice(first + 1), '`'.repeat(3));
    } else {
      // Not one of the broken shapes: keep the block as it was.
      out.push(line, ...body);
      if (end < lines.length) out.push(lines[end]);
    }
    i = end;
  }
  return out.join('\n');
};

const LANGUAGES: Record<string, string> = {
  java: 'java', kt: 'kotlin', js: 'javascript', jsx: 'jsx', mjs: 'javascript', ts: 'typescript', tsx: 'tsx',
  py: 'python', rb: 'ruby', go: 'go', rs: 'rust', cs: 'csharp', php: 'php', c: 'c', h: 'c', cpp: 'cpp',
  cc: 'cpp', swift: 'swift', scala: 'scala', sh: 'bash', sql: 'sql', html: 'html', xml: 'xml',
  yml: 'yaml', yaml: 'yaml', json: 'json', vue: 'vue',
};

/** Highlighting language for a file, from its extension; '' when unknown. */
export const languageFor = (path: string | undefined) => LANGUAGES[(/\.([a-z0-9]+)$/i.exec(path || '')?.[1] || '').toLowerCase()] || '';

/** A fenced code block that the code itself cannot close (fence longer than any backtick run in it). */
export const codeBlock = (code: string, language = '') => {
  const longest = Math.max(0, ...(code.match(/`+/g) || []).map(run => run.length));
  const fence = '`'.repeat(Math.max(3, longest + 1));
  return `${fence}${language}\n${code.replace(/\n+$/, '')}\n${fence}`;
};

/**
 * Plain text made safe to place in Markdown: characters that would start emphasis, code, links or
 * HTML are escaped, so "a List<String> of arguments" does not lose "<String>" as a tag.
 */
export const markdownText = (text: string) => text.replace(/[\\`*_[\]<>]/g, '\\$&');

/** Text for a Markdown table cell: pipes escaped, line breaks flattened. */
export const tableCell = (text: string) => text.replace(/\|/g, '\\|').replace(/\s*\n\s*/g, ' ');
