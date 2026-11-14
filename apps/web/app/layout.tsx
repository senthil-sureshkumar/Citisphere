import type { Metadata } from 'next';
import { IBM_Plex_Sans, Manrope, Source_Serif_4 } from 'next/font/google';
import './globals.css';
import './enterprise-polish.css';
import './ux-cleanup.css';
import './product-system.css';
import './cl-tokens.css';
import './calm-ledger.css';
import './cl-overview.css';
import './cl-decisions.css';
import { ThemedFormValidation } from './pearl-controls';

const manrope = Manrope({ variable: '--font-manrope', subsets: ['latin'], display: 'swap' });
const plex = IBM_Plex_Sans({
  variable: '--font-plex',
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  display: 'swap',
});
const serif = Source_Serif_4({ variable: '--font-serif', subsets: ['latin'], weight: ['600'], display: 'swap' });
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
    <html lang="en" data-theme="light" style={{ colorScheme: 'light' }}>
      <body className={`${manrope.variable} ${plex.variable} ${serif.variable}`}>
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
