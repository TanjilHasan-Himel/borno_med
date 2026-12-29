import { Analytics } from '@vercel/analytics/next';
import type { Metadata } from 'next';
import { Hind_Siliguri, JetBrains_Mono, Plus_Jakarta_Sans } from 'next/font/google';
import { AuthProvider } from '@/lib/auth-context';
import './globals.css';

const sans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  variable: '--font-sans',
  display: 'swap',
});

const bn = Hind_Siliguri({
  subsets: ['bengali', 'latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-bn',
  display: 'swap',
});

const mono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'হাসপাতাল টেক — Multi-Branch Diagnostic & Clinical Care',
  description:
    'Unified patient records, race-free appointments, live serial boards, verified pathology reports, and transparent billing across Dhaka branches.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${bn.variable} ${mono.variable}`}>
      <body className="font-sans min-h-screen bg-canvas text-ink">
        <AuthProvider>{children}</AuthProvider>
        <Analytics />
      </body>
    </html>
  );
}
