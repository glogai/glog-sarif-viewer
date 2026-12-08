import fs from 'fs';
import path from 'path';
import type { Plugin } from 'vite';

// Emits third-party-notices.txt with the build: every npm package that ends up in the bundle, with
// its version, license and full license text, as the MIT, BSD and Apache licenses ask of anyone
// who redistributes the code. Only bundled packages are listed, not everything in node_modules.
// `npm run notices` copies the file to THIRD-PARTY-NOTICES.txt in the repository.

const LICENSE_FILE = /^(licen[cs]e|copying|notice)(\.(md|txt|markdown))?$/i;

interface Notice { name: string; version: string; license: string; homepage: string; repository: string; author: string; texts: string[] }

// The MIT License as the MIT-licensed packages publish it, for those that ship no license file
// (their README states the license); the copyright line names the package's author.
const MIT_TEXT = `Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.`;

const repoKey = (url: string) => url.replace(/^git\+/, '').replace(/\.git$/, '').replace(/^git:/, 'https:').toLowerCase();

/** The package directory a bundled module comes from, or null for the app's own code. */
const packageDir = (id: string): string | null => {
  const file = id.replace(/^\0/, '').split('?')[0];
  const marker = `${path.sep}node_modules${path.sep}`;
  const at = file.lastIndexOf(marker);
  if (at < 0) return null;
  const rest = file.slice(at + marker.length).split(path.sep);
  const depth = rest[0].startsWith('@') ? 2 : 1;
  return file.slice(0, at + marker.length) + rest.slice(0, depth).join(path.sep);
};

const noticeFor = (dir: string): Notice | null => {
  const manifest = path.join(dir, 'package.json');
  if (!fs.existsSync(manifest)) return null;
  const pkg = JSON.parse(fs.readFileSync(manifest, 'utf8'));
  const license = typeof pkg.license === 'string' ? pkg.license : pkg.license?.type || 'UNKNOWN';
  const repository = (typeof pkg.repository === 'string' ? pkg.repository : pkg.repository?.url) || '';
  const author = (typeof pkg.author === 'string' ? pkg.author : pkg.author?.name) || '';
  const texts = fs.readdirSync(dir)
    .filter(file => LICENSE_FILE.test(file))
    .sort()
    .map(file => fs.readFileSync(path.join(dir, file), 'utf8').replace(/\r\n/g, '\n').trim());
  return { name: pkg.name, version: pkg.version, license, homepage: pkg.homepage || repository, repository, author, texts };
};

export const renderNotices = (notices: Notice[]) => [
  'Third-party software in the Glog.AI SARIF Viewer',
  '',
  'The SARIF Viewer is licensed under the Apache License 2.0 (see LICENSE). Its built app includes',
  'the open-source packages below, each under its own license, reproduced here as they require.',
  `${notices.length} packages.`,
  '',
  ...notices.flatMap(n => [
    '='.repeat(78),
    `${n.name} ${n.version}`,
    `License: ${n.license}`,
    ...(n.homepage ? [`Source: ${n.homepage.replace(/^git\+/, '')}`] : []),
    '',
    ...(n.texts.length ? n.texts.flatMap(text => [text, '']) : ['(The package ships no license file; its license is named above.)', '']),
  ]),
].join('\n');

export default function thirdPartyNotices(): Plugin {
  return {
    name: 'third-party-notices',
    apply: 'build',
    generateBundle(_options, bundle) {
      const dirs = new Set<string>();
      for (const output of Object.values(bundle)) {
        if (output.type !== 'chunk') continue;
        for (const id of Object.keys(output.modules)) {
          const dir = packageDir(id);
          if (dir) dirs.add(dir);
        }
      }
      const notices = [...dirs]
        .map(noticeFor)
        .filter((n): n is Notice => n !== null)
        .sort((a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version));
      // A package without a license file takes the one its project publishes with a sibling package
      // (the Radix primitives share one repository), else the MIT text with its author.
      for (const n of notices.filter(n => !n.texts.length)) {
        const sibling = notices.find(o => o.texts.length && n.repository && repoKey(o.repository) === repoKey(n.repository));
        if (sibling) n.texts = sibling.texts;
        else if (/\bMIT\b/.test(n.license)) n.texts = [`MIT License\n\nCopyright (c) ${n.author.replace(/\s*[<(].*$/, '') || `the ${n.name} authors`}\n\n${MIT_TEXT}`];
      }
      this.emitFile({ type: 'asset', fileName: 'third-party-notices.txt', source: renderNotices(notices) });
    },
  };
}
