'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { apiRequest, clearStoredSession } from '../api';
import { loadOrganization } from './organization';
import { navForRole, type NavItem } from './nav';
import { rememberReturnTo } from './return-to';
import { LoadingPanel } from './states';
import { primaryRole, useRestoredSession, type WorkspaceRole } from './session';
import { TopBar } from './top-bar';

function Brand({ className }: { className?: string }) {
  return (
    <Link className={`cl-brand${className ? ` ${className}` : ''}`} href="/app">
      {/* Decorative: the adjacent text already names the product. */}
      <Image className="cl-brand-mark" src="/citisphere-logo.png" width={151} height={160} alt="" unoptimized />
      <span translate="no">CitiSphere</span>
    </Link>
  );
}

function isCurrent(item: NavItem, pathname: string) {
  return item.prefix ? pathname.startsWith(item.prefix) : pathname === item.href;
}

function NavLink({ item, pathname }: { item: NavItem; pathname: string }) {
  const Icon = item.icon;
  const content = (
    <>
      <Icon size={18} aria-hidden="true" />
      <span className="cl-nav-label">{item.label}</span>
      {item.classic ? (
        <>
          <small aria-hidden="true">Classic</small>
          <span className="cl-sr-only"> (opens the classic view)</span>
        </>
      ) : null}
    </>
  );
  // Classic views live in the hash-routed workspace, so they need a real navigation rather than a client route.
  if (item.classic) return <a href={item.href}>{content}</a>;
  return (
    <Link href={item.href} aria-current={isCurrent(item, pathname) ? 'page' : undefined}>
      {content}
    </Link>
  );
}

function Rail({ role, pathname, open }: { role: WorkspaceRole; pathname: string; open: boolean }) {
  return (
    <div id="cl-rail" className={`cl-rail${open ? ' is-open' : ''}`}>
      <Brand className="cl-rail-brand" />
      <nav aria-label="Main">
        <ul className="cl-nav">
          {navForRole(role).map((item) => (
            <li key={item.label}>
              <NavLink item={item} pathname={pathname} />
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}

/**
 * Frame for the pages that have moved to /app. It only checks that someone is signed in and draws navigation;
 * every page still gets its data, and its permission checks, from the API.
 */
export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const session = useRestoredSession();
  const [menuOpen, setMenuOpen] = useState(false);
  const [signedOut, setSignedOut] = useState(false);
  const [organizationName, setOrganizationName] = useState<string | null>(null);
  const [organizationFailed, setOrganizationFailed] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (
      session === null &&
      typeof window !== 'undefined' &&
      window.sessionStorage.getItem('citisphere-api-session') === null
    ) {
      rememberReturnTo(`${window.location.pathname}${window.location.search}`);
      setSignedOut(true);
      window.location.replace('/#workspace/hr');
    }
  }, [session]);

  const loadOrganizationContext = useCallback(() => {
    let current = true;
    setOrganizationFailed(false);
    loadOrganization().then((result) => {
      if (!current) return;
      setOrganizationName(result.name);
      setOrganizationFailed(result.failed);
    });
    return () => {
      current = false;
    };
  }, []);

  // A failed branding load never blocks the shell: the top bar says it is unavailable and offers a retry.
  useEffect(() => {
    if (!session) return;
    return loadOrganizationContext();
  }, [session, loadOrganizationContext]);

  useEffect(() => {
    if (!menuOpen) return;
    const close = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setMenuOpen(false);
      // The focused link is about to be hidden with the menu; keep keyboard focus on the control that opened it.
      menuButton.current?.focus();
    };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [menuOpen]);

  async function signOut() {
    try {
      await apiRequest('/auth/logout', { method: 'POST' });
    } finally {
      clearStoredSession();
      router.push('/');
    }
  }

  if (!session)
    return (
      <div className="cl-app">
        <LoadingPanel label={signedOut ? 'Redirecting to sign in' : 'Loading'} />
      </div>
    );
  const role = primaryRole(session);
  return (
    <div className="cl-app has-rail">
      <a
        className="cl-skip"
        href="#cl-main"
        onClick={(event) => {
          event.preventDefault();
          document.getElementById('cl-main')?.focus();
        }}
      >
        Skip to main content
      </a>
      <div className="cl-frame">
        <TopBar
          session={session}
          role={role}
          organizationName={organizationName}
          organizationFailed={organizationFailed}
          onRetryOrganization={() => void loadOrganizationContext()}
          brand={<Brand className="cl-topbar-brand" />}
          menuOpen={menuOpen}
          menuButton={menuButton}
          onToggleMenu={() => setMenuOpen((value) => !value)}
          onSignOut={() => void signOut()}
        />
        <Rail role={role} pathname={pathname} open={menuOpen} />
        <main id="cl-main" className="cl-main" tabIndex={-1}>
          {children}
        </main>
      </div>
    </div>
  );
}
