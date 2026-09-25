import type { Metadata } from 'next';
import type { ReactNode } from 'react';

import './globals.css';

import { Footer } from '@/components/layout/footer';
import { Header } from '@/components/layout/header';

// Page metadata used by Next.js in <head>.
export const metadata: Metadata = {
  title: 'Eventra',
  description: 'Discover parties, seminars, conferences, concerts and meetups.',
};

// Root layout wraps every page in the app inside the site shell
// (header, main, footer). `flex min-h-screen flex-col` keeps the
// footer anchored at the bottom of short pages.
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="bg-background text-foreground flex min-h-screen flex-col antialiased">
        <Header />
        <main className="flex-1">{children}</main>
        <Footer />
      </body>
    </html>
  );
}
