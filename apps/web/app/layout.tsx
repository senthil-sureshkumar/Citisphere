import type { Metadata } from 'next';
import { Inter, Space_Grotesk } from 'next/font/google';
import './globals.css';
import './enterprise-polish.css';
import './ux-cleanup.css';
import './product-system.css';
import './cl-tokens.css';
import './calm-ledger.css';
import './cl-overview.css';
import './cl-decisions.css';
import { ThemedFormValidation } from './pearl-controls';

// Variable names are kept from the earlier fonts so no stylesheet changes: --font-manrope and --font-plex now hold
// Inter (interface), --font-serif holds Space Grotesk (headings and figures). A rename is a separate mechanical change.
const inter = Inter({ variable: '--font-manrope', subsets: ['latin'], display: 'swap' });
const interUi = Inter({ variable: '--font-plex', subsets: ['latin'], display: 'swap' });
const heading = Space_Grotesk({
  variable: '--font-serif',
  subsets: ['latin'],
  weight: ['600', '700'],
  display: 'swap',
});
const origin = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';

export const metadata: Metadata = {
  metadataBase: new URL(origin),
  applicationName: 'CitiSphere',
  manifest: '/manifest.webmanifest',
  title: { default: 'CitiSphere — Workforce management and intelligence', template: '%s | CitiSphere' },
  description:
    'Manage employee records, people operations and permission-aware workforce reporting in one company workspace.',
  alternates: { canonical: '/' },
  openGraph: {
    title: 'CitiSphere',
    description: 'Workforce intelligence for better decisions',
    images: [{ url: `${origin}/og.png`, width: 1536, height: 1024, alt: 'CitiSphere workforce intelligence' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'CitiSphere',
    description: 'Workforce intelligence for better decisions',
    images: [`${origin}/og.png`],
  },
  appleWebApp: { capable: true, title: 'CitiSphere', statusBarStyle: 'default' },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="light" data-scroll-behavior="smooth" style={{ colorScheme: 'light' }}>
      <body className={`${inter.variable} ${interUi.variable} ${heading.variable}`}>
        <ThemedFormValidation />
        <a className="skip-link" href="#main-content">
          Skip to main content
        </a>
        <div id="main-content" tabIndex={-1}>
          {children}
        </div>
      </body>
    </html>
  );
}
