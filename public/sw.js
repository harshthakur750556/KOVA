const CACHE_NAME = 'kova-audio-vault-v3';
const APP_SHELL = ['/', '/manifest.webmanifest', '/icon.svg', '/pwa-192x192.png', '/pwa-512x512.png', '/covers/solstice-drift.webp', '/covers/chrome-nocturne.webp', '/covers/velvet-static.webp', '/covers/mineral-echoes.webp', '/covers/glass-meridian.webp', '/covers/tape-study.webp'];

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
  if (data && data.type === 'KOVA_BG_PLAYBACK') {
    bgSession = {
      isPlaying: Boolean(data.isPlaying),
      backgroundEnabled: Boolean(data.backgroundEnabled),
      trackTitle: data.trackTitle || null,
      trackArtist: data.trackArtist || null,
    };
  }
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then((r) => {
          const c = r.clone();
          caches.open(CACHE_NAME).then((ca) => ca.put(req, c));
          return r;
        })
        .catch(() => caches.match(req).then((r) => r || caches.match('/'))),
    );
    return;
  }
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
