import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

const root = path.resolve(__dirname, '..');
const pub = (p: string) => path.join(root, 'public', p.replace(/^\//, ''));

// Width and height straight from the PNG IHDR chunk.
const pngSize = (file: string) => {
  const buf = fs.readFileSync(file);
  expect(buf.subarray(1, 4).toString('ascii')).toBe('PNG');
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
};

const manifest = JSON.parse(fs.readFileSync(pub('manifest.json'), 'utf8'));

const sourceFiles = (dir: string): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return sourceFiles(p);
    return /\.tsx?$/.test(e.name) && !e.name.includes('.test.') ? [p] : [];
  });

describe('manifest icons', () => {
  it('declare the real pixel size of each file', () => {
    for (const icon of manifest.icons) {
      const { width, height } = pngSize(pub(icon.src));
      expect(`${width}x${height}`, icon.src).toBe(icon.sizes);
    }
  });

  it('keep "any" and "maskable" on separate images', () => {
    const purposes = manifest.icons.map((i: { purpose: string }) => i.purpose);
    expect(purposes).not.toContain('any maskable');
    expect(purposes).toContain('maskable');
    expect(manifest.icons.some((i: { sizes: string; purpose: string }) => i.sizes === '192x192' && i.purpose === 'any')).toBe(true);
  });

  it('are all precached by the service worker', () => {
    const sw = fs.readFileSync(pub('sw.js'), 'utf8');
    for (const icon of manifest.icons) expect(sw, icon.src).toContain(`'${icon.src}'`);
  });
});

describe('logo images in the app', () => {
  const files = [path.join(root, 'index.html'), ...sourceFiles(path.join(root, 'src'))];

  it('reference files that exist in public/', () => {
    for (const file of files) {
      const text = fs.readFileSync(file, 'utf8');
      for (const [, src] of text.matchAll(/(?:["'/]|BASE_URL\}|%BASE_URL%)(Glog[\w-]*\.png)/g)) {
        expect(fs.existsSync(pub(src)), `${src} in ${path.relative(root, file)}`).toBe(true);
      }
    }
  });

  it('keep their aspect ratio (fixed height, auto width)', () => {
    for (const file of sourceFiles(path.join(root, 'src'))) {
      const text = fs.readFileSync(file, 'utf8');
      for (const [tag] of text.matchAll(/<img[^>]*src=[^>]*Glog[\w-]*\.png[^>]*>/gs)) {
        const cls = /className="([^"]*)"/.exec(tag)?.[1] ?? '';
        expect(cls, `${path.relative(root, file)}: ${cls}`).toMatch(/\bh-\d+\b/);
        expect(cls, `${path.relative(root, file)}: ${cls}`).toMatch(/\bw-auto\b/);
      }
    }
  });
});

describe('icons shared with the Glog.AI platform', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

  it('index.html links the platform favicon and home-screen icon, and they exist', () => {
    for (const href of ['favicon.ico', 'favicon.png', 'apple-touch-icon.png']) {
      // Relative to the app's base URL, which Vite fills in.
      expect(html, href).toContain(`href="%BASE_URL%${href}"`);
      expect(fs.existsSync(pub(href)), href).toBe(true);
    }
    expect(pngSize(pub('apple-touch-icon.png'))).toEqual({ width: 180, height: 180 });
  });

  it('the header shows the G tile, as the platform header does', () => {
    const header = fs.readFileSync(path.join(root, 'src/components/GlobalHeader.tsx'), 'utf8');
    expect(header).toMatch(/src=\{`\$\{import\.meta\.env\.BASE_URL\}Glog-tile\.png`\}[^>]*className="h-10 w-auto/);
  });

  it('every icon index.html links is precached', () => {
    const sw = fs.readFileSync(pub('sw.js'), 'utf8');
    for (const [, href] of html.matchAll(/rel="(?:icon|apple-touch-icon)"[^>]*href="([^"]+)"/g)) {
      expect(sw, href).toContain(`'${href.replace('%BASE_URL%', '')}'`);
    }
  });
});
