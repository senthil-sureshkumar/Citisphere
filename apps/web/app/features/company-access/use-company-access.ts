import { plural } from '../shared/format';
import { useCallback, useEffect, useState } from 'react';
import { ApiSession, apiGet, apiRequest } from '../../api';
import { type InviteRecord, type ImportPreview, type AccessUser } from './types';

export function useCompanyAccess(session: ApiSession) {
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
  return {
    invites,
    setInvites,
    accessUsers,
    setAccessUsers,
    departments,
    setDepartments,
    message,
    setMessage,
    activationLink,
    setActivationLink,
    loading,
    setLoading,
    loadFailed,
    setLoadFailed,
    csv,
    setCsv,
    fileName,
    setFileName,
    preview,
    setPreview,
    form,
    setForm,
    accessForm,
    setAccessForm,
    load,
    invite,
    action,
    chooseCsv,
    previewCsv,
    importCsv,
    chooseAccessUser,
    updateAccess,
    downloadTemplate,
  };
}

export type CompanyAccessState = ReturnType<typeof useCompanyAccess>;
