import type { MetadataRoute } from 'next';

export const dynamic = 'force-static';

export default function manifest(): MetadataRoute.Manifest {
  const data = {
    id: '/',
    name: 'KOVA — Studio Music Player',
    short_name: 'KOVA',
    description: 'Cross-platform music studio by xeno with offline playback, cloud sync, and live Spotify & YouTube Music scraping.',
    start_url: '/',
    display: 'standalone',
    orientation: 'portrait-primary',
    background_color: '#FFD3B4',
    theme_color: '#0c0c0e',
    launch_handler: { client_mode: 'focus-existing' },
    categories: ['music', 'entertainment', 'utilities'],
    icons: [
      { src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/pwa-maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      { src: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' },
    ],
  };
  return data as MetadataRoute.Manifest;
}
