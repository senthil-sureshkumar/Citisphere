import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'CitiSphere — People operations, clearly connected',
  description: 'Production CitiSphere workforce and people operations platform.',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}

