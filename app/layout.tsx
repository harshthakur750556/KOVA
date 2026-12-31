import type { Metadata, Viewport } from 'next';
import { ApiOriginBridge } from '@/components/ApiOriginBridge';
import { KovaVercelAnalytics } from '@/components/KovaVercelAnalytics';
import { CloudflareAnalytics } from '@/components/CloudflareAnalytics';
import './globals.css';

const GOOGLE_FONTS_STYLESHEET =
  'https://fonts.googleapis.com/css2?family=DM+Sans:ital,opsz,wght@0,9..40,100..1000;1,9..40,100..1000&family=JetBrains+Mono:wght@400;500;600;700&family=Newsreader:ital,opsz,wght@0,6..72,400..600;1,6..72,400..500&family=Oswald:wght@500;600;700&family=Silkscreen:wght@400;700&family=Space+Grotesk:wght@500;600;700&display=swap';

export const metadata: Metadata = {
  title: 'KOVA — Studio Music Player by xeno',
  description:
    'Cross-platform music studio by xeno with direct Spotify & YouTube Music streaming, infinite mixes, synced lyrics, offline caching, and cloud sync.',
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'KOVA',
  },
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: 'any' },
      { url: '/icon.svg', type: 'image/svg+xml' },
      { url: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' },
    ],
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
  openGraph: {
    title: 'KOVA — Studio Music Player by xeno',
    description:
      'Cross-platform music player by xeno with offline playback, cloud synchronization, and direct streaming discovery.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'KOVA — Studio Music Player by xeno',
    description: 'Cross-platform music studio by xeno.',
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#0c0c0e' },
    { media: '(prefers-color-scheme: dark)', color: '#0c0c0e' },
  ],
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link rel="stylesheet" href={GOOGLE_FONTS_STYLESHEET} />
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem('kova_theme_v2');if(t==='light'){document.documentElement.classList.remove('dark');}else{document.documentElement.classList.add('dark');}var s=localStorage.getItem('kova_ui_skin_v1');if(s){document.documentElement.setAttribute('data-skin',s);}else{document.documentElement.setAttribute('data-skin','xeno');}var rm=window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;var hc=typeof navigator.hardwareConcurrency==='number'?navigator.hardwareConcurrency:8;var dm=typeof navigator.deviceMemory==='number'?navigator.deviceMemory:8;if(rm||hc<=4||dm<=4){document.documentElement.classList.add('kova-perf-lite');}}catch(e){}})();`,
          }}
        />
      </head>
      <body
        className="font-sans antialiased bg-[var(--kova-bg)] text-[var(--kova-text)] selection:bg-[var(--kova-signal)]/20"
        suppressHydrationWarning
      >
        <ApiOriginBridge />
        {children}
        <KovaVercelAnalytics />
        <CloudflareAnalytics />
      </body>
    </html>
  );
}
