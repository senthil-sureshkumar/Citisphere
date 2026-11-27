'use client';

import { useState } from 'react';
import { apiRequest } from '../api';
import { useApi } from './data-view';
import { ActionMessage, SelectField, TextField, useAction } from './forms';
import { Button } from './ui';

type Department = { id: string; name: string };

/**
 * Invite a new person. They get an email to set a password and join as an employee; anything beyond that
 * (HR or executive access) is a separate, audited change. The API rejects a duplicate email or employee number.
 */
export function InvitePersonForm() {
  const departments = useApi<Department[]>('/organization/departments');
  const action = useAction();
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [employeeNumber, setEmployeeNumber] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [joinedAt, setJoinedAt] = useState('');

  async function submit() {
    const sentTo = email.trim();
    const ok = await action.run(
      () =>
        apiRequest('/invitations', {
          method: 'POST',
          body: JSON.stringify({
            firstName: firstName.trim(),
            lastName: lastName.trim(),
            email: sentTo,
            employeeNumber: employeeNumber.trim(),
            jobTitle: jobTitle.trim(),
            departmentId,
            joinedAt: joinedAt || undefined,
          }),
        }),
      `An invitation was created for ${sentTo}.`,
    );
    if (ok) {
      setFirstName('');
      setLastName('');
      setEmail('');
      setEmployeeNumber('');
      setJobTitle('');
      setDepartmentId('');
      setJoinedAt('');
    }
  }

  if (departments.error) return <p role="alert">Departments could not be loaded. {departments.error}</p>;

  const incomplete =
    !firstName.trim() ||
    !lastName.trim() ||
    !email.trim() ||
    !employeeNumber.trim() ||
    !jobTitle.trim() ||
    !departmentId;
  return (
    <form
      className="cl-form"
      aria-label="Invite a person"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <div className="cl-form-row">
        <TextField label="First name" value={firstName} onChange={setFirstName} maxLength={80} required />
        <TextField label="Last name" value={lastName} onChange={setLastName} maxLength={80} required />
      </div>
      <div className="cl-form-row">
        <TextField label="Work email" value={email} onChange={setEmail} maxLength={254} required />
        <TextField
          label="Employee number"
          value={employeeNumber}
          onChange={setEmployeeNumber}
          maxLength={40}
          required
        />
      </div>
      <div className="cl-form-row">
        <TextField label="Job title" value={jobTitle} onChange={setJobTitle} maxLength={120} required />
        <SelectField
          label="Department"
          value={departmentId}
          onChange={setDepartmentId}
          options={(departments.data ?? []).map((department) => ({ value: department.id, label: department.name }))}
          placeholder="Choose a department"
          required
        />
        <TextField label="Start date (optional)" type="date" value={joinedAt} onChange={setJoinedAt} />
      </div>
      <div className="cl-form-actions">
        <Button type="submit" disabled={action.saving || incomplete}>
          {action.saving ? 'Inviting…' : 'Send invitation'}
        </Button>
      </div>
      <ActionMessage state={action} />
    </form>
  );
}
