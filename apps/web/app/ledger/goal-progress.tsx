'use client';

import { useState } from 'react';
import { apiRequest } from '../api';
import { useAction } from './forms';
import { Button } from './ui';

/** Record how far along a goal is. The API only accepts 0 to 100 on a goal the signed-in person owns. */
export function GoalProgress({
  id,
  title,
  progress,
  onSaved,
}: {
  id: string;
  title: string;
  progress: number;
  onSaved: () => void;
}) {
  const action = useAction();
  const [value, setValue] = useState(String(progress));
  const inputId = `progress-${id}`;
  const number = Number(value);
  const valid = value.trim() !== '' && Number.isInteger(number) && number >= 0 && number <= 100;

  async function save() {
    const ok = await action.run(
      () => apiRequest(`/talent/goals/${id}`, { method: 'PATCH', body: JSON.stringify({ progress: number }) }),
      'Progress saved.',
    );
    if (ok) onSaved();
  }

  return (
    <form
      className="cl-inline-form is-compact"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <label htmlFor={inputId} className="cl-sr-only">
        Progress for {title}, 0 to 100 percent
      </label>
      <input
        id={inputId}
        className="cl-number-input"
        type="number"
        inputMode="numeric"
        min={0}
        max={100}
        value={value}
        onChange={(event) => setValue(event.target.value)}
        aria-invalid={!valid}
      />
      <span aria-hidden="true">%</span>
      <Button type="submit" variant="secondary" disabled={action.saving || !valid || number === progress}>
        {action.saving ? 'Saving…' : 'Save'}
        <span className="cl-sr-only"> progress for {title}</span>
      </Button>
      <span className="cl-form-status" role="status">
        {action.message}
      </span>
      {action.error ? (
        <span className="cl-form-error" role="alert">
          {action.error}
        </span>
      ) : null}
    </form>
  );
}
