'use client';

import { useState } from 'react';
import { apiRequest } from '../api';
import { ActionMessage, TextAreaField, TextField, useAction } from './forms';
import { Button } from './ui';

/** An employee adds a goal of their own. Progress is updated afterwards; the API keeps the goal tied to them. */
export function GoalForm({ onCreated }: { onCreated: () => void }) {
  const action = useAction();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [successCriteria, setSuccessCriteria] = useState('');
  const [targetDate, setTargetDate] = useState('');

  async function submit() {
    const ok = await action.run(
      () =>
        apiRequest('/talent/goals/mine', {
          method: 'POST',
          body: JSON.stringify({
            title: title.trim(),
            description: description.trim(),
            successCriteria: successCriteria.trim(),
            targetDate,
          }),
        }),
      'Your goal was added.',
    );
    if (ok) {
      setTitle('');
      setDescription('');
      setSuccessCriteria('');
      setTargetDate('');
      onCreated();
    }
  }

  const incomplete = !title.trim() || !description.trim() || !successCriteria.trim() || !targetDate;
  return (
    <form
      className="cl-form"
      aria-label="Add a goal"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <TextField label="Goal" value={title} onChange={setTitle} maxLength={160} required />
      <TextAreaField label="What you will do" value={description} onChange={setDescription} maxLength={1500} required />
      <TextAreaField
        label="How you will know it is done"
        value={successCriteria}
        onChange={setSuccessCriteria}
        maxLength={1500}
        required
      />
      <TextField label="Target date" type="date" value={targetDate} onChange={setTargetDate} required />
      <div className="cl-form-actions">
        <Button type="submit" disabled={action.saving || incomplete}>
          {action.saving ? 'Adding…' : 'Add goal'}
        </Button>
      </div>
      <ActionMessage state={action} />
    </form>
  );
}
