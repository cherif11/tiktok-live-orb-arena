import type { Metadata } from 'next';
import { Plus_Jakarta_Sans, JetBrains_Mono } from 'next/font/google';
import './globals.css';

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-sans',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-mono',
});

export const metadata: Metadata = {
  title: 'TikTok LIVE Orb Arena',
  description:
    'Interactive 9:16 TikTok LIVE circular orb game with real-time HTML5 Canvas physics, gift effects, team battles, and TikTokLiveAdapter.',
  manifest: '/manifest.webmanifest',
  themeColor: '#050507',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'Orb Arena',
  },
  icons: {
    icon: [
      { url: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
  openGraph: {
    title: 'TikTok LIVE Orb Arena',
    description:
      'Interactive 9:16 TikTok LIVE circular orb game with real-time HTML5 Canvas physics, gift effects, and team battles.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'TikTok LIVE Orb Arena',
    description:
      'Interactive 9:16 TikTok LIVE circular orb game with real-time HTML5 Canvas physics and gift system.',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" className={`${plusJakarta.variable} ${jetbrainsMono.variable} dark`}>
      <body
        className="bg-[#050507] text-white antialiased selection:bg-rose-500/30 selection:text-white overflow-hidden"
        suppressHydrationWarning
      >
        {children}
      </body>
    </html>
  );
}
