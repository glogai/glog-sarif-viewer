import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import { PUBLIC_REPO_URL } from './repoLink';

// The app ships in the open-source release: every link to source code must go to the public
// repository, never to the private glog-sarif one (which visitors cannot open and which would
// leak the private project's name).

const sourceFiles = (dir: string): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return sourceFiles(p);
    return /\.tsx?$/.test(e.name) && !e.name.includes('.test.') ? [p] : [];
  });

describe('public repository link', () => {
  it('points at the public glog-sarif-viewer repository', () => {
    expect(PUBLIC_REPO_URL).toBe('https://github.com/glogai/glog-sarif-viewer');
  });

  it('never references the private repository name', () => {
    expect(PUBLIC_REPO_URL).not.toMatch(/glog-sarif(?!-viewer)/);
  });

  it('is the only github.com target used in the app sources', () => {
    const offenders: string[] = [];
    for (const file of sourceFiles(path.resolve(__dirname, '..'))) {
      const text = fs.readFileSync(file, 'utf8');
      for (const url of text.match(/https:\/\/github\.com\/[^\s"'`)<]+/g) ?? []) {
        if (!url.startsWith(PUBLIC_REPO_URL)) offenders.push(`${path.basename(file)}: ${url}`);
      }
    }
    expect(offenders).toEqual([]);
  });
});
