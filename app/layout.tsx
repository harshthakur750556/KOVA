import type { Metadata, Viewport } from 'next';
import { Silkscreen, Oswald, DM_Sans, JetBrains_Mono } from 'next/font/google';
import './globals.css';

const doto = Silkscreen({
  subsets: ['latin'],
  weight: ['400', '700'],
  variable: '--font-doto',
  display: 'swap',
});

const bigShoulders = Oswald({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-shoulders',
  display: 'swap',
});

const dmSans = DM_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-sans',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'KOVA — Studio Music Player by xeno',
  description:
    'Cross-platform music studio by xeno with direct Spotify & YouTube Music scraping, automatic cover videos, synced lyrics, offline caching, and cloud sync.',
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'KOVA',
  },
  icons: {
    icon: [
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
    description:
      'Cross-platform music studio by xeno.',
  },
};

export const viewport: Viewport = {
  themeColor: '#050505',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`dark ${doto.variable} ${bigShoulders.variable} ${dmSans.variable} ${jetbrainsMono.variable}`}
      suppressHydrationWarning
    >
      <body className="font-sans antialiased bg-[var(--kova-bg)] text-[var(--kova-text)]" suppressHydrationWarning>
        {children}
      </body>
    </html>
  );
}
