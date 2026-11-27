'use client';

import { Bell } from 'lucide-react';
import { useCallback, useEffect, useState, type RefObject } from 'react';
import { apiGet, type ApiSession } from '../api';
import { AccountMenu } from './account-menu';
import { classicViewHref } from './nav';
import { TopSearch } from './top-search';
import type { WorkspaceRole } from './session';

const roleContext: Record<WorkspaceRole, string> = {
  HR: 'People operations',
  Executive: 'Executive workspace',
  Employee: 'My workspace',
};

/**
 * Unread notifications. `unread` is null until known and stays null when the load failed: an unknown count is never
 * shown as zero. `failed` lets the bell say so and offer a retry.
 */
function useUnreadNotifications() {
  const [unread, setUnread] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(() => {
    let current = true;
    setFailed(false);
    apiGet<Array<{ readAt: string | null }>>('/notifications')
      .then((rows) => current && setUnread(rows.filter((row) => row.readAt === null).length))
      .catch(() => {
        if (!current) return;
        setUnread(null);
        setFailed(true);
      });
    return () => {
      current = false;
    };
  }, []);
  useEffect(() => load(), [load]);
  return { unread, failed, retry: load };
}

function Notifications({ role }: { role: WorkspaceRole }) {
  const { unread, failed, retry } = useUnreadNotifications();
  return (
    <>
      {failed ? (
        <button type="button" className="cl-retry-chip" onClick={() => void retry()}>
          Notifications unavailable. Retry
        </button>
      ) : null}
      <a className="cl-icon-link" href={classicViewHref(role, 'Notifications')}>
        <Bell size={18} aria-hidden="true" />
        <span className="cl-sr-only">Notifications{unread === null ? '' : `, ${unread} unread`}</span>
        {unread ? (
          <span className="cl-dot" aria-hidden="true">
            {unread > 9 ? '9+' : unread}
          </span>
        ) : null}
      </a>
    </>
  );
}

type TopBarProps = {
  session: ApiSession;
  role: WorkspaceRole;
  organizationName: string | null;
  organizationFailed?: boolean;
  onRetryOrganization?: () => void;
  brand: React.ReactNode;
  menuOpen: boolean;
  menuButton: RefObject<HTMLButtonElement | null>;
  onToggleMenu: () => void;
  onSignOut: () => void;
};

/** Organisation context, search, notifications and the account, above every page. */
export function TopBar({
  session,
  role,
  organizationName,
  organizationFailed,
  onRetryOrganization,
  brand,
  menuOpen,
  menuButton,
  onToggleMenu,
  onSignOut,
}: TopBarProps) {
  return (
    <header className="cl-topbar">
      {brand}
      <p className="cl-context">
        {organizationName ? <strong>{organizationName}</strong> : null}
        {organizationFailed && onRetryOrganization ? (
          <button type="button" className="cl-retry-chip" onClick={onRetryOrganization}>
            Organisation name unavailable. Retry
          </button>
        ) : null}
        <span>{roleContext[role]}</span>
      </p>
      <TopSearch role={role} />
      <div className="cl-topbar-actions">
        <Notifications role={role} />
        <AccountMenu session={session} role={role} onSignOut={onSignOut} />
        <button
          ref={menuButton}
          className="cl-menu-button"
          aria-expanded={menuOpen}
          aria-controls="cl-rail"
          onClick={onToggleMenu}
        >
          Menu
        </button>
      </div>
    </header>
  );
}
