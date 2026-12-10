import type { Metadata, Viewport } from 'next';
import { Silkscreen, Oswald, DM_Sans, JetBrains_Mono, Great_Vibes } from 'next/font/google';
import { ApiOriginBridge } from '@/components/ApiOriginBridge';
import { PERF_BOOTSTRAP_SCRIPT } from '@/lib/perf-profile';
import { PerfProvider } from '@/components/PerfProvider';
import { SkinProvider } from '@/components/SkinProvider';
import { SKIN_BOOTSTRAP_SCRIPT } from '@/lib/ui-skins';
import './globals.css';

// Decorative display faces are not preloaded: they only affect a handful of
// labels, so blocking first paint on them is a pure loss on slow connections.
const doto = Silkscreen({
  subsets: ['latin'],
  weight: ['400'],
  variable: '--font-doto',
  display: 'swap',
  preload: false,
});

const calligraphy = Great_Vibes({
  subsets: ['latin'],
  weight: ['400'],
  variable: '--font-calligraphy',
  display: 'swap',
});

const bigShoulders = Oswald({
  subsets: ['latin'],
  variable: '--font-shoulders',
  display: 'swap',
  preload: false,
});

// Variable fonts ship one file for every weight instead of one file per weight.
const dmSans = DM_Sans({
  subsets: ['latin'],
  variable: '--font-sans',
  display: 'swap',
  adjustFontFallback: true,
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-mono',
  display: 'swap',
  adjustFontFallback: true,
});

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
    { media: '(prefers-color-scheme: light)', color: '#f6f7fb' },
    { media: '(prefers-color-scheme: dark)', color: '#090b12' },
  ],
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${doto.variable} ${calligraphy.variable} ${bigShoulders.variable} ${dmSans.variable} ${jetbrainsMono.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: PERF_BOOTSTRAP_SCRIPT }} />
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem('kova_theme_v2');if(t==='dark'){document.documentElement.classList.add('dark');}else{document.documentElement.classList.remove('dark');}}catch(e){}})();`,
          }}
        />
        {/* Runs after the theme script: a fixed-mode skin wins over the saved theme. */}
        <script dangerouslySetInnerHTML={{ __html: SKIN_BOOTSTRAP_SCRIPT }} />
      </head>
      <body
        className="font-sans antialiased bg-[var(--kova-bg)] text-[var(--kova-text)] selection:bg-[var(--kova-signal)]/20"
        suppressHydrationWarning
      >
        <PerfProvider>
          <SkinProvider>
            <ApiOriginBridge />
            {children}
          </SkinProvider>
        </PerfProvider>
      </body>
    </html>
  );
}
