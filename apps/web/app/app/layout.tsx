import type { ReactNode } from 'react';
import { AppShell } from '../ledger/app-shell';

// A layout that sets a plain title replaces the site-wide template, so the template is restated here.
export const metadata = { title: { default: 'Overview | CitiSphere', template: '%s | CitiSphere' } };

export default function AppLayout({ children }: { children: ReactNode }) {
  return <AppShell>{children}</AppShell>;
}
