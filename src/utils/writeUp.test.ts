import { describe, it, expect } from 'vitest';
import { dedentSnippet, splitWriteUp } from './writeUp';
import { repairFences } from './reportText';

describe('splitWriteUp', () => {
  const md = [
    '## Vulnerability Description', '', 'Bad things.', '',
    '## Recommended Code Fix', '', '~~~java', '## not a heading', 'code();', '~~~', '',
    '### Detail', '', 'Sub section stays inside Fix.', '',
    '## Standalone Example (not your code)', '', 'Example.', '',
    '## References', '', '- [A](https://a)',
  ].join('\n');

  it('splits at the top-level headings, ignoring headings inside code', () => {
    const sections = splitWriteUp(md);
    expect(sections.map(s => s.label)).toEqual(['Description', 'Fix', 'Example', 'References']);
    expect(sections[1].body).toContain('## not a heading');
    expect(sections[1].body).toContain('### Detail');
    expect(sections[2]).toMatchObject({ example: true, slug: 'standalone-example-not-your-code' });
  });

  it('keeps text before the first heading and works without headings', () => {
    expect(splitWriteUp('Intro.\n\n## Fix\n\nDo it.').map(s => [s.title, s.body])).toEqual([['', 'Intro.'], ['Fix', 'Do it.']]);
    expect(splitWriteUp('Just text.')).toEqual([{ title: '', label: '', slug: 'intro', body: 'Just text.', example: false }]);
  });

  it('gives repeated headings unique slugs and short labels to unknown ones', () => {
    const sections = splitWriteUp('# Notes\n\na\n\n# Notes\n\nb\n\n# Proof of concept steps\n\nc');
    expect(sections.map(s => s.slug)).toEqual(['notes', 'notes-2', 'proof-of-concept-steps']);
    expect(sections[2].label).toBe('Proof of');
  });
});

describe('dedentSnippet', () => {
  it('removes the indentation the lines share', () => {
    expect(dedentSnippet('        if (a) {\n            b();\n        }')).toBe('if (a) {\n    b();\n}');
  });

  it('pads a snippet that starts mid-line to its column first', () => {
    // The region starts at column 5 of "    foo(x) {", so line 1 arrives without its indentation.
    expect(dedentSnippet('foo(x) {\n        bar();\n    }', 5)).toBe('foo(x) {\n    bar();\n}');
  });

  it('expands tabs and keeps a single line as it is', () => {
    expect(dedentSnippet('\tx = 1;')).toBe('x = 1;');
  });
});

// The shape of the demo scan's DOM XSS write-up: example files wrapped in a markdown fence that
// holds fences of its own, then a file named by a heading inside a second wrapper.
const BROKEN_EXAMPLE = [
  '## Vulnerability Description', 'Text.', '',
  '## Recommended Code Fix', '~~~javascript', 'fixed();', '~~~', '',
  '## Standalone Example (not your code)', 'Intro.', '',
  '```markdown', '# package.json', '```json', '{ "name": "x" }', '```', '',
  '# vulnerable.js', '```javascript', 'el.innerHTML = other.innerHTML;', '```', '```', '',
  '```markdown', '# package.json', '{', '  "name": "y"', '}', '```', '',
  '```javascript', '// app.js', 'run();', '```',
].join('\n');

describe('repairFences', () => {
  it('unwraps a markdown fence whose inner fences would close it early', () => {
    const out = repairFences(BROKEN_EXAMPLE);
    expect(out).not.toMatch(/```markdown/);
    expect(out).toContain('# vulnerable.js\n```javascript\nel.innerHTML = other.innerHTML;\n```\n\n');
    expect(out).toContain('# package.json\n```json\n{ "name": "x" }\n```');
  });

  it('turns a wrapper that names a file into a heading and a code block in its language', () => {
    expect(repairFences('```markdown\n# package.json\n{\n  "a": 1\n}\n```')).toBe('# package.json\n```json\n{\n  "a": 1\n}\n```');
  });

  it('keeps markdown blocks that are not broken', () => {
    const plain = '```markdown\n# Title\nSome *markdown* source.\n```';
    expect(repairFences(plain)).toBe(plain);
    const nested = '````markdown\n# a.js\n```js\nx();\n```\n````';
    expect(repairFences(nested)).toBe(nested);
    const code = '```js\n// ```markdown inside code\n```';
    expect(repairFences(code)).toBe(code);
  });
});

describe('splitWriteUp with a broken example', () => {
  it('splits at the known section headings, not at a file heading inside the example', () => {
    const sections = splitWriteUp(BROKEN_EXAMPLE);
    expect(sections.map(s => s.label)).toEqual(['Description', 'Fix', 'Example']);
    const example = sections[2];
    expect(example.example).toBe(true);
    expect(example.body).toContain('# vulnerable.js');
  });
});

describe('splitWriteUp after the standalone example', () => {
  it('keeps the example\'s own headings inside it', () => {
    const md = '## Description\nText.\n\n## Dependencies Required by the Fix\nnone\n\n## Standalone Example (not your code)\nIntro.\n\n## pom.xml\n```xml\n<a/>\n```\n\n## Dependencies\njunit';
    const sections = splitWriteUp(md);
    expect(sections.map(s => s.label)).toEqual(['Description', 'Dependencies', 'Example']);
    expect(sections[2].body).toContain('## pom.xml');
    expect(sections[2].body).toContain('## Dependencies');
  });
});

describe('repairFences with an untagged block inside the wrapper', () => {
  // The shape of the demo's jQuery .append() write-ups: an "### Output" block with an untagged
  // fence, then prose, then the wrapper's closing fence.
  const md = [
    '## Standalone Example (not your code)', '',
    '```markdown', '### app.js', '```javascript', 'run();', '```', '',
    '### Output', '', '```', 'DOM Content: <script>alert(1)</script>', '```', '',
    'The script tag is inserted into the DOM.', '```', '',
    '## References', '- a',
  ].join('\n');

  it('keeps the output in a code block and the prose after it as text', () => {
    const out = repairFences(md);
    expect(out).toContain('### Output\n\n```\nDOM Content: <script>alert(1)</script>\n```\n\nThe script tag is inserted into the DOM.\n\n## References');
    expect(out).not.toContain('```markdown');
  });
});
