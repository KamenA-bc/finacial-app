import type { Metadata, Viewport } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';
import { AuthProvider } from '@/components/auth/AuthProvider';
import { SpeedInsights } from '@vercel/speed-insights/next';
import { WebVitals } from '@/components/telemetry/WebVitals';
import { GlobalErrorListener } from '@/components/telemetry/GlobalErrorListener';
import { Snowfall } from '@/components/ui/Snowfall';

const inter = Inter({
  subsets: ['cyrillic', 'latin'],
  display: 'swap',
  variable: '--font-inter',
});

export const viewport: Viewport = {
  colorScheme: 'light',
  themeColor: '#faf9f7',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export const metadata: Metadata = {
  title: 'Finance Tracker – Персонално табло за приходи и разходи',
  description:
    'Персонален тракер за разходи и приходи. Добавяйте транзакции, разглеждайте разпределение по категории и следете дневната и месечната си печалба.',
  applicationName: 'Finance Tracker',
  appleWebApp: {
    capable: true,
    title: 'Финанси',
    statusBarStyle: 'default',
  },
  formatDetection: {
    telephone: false,
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <html lang="bg" className={inter.variable}>
      <body className="antialiased font-sans">
        <GlobalErrorListener />
        <Snowfall />
        <AuthProvider>{children}</AuthProvider>
        <WebVitals />
        <SpeedInsights />
      </body>
    </html>
  );
}
