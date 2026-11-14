'use client';

import { ChevronDown } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import type { ApiSession } from '../api';
import { personalWorkspaceHref } from './nav';
import type { WorkspaceRole } from './session';

const initials = (email: string) =>
  email
    .split('@')[0]!
    .split(/[._-]/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join('');

/** The signed-in person: who they are, a way to their personal workspace, and sign out. */
export function AccountMenu({
  session,
  role,
  onSignOut,
}: {
  session: ApiSession;
  role: WorkspaceRole;
  onSignOut: () => void;
}) {
  const panelId = useId();
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const close = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      button.current?.focus();
    };
    const closeOutside = (event: MouseEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    window.addEventListener('keydown', close);
    window.addEventListener('mousedown', closeOutside);
    return () => {
      window.removeEventListener('keydown', close);
      window.removeEventListener('mousedown', closeOutside);
    };
  }, [open]);

  return (
    <div ref={root} className="cl-account">
      <button
        ref={button}
        className="cl-account-button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
      >
        <span className="cl-avatar" aria-hidden="true">
          {initials(session.user.email)}
        </span>
        <span className="cl-sr-only">Account menu for {session.user.email}</span>
        <ChevronDown size={16} aria-hidden="true" />
      </button>
      {open ? (
        <div id={panelId} className="cl-account-panel">
          <p className="cl-account-email">{session.user.email}</p>
          {role !== 'Employee' ? <a href={personalWorkspaceHref(role)}>My workspace</a> : null}
          <button onClick={onSignOut}>Sign out</button>
        </div>
      ) : null}
    </div>
  );
}
