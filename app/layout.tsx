import type { Metadata, Viewport } from 'next';
import { Doto, Big_Shoulders, DM_Sans, JetBrains_Mono } from 'next/font/google';
import './globals.css';

const doto = Doto({
  subsets: ['latin'],
  weight: ['500', '700'],
  variable: '--font-doto',
  display: 'swap',
});

const bigShoulders = Big_Shoulders({
  subsets: ['latin'],
  weight: ['600', '700', '800'],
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
  title: 'KOVA — Lossless Music Vault',
  description:
    'Cross-platform high-resolution lossless music player by xeno with offline IndexedDB caching, Firestore cloud sync, and zero-latency Spotify & YouTube Music harvest.',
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
    title: 'KOVA — Lossless Music Vault',
    description:
      'Cross-platform high-resolution lossless music player by xeno with offline playback, cloud synchronization, and zero-latency streaming bridge.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'KOVA — Lossless Music Vault',
    description:
      'Cross-platform high-resolution lossless music player by xeno.',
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
