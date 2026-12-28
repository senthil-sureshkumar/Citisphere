'use client';
import { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { ApiSession, restoreSession } from './api';
import { PlatformAdminPage } from './features/platform/platform-admin-page';
import { LandingPage } from './features/public/landing-page';
import { Login } from './features/auth/login-page';
import { AccountAccessPage } from './features/auth/account-access-page';

const AccessibleWorkspace = dynamic(() => import('./features/workspace/workspace'), {
  loading: () => (
    <main className="workspace-loading">
      <span>Loading your workspace…</span>
    </main>
  ),
});
export default function Home() {
  const [view, setView] = useState<'home' | 'login' | 'workspace' | 'platform' | 'activate' | 'reset'>('home');
  const [role, setRole] = useState('HR');
  const [persona, setPersona] = useState('CEO');
  const [session, setSession] = useState<ApiSession | null>(() =>
    typeof window === 'undefined' ? null : restoreSession(),
  );
  useEffect(() => {
    if (view !== 'workspace') window.scrollTo({ top: 0, behavior: 'instant' });
  }, [view]);
  const [accessToken, setAccessToken] = useState('');
  useEffect(() => {
    function restore() {
      const parts = window.location.hash.split('/');
      if (parts[0] === '#pricing') {
        setView('home');
        window.setTimeout(() => document.getElementById('pricing')?.scrollIntoView({ behavior: 'smooth' }), 0);
        return;
      }
      if (parts[0] === '#platform-operations') {
        setView('platform');
        return;
      }
      if (parts[0] === '#activate' && parts[1]) {
        setAccessToken(parts[1]);
        setView('activate');
        return;
      }
      if (parts[0] === '#reset-password' && parts[1]) {
        setAccessToken(parts[1]);
        setView('reset');
        return;
      }
      if (parts[0] === '#workspace' && ['employee', 'hr', 'executive'].includes(parts[1])) {
        const restoredRole = parts[1][0].toUpperCase() + parts[1].slice(1);
        setRole(restoredRole);
        setPersona(restoredRole === 'Executive' && parts[2] ? decodeURIComponent(parts[2]) : 'CEO');
        // Re-read the stored session: after sign-out, Back must land on sign-in, not on a stale workspace.
        setSession(restoreSession());
        setView('workspace');
      } else if (!window.location.hash) setView('home');
    }
    const initial = window.setTimeout(restore, 0);
    window.addEventListener('popstate', restore);
    return () => {
      window.clearTimeout(initial);
      window.removeEventListener('popstate', restore);
    };
  }, []);
  function enterWorkspace(nextRole: string, nextPersona: string, nextSession: ApiSession) {
    const defaultView = nextRole === 'Employee' ? 'Home' : nextRole === 'HR' ? 'HR Overview' : 'Executive Overview';
    const personaPath = nextRole === 'Executive' ? `/${encodeURIComponent(nextPersona)}` : '';
    window.history.pushState(
      { view: defaultView },
      '',
      `#workspace/${nextRole.toLowerCase()}${personaPath}/${encodeURIComponent(defaultView)}`,
    );
    window.scrollTo({ top: 0, behavior: 'instant' });
    setRole(nextRole);
    setPersona(nextPersona);
    setSession(nextSession);
    setView('workspace');
  }
  function returnHome() {
    window.history.replaceState({}, '', `${window.location.pathname}${window.location.search}`);
    setView('home');
  }
  if (view === 'login')
    return (
      <Login
        onBack={() => setView('home')}
        onEnter={enterWorkspace}
        onPlatform={() => {
          window.history.pushState({}, '', '#platform-operations');
          setView('platform');
        }}
      />
    );
  if (view === 'workspace' && session)
    return (
      <AccessibleWorkspace
        key={`${role}-${persona}`}
        initialRole={role}
        initialPersona={persona}
        apiSession={session}
        onHome={returnHome}
      />
    );
  if (view === 'workspace')
    return (
      <Login
        onBack={() => setView('home')}
        onEnter={enterWorkspace}
        onPlatform={() => {
          window.history.pushState({}, '', '#platform-operations');
          setView('platform');
        }}
      />
    );
  if (view === 'platform')
    return (
      <PlatformAdminPage
        onBack={() => {
          window.history.replaceState({}, '', window.location.pathname);
          setView('login');
        }}
      />
    );
  if (view === 'activate' || view === 'reset')
    return (
      <AccountAccessPage
        mode={view}
        token={accessToken}
        onLogin={() => {
          window.history.replaceState({}, '', window.location.pathname);
          setView('login');
        }}
      />
    );
  return <LandingPage onLogin={() => setView('login')} />;
}
