import { describe, it, expect } from 'vitest';
import { refractor } from 'refractor/core';
import { highlightLanguage } from './highlighter';
import { languageFor } from '@/utils/reportText';

// PrismLight registers its grammars on refractor's shared core instance.
const registered = (name: string) => refractor.registered(name);

describe('highlighter', () => {
  it('registers every language a snippet can get from its file extension', () => {
    const extensions = ['java', 'kt', 'js', 'jsx', 'mjs', 'ts', 'tsx', 'py', 'rb', 'go', 'rs', 'cs', 'php', 'c', 'h', 'cpp', 'cc', 'swift', 'scala', 'sh', 'sql', 'html', 'xml', 'yml', 'yaml', 'json'];
    for (const ext of extensions) expect(registered(highlightLanguage(languageFor(`a.${ext}`))), ext).toBe(true);
  });

  it('maps the fence names write-ups use onto registered grammars', () => {
    for (const fence of ['java', 'javascript', 'js', 'xml', 'json', 'groovy', 'gradle', 'bash', 'sh', 'toml', 'markdown', 'yaml', 'dockerfile', 'properties']) {
      expect(registered(highlightLanguage(fence)), fence).toBe(true);
    }
  });

  it('shows unknown or missing languages as plain text', () => {
    expect(highlightLanguage('')).toBe('text');
    expect(highlightLanguage(undefined)).toBe('text');
    expect(highlightLanguage('Java')).toBe('java');
  });
});
