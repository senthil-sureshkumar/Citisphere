'use client';

import { Bell } from 'lucide-react';
import { useEffect, useState, type RefObject } from 'react';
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

/** Unread notifications, or null when they could not be loaded: an unknown count is never shown as zero. */
function useUnreadNotifications() {
  const [unread, setUnread] = useState<number | null>(null);
  useEffect(() => {
    let current = true;
    apiGet<Array<{ readAt: string | null }>>('/notifications')
      .then((rows) => current && setUnread(rows.filter((row) => row.readAt === null).length))
      .catch(() => current && setUnread(null));
    return () => {
      current = false;
    };
  }, []);
  return unread;
}

function Notifications({ role }: { role: WorkspaceRole }) {
  const unread = useUnreadNotifications();
  return (
    <a className="cl-icon-link" href={classicViewHref(role, 'Notifications')}>
      <Bell size={18} aria-hidden="true" />
      <span className="cl-sr-only">Notifications{unread === null ? '' : `, ${unread} unread`}</span>
      {unread ? (
        <span className="cl-dot" aria-hidden="true">
          {unread > 9 ? '9+' : unread}
        </span>
      ) : null}
    </a>
  );
}

type TopBarProps = {
  session: ApiSession;
  role: WorkspaceRole;
  organizationName: string | null;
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
