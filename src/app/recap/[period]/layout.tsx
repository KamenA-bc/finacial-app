import React from 'react';
import {
  JetBrains_Mono,
  Sofia_Sans_Extra_Condensed,
  Unbounded,
} from 'next/font/google';

const sofiaCondensed = Sofia_Sans_Extra_Condensed({
  weight: ['700', '800', '900'],
  subsets: ['cyrillic', 'latin'],
  display: 'swap',
  variable: '--font-recap-display',
});

const unbounded = Unbounded({
  weight: ['700', '800', '900'],
  subsets: ['cyrillic', 'latin'],
  display: 'swap',
  variable: '--font-recap-wide',
});

const jetbrainsMono = JetBrains_Mono({
  weight: ['500', '700'],
  subsets: ['cyrillic', 'latin'],
  display: 'swap',
  variable: '--font-recap-mono',
});

export default function RecapPeriodLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div
      className={`${sofiaCondensed.variable} ${unbounded.variable} ${jetbrainsMono.variable}`}
    >
      {children}
    </div>
  );
}
