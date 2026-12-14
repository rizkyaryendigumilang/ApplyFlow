const CACHE_NAME = 'applyflow-pwa-v7';
const STATIC_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './favicon.svg',
  './icon-192.png',
];

function getScopeIndexUrl() {
  try {
    if (self.registration && self.registration.scope) {
      return new URL('index.html', self.registration.scope).toString();
    }
  } catch {
    // ignore URL parse error
  }
  return './index.html';
}

// Install: Pre-cache critical app shell assets and activate immediately
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS)).catch(() => {})
  );
  self.skipWaiting();
});

// Activate: Prune all stale cache versions (including junction-pwa-v3)
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.map((key) => {
            if (key !== CACHE_NAME) {
              return caches.delete(key);
            }
          })
        )
      )
      .then(() => self.clients.claim())
  );
});

// Fetch: Network-First for HTML/navigation (prevents stale chunk hashes after deploy),
// Cache-checked Stale-While-Revalidate for safe static assets only, Network-Only for API.
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || req.url.includes('/api/') || req.url.includes('/applyflow-pb/')) {
    return;
  }

  const acceptHeader = req.headers.get('accept') || '';
  const isNavigation =
    req.mode === 'navigate' ||
    acceptHeader.includes('text/html') ||
    /\/(?:index\.html)?(?:\?.*)?$/.test(req.url);

  if (isNavigation) {
    event.respondWith(
      fetch(req)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.ok) {
            const clone = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(getScopeIndexUrl(), clone));
          }
          return networkResponse;
        })
        .catch(() => caches.match(getScopeIndexUrl()).then((r) => r || caches.match('./index.html')))
    );
    return;
  }

  event.respondWith(
    caches.match(req).then((cachedResponse) => {
      const fetchPromise = fetch(req)
        .then((networkResponse) => {
          const ct = (networkResponse && networkResponse.headers.get('content-type')) || '';
          const isJsOrCssAsset = /\/assets\/.*\.(?:js|css)(?:\?|$)/i.test(req.url);
          const isHtmlFallbackForAsset = isJsOrCssAsset && ct.includes('text/html');

          if (networkResponse && networkResponse.status === 200 && !isHtmlFallbackForAsset) {
            const clone = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
          }
          return networkResponse;
        })
        .catch(() => cachedResponse);

      return cachedResponse || fetchPromise;
    })
  );
});
