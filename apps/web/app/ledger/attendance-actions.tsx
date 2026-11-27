'use client';

import { useState } from 'react';
import { apiRequest } from '../api';
import { ActionMessage, TextField, useAction } from './forms';
import { Button } from './ui';

type Props = {
  /** What today looks like now: not started, in progress, or finished. */
  phase: 'not-started' | 'in-progress' | 'done';
  onChanged: () => void;
};

/**
 * Check in or out for today. Only the step that makes sense is offered, so there is no way to check out before
 * checking in. The API remains the authority and its refusal is shown as written.
 */
export function AttendanceActions({ phase, onChanged }: Props) {
  const action = useAction();
  const [note, setNote] = useState('');

  if (phase === 'done') {
    // The confirmation of the step that just finished stays on screen beside the summary.
    return (
      <>
        <p className="cl-form-status">You have checked in and out for today.</p>
        <ActionMessage state={action} />
      </>
    );
  }

  const checkingIn = phase === 'not-started';
  async function submit() {
    const path = checkingIn ? '/attendance/check-in' : '/attendance/check-out';
    const ok = await action.run(
      () => apiRequest(path, { method: 'POST', body: JSON.stringify({ note: note.trim() || undefined }) }),
      checkingIn ? 'You are checked in.' : 'You are checked out.',
    );
    if (ok) {
      setNote('');
      onChanged();
    }
  }

  return (
    <form
      className="cl-inline-form"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <TextField label="Note (optional)" value={note} onChange={setNote} maxLength={300} />
      <Button type="submit" disabled={action.saving}>
        {action.saving ? 'Saving…' : checkingIn ? 'Check in' : 'Check out'}
      </Button>
      <ActionMessage state={action} />
    </form>
  );
}
