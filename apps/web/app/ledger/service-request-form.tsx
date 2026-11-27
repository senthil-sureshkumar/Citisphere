'use client';

import { useState } from 'react';
import { apiRequest } from '../api';
import { ActionMessage, SelectField, TextAreaField, TextField, useAction } from './forms';
import { Button } from './ui';

const CATEGORIES = ['Payroll', 'Benefits', 'Leave', 'Equipment', 'Access', 'Documents', 'Other'];
const PRIORITIES = [
  { value: 'LOW', label: 'Low' },
  { value: 'NORMAL', label: 'Normal' },
  { value: 'HIGH', label: 'High' },
];

/** Raise a request with People Operations. */
export function ServiceRequestForm({ onRaised }: { onRaised: () => void }) {
  const action = useAction();
  const [category, setCategory] = useState('');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState('NORMAL');

  async function submit() {
    const ok = await action.run(
      () =>
        apiRequest('/service-requests', {
          method: 'POST',
          body: JSON.stringify({ category, subject: subject.trim(), description: description.trim(), priority }),
        }),
      'Your request was raised. People Operations can now see it.',
    );
    if (ok) {
      setCategory('');
      setSubject('');
      setDescription('');
      setPriority('NORMAL');
      onRaised();
    }
  }

  return (
    <form
      className="cl-form"
      aria-label="Raise a request"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <div className="cl-form-row">
        <SelectField
          label="Category"
          value={category}
          onChange={setCategory}
          options={CATEGORIES.map((name) => ({ value: name, label: name }))}
          placeholder="Choose a category"
          required
        />
        <SelectField label="Priority" value={priority} onChange={setPriority} options={PRIORITIES} />
      </div>
      <TextField label="Subject" value={subject} onChange={setSubject} maxLength={180} required />
      <TextAreaField label="Details" value={description} onChange={setDescription} maxLength={4000} required />
      <div className="cl-form-actions">
        <Button type="submit" disabled={action.saving || !category || !subject.trim() || !description.trim()}>
          {action.saving ? 'Sending…' : 'Raise request'}
        </Button>
      </div>
      <ActionMessage state={action} />
    </form>
  );
}
