'use client';

import { apiFileUrl } from '../../api';
import type { Person } from '../shared/admin-types';
import { ProfileSummary, formatStatus } from '../../ui-foundation';
import { formatDateTime } from '../shared/format';

const date = (value?: string | null) =>
  value
    ? new Date(value).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
    : 'Not recorded';

export function PersonOverview({ person }: { person: Person }) {
  const group = (title: string, rows: Array<[string, string]>) => ({ title, rows });
  const sections = [
    group('Work', [
      ['Organization', person.organization?.name ?? 'Current organization'],
      ['Department', person.department?.name ?? 'Unassigned'],
      ['Team', person.team?.name ?? 'No team'],
      ['Location', person.location?.name ?? 'Not assigned'],
      ['Manager', person.manager ? `${person.manager.firstName} ${person.manager.lastName}` : 'Not assigned'],
    ]),
    group('Employment', [
      ['Joined', date(person.joinedAt)],
      ['Employment type', person.employmentType ? formatStatus(person.employmentType) : 'Not recorded'],
      ['Probation ends', date(person.probationEndDate)],
      ['Date of birth', date(person.dateOfBirth)],
    ]),
    group('Contact', [
      ['Work email', person.workEmail],
      ['Personal email', person.personalEmail || 'Not provided'],
      ['Phone', person.phone || 'Not provided'],
      ['City', person.city || 'Not provided'],
    ]),
    group('Emergency contact', [
      ['Name', person.emergencyContactName || 'Not provided'],
      ['Phone', person.emergencyContactPhone || 'Not provided'],
    ]),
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
      {sections.map((section) => (
        <section key={section.title} className="people-detail-section">
          <h3>{section.title}</h3>
          <dl className="people-detail-facts" aria-label={section.title}>
            {section.rows.map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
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
              Effective {date(change.effectiveAt)} · recorded {formatDateTime(change.createdAt)}
            </small>
          </div>
        </article>
      ))}
    </div>
  );
}
