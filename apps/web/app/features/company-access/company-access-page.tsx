'use client';

import { plural } from '../../features/shared/format';
import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Mail, ShieldAlert, UserPlus } from 'lucide-react';
import { ApiSession, apiGet, apiRequest } from '../../api';
import { PearlDateInput } from '../../pearl-controls';
import type { InviteRecord, ImportPreview, AccessUser } from './types';
import { AppButton, ErrorState, formatStatus } from '../../ui-foundation';

export function CompanyAccessPage({ session }: { session: ApiSession }) {
  const [invites, setInvites] = useState<InviteRecord[]>([]);
  const [accessUsers, setAccessUsers] = useState<AccessUser[]>([]);
  const [departments, setDepartments] = useState<Array<{ id: string; name: string; code?: string }>>([]);
  const [message, setMessage] = useState('');
  const [activationLink, setActivationLink] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [csv, setCsv] = useState('');
  const [fileName, setFileName] = useState('');
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [form, setForm] = useState({
    email: '',
    firstName: '',
    lastName: '',
    employeeNumber: '',
    jobTitle: '',
    roleCode: 'EMPLOYEE',
    scopeType: 'SELF',
    departmentId: '',
    joinedAt: new Date().toISOString().slice(0, 10),
  });
  const [accessForm, setAccessForm] = useState({
    userId: '',
    roleCode: 'EMPLOYEE',
    scopeType: 'SELF',
    departmentId: '',
  });
  const load = useCallback(async () => {
    setLoading(true);
    setLoadFailed(false);
    try {
      const [invitationRows, departmentRows, accessRows] = await Promise.all([
        apiGet<InviteRecord[]>('/invitations', session.accessToken),
        apiGet<Array<{ id: string; name: string; code?: string }>>('/organization/departments', session.accessToken),
        apiGet<AccessUser[]>('/invitations/users/access', session.accessToken),
      ]);
      setInvites(invitationRows);
      setDepartments(departmentRows);
      setAccessUsers(accessRows);
    } catch (error) {
      setLoadFailed(true);
      setMessage(error instanceof Error ? error.message : 'Unable to load company access');
    } finally {
      setLoading(false);
    }
  }, [session.accessToken]);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);
  async function invite(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setMessage('');
    setActivationLink('');
    try {
      const result = await apiRequest<InviteRecord>(
        '/invitations',
        { method: 'POST', body: JSON.stringify(form) },
        session.accessToken,
      );
      if (result.activationUrl) setActivationLink(result.activationUrl);
      setMessage(`Invitation queued for ${result.email}.`);
      setForm({
        ...form,
        email: '',
        firstName: '',
        lastName: '',
        employeeNumber: '',
        jobTitle: '',
        joinedAt: new Date().toISOString().slice(0, 10),
      });
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Invitation failed');
    } finally {
      setLoading(false);
    }
  }
  async function action(id: string, type: 'resend' | 'revoke') {
    setLoading(true);
    try {
      if (type === 'resend') {
        const result = await apiRequest<InviteRecord>(
          `/invitations/${id}/resend`,
          { method: 'POST' },
          session.accessToken,
        );
        if (result.activationUrl) setActivationLink(result.activationUrl);
        setMessage('A fresh one-time activation email was queued.');
      } else {
        await apiRequest(`/invitations/${id}`, { method: 'DELETE' }, session.accessToken);
        setMessage('Invitation revoked.');
      }
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to update invitation');
    } finally {
      setLoading(false);
    }
  }
  async function chooseCsv(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.size > 100_000) {
      setMessage('CSV files must be 100 KB or smaller.');
      event.target.value = '';
      return;
    }
    try {
      const content = await file.text();
      setCsv(content);
      setFileName(file.name);
      setPreview(null);
      setMessage('CSV ready to preview.');
    } catch {
      setMessage('Unable to read this CSV file.');
    }
  }
  async function previewCsv() {
    if (!csv.trim()) return;
    setLoading(true);
    setMessage('');
    try {
      const result = await apiRequest<ImportPreview>(
        '/invitations/import/preview',
        { method: 'POST', body: JSON.stringify({ csv }) },
        session.accessToken,
      );
      setPreview(result);
      setMessage(`${result.valid} of ${result.total} rows are ready to import.`);
    } catch (error) {
      setPreview(null);
      setMessage(error instanceof Error ? error.message : 'CSV preview failed');
    } finally {
      setLoading(false);
    }
  }
  async function importCsv() {
    if (!csv.trim() || !preview?.valid) return;
    setLoading(true);
    try {
      const result = await apiRequest<{ invited: number; failed: number }>(
        '/invitations/import',
        { method: 'POST', body: JSON.stringify({ csv }) },
        session.accessToken,
      );
      setMessage(`${plural(result.invited, 'employee')} invited · ${result.failed} rows need review.`);
      setCsv('');
      setFileName('');
      setPreview(null);
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'CSV import failed');
    } finally {
      setLoading(false);
    }
  }
  function chooseAccessUser(userId: string) {
    const user = accessUsers.find((item) => item.id === userId);
    const assignment =
      user?.assignments.find((item) => item.role === 'HR' || item.role === 'EXECUTIVE') ??
      user?.assignments.find((item) => item.role === 'EMPLOYEE');
    setAccessForm({
      userId,
      roleCode: assignment?.role ?? 'EMPLOYEE',
      scopeType: assignment?.scope ?? 'SELF',
      departmentId: assignment?.departmentId ?? user?.employee.departmentId ?? '',
    });
  }
  async function updateAccess(event: React.FormEvent) {
    event.preventDefault();
    if (!accessForm.userId) return;
    setLoading(true);
    setMessage('');
    try {
      await apiRequest(
        `/invitations/users/${accessForm.userId}/access`,
        {
          method: 'PUT',
          body: JSON.stringify({
            roleCode: accessForm.roleCode,
            scopeType: accessForm.scopeType,
            departmentId: accessForm.scopeType === 'DEPARTMENT' ? accessForm.departmentId : undefined,
          }),
        },
        session.accessToken,
      );
      setMessage('Account authority updated. Existing sessions were revoked so the new scope applies on next login.');
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to update account authority');
    } finally {
      setLoading(false);
    }
  }
  function downloadTemplate() {
    const departmentCode = departments.find((item) => item.code)?.code || 'ENG';
    const content = [
      'email,firstName,lastName,employeeNumber,jobTitle,departmentCode,teamCode,managerEmail,joiningDate',
      `ava@company.com,Ava,Thomas,EMP-104,Designer,${departmentCode},,,2026-11-01`,
    ].join('\n');
    const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'citisphere-employee-import-template.csv';
    link.click();
    URL.revokeObjectURL(url);
  }
  if (loadFailed && !invites.length && !departments.length)
    return (
      <ErrorState
        title="Company access could not be loaded"
        description={message || 'Invitations and authorized departments are temporarily unavailable.'}
        action={<AppButton onClick={() => void load()}>Try again</AppButton>}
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
        <form className="invite-form-card" onSubmit={invite}>
          <h3>Invite an employee</h3>
          <div className="field-pair">
            <label>
              First name
              <input
                value={form.firstName}
                onChange={(event) => setForm({ ...form, firstName: event.target.value })}
                required
              />
            </label>
            <label>
              Last name
              <input
                value={form.lastName}
                onChange={(event) => setForm({ ...form, lastName: event.target.value })}
                required
              />
            </label>
          </div>
          <label>
            Work email
            <input
              type="email"
              value={form.email}
              onChange={(event) => setForm({ ...form, email: event.target.value })}
              required
            />
          </label>
          <div className="field-pair">
            <label>
              Employee number
              <input
                value={form.employeeNumber}
                onChange={(event) => setForm({ ...form, employeeNumber: event.target.value })}
                required
              />
            </label>
            <label>
              Job title
              <input
                value={form.jobTitle}
                onChange={(event) => setForm({ ...form, jobTitle: event.target.value })}
                required
              />
            </label>
          </div>
          <label>
            Department
            <select
              value={form.departmentId}
              onChange={(event) => setForm({ ...form, departmentId: event.target.value })}
              required
            >
              <option value="">Choose department</option>
              {departments.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Joining date
            <PearlDateInput
              value={form.joinedAt}
              onValueChange={(joinedAt) => setForm({ ...form, joinedAt })}
              required
            />
          </label>
          <div className="field-pair">
            <label>
              Role
              <select
                value={form.roleCode}
                onChange={(event) => {
                  const roleCode = event.target.value;
                  setForm({ ...form, roleCode, scopeType: roleCode === 'EMPLOYEE' ? 'SELF' : 'ORGANIZATION' });
                }}
              >
                <option value="EMPLOYEE">Employee</option>
                <option value="HR">HR administrator</option>
                <option value="EXECUTIVE">Executive</option>
              </select>
            </label>
            <label>
              Data scope
              <select
                value={form.scopeType}
                onChange={(event) => setForm({ ...form, scopeType: event.target.value })}
                disabled={form.roleCode !== 'EXECUTIVE'}
              >
                <option value="SELF">Own records</option>
                <option value="DEPARTMENT">Selected department</option>
                <option value="ORGANIZATION">Whole organization</option>
              </select>
            </label>
          </div>
          <button className="button small" disabled={loading}>
            Create invitation & send email →
          </button>
          {message && <div className="auth-message">{message}</div>}
          {activationLink && (
            <a className="dev-activation-link" href={activationLink}>
              Open local activation link →
            </a>
          )}
        </form>
        <section className="bulk-invite-card">
          <div className="bulk-import-heading">
            <div>
              <h3>Bulk invite by CSV</h3>
              <p>
                Upload up to 200 employees, review every row, then provision Employee + Self access. Leadership access
                is assigned separately below.
              </p>
            </div>
            <button type="button" className="secondary-action" onClick={downloadTemplate}>
              Download template
            </button>
          </div>
          <div className="csv-format-note">
            <b>Required columns</b>
            <code>
              email, firstName, lastName, employeeNumber, jobTitle, departmentCode, teamCode, managerEmail, joiningDate
            </code>
            <span>Use department codes shown in Organization → Departments.</span>
          </div>
          <label className="csv-file-control">
            <span>{fileName || 'Choose employee CSV'}</span>
            <small>{fileName ? 'Select another file' : 'CSV only · maximum 100 KB'}</small>
            <input type="file" accept=".csv,text/csv" onChange={chooseCsv} />
          </label>
          <button type="button" onClick={previewCsv} disabled={loading || !csv.trim()}>
            Preview and check file
          </button>
          {preview && (
            <div className="import-preview">
              <div className="import-preview-summary">
                <span>
                  <b>{preview.total}</b>Total rows
                </span>
                <span className="valid">
                  <b>{preview.valid}</b>Ready
                </span>
                <span className={preview.invalid ? 'invalid' : ''}>
                  <b>{preview.invalid}</b>Need attention
                </span>
                <span>
                  <b>{preview.warnings}</b>Warnings
                </span>
              </div>
              <div className="import-preview-table" role="region" aria-label="CSV import preview" tabIndex={0}>
                <table>
                  <thead>
                    <tr>
                      <th>Row</th>
                      <th>Employee</th>
                      <th>Department</th>
                      <th>Team / manager</th>
                      <th>Joining</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.rows.map((row) => (
                      <tr key={row.row} className={row.errors.length ? 'has-error' : ''}>
                        <td>{row.row}</td>
                        <td>
                          <b>
                            {row.firstName} {row.lastName}
                          </b>
                          <small>
                            {row.email} · {row.employeeNumber}
                          </small>
                        </td>
                        <td>{row.departmentName || row.departmentCode || '—'}</td>
                        <td>
                          {row.teamName || 'No team'} · {row.managerEmail || 'No manager'}
                        </td>
                        <td>{row.joinedAt || 'Import date'}</td>
                        <td>
                          {row.errors.length ? (
                            <span className="row-errors">{row.errors.join(' · ')}</span>
                          ) : row.warnings.length ? (
                            <span className="row-valid">Ready · {row.warnings.join(' · ')}</span>
                          ) : (
                            <span className="row-valid">
                              <CheckCircle2 size={15} /> Ready
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <button
                type="button"
                className="button import-confirm"
                onClick={importCsv}
                disabled={loading || preview.valid === 0}
              >
                Import {preview.valid} {preview.valid === 1 ? 'employee' : 'employees'} and send invitations →
              </button>
            </div>
          )}
        </section>
      </div>
      <form className="invite-form-card company-access-authority" onSubmit={updateAccess}>
        <div>
          <p className="panel-kicker">Leadership assignment</p>
          <h3>Account authority</h3>
          <p>
            Keep employment records in People. Grant HR, organization-executive or department-executive authority here.
          </p>
        </div>
        <label>
          Employee account
          <select value={accessForm.userId} onChange={(event) => chooseAccessUser(event.target.value)} required>
            <option value="">Choose employee</option>
            {accessUsers.map((item) => (
              <option key={item.id} value={item.id}>
                {item.employee.firstName} {item.employee.lastName} · {item.email}
              </option>
            ))}
          </select>
        </label>
        <label>
          Authority
          <select
            value={accessForm.roleCode}
            onChange={(event) => {
              const roleCode = event.target.value;
              setAccessForm({
                ...accessForm,
                roleCode,
                scopeType: roleCode === 'EMPLOYEE' ? 'SELF' : roleCode === 'HR' ? 'ORGANIZATION' : 'DEPARTMENT',
              });
            }}
          >
            <option value="EMPLOYEE">Employee · Self</option>
            <option value="HR">HR · Organization</option>
            <option value="EXECUTIVE">Executive</option>
          </select>
        </label>
        {accessForm.roleCode === 'EXECUTIVE' && (
          <label>
            Executive scope
            <select
              value={accessForm.scopeType}
              onChange={(event) => setAccessForm({ ...accessForm, scopeType: event.target.value })}
            >
              <option value="DEPARTMENT">Department (HOD)</option>
              <option value="ORGANIZATION">Organization (CEO)</option>
            </select>
          </label>
        )}
        {accessForm.scopeType === 'DEPARTMENT' && (
          <label>
            Authorized department
            <select
              value={accessForm.departmentId}
              onChange={(event) => setAccessForm({ ...accessForm, departmentId: event.target.value })}
              required
            >
              <option value="">Choose department</option>
              {departments.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <AppButton disabled={loading || !accessForm.userId}>Save authority</AppButton>
      </form>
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
              <time>Expires {new Date(item.expiresAt).toLocaleString()}</time>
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
    </section>
  );
}
