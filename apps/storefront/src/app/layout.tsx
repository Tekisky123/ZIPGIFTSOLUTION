import type { Metadata } from 'next';
import { SpinOfferModal } from '../components/SpinOfferModal';
import { SiteFooter } from '../components/SiteFooter';
import './globals.css';

export const metadata: Metadata = {
  title: 'GiftSolutionOnline — Curated & Personalised Gifts',
  description: 'Premium online gift store from Nanded delivering across India.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body suppressHydrationWarning className="min-h-screen bg-[#FAF8F4] text-navy-900 antialiased">
        <div className="flex min-h-screen flex-col">
          <div className="flex-1">{children}</div>
          <SiteFooter />
        </div>
        <SpinOfferModal />
      </body>
    </html>
  );
}
