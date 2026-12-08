import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import vm from 'vm';

// public/sw.js runs inside the browser's service worker scope, which neither the dev server nor
// the e2e tests ever register. Run it here in a sandbox with a fake Cache Storage instead.
const source = fs.readFileSync(path.resolve(__dirname, '..', 'public', 'sw.js'), 'utf8');

const activate = async (existing: string[]) => {
  const names = new Set(existing);
  const handlers: Record<string, (event: unknown) => void> = {};
  const self = {
    registration: { scope: 'https://www.glog.ai/sarif-viewer/' },
    location: { origin: 'https://www.glog.ai' },
    addEventListener: (type: string, fn: (event: unknown) => void) => { handlers[type] = fn; },
    skipWaiting: () => {},
    clients: { claim: async () => {} },
  };
  const caches = {
    keys: async () => [...names],
    delete: async (name: string) => names.delete(name),
    open: async (name: string) => { names.add(name); return { addAll: async () => {}, put: async () => {} }; },
    match: async () => undefined,
  };
  vm.runInNewContext(source, { self, caches, URL, Request, fetch: async () => new Response('[]'), console });
  let done: Promise<unknown> = Promise.resolve();
  handlers.activate({ waitUntil: (p: Promise<unknown>) => { done = p; } });
  await done;
  return [...names].sort();
};

describe('service worker cache cleanup', () => {
  it('removes only its own older caches and leaves every other cache on the origin alone', async () => {
    const left = await activate([
      'glog-sarif-cache-v12',
      'sarif-wave-cache-v12',
      'wordpress-site-cache',
      'workbox-precache-v2-https://www.glog.ai/',
    ]);
    expect(left).toEqual(['wordpress-site-cache', 'workbox-precache-v2-https://www.glog.ai/']);
  });

  it('keeps the current cache', async () => {
    const current = /const CACHE_NAME = CACHE_PREFIX \+ '(v\d+)'/.exec(source)?.[1];
    expect(current).toBeTruthy();
    const left = await activate([`glog-sarif-cache-${current}`, 'other-app']);
    expect(left).toEqual([`glog-sarif-cache-${current}`, 'other-app']);
  });
});
