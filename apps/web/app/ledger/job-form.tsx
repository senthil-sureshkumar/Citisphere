'use client';

import { useState } from 'react';
import { apiRequest } from '../api';
import { useApi } from './data-view';
import { ActionMessage, SelectField, TextAreaField, TextField, useAction } from './forms';
import { Button } from './ui';

type Department = { id: string; name: string };

const TYPES = ['Full-time', 'Part-time', 'Contract', 'Internship'].map((name) => ({ value: name, label: name }));

/** Create a job opening. It starts as a draft unless you choose to open it; the API checks seats against approved demand. */
export function JobForm({ onCreated }: { onCreated: () => void }) {
  const departments = useApi<Department[]>('/organization/departments');
  const action = useAction();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [location, setLocation] = useState('');
  const [employmentType, setEmploymentType] = useState('Full-time');
  const [departmentId, setDepartmentId] = useState('');
  const [headcount, setHeadcount] = useState('1');
  const [open, setOpen] = useState(false);

  const seats = Number(headcount);
  const seatsValid = Number.isInteger(seats) && seats >= 1;

  async function submit() {
    const ok = await action.run(
      () =>
        apiRequest('/recruitment/jobs', {
          method: 'POST',
          body: JSON.stringify({
            title: title.trim(),
            description: description.trim(),
            location: location.trim(),
            employmentType,
            headcount: seats,
            departmentId: departmentId || undefined,
            status: open ? 'OPEN' : 'DRAFT',
          }),
        }),
      open ? 'The opening was created and is open for applications.' : 'The opening was saved as a draft.',
    );
    if (ok) {
      setTitle('');
      setDescription('');
      setLocation('');
      setHeadcount('1');
      setDepartmentId('');
      setOpen(false);
      onCreated();
    }
  }

  return (
    <form
      className="cl-form"
      aria-label="New job opening"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <TextField label="Job title" value={title} onChange={setTitle} maxLength={120} required />
      <TextAreaField label="Description" value={description} onChange={setDescription} maxLength={2000} required />
      <div className="cl-form-row">
        <TextField label="Location" value={location} onChange={setLocation} maxLength={120} required />
        <SelectField label="Employment type" value={employmentType} onChange={setEmploymentType} options={TYPES} />
        <SelectField
          label="Department"
          value={departmentId}
          onChange={setDepartmentId}
          options={(departments.data ?? []).map((department) => ({ value: department.id, label: department.name }))}
          placeholder="No department"
        />
        <TextField label="Seats" value={headcount} onChange={setHeadcount} maxLength={4} required />
      </div>
      <div className="cl-field">
        <label className="cl-check">
          <input type="checkbox" checked={open} onChange={(event) => setOpen(event.target.checked)} /> Open for
          applications straight away
        </label>
      </div>
      <div className="cl-form-actions">
        <Button
          type="submit"
          disabled={action.saving || !title.trim() || !description.trim() || !location.trim() || !seatsValid}
        >
          {action.saving ? 'Saving…' : 'Create opening'}
        </Button>
      </div>
      <ActionMessage state={action} />
    </form>
  );
}

type Status = 'DRAFT' | 'OPEN' | 'CLOSED';

/** Open, close or reopen an opening. */
export function JobStatusButton({
  id,
  title,
  status,
  onChanged,
}: {
  id: string;
  title: string;
  status: Status;
  onChanged: () => void;
}) {
  const action = useAction();
  const next: Status = status === 'OPEN' ? 'CLOSED' : 'OPEN';
  const label = status === 'DRAFT' ? 'Open' : status === 'OPEN' ? 'Close' : 'Reopen';
  async function change() {
    const ok = await action.run(
      () => apiRequest(`/recruitment/jobs/${id}`, { method: 'PATCH', body: JSON.stringify({ status: next }) }),
      'Status changed.',
    );
    if (ok) onChanged();
  }
  return (
    <>
      <Button variant="secondary" disabled={action.saving} onClick={() => void change()}>
        {action.saving ? 'Saving…' : label}
        <span className="cl-sr-only"> {title}</span>
      </Button>
      {action.error ? (
        <p className="cl-form-error" role="alert">
          {action.error}
        </p>
      ) : null}
    </>
  );
}
