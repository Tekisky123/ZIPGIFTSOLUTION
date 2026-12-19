import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'GiftSolutionOnline — Retail POS Terminal',
  description: 'Offline-first barcode POS PWA for GiftSolutionOnline retail branches.',
  manifest: '/manifest.json',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body suppressHydrationWarning className="min-h-screen bg-navy-950 text-slate-100 antialiased">{children}</body>
    </html>
  );
}
