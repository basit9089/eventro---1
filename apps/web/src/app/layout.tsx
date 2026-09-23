import type { Metadata } from 'next';
import type { ReactNode } from 'react';

import './globals.css';

// Page metadata used by Next.js in <head>.
export const metadata: Metadata = {
  title: 'Eventra',
  description: 'Discover parties, seminars, conferences, concerts and meetups.',
};

// Root layout wraps every page in the app.
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-neutral-50 text-neutral-900 antialiased">
        {children}
      </body>
    </html>
  );
}