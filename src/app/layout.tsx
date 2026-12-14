import type { Metadata, Viewport } from 'next';
import { Fraunces, Nunito } from 'next/font/google';
import './globals.css';
import { NativeBack } from '@/components/native-back';
import { StaleBuild } from '@/components/stale-build';

const body = Nunito({ subsets: ['latin'], variable: '--font-body' });
const display = Fraunces({ subsets: ['latin'], variable: '--font-display' });

export const metadata: Metadata = {
  title: { default: 'One Size Ahead', template: '%s · One Size Ahead' },
  description: 'Track what your baby owns, plan what they will need, and shop for the gaps.',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  // Never zoomed out past the screen's width: on Android a page even slightly too wide is otherwise shrunk to fit, which
  // leaves an empty strip down the right side. Zooming in still works.
  minimumScale: 1,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#faf6ef' },
    { media: '(prefers-color-scheme: dark)', color: '#1c1a17' },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${body.variable} ${display.variable}`}>
      <body className="min-h-dvh antialiased"><NativeBack /><StaleBuild />{/* A solid strip under the phone's status bar, so pages don't scroll behind the clock. */}<div aria-hidden className="pointer-events-none fixed inset-x-0 top-0 z-40 h-[var(--safe-top)] bg-bg" />{children}</body>
    </html>
  );
}
