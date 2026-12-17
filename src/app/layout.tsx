import type { Metadata } from 'next';
import { Archivo } from 'next/font/google';
import './globals.css';
import { Providers } from './_components/providers';
import * as React from 'react';

// Variable font with the width axis: normal width for text, wide for headings.
const archivo = Archivo({ subsets: ['latin', 'latin-ext'], axes: ['wdth'], variable: '--font-archivo' });

export const metadata: Metadata = {
  title: { default: 'BullRun Trading Simulator', template: '%s · BullRun' },
  description: 'Learn to trade with real market data and zero risk.',
  icons: {
    icon: '/logo.jpg',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={archivo.variable} suppressHydrationWarning>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
