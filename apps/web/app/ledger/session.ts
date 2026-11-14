'use client';

import { useEffect, useState } from 'react';
import { restoreSession, type ApiSession } from '../api';

export type WorkspaceRole = 'Employee' | 'HR' | 'Executive';

/**
 * The role whose workspace the user lands in. This only chooses a default view: what the user may read or change
 * is decided by the API from their role and scope, never by this value.
 */
export function primaryRole(session: ApiSession): WorkspaceRole {
  const { assignments } = session.user;
  if (assignments.some((entry) => entry.role === 'HR' && entry.scope === 'ORGANIZATION')) return 'HR';
  if (assignments.some((entry) => entry.role === 'EXECUTIVE')) return 'Executive';
  return 'Employee';
}

/** The session saved at sign-in, or null while the page is still rendering on the server. */
export function useRestoredSession() {
  const [session, setSession] = useState<ApiSession | null>(null);
  useEffect(() => {
    setSession(restoreSession());
  }, []);
  return session;
}
