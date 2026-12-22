const CACHE_NAME = 'kova-audio-vault-v6';
const APP_SHELL = [
  '/',
  '/manifest.webmanifest',
  '/icon.svg',
  '/pwa-192x192.png',
  '/pwa-512x512.png',
  '/covers/solstice-drift.jpg',
  '/covers/chrome-nocturne.jpg',
  '/covers/velvet-static.jpg',
  '/covers/mineral-echoes.jpg',
  '/covers/glass-meridian.jpg',
  '/covers/tape-study.jpg',
];

let bgSession = { isPlaying: false, backgroundEnabled: true, trackTitle: null, trackArtist: null };

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE_NAME).then((c) => c.addAll(APP_SHELL)).catch(() => undefined));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))),
  );
  self.clients.claim();
});

self.addEventListener('message', (event) => {
  const data = event.data;
  if (!data) return;
  if (data.type === 'KOVA_BG_PLAYBACK') {
    bgSession = {
      isPlaying: Boolean(data.isPlaying),
      backgroundEnabled: Boolean(data.backgroundEnabled),
      trackTitle: data.trackTitle || null,
      trackArtist: data.trackArtist || null,
    };
  } else if (data.type === 'KOVA_BG_PING' && event.ports && event.ports[0]) {
    event.ports[0].postMessage({ ok: true, bgSession });
  }
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (
    url.origin !== self.location.origin ||
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/_next/webpack-hmr')
  ) {
    return;
  }

  // Always network-first for page navigations and Next.js bundles/images so SSR HTML and Client JS never mismatch
  if (req.mode === 'navigate' || url.pathname.startsWith('/_next/')) {
    e.respondWith(
      fetch(req)
        .then((r) => {
          if (r && r.status === 200) {
            const c = r.clone();
            caches.open(CACHE_NAME).then((ca) => ca.put(req, c));
          }
          return r;
        })
        .catch(() => caches.match(req).then((r) => r || (req.mode === 'navigate' ? caches.match('/') : undefined))),
    );
    return;
  }

  // Static local public assets (covers, icons, manifest): stale-while-revalidate
  e.respondWith(
    caches.match(req).then((cached) => {
      const net = fetch(req)
        .then((r) => {
          if (r && r.status === 200) {
            const c = r.clone();
            caches.open(CACHE_NAME).then((ca) => ca.put(req, c));
          }
          return r;
        })
        .catch(() => cached);
      return cached || net;
    }),
  );
});
