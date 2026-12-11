'use client';

import { ShieldAlert } from 'lucide-react';
import { ApiSession } from '../../api';
import { AppButton, ErrorState } from '../../ui-foundation';
import { AuthorityForm } from './authority-form';
import { BulkInvite } from './bulk-invite';
import { InvitationList } from './invitation-list';
import { InviteForm } from './invite-form';
import { useCompanyAccess } from './use-company-access';

export function CompanyAccessPage({ session }: { session: ApiSession }) {
  const g = useCompanyAccess(session);
  if (g.loadFailed && !g.invites.length && !g.departments.length)
    return (
      <ErrorState
        title="Company access could not be loaded"
        description={g.message || 'Invitations and authorized departments are temporarily unavailable.'}
        action={<AppButton onClick={() => void g.load()}>Try again</AppButton>}
      />
    );
  return (
    <section className="page-surface company-access-page">
      <div className="page-title">
        <div>
          <p className="panel-kicker">Invite-only access</p>
          <h2>Company access</h2>
          <p>
            Invite employees securely, track email delivery and keep every account inside its assigned role and scope.
          </p>
        </div>
        <span className="access-security-chip">
          <ShieldAlert size={17} /> Single-use links · 72 hours
        </span>
      </div>
      <div className="company-access-grid">
        <InviteForm g={g} />
        <BulkInvite g={g} />
      </div>
      <AuthorityForm g={g} />
      <InvitationList g={g} />
    </section>
  );
}
