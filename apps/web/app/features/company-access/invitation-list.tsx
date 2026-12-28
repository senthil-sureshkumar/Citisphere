'use client';

import { Mail, UserPlus } from 'lucide-react';
import { formatStatus } from '../../ui-foundation';
import type { CompanyAccessState } from './use-company-access';
import { formatDateTime } from '../shared/format';

export function InvitationList({ g }: { g: CompanyAccessState }) {
  const { invites, load, action } = g;
  return (
    <section className="invitation-list">
      <header>
        <div>
          <h3>Invitation activity</h3>
          <p>
            {invites.filter((item) => item.status === 'PENDING').length} awaiting activation ·{' '}
            {invites.filter((item) => item.delivery.status === 'SENT').length} delivered
          </p>
        </div>
        <button onClick={() => load()}>Refresh</button>
      </header>
      {invites.length ? (
        invites.map((item) => (
          <article key={item.id}>
            <span className={`invite-status ${item.status.toLowerCase()}`}>
              <Mail size={17} />
            </span>
            <div>
              <b>
                {item.firstName} {item.lastName}
              </b>
              <small>
                {item.email} · {item.jobTitle}
              </small>
              <em>
                {item.roleCode} ·{' '}
                {item.scopeType === 'DEPARTMENT'
                  ? item.department?.name
                  : item.scopeType === 'SELF'
                    ? 'Self'
                    : 'Organization'}{' '}
                · Email {item.delivery.status.toLowerCase()}
              </em>
            </div>
            <strong>{formatStatus(item.status)}</strong>
            <time>Expires {formatDateTime(item.expiresAt)}</time>
            {['PENDING', 'EXPIRED', 'REVOKED'].includes(item.status) && (
              <div>
                <button onClick={() => action(item.id, 'resend')}>
                  {item.status === 'REVOKED' ? 'Reissue' : 'Resend'}
                </button>
                {item.status === 'PENDING' && <button onClick={() => action(item.id, 'revoke')}>Revoke</button>}
              </div>
            )}
          </article>
        ))
      ) : (
        <div className="connected-empty">
          <UserPlus size={24} />
          <b>No invitations yet</b>
          <span>Invite one employee or import a CSV to begin.</span>
        </div>
      )}
    </section>
  );
}
