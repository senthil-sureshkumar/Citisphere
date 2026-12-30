'use client';

import { formatDate, PHONE_HINT, PHONE_PATTERN } from '../shared/format';
import { useCallback, useEffect, useState } from 'react';
import { Camera, FileText, Save, ShieldCheck, Trash2, UserRound } from 'lucide-react';
import { apiAccountSecurityStatus, apiFileUrl, apiGet, apiRequest, type AccountSecurityStatus } from '../../api';
import type { Person } from '../shared/admin-types';
import {
  ActionPanel,
  AppButton,
  DataTable,
  EmptyState,
  ErrorState,
  FeedbackSurface,
  FormField,
  Input,
  LoadingState,
  PageHeader,
  ProfileSummary,
  SectionHeader,
  StatusBadge,
} from '../../ui-foundation';
import { PearlDateInput } from '../shared/pearl-controls';

type ProfilePerson = Person & {
  dateOfBirth?: string | null;
  organization?: { id: string; name: string } | null;
  profilePhoto?: { id: string; contentType: string; sizeBytes: number; updatedAt: string } | null;
};
type ProfileDocument = {
  id: string;
  employeeId: string;
  title: string;
  category: string;
  createdAt: string;
  employee?: { id: string };
};

function fileBase64(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Unable to read the selected image'));
    reader.onload = () => resolve(String(reader.result).split(',')[1] || '');
    reader.readAsDataURL(file);
  });
}

function ageFromDate(dateOfBirth?: string | null) {
  if (!dateOfBirth) return null;
  const birth = new Date(dateOfBirth);
  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  if (
    today.getMonth() < birth.getMonth() ||
    (today.getMonth() === birth.getMonth() && today.getDate() < birth.getDate())
  )
    age -= 1;
  return age;
}

function masked(value?: string | null, visible = 4) {
  if (!value) return 'Not provided';
  return `${'•'.repeat(Math.max(4, value.length - visible))}${value.slice(-visible)}`;
}

