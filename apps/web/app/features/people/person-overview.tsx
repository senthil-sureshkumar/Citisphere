'use client';

import { apiFileUrl } from '../../api';
import type { Person } from '../../admin-types';
import { ProfileSummary, formatStatus } from '../../ui-foundation';

const date = (value?: string | null) =>
  value
    ? new Date(value).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
    : 'Not recorded';

export function PersonOverview({ person }: { person: Person }) {
  const facts: Array<[string, string]> = [
    ['Organization', person.organization?.name ?? 'Current organization'],
    ['Department / team', `${person.department?.name ?? 'Unassigned'} · ${person.team?.name ?? 'No team'}`],
    ['Location', person.location?.name ?? 'Not assigned'],
    ['Manager', person.manager ? `${person.manager.firstName} ${person.manager.lastName}` : 'Not assigned'],
    ['Joined', date(person.joinedAt)],
    ['Date of birth', date(person.dateOfBirth)],
  ];
  return (
    <div className="person-overview">
      <ProfileSummary
        name={`${person.firstName} ${person.lastName}`}
        designation={person.jobTitle}
        department={person.department?.name ?? 'Unassigned'}
        team={person.team?.name}
        status={person.status}
        imageUrl={
          person.profilePhoto
            ? apiFileUrl(`/profile/photo/${person.id}?v=${encodeURIComponent(person.profilePhoto.updatedAt)}`)
            : undefined
        }
        metadata={
          <small>
            {person.employeeNumber} · {person.workEmail}
          </small>
        }
      />
      <dl className="people-detail-facts" aria-label="Employee overview">
        {facts.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export function PersonHistory({ person }: { person: Person }) {
  if (!person.changes?.length) return <p className="people-muted">No recorded changes yet.</p>;
  return (
    <div className="change-history">
      {person.changes.map((change) => (
        <article key={change.id}>
          <span />
          <div>
            <b>{formatStatus(change.changeType)}</b>
            <p>{change.reason}</p>
            <small>
              Effective {date(change.effectiveAt)} · recorded {new Date(change.createdAt).toLocaleString('en-IN')}
            </small>
          </div>
        </article>
      ))}
    </div>
  );
}
