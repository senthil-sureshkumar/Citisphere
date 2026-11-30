'use client';

import { formatDate } from './features/shared/format';
import { useCallback, useEffect, useState } from 'react';
import { Save, UserRound } from 'lucide-react';
import { apiGet, apiRequest } from './api';
import type { Person } from './admin-types';
import { Feedback, Loading, PageHeading, formatStatus } from './admin-workflow-ui';

export { EmployeeCoreProfilePage as MyProfilePage } from './employee-profile-core';

export function LegacyMyProfilePage({
  onOpen,
  documentsRoute = 'Documents',
}: {
  onOpen?: (route: string) => void;
  documentsRoute?: string;
}) {
  const [person, setPerson] = useState<Person | null>(null);
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const load = useCallback(() => apiGet<Person>('/profile/me').then(setPerson), []);
  useEffect(() => {
    void load()
      .catch((error) => {
        setFailed(true);
        setMessage(error instanceof Error ? error.message : 'Unable to load profile');
      })
      .finally(() => setLoading(false));
  }, [load]);
  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!person) return;
    setSaving(true);
    try {
      setFailed(false);
      await apiRequest(`/people/${person.id}/contact`, {
        method: 'PUT',
        body: JSON.stringify(Object.fromEntries(new FormData(event.currentTarget))),
      });
      await load();
      setMessage('Your contact details were saved securely.');
    } catch (error) {
      setFailed(true);
      setMessage(error instanceof Error ? error.message : 'Unable to save profile');
    } finally {
      setSaving(false);
    }
  }
  if (loading) return <Loading />;
  if (!person)
    return (
      <section className="page-surface admin-workflow">
        <PageHeading
          eyebrow="My employee record"
          title="Profile unavailable"
          copy="Your profile could not be loaded."
        />
        <Feedback message={message} error />
        <button
          className="admin-primary"
          onClick={() => {
            setLoading(true);
            setFailed(false);
            void load()
              .catch((error) => {
                setFailed(true);
                setMessage(error instanceof Error ? error.message : 'Unable to load profile');
              })
              .finally(() => setLoading(false));
          }}
        >
          Try again
        </button>
      </section>
    );
  const sections = [
    {
      title: 'Personal information',
      facts: [
        ['Full name', `${person.firstName} ${person.lastName}`],
        ['Employee ID', person.employeeNumber],
        ['Work email', person.workEmail],
        ['Status', formatStatus(person.status)],
      ],
    },
    {
      title: 'Employment information',
      facts: [
        ['Job title', person.jobTitle],
        ['Employment', formatStatus(person.employmentType ?? 'PERMANENT')],
        ['Joined', formatDate(person.joinedAt)],
        ['Probation end', person.probationEndDate ? formatDate(person.probationEndDate) : 'Not set'],
      ],
    },
    {
      title: 'Organization',
      facts: [
        ['Department', person.department?.name ?? 'Unassigned'],
        ['Team', person.team?.name ?? 'Unassigned'],
        ['Location', person.location?.name ?? 'Unassigned'],
        ['Manager', person.manager ? `${person.manager.firstName} ${person.manager.lastName}` : 'Unassigned'],
      ],
    },
    {
      title: 'Statutory & payroll information',
      protected: true,
      facts: [
        ['PAN', person.panNumber ?? 'Not provided'],
        ['UAN', person.uanNumber ?? 'Not provided'],
        ['ESIC', person.esicNumber ?? 'Not applicable'],
        ['Tax regime', person.taxRegime === 'OLD' ? 'Old regime' : 'New regime'],
        ['Bank account', person.bankAccountLast4 ? `Ending ${person.bankAccountLast4}` : 'Not provided'],
      ],
    },
  ];
  return (
    <section className="page-surface admin-workflow">
      <PageHeading
        eyebrow="My employee record"
        title={`${person.firstName} ${person.lastName}`}
        copy="Review verified employment, Indian statutory and private contact information from one protected record."
      />
      <Feedback message={message} error={failed} />
      <div className="profile-section-grid">
        {sections.map((section) => (
          <section className="profile-section" key={section.title}>
            <header>
              <h3>{section.title}</h3>
              <small>{section.protected ? 'Protected employment data' : 'Verified employee record'}</small>
            </header>
            <dl>
              {section.facts.map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
      <form className="admin-form personal-contact" onSubmit={save}>
        <div className="form-title">
          <UserRound size={18} />
          <div>
            <h3>Contact & emergency information</h3>
            <p>These are the only profile fields available for employee self-service editing.</p>
          </div>
        </div>
        <label>
          Personal email
          <input name="personalEmail" type="email" defaultValue={person.personalEmail ?? ''} />
        </label>
        <label>
          Phone
          <input name="phone" defaultValue={person.phone ?? ''} />
        </label>
        <label>
          Address
          <input name="addressLine" defaultValue={person.addressLine ?? ''} />
        </label>
        <label>
          City
          <input name="city" defaultValue={person.city ?? ''} />
        </label>
        <label>
          Emergency contact
          <input name="emergencyContactName" defaultValue={person.emergencyContactName ?? ''} />
        </label>
        <label>
          Emergency phone
          <input name="emergencyContactPhone" defaultValue={person.emergencyContactPhone ?? ''} />
        </label>
        <input type="hidden" name="reason" value="Employee self-service update" />
        <button className="admin-primary" disabled={saving}>
          <Save size={16} />
          {saving ? 'Saving…' : 'Save my details'}
        </button>
      </form>
      <section className="profile-links" aria-label="Related profile areas">
        <div>
          <h3>Documents</h3>
          <p>Review the files available to your employee record.</p>
          <button type="button" onClick={() => onOpen?.(documentsRoute)}>
            Open documents
          </button>
        </div>
        <div>
          <h3>Account & security</h3>
          <p>Manage your password, sign-in verification and active sessions.</p>
          <button type="button" onClick={() => onOpen?.('Security')}>
            Open security
          </button>
        </div>
      </section>
    </section>
  );
}