export function EmployeeCoreProfilePage({
  onOpen,
  documentsRoute = 'Documents',
}: {
  onOpen?: (route: string) => void;
  documentsRoute?: string;
}) {
  const [person, setPerson] = useState<ProfilePerson | null>(null);
  const [documents, setDocuments] = useState<ProfileDocument[]>([]);
  const [security, setSecurity] = useState<AccountSecurityStatus | null>(null);
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [photoPending, setPhotoPending] = useState(false);
  const [feedbackTone, setFeedbackTone] = useState<'success' | 'error' | 'info'>('info');

  const load = useCallback(async () => {
    setLoading(true);
    setFailed(false);
    try {
      const employee = await apiGet<ProfilePerson>('/profile/me');
      const [documentResult, securityResult] = await Promise.allSettled([
        apiGet<ProfileDocument[]>('/documents?scope=mine'),
        apiAccountSecurityStatus(),
      ]);
      setPerson(employee);
      if (documentResult.status === 'fulfilled') {
        setDocuments(
          documentResult.value
            .filter((document) => document.employeeId === employee.id || document.employee?.id === employee.id)
            .slice(0, 4),
        );
      } else {
        setDocuments([]);
        setMessage('Your profile loaded, but your documents could not be retrieved. Refresh to try again.');
        setFeedbackTone('info');
      }
      if (securityResult.status === 'fulfilled') setSecurity(securityResult.value);
    } catch (error) {
      setFailed(true);
      setMessage(error instanceof Error ? error.message : 'Unable to load profile');
      setFeedbackTone('error');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!person) return;
    setSaving(true);
    try {
      const values = Object.fromEntries(new FormData(event.currentTarget));
      await apiRequest(`/people/${person.id}/contact`, {
        method: 'PUT',
        // An empty box means "no value": the API rejects "" as an email address but accepts null.
        body: JSON.stringify({
          ...values,
          personalEmail: values.personalEmail || null,
          dateOfBirth: values.dateOfBirth || null,
        }),
      });
      await load();
      setMessage('Your personal and emergency details were saved securely.');
      setFeedbackTone('success');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to save profile');
      setFeedbackTone('error');
    } finally {
      setSaving(false);
    }
  }

  async function updatePhoto(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!['image/png', 'image/jpeg'].includes(file.type) || file.size > 5_000_000) {
      setMessage(file.size > 5_000_000 ? 'Profile photos must be 5 MB or smaller.' : 'Choose a PNG or JPEG image.');
      setFeedbackTone('error');
      return;
    }
    setPhotoPending(true);
    try {
      await apiRequest('/profile/photo', {
        method: 'PUT',
        body: JSON.stringify({ fileName: file.name, contentType: file.type, contentBase64: await fileBase64(file) }),
      });
      await load();
      setMessage('Profile photo updated.');
      setFeedbackTone('success');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to update profile photo');
      setFeedbackTone('error');
    } finally {
      setPhotoPending(false);
    }
  }

  async function deletePhoto() {
    if (!person?.profilePhoto) return;
    setPhotoPending(true);
    try {
      await apiRequest('/profile/photo', { method: 'DELETE' });
      await load();
      setMessage('Profile photo removed. Your initials are shown instead.');
      setFeedbackTone('success');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to remove profile photo');
      setFeedbackTone('error');
    } finally {
      setPhotoPending(false);
    }
  }

  const photoUrl = person?.profilePhoto
    ? apiFileUrl(`/profile/photo?v=${encodeURIComponent(person.profilePhoto.updatedAt)}`)
    : undefined;
  if (loading) return <LoadingState title="Loading your employee profile" />;
  if (failed || !person)
    return (
      <section className="page-surface">
        <ErrorState
          title="Profile unavailable"
          description={message || 'Your employee profile could not be loaded.'}
          action={<AppButton onClick={() => void load()}>Try again</AppButton>}
        />
      </section>
    );

  const fullName = `${person.firstName} ${person.lastName}`;
  const age = ageFromDate(person.dateOfBirth);
  return (
    <section className="page-surface employee-profile-page">
      <PageHeader
        eyebrow="My employee record"
        title="My Profile"
        description="Review verified employment information and maintain the personal details available for self-service."
      />
      <FeedbackSurface message={message} tone={feedbackTone} />
      <div className="employee-profile-hero">
        <ProfileSummary
          name={fullName}
          imageUrl={photoUrl}
          designation={person.jobTitle}
          department={person.department?.name}
          team={person.team?.name}
          status={person.status}
          metadata={<span>{person.location?.name ?? 'Location not assigned'}</span>}
        />
        <div className="employee-photo-actions">
          <label className="ui-button ui-button-secondary" aria-disabled={photoPending}>
            <Camera size={16} /> {person.profilePhoto ? 'Replace photo' : 'Upload photo'}
            <input
              className="sr-only"
              type="file"
              accept="image/png,image/jpeg"
              disabled={photoPending}
              onChange={(event) => void updatePhoto(event)}
            />
          </label>
          {person.profilePhoto && (
            <AppButton
              variant="ghost"
              loading={photoPending}
              loadingLabel="Removing…"
              onClick={() => void deletePhoto()}
            >
              <Trash2 size={16} /> Remove
            </AppButton>
          )}
        </div>
      </div>

      <div className="employee-profile-sections">
        <ProfileSection
          title="Personal"
          description="Private identity and contact information."
          facts={[
            ['Full name', fullName],
            ['Date of birth', person.dateOfBirth ? formatDate(person.dateOfBirth) : 'Not provided'],
            ['Age', age === null ? 'Not available' : `${age} years`],
            ['Work email', person.workEmail],
            ['Personal email', person.personalEmail ?? 'Not provided'],
            ['Phone', person.phone ?? 'Not provided'],
            ['Address', [person.addressLine, person.city].filter(Boolean).join(', ') || 'Not provided'],
          ]}
        />
        <ProfileSection
          title="Employment"
          description="Your current employment record."
          facts={[
            ['Employee ID', person.employeeNumber],
            ['Designation', person.jobTitle],
            ['Employment type', person.employmentType ?? 'PERMANENT'],
            ['Joining date', formatDate(person.joinedAt)],
            [
              'Reporting manager',
              person.manager ? `${person.manager.firstName} ${person.manager.lastName}` : 'Unassigned',
            ],
            ['Status', person.status],
          ]}
        />
        <section>
          <SectionHeader title="Organization" description="Your place in the current company structure." />
          <div className="employee-organization-path" aria-label="Organization hierarchy">
            <span>
              <small>Organization</small>
              <b>{person.organization?.name ?? 'Organization'}</b>
            </span>
            <i aria-hidden="true">→</i>
            <span>
              <small>Department</small>
              <b>{person.department?.name ?? 'Unassigned'}</b>
            </span>
            <i aria-hidden="true">→</i>
            <span>
              <small>Team</small>
              <b>{person.team?.name ?? 'Unassigned'}</b>
            </span>
          </div>
        </section>
        <ProfileSection
          title="Payroll / Statutory"
          description="Sensitive identifiers are masked in this view."
          facts={[
            ['PAN', masked(person.panNumber)],
            ['UAN', masked(person.uanNumber)],
            ['ESIC', masked(person.esicNumber)],
            ['Tax regime', person.taxRegime === 'OLD' ? 'Old regime' : 'New regime'],
            ['Bank account', person.bankAccountLast4 ? `Ending ${person.bankAccountLast4}` : 'Not provided'],
          ]}
        />
      </div>

      <details className="ui-disclosure employee-profile-edit-disclosure">
        <summary>
          <span>
            <UserRound size={18} />
          </span>
          <span>
            <b>Edit personal &amp; emergency details</b>
            <small>Open the supported self-service fields when you need to make a change.</small>
          </span>
        </summary>
        <form className="employee-profile-form ui-form-grid" onSubmit={save}>
          <FormField label="Date of birth">
            <PearlDateInput
              name="dateOfBirth"
              ariaLabel="Date of birth"
              defaultValue={person.dateOfBirth?.slice(0, 10) ?? ''}
              max={new Date().toISOString().slice(0, 10)}
            />
          </FormField>
          <FormField label="Personal email">
            <Input name="personalEmail" type="email" defaultValue={person.personalEmail ?? ''} />
          </FormField>
          <FormField label="Phone">
            <Input
              name="phone"
              type="tel"
              pattern={PHONE_PATTERN}
              title={PHONE_HINT}
              defaultValue={person.phone ?? ''}
            />
          </FormField>
          <FormField label="Address">
            <Input name="addressLine" defaultValue={person.addressLine ?? ''} />
          </FormField>
          <FormField label="City">
            <Input name="city" defaultValue={person.city ?? ''} />
          </FormField>
          <FormField label="Emergency contact">
            <Input name="emergencyContactName" defaultValue={person.emergencyContactName ?? ''} />
          </FormField>
          <FormField label="Emergency phone">
            <Input
              name="emergencyContactPhone"
              type="tel"
              pattern={PHONE_PATTERN}
              title={PHONE_HINT}
              defaultValue={person.emergencyContactPhone ?? ''}
            />
          </FormField>
          <input type="hidden" name="reason" value="Employee self-service update" />
          <AppButton loading={saving} loadingLabel="Saving…">
            <Save size={16} /> Save my details
          </AppButton>
        </form>
      </details>

      <div className="employee-profile-bottom">
        <section>
          <SectionHeader
            title="Recent documents"
            description="Files attached to your own employee record."
            action={
              <AppButton variant="ghost" onClick={() => onOpen?.(documentsRoute)}>
                View all
              </AppButton>
            }
          />
          <DataTable
            label="Recent employee documents"
            empty={
              !documents.length ? (
                <EmptyState
                  title="No documents yet"
                  description="Your recent employee files will appear here."
                  compact
                />
              ) : undefined
            }
          >
            {documents.length ? (
              <table>
                <thead>
                  <tr>
                    <th>Document</th>
                    <th>Category</th>
                    <th>Added</th>
                  </tr>
                </thead>
                <tbody>
                  {documents.map((document) => (
                    <tr key={document.id}>
                      <td>
                        <FileText size={15} /> {document.title}
                      </td>
                      <td>
                        <StatusBadge status={document.category} />
                      </td>
                      <td>{formatDate(document.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : null}
          </DataTable>
        </section>
        <section>
          <SectionHeader title="Account & Security" description="Current verified account protections." />
          <div className="employee-security-summary">
            <ActionPanel
              title="Email verification"
              description={
                security?.emailVerifiedAt
                  ? `Verified ${formatDate(security.emailVerifiedAt)}`
                  : 'Email verification is still required.'
              }
              icon={<ShieldCheck size={18} />}
              action={<StatusBadge status={security?.emailVerifiedAt ? 'VERIFIED' : 'NOT_VERIFIED'} />}
            />
            <ActionPanel
              title="Two-step verification"
              description="Add a verification code after your password when enabled."
              icon={<ShieldCheck size={18} />}
              action={<StatusBadge status={security?.mfaEnabled ? 'ENABLED' : 'DISABLED'} />}
            />
            <AppButton variant="secondary" onClick={() => onOpen?.('Security')}>
              Manage account security
            </AppButton>
          </div>
        </section>
      </div>
    </section>
  );
}

function ProfileSection({
  title,
  description,
  facts,
}: {
  title: string;
  description: string;
  facts: Array<[string, string]>;
}) {
  return (
    <section>
      <SectionHeader title={title} description={description} />
      <dl className="employee-detail-list">
        {facts.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{label === 'Status' ? <StatusBadge status={value} /> : value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
