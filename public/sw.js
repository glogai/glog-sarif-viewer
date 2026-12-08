
// Every cache this worker owns starts with CACHE_PREFIX. The app can share its origin with other
// sites and apps (www.glog.ai serves it beside WordPress), so cleanup must only ever touch caches
// with our own prefixes, never everything that is not the current cache.
const CACHE_PREFIX = 'glog-sarif-cache-';
const CACHE_NAME = CACHE_PREFIX + 'v13';
// Name used by builds before the prefix existed; their caches are ours to remove too.
const LEGACY_CACHE_PREFIX = 'sarif-wave-cache-';
// Paths are relative to the worker's scope, the app's base URL, so the app also works when it is
// served from a sub-path (https://example.github.io/sarif-viewer/).
const SCOPE = new URL(self.registration.scope);
const at = (path) => new URL(path, SCOPE).href;
const APP_SHELL = at('./');
const ASSETS_PATH = new URL('assets/', SCOPE).pathname;
const urlsToCache = [
    APP_SHELL,
    ...[
        'manifest.json',
        'Glog-G.png',
        'Glog-G-192.png',
        'Glog-G-maskable-512.png',
        'Glog-logo.png',
        'Glog-tile.png',
        'favicon.ico',
        'favicon.png',
        'apple-touch-icon.png',
        'demo.sarif',
    ].map(at),
];

// Hashed build assets are listed by the precache-manifest Vite plugin.
// The manifest only exists in production builds, so a missing one is not an error.
const getBuildAssets = () =>
    fetch(at('precache-manifest.json'), { cache: 'no-store' })
        .then((response) => (response.ok ? response.json() : []))
        .then((files) => files.map(at))
        .catch(() => []);

// Install event - cache the app shell and every build asset for offline use
self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME).then(async (cache) => {
            await cache.addAll(urlsToCache.map((url) => new Request(url, { cache: 'reload' })));
            const assets = await getBuildAssets();
            await cache.addAll(assets);
            console.log(`Service worker cached ${urlsToCache.length + assets.length} resources`);
        })
    );
    // Force the waiting service worker to become the active service worker
    self.skipWaiting();
});

const putInCache = (request, response) => {
    if (response && response.status === 200 && response.type === 'basic') {
        const responseToCache = response.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(request, responseToCache));
    }
    return response;
};

self.addEventListener('fetch', (event) => {
    const { request } = event;
    const url = new URL(request.url);

    // Leave cross-origin and non-GET requests to the browser
    if (request.method !== 'GET' || url.origin !== self.location.origin) {
        return;
    }

    // Pages: network first so a running server always delivers the latest build,
    // falling back to the cached app shell when offline or the server is down
    if (request.mode === 'navigate') {
        event.respondWith(
            fetch(request)
                .then((response) => putInCache(APP_SHELL, response))
                .catch(() => caches.match(APP_SHELL))
        );
        return;
    }

    // Hashed build assets never change: cache first. ignoreVary is needed because servers send
    // "Vary: Origin" and the page requests these with an Origin header (crossorigin attribute),
    // while the precache requests from install had none.
    if (url.pathname.startsWith(ASSETS_PATH)) {
        event.respondWith(
            caches.match(request, { ignoreVary: true }).then((cached) => cached || fetch(request).then((response) => putInCache(request, response)))
        );
        return;
    }

    // Everything else: network first, cache as fallback
    event.respondWith(
        fetch(request)
            .then((response) => putInCache(request, response))
            .catch(() => caches.match(request, { ignoreVary: true }))
    );
});

// Activate event - remove this app's older caches (only ours) and claim clients immediately
self.addEventListener('activate', (event) => {
    const isOurs = (name) => name.startsWith(CACHE_PREFIX) || name.startsWith(LEGACY_CACHE_PREFIX);

    event.waitUntil(
        caches.keys().then((cacheNames) => {
            return Promise.all(
                cacheNames.map((cacheName) => {
                    if (isOurs(cacheName) && cacheName !== CACHE_NAME) {
                        return caches.delete(cacheName);
                    }
                })
            );
        }).then(() => {
            // Take control of all clients as soon as the service worker activates
            return self.clients.claim();
        })
    );
});
