import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'GiftSolutionOnline — Admin & Owner ERP',
  description: 'Centralized ERP, Inventory Ledger, Purchases & Analytics Dashboard.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body suppressHydrationWarning className="min-h-screen bg-[#F4F7FB] text-navy-900 antialiased">{children}</body>
    </html>
  );
}
